import * as THREE from 'three';

/**
 * «الاستجابة للإضاءة»: two editable response curves (X → Y) driving how the leather answers the key light,
 * applied live through shared uniforms (no rebuild):
 *  • diffuse ramp — X = how squarely the light hits (N·L, 0..1) → Y = brightness (Lambert is the straight diagonal;
 *    «constant / slow / rapid» falloff, hard cel steps…)
 *  • specular profile — X = distance from the highlight's centre (edge 0 → centre 1) inside «العرض» → Y = intensity
 *    (rectangular plateau, bell, flat, sharp peak…), scaled by «القوة»
 */
export type CurvePt = [number, number];
export interface LightResponseConfig {
  on: boolean;
  diffuse: CurvePt[];
  specular: CurvePt[];
  diffuseMix: number;   // 0..1 how much the diffuse ramp replaces plain Lambert
  specStrength: number; // 0..3
  specWidth: number;    // 0.02..1 share of the hemisphere the highlight spans
}

export const DEFAULT_LIGHT_RESPONSE: LightResponseConfig = {
  on: false,
  diffuse: [[0, 0], [0.5, 0.5], [1, 1]],
  specular: [[0, 0], [0.5, 0.15], [1, 0.6]],
  diffuseMix: 1,
  specStrength: 0.8,
  specWidth: 0.25,
};

export const LIGHT_RESPONSE_PRESETS: { id: string; nameAr: string; cfg: Omit<LightResponseConfig, 'on'> }[] = [
  { id: 'lambert', nameAr: 'لامبرت أساسي', cfg: { diffuse: [[0, 0], [1, 1]], specular: [[0, 0], [1, 0]], diffuseMix: 1, specStrength: 0, specWidth: 0.25 } },
  { id: 'constant', nameAr: 'خفوت ثابت', cfg: { diffuse: [[0, 0.82], [1, 1]], specular: [[0, 0], [1, 0.2]], diffuseMix: 1, specStrength: 0.4, specWidth: 0.3 } },
  { id: 'slow', nameAr: 'خفوت بطيء', cfg: { diffuse: [[0, 0.2], [0.5, 0.65], [1, 1]], specular: [[0, 0], [0.6, 0.25], [1, 0.6]], diffuseMix: 1, specStrength: 0.6, specWidth: 0.3 } },
  { id: 'rapid', nameAr: 'خفوت سريع', cfg: { diffuse: [[0, 0], [0.5, 0.15], [0.8, 0.5], [1, 1]], specular: [[0, 0], [0.7, 0.2], [1, 0.8]], diffuseMix: 1, specStrength: 0.7, specWidth: 0.22 } },
  { id: 'rect', nameAr: 'مستطيل · لمعان عريض مسطح', cfg: { diffuse: [[0, 0], [1, 1]], specular: [[0, 0], [0.12, 0], [0.16, 0.9], [1, 0.9]], diffuseMix: 1, specStrength: 0.9, specWidth: 0.35 } },
  { id: 'bell', nameAr: 'جرسي واسع', cfg: { diffuse: [[0, 0], [1, 1]], specular: [[0, 0], [0.3, 0.12], [0.65, 0.6], [1, 0.9]], diffuseMix: 1, specStrength: 0.9, specWidth: 0.45 } },
  { id: 'flat', nameAr: 'استجابة ثابتة', cfg: { diffuse: [[0, 0.5], [1, 0.75]], specular: [[0, 0.25], [1, 0.25]], diffuseMix: 1, specStrength: 0.5, specWidth: 0.6 } },
  { id: 'sharp', nameAr: 'قمة حادة مركّزة', cfg: { diffuse: [[0, 0], [1, 1]], specular: [[0, 0], [0.82, 0], [0.94, 0.3], [1, 1.4]], diffuseMix: 1, specStrength: 1.4, specWidth: 0.12 } },
  { id: 'cel', nameAr: 'ظل حاد (سيل)', cfg: { diffuse: [[0, 0.25], [0.45, 0.25], [0.5, 1], [1, 1]], specular: [[0, 0], [0.86, 0], [0.9, 1], [1, 1]], diffuseMix: 1, specStrength: 0.9, specWidth: 0.18 } },
  { id: 'soft-spread', nameAr: 'انتشار ناعم', cfg: { diffuse: [[0, 0.18], [0.5, 0.62], [1, 1]], specular: [[0, 0], [0.4, 0.2], [1, 0.55]], diffuseMix: 1, specStrength: 0.7, specWidth: 0.7 } },
  { id: 'tight-soft', nameAr: 'لمعة ضيقة + ناعمة', cfg: { diffuse: [[0, 0], [1, 1]], specular: [[0, 0], [0.5, 0.18], [0.9, 0.3], [0.95, 1.2], [1, 1.3]], diffuseMix: 1, specStrength: 1, specWidth: 0.4 } },
  { id: 'polished', nameAr: 'جلد مصقول', cfg: { diffuse: [[0, 0.05], [1, 1]], specular: [[0, 0], [0.55, 0.12], [0.85, 0.55], [1, 0.95]], diffuseMix: 0.6, specStrength: 1.1, specWidth: 0.2 } },
];

