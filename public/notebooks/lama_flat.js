// الورق والسبورة خارج Three.js: أول ما تثبت الكاميرا، المجسم يفتح مكان الورقة فتحة شفافة، وتبان تحتها ورقة HTML حقيقية بدقتها.
// المجسم يعطي الورقة الظل والضوء فقط (شفافية سوداء)، والمشبك والأشرطة والدبابيس تبقى قدامها لأن الفتحة بشكل الورقة نفسها.
// وقت التقليب أو حركة الكاميرا ترجع الورقة للمجسم عشان تنحني معه.
import * as THREE from 'three';

export function holed(m) { // مادة تقدر تصير فتحة: الإضاءة تنحسب على ورقة بيضاء، والناتج ضرب على اللي تحت
  const u = m.userData.lamaFlat = { value: 0 }, was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { was(s, r); s.uniforms.lamaFlat = u; s.fragmentShader = 'uniform float lamaFlat;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nvec3 lamaAlb=diffuseColor.rgb; if(lamaFlat>.5)diffuseColor.rgb=vec3(.85);').replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif(lamaFlat>.5){ vec3 M=gl_FragColor.rgb/.9306; M=pow(max(M,vec3(0.)),vec3(.65)); float k=clamp(min(M.r,min(M.g,M.b)),0.,1.); gl_FragColor=vec4((M-k)*pow(max(lamaAlb,vec3(0.)),vec3(1./2.2)),1.-k); }'); };
  m.customProgramCacheKey = () => key + 'flat'; return m;
}

const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
// أدق منظور يطابق النقاط: P=[u,v,x,y]
function warp(P) {
  const A = Array.from({ length: 8 }, () => new Float64Array(9)); const row = (r, b) => { for (let i = 0; i < 8; i++) { for (let j = 0; j < 8; j++) A[i][j] += r[i] * r[j]; A[i][8] += r[i] * b; } };
  for (const [u, v, x, y] of P) { row([u, v, 1, 0, 0, 0, -u * x, -v * x], x); row([0, 0, 0, u, v, 1, -u * y, -v * y], y); }
  for (let i = 0; i < 8; i++) { let p = i; for (let j = i + 1; j < 8; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; if (Math.abs(A[i][i]) < 1e-14) return null; for (let j = 0; j < 8; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k < 9; k++) A[j][k] -= f * A[i][k]; } }
  return A.map((r, i) => r[8] / r[i]);
}
const at = (h, u, v) => { const w = h[6] * u + h[7] * v + 1; return [(h[0] * u + h[1] * v + h[2]) / w, (h[3] * u + h[4] * v + h[5]) / w]; };

