import * as THREE from 'three';

/**
 * «الظلال الذكية» (as in the book generator): shading read from the relief itself — the front height field is compared
 * with a lightly and a broadly blurred copy of itself, so every hollow darkens and every ridge brightens
 * (v = 0.4 + 0.85·σ(0.65·(h − blur 1.5 mm) + 0.35·(h − blur 6 mm))), and that factor multiplies the colour.
 */
const strength = { value: 1 };
/** «تغميق وحرق الحواف والتفاصيل»: how strongly edges and hollows are burnt dark (0..1.5) */
const burn = { value: 0 };
const patched = new WeakSet<THREE.Material>();

function boxBlur(src: Float32Array, W: number, H: number, r: number) {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H), n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += src[y * W + Math.min(W - 1, Math.max(0, k))];
    for (let x = 0; x < W; x++) {
      tmp[y * W + x] = s / n;
      s += src[y * W + Math.min(W - 1, x + r + 1)] - src[y * W + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < W; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[Math.min(H - 1, Math.max(0, k)) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = s / n;
      s += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
    }
  }
  return out;
}

function patch(mat: THREE.Material) {
  if (patched.has(mat)) return;
  patched.add(mat);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uSmartStr = strength;
    sh.uniforms.uBurn = burn;
    sh.vertexShader = 'attribute float aSmart;\nattribute float aBurn;\nvarying float vSmart;\nvarying float vBurn;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSmart = aSmart; vBurn = aBurn;');
    sh.fragmentShader = 'varying float vSmart;\nvarying float vBurn;\nuniform float uSmartStr;\nuniform float uBurn;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb *= mix(1.0, vSmart, uSmartStr);
{ // burnt, dyed-dark edges and creases (like edge-burnished brown leather): deepen toward a scorched brown, not grey
  float b = clamp(vBurn * uBurn, 0.0, 1.0);
  vec3 scorched = diffuseColor.rgb * vec3(0.42, 0.28, 0.2);
  diffuseColor.rgb = mix(diffuseColor.rgb, scorched, b);
}`
      );
  };
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|smart';
  mat.needsUpdate = true;
}

/** bakes the factor onto every mesh under `root` (1 where off, or on faces not looking at the front) and turns it on */
export function applySmartShade(root: THREE.Object3D, unitsPerMm: number, smartOn: boolean, str = 1, burnStr = 0) {
  strength.value = smartOn ? str : 0;
  burn.value = burnStr;
  const on = smartOn || burnStr > 0;
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  // every mesh gets the attribute (a hidden part shown later must not turn black); only visible ones shape the relief
  root.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh && m.geometry?.attributes?.position) meshes.push(m); });
  const isShown = (o: THREE.Object3D) => { let q: THREE.Object3D | null = o; while (q) { if (!q.visible) return false; q = q.parent; } return true; };
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const box = new THREE.Box3();
  meshes.forEach((m) => { if (isShown(m)) box.union(new THREE.Box3().setFromObject(m)); });
  if (box.isEmpty()) return;
  const lb = box.clone().applyMatrix4(inv);
  const cell = 0.25 * unitsPerMm;
  const W = Math.min(1400, Math.ceil((lb.max.x - lb.min.x) / cell) + 2), H = Math.min(1400, Math.ceil((lb.max.y - lb.min.y) / cell) + 2);
  const sx = (W - 1) / Math.max(1e-6, lb.max.x - lb.min.x), sy = (H - 1) / Math.max(1e-6, lb.max.y - lb.min.y);
  const hgt = new Float32Array(W * H).fill(-Infinity);
  const v = new THREE.Vector3(), nrm = new THREE.Vector3();
  const local: { m: THREE.Mesh; mat: THREE.Matrix4; nmat: THREE.Matrix3 }[] = meshes.map((m) => {
    const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    return { m, mat, nmat: new THREE.Matrix3().getNormalMatrix(mat) };
  });
  if (on) {
    local.forEach(({ m, mat }) => {
      if (!isShown(m)) return;
      const p = m.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mat);
        const x = Math.round((v.x - lb.min.x) * sx), y = Math.round((v.y - lb.min.y) * sy);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const k = y * W + x;
        if (v.z / unitsPerMm > hgt[k]) hgt[k] = v.z / unitsPerMm;
      }
    });
    // fill empty cells from neighbours (vertices are sparser than the grid in flat places)
    let base = Infinity;
    for (let k = 0; k < hgt.length; k++) if (hgt[k] > -Infinity && hgt[k] < base) base = hgt[k];
    for (let pass = 0; pass < 6; pass++) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const k = y * W + x;
        if (hgt[k] > -Infinity) continue;
        let s = 0, c = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = hgt[yy * W + xx];
          if (q > -Infinity) { s += q; c++; }
        }
        if (c) hgt[k] = s / c;
      }
    }
    for (let k = 0; k < hgt.length; k++) if (hgt[k] === -Infinity) hgt[k] = base;
  }
  const r1 = Math.max(1, Math.round(1.5 / 0.25 / 1.7)), r2 = Math.max(1, Math.round(6 / 0.25 / 1.7));
  const s1 = on ? boxBlur(hgt, W, H, r1) : null, s2 = on ? boxBlur(hgt, W, H, r2) : null;
  local.forEach(({ m, mat, nmat }) => {
    const g = m.geometry, p = g.attributes.position as THREE.BufferAttribute, nn = g.attributes.normal as THREE.BufferAttribute | undefined;
    const a = new Float32Array(p.count).fill(1);
    const bA = new Float32Array(p.count);
    if (on && s1 && s2) {
      for (let i = 0; i < p.count; i++) {
        if (nn) {
          nrm.fromBufferAttribute(nn, i).applyMatrix3(nmat).normalize();
          // the cut edges (walls facing sideways) burn most
          bA[i] = Math.pow(1 - Math.min(1, Math.abs(nrm.z)), 1.5) * 0.9;
          if (nrm.z < 0.2) continue;
        }
        v.fromBufferAttribute(p, i).applyMatrix4(mat);
        const x = Math.round((v.x - lb.min.x) * sx), y = Math.round((v.y - lb.min.y) * sy);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const k = y * W + x;
        const c = 0.65 * (hgt[k] - s1[k]) + 0.35 * (hgt[k] - s2[k]);
        a[i] = 0.4 + 0.85 * (0.5 + 0.5 * Math.tanh(c / 0.4));
        // details: hollows and the feet of every relief burn too
        bA[i] = Math.max(bA[i], Math.min(1, Math.max(0, (1 - a[i]) * 1.8)));
      }
    }
    g.setAttribute('aSmart', new THREE.BufferAttribute(a, 1));
    g.setAttribute('aBurn', new THREE.BufferAttribute(bA, 1));
    (Array.isArray(m.material) ? m.material : [m.material]).forEach(patch);
  });
}