/** piecewise-linear (points sorted by X) sampled to `n` values */
export function sampleCurve(pts: CurvePt[], n = 256): Float32Array {
  const p = [...pts].sort((a, b) => a[0] - b[0]);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    let y = p[0][1];
    if (x >= p[p.length - 1][0]) y = p[p.length - 1][1];
    else for (let j = 0; j < p.length - 1; j++) {
      const [x0, y0] = p[j], [x1, y1] = p[j + 1];
      if (x >= x0 && x <= x1) { const t = x1 > x0 ? (x - x0) / (x1 - x0) : 0; y = y0 + (y1 - y0) * t; break; }
    }
    out[i] = y;
  }
  return out;
}

const W = 256;
const rampData = new Float32Array(W * 2 * 4);
const ramp = new THREE.DataTexture(rampData, W, 2, THREE.RGBAFormat, THREE.FloatType);
ramp.magFilter = THREE.LinearFilter;
ramp.minFilter = THREE.LinearFilter;
ramp.needsUpdate = true;
// «قنوات استقبال الضوء والظل»: a line map traced from the material (high contrast → contour lines, no fill)
const blankLines = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blankLines.needsUpdate = true;
const U = {
  uLRLines: { value: blankLines as THREE.Texture },
  uLRLinesOn: { value: 0 },
  uLRLinesStr: { value: 0.8 },
  uLRRamp: { value: ramp },
  uLROn: { value: 0 },
  uLRDiffMix: { value: 1 },
  uLRSpec: { value: 0.8 },
  uLRWidth: { value: 0.25 },
};

/** install (or clear) the traced channel-line map; strength 0..2 */
export function setLightChannels(tex: THREE.Texture | null, strength = 0.8) {
  const prev = U.uLRLines.value;
  U.uLRLines.value = tex ?? blankLines;
  U.uLRLinesOn.value = tex ? 1 : 0;
  U.uLRLinesStr.value = strength;
  if (prev !== blankLines && prev !== tex) prev.dispose();
}

/**
 * Traces the channel lines from an image: grey → strong contrast → a few flat tone bands (the «vector» step) →
 * only the borders between bands are kept, as thin lines with no fill. Returns a canvas (white lines on black).
 */