export function makeFlat({ C, VP, books, maker, board, view }) {
  const box = document.createElement('div'); box.id = 'flat'; box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;visibility:hidden'; view.before(box);
  let on = [], V = new THREE.Vector3(); const cache = new Map();
  const scr = (o, p, k) => { V.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld).project(C); return V.z > 1 || V.z < -1 ? null : [VP.x + (V.x + 1) / 2 * VP.w, VP.y + (1 - V.y) / 2 * VP.h]; };
  const seen = P => P.some(([, , x, y]) => x > 0 && y > 0 && x < innerWidth && y < innerHeight), len = (a, b) => Math.hypot(a[2] - b[2], a[3] - b[3]);
  // عنصر HTML بمقاس بكسلاته، ينلف على مكان الورقة. x0..x1 جزء من عرض الصورة، و pad بكسلات زيادة حول الحافة
  function lay(src, W, H, x0, x1, h, pad) { const D = devicePixelRatio || 1, w = Math.max(1, Math.round((x1 - x0) * W)), c = cv(w + 2 * pad, H + 2 * pad), g = c.getContext('2d'), ox = pad - x0 * W; g.imageSmoothingQuality = 'high'; for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(src, ox + i * pad, j * pad + pad, W, H); g.drawImage(src, ox, pad, W, H);
    const a = D / W, b = D / H, tx = x0 - pad / W, ty = -pad / H, [p, q, r, s, t, o, m, n] = h, k = m * tx + n * ty + 1, M = [p * a, s * a, 0, m * a, q * b, t * b, 0, n * b, 0, 0, 1, 0, p * tx + q * ty + r, s * tx + t * ty + o, 0, k].map(v => v / k);
    c.style.cssText = `position:absolute;left:0;top:0;width:${c.width / D}px;height:${c.height / D}px;transform-origin:0 0;transform:matrix3d(${M.map(v => v.toFixed(12)).join()})`; box.append(c); }
  const fit = (P, mw, mh) => { const D = devicePixelRatio || 1, q = (a, b) => P.reduce((m, p) => Math.abs(p[0] - a) + Math.abs(p[1] - b) < Math.abs(m[0] - a) + Math.abs(m[1] - b) ? p : m), a = q(0, 0), b = q(1, 0), c = q(0, 1), d = q(1, 1); return [Math.min(mw, Math.ceil(Math.max(len(a, b), len(c, d)) * D)), Math.min(mh, Math.ceil(Math.max(len(a, c), len(b, d)) * D))]; };
  // تصغير على مراحل عشان الحروف تبقى حادة
  const small = (src, W, H) => { let s = src; while (s.width > W * 2 && s.height > H * 2) { const c = cv(s.width / 2, s.height / 2), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); s = c; } return s; };
  const open = m => { m.userData.lamaFlat.value = 1; on.push([m, m.alphaToCoverage]); m.alphaToCoverage = false; };

  function page(b, h) { const bl = b.blocks[h], g = bl.g ?? bl.mesh.geometry, p = g.attributes.position, uv = g.attributes.uv, { nx, ny } = b.M.pages, o = (h ? 0 : 1) * nx * ny, U = [], T = [], B = []; bl.mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < nx; i++) { const u = uv.getX(o + i * ny), x = h ? 1 - u : u, a = scr(bl.mesh, p, o + i * ny + ny - 1), z = scr(bl.mesh, p, o + i * ny); if (!a || !z) return; const top = uv.getY(o + i * ny + ny - 1) > .5; U.push(x); T.push([x, 0, ...(top ? a : z)]); B.push([x, 1, ...(top ? z : a)]); }
    const all = [...T, ...B]; if (!seen(all)) return; let [W, H] = fit(all, 3088, 4096); if (H < 90 || W < 60) return; W = Math.round(H * 1544 / 2048);
    const n = 2 * b.page + (h ? 0 : 1), k = maker.keyOf(b) + ':' + n + ':' + H + ':' + maker.rev; let c = cache.get(k); if (!c) { c = cv(W, H); maker.paint(b, n, c); if (cache.size > 3) cache.delete(cache.keys().next().value); cache.set(k, c); }
    const cut = []; for (let i = 0; i < nx - 1;) { let j = i + 1, best = null; for (let q = i + 1; q < nx; q++) { if (Math.abs(U[q] - U[i]) < 1e-5) { j = q; continue; } const m = warp([T[i], B[i], T[q], B[q]]); if (!m) break; let bad = false; for (let r = i + 1; r < q && !bad; r++) for (const s of [T[r], B[r]]) { const e = at(m, s[0], s[1]); if (Math.hypot(e[0] - s[2], e[1] - s[3]) > .4) { bad = true; break; } } if (bad) break; best = m; j = q; } if (best) cut.push([Math.min(U[i], U[j]), Math.max(U[i], U[j]), best]); i = j; }
    if (!cut.length) return; for (const q of cut) lay(c, W, H, ...q, 2); open(b.pm[h]); }
  function note(i) { if (!i.mat?.userData.lamaFlat || !i.g.visible || i.cv.width < 2) return; const g = i.mesh.geometry, p = g.attributes.position, uv = g.attributes.uv, P = []; i.mesh.updateWorldMatrix(true, false); for (let k = 0; k < p.count; k += k % 19 === 18 ? 1 : 3) { const s = scr(i.mesh, p, k); if (!s) return; P.push([uv.getX(k), 1 - uv.getY(k), ...s]); } if (!seen(P)) return; const [W, H] = fit(P, i.cv.width, i.cv.height); if (H < 24 || W < 24) return; const h = warp(P); if (!h) return; lay(small(i.cv, W, H), W, H, 0, 1, h, 1); open(i.mat); }

  return {
    get live() { return on.length; }, box,
    on() { this.off(); box.replaceChildren(); for (const b of books) if (b.group.visible && b.pm && b.t === 1 && !b.flips.length && !b.dead) { page(b, 0); page(b, 1); } if (board.items[0]?.g.parent?.visible) for (const i of board.items) if (i.mesh && i.t !== 'text' && !i.mx) note(i); box.style.visibility = on.length ? 'visible' : 'hidden'; return on.length; },
    off() { if (!on.length) return false; for (const [m, a] of on) { m.userData.lamaFlat.value = 0; m.alphaToCoverage = a; } on = []; box.style.visibility = 'hidden'; return true; }
  };
}
