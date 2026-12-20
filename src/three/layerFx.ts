import * as THREE from 'three';

/**
 * Per-layer image effects driven by the layer panel's two % fields:
 *  - transparency (overlapPct, «نسبة الشفافية»): fades the image toward `mixTo` (white for colour maps, so the base colour shows through)
 *  - edge creep (edgeFadePct, «مدى زحف الشفافية في الأطراف»): the image's borders turn transparent over this share of each half and the
 *    hole is filled by the half-shifted copy of itself, so neighbouring repeats blend into one another with no visible seam.
 * Returns `src` untouched when both are 0 or the image hasn't loaded yet (the caller rebuilds once it has).
 */
const cache = new Map<string, THREE.CanvasTexture>();

export type LayerFxCfg = { overlapPct?: number; edgeFadePct?: number; blendPct?: number; rotationDeg?: number };

/** «مقدار التداخل» (blendPct) sets the band; «نعومة الحواف» (edgeFadePct) its softness.
 *  Older settings had only edgeFadePct, which then meant the band itself (fully soft). */
export function blendOf(cfg: LayerFxCfg | undefined): { band: number; soft: number } {
  const b = cfg?.blendPct, e = cfg?.edgeFadePct ?? 0;
  if (b === undefined || b === null) return { band: Math.min(1, Math.max(0, e / 100)), soft: 1 };
  return { band: Math.min(1, Math.max(0, b / 100)), soft: Math.min(1, Math.max(0, e / 100)) };
}

/** «الاستدارة»: rotate a repeating texture about its centre */
export function applyLayerRotation(tex: THREE.Texture | null, cfg: LayerFxCfg | undefined) {
  if (!tex) return;
  tex.center.set(0.5, 0.5);
  tex.rotation = ((cfg?.rotationDeg ?? 0) * Math.PI) / 180;
}

export function layerFxTexture(
  src: THREE.Texture | null,
  cfg: LayerFxCfg | undefined,
  mixTo: [number, number, number] = [255, 255, 255]
): THREE.Texture | null {
  if (!src) return src;
  const transp = THREE.MathUtils.clamp((cfg?.overlapPct ?? 0) / 100, 0, 1);
  const { band: edge, soft } = blendOf(cfg);
  const img = src.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if ((!transp && !edge) || !img || !img.width || !img.height) return src;
  const key = `${src.uuid}|${transp}|${edge}|${soft}|${mixTo.join(',')}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const k = Math.min(1, 2048 / Math.max(img.width, img.height));
  const W = Math.max(2, Math.round(img.width * k)), H = Math.max(2, Math.round(img.height * k));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(img, 0, 0, W, H);
  const id = cx.getImageData(0, 0, W, H), d = id.data;

  if (edge > 0) {
    const s = new Uint8ClampedArray(d);
    // band = how far the overlap reaches in from each border; softness = how gradual the hand-over is inside that band
    // (0 → a short ramp at the band's inner edge, 1 → a full smooth ramp across the whole band)
    const bx = Math.max(1, edge * 0.5 * W), by = Math.max(1, edge * 0.5 * H), ramp = Math.max(0.04, soft);
    const sm = (t: number) => { t = (t - (1 - ramp)) / ramp; t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
    const mx = new Float32Array(W), hx = W >> 1, hy = H >> 1;
    for (let x = 0; x < W; x++) mx[x] = sm(Math.min(x + 0.5, W - x - 0.5) / bx);
    for (let y = 0; y < H; y++) {
      const my = sm(Math.min(y + 0.5, H - y - 0.5) / by), ry = (y + hy) % H;
      for (let x = 0; x < W; x++) {
        const m = mx[x] * my;
        if (m >= 1) continue;
        const q = (y * W + x) * 4, r = (ry * W + ((x + hx) % W)) * 4;
        for (let c = 0; c < 4; c++) d[q + c] = s[q + c] * m + s[r + c] * (1 - m);
      }
    }
  }
  if (transp > 0) {
    for (let q = 0; q < d.length; q += 4) {
      d[q] += (mixTo[0] - d[q]) * transp;
      d[q + 1] += (mixTo[1] - d[q + 1]) * transp;
      d[q + 2] += (mixTo[2] - d[q + 2]) * transp;
    }
  }
  cx.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = src.colorSpace;
  t.anisotropy = src.anisotropy;
  t.wrapS = src.wrapS; t.wrapT = src.wrapT;
  if (cache.size > 24) { const first = cache.keys().next().value; if (first) { cache.get(first)?.dispose(); cache.delete(first); } }
  cache.set(key, t);
  return t;
}

const srcCache = new Map<string, HTMLCanvasElement>();
/** Same effects applied to a plain <img> (used by the per-part leather composer); returns the image itself when nothing to do. */
export function layerFxImage(
  img: HTMLImageElement | null,
  cfg: LayerFxCfg | undefined
): HTMLImageElement | HTMLCanvasElement | null {
  if (!img || !img.naturalWidth) return img;
  const transp = (cfg?.overlapPct ?? 0), { band, soft } = blendOf(cfg);
  if (!transp && !band) return img;
  const key = `${img.src}|${transp}|${band}|${soft}`;
  const hit = srcCache.get(key);
  if (hit) return hit;
  const t = new THREE.Texture(img);
  const out = layerFxTexture(t, cfg) as THREE.CanvasTexture;
  const cv = (out && (out as THREE.CanvasTexture).image) as HTMLCanvasElement;
  if (!cv || !(cv instanceof HTMLCanvasElement)) return img;
  if (srcCache.size > 12) { const f = srcCache.keys().next().value; if (f) srcCache.delete(f); }
  srcCache.set(key, cv);
  return cv;
}