export function traceLightChannels(
  img: CanvasImageSource & { width: number; height: number },
  opts: { contrast: number; levels: number; lineWidth: number }
): HTMLCanvasElement {
  const S = 1024, k = Math.min(1, S / Math.max(img.width, img.height));
  const W = Math.max(8, Math.round(img.width * k)), H = Math.max(8, Math.round(img.height * k));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  cx.filter = 'blur(1.2px)';
  cx.drawImage(img, 0, 0, W, H);
  cx.filter = 'none';
  const id = cx.getImageData(0, 0, W, H), d = id.data;
  const g = new Float32Array(W * H);
  let mn = 1, mx = 0;
  for (let i = 0; i < W * H; i++) {
    const v = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
    g[i] = v; if (v < mn) mn = v; if (v > mx) mx = v;
  }
  const L = Math.max(2, Math.round(opts.levels));
  const band = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    let v = (g[i] - mn) / Math.max(1e-4, mx - mn);
    v = 0.5 + (v - 0.5) * opts.contrast;                 // high contrast
    v = Math.min(1, Math.max(0, v));
    band[i] = Math.min(L - 1, Math.floor(v * L));       // flat tone regions
  }
  const out = cx.createImageData(W, H), o = out.data;
  const r = Math.max(0, Math.round(opts.lineWidth) - 1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const b = band[y * W + x];
    const edge = (x + 1 < W && band[y * W + x + 1] !== b) || (y + 1 < H && band[(y + 1) * W + x] !== b);
    if (!edge) continue;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = (x + dx + W) % W, yy = (y + dy + H) % H, q = (yy * W + xx) * 4;
      o[q] = o[q + 1] = o[q + 2] = 255;
    }
  }
  for (let i = 0; i < W * H; i++) o[i * 4 + 3] = 255;
  cx.putImageData(out, 0, 0);
  return cv;
}

export function setLightResponse(cfg: LightResponseConfig | undefined) {
  const c = cfg ?? DEFAULT_LIGHT_RESPONSE;
  const d = sampleCurve(c.diffuse, W), s = sampleCurve(c.specular, W);
  for (let i = 0; i < W; i++) {
    rampData[i * 4] = d[i];
    rampData[(W + i) * 4] = s[i];
  }
  ramp.needsUpdate = true;
  U.uLROn.value = c.on ? 1 : 0;
  U.uLRDiffMix.value = c.diffuseMix;
  U.uLRSpec.value = c.specStrength;
  U.uLRWidth.value = Math.max(0.02, c.specWidth);
}

const patched = new WeakSet<THREE.Material>();
export function patchLightResponse(mat: THREE.Material) {
  if (patched.has(mat)) return;
  patched.add(mat);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = 'uniform sampler2D uLRRamp;\nuniform float uLROn, uLRDiffMix, uLRSpec, uLRWidth;\nuniform sampler2D uLRLines;\nuniform float uLRLinesOn, uLRLinesStr;\n' +
      sh.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
if (uLROn > 0.5) {
  vec3 lrL = directionalLights[ 0 ].direction;
  vec3 lrV = normalize( vViewPosition );
  float lrNdL = clamp( dot( normal, lrL ), 0.0, 1.0 );
  // diffuse: replace the Lambert answer by the drawn ramp (ratio keeps colour and shadows intact)
  float lrRamp = texture2D( uLRRamp, vec2( lrNdL, 0.25 ) ).r;
  float lrRatio = lrRamp / max( lrNdL, 0.03 );
  reflectedLight.directDiffuse *= mix( 1.0, clamp( lrRatio, 0.0, 6.0 ), uLRDiffMix );
  // specular profile around the highlight centre
  vec3 lrH = normalize( lrL + lrV );
  float lrA = acos( clamp( dot( normal, lrH ), -1.0, 1.0 ) ) / ( uLRWidth * 1.5708 );
  float lrS = lrA < 1.0 ? texture2D( uLRRamp, vec2( 1.0 - lrA, 0.75 ) ).r : 0.0;
  reflectedLight.directSpecular += directionalLights[ 0 ].color * lrS * uLRSpec * lrNdL;
}
#endif
#if NUM_DIR_LIGHTS > 0 && defined( USE_MAP )
if (uLRLinesOn > 0.5) {
  // channel lines gather the light where the surface faces the key light and the shadow where it turns away
  float lcLine = texture2D( uLRLines, vMapUv ).r;
  float lcNdL = dot( normal, directionalLights[ 0 ].direction );
  float lcGain = 1.0 + uLRLinesStr * lcLine * clamp( lcNdL * 1.6 - 0.35, -1.0, 1.0 );
  reflectedLight.directDiffuse *= max( lcGain, 0.0 );
  reflectedLight.directSpecular *= max( 1.0 + uLRLinesStr * lcLine * 0.8 * step( 0.35, lcNdL ), 0.0 );
}
#endif`
      );
  };
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|lr';
  mat.needsUpdate = true;
}
