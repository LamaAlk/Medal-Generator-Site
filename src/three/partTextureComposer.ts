import type {
  BookLayerTransform,
  BookOverlayBlendMode,
  BookPartId,
  BookPartMaterialTransform,
} from '../data/bookPresets';

export const DEFAULT_PART_TRANSFORM: BookPartMaterialTransform = {
  offsetX: 0,
  offsetY: 0,
  scale: 1,
  flipX: false,
  flipY: false,
  rotationDeg: 0,
};

export const DEFAULT_OVERLAY_LAYER_URL = '/assets/aistudio/________ea5ad0ee.png';

const imageCache = new Map<string, HTMLImageElement>();
const loadingSet = new Set<string>();
const pendingCallbacks = new Map<string, Set<() => void>>();

/**
 * Cached HTMLImageElement loader with deduped callback fan-out.
 * Reused across both Three.js CanvasTexture synthesis and the 2D unfolded book editor.
 */
export function loadHtmlImageCached(
  url: string | null | undefined,
  onLoaded?: () => void
): HTMLImageElement | null {
  if (!url) return null;
  const cached = imageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }
  if (onLoaded) {
    let set = pendingCallbacks.get(url);
    if (!set) {
      set = new Set();
      pendingCallbacks.set(url, set);
    }
    set.add(onLoaded);
  }
  if (loadingSet.has(url)) return null;
  loadingSet.add(url);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    imageCache.set(url, img);
    loadingSet.delete(url);
    const cbs = pendingCallbacks.get(url);
    pendingCallbacks.delete(url);
    cbs?.forEach((cb) => cb());
  };
  img.onerror = () => {
    loadingSet.delete(url);
    pendingCallbacks.delete(url);
  };
  img.src = url;
  return null;
}

/** Normalized horizontal UV slice [uStart, uEnd] across an unfolded flat book image */
export function getPartUnfoldedSlice(
  partId: BookPartId,
  hasExtraFlap: boolean
): { uStart: number; uEnd: number } {
  if (hasExtraFlap) {
    // Back | Spine | Front | Flap
    switch (partId) {
      case 'back':
        return { uStart: 0.0, uEnd: 0.34 };
      case 'spine':
        return { uStart: 0.34, uEnd: 0.44 };
      case 'front':
        return { uStart: 0.44, uEnd: 0.78 };
      case 'flap':
        return { uStart: 0.78, uEnd: 1.0 };
    }
  }
  // Back | Spine | Front
  switch (partId) {
    case 'back':
      return { uStart: 0.0, uEnd: 0.43 };
    case 'spine':
      return { uStart: 0.43, uEnd: 0.57 };
    case 'front':
    case 'flap':
      return { uStart: 0.57, uEnd: 1.0 };
  }
}

export interface ComposePartTextureParams {
  canvas: HTMLCanvasElement;
  partId: BookPartId;
  hasExtraFlap: boolean;
  albedoImg: HTMLImageElement | HTMLCanvasElement | null;
  /** «التفاف الخامة على كامل الهيكل»: one image spread over the unfolded cover (back | spine | front | flap) instead of repeating per part */
  wrapWhole?: boolean;
  /** zoom of the whole-body image (100 = image spans the unfolded cover exactly; larger = enlarged, centred) */
  wrapZoomPct?: number;
  baseColorHex: string;
  colorTransform?: BookLayerTransform;
  partTransform?: BookPartMaterialTransform;
  overlayEnabled: boolean;
  overlayImg: HTMLImageElement | null;
  overlayBlendMode: BookOverlayBlendMode;
  overlayOpacityPct: number;
  partOverlayTransform?: BookPartMaterialTransform;
}

function drawTransformedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  dstW: number,
  dstH: number,
  srcX: number,
  srcY: number,
  srcW: number,
  srcH: number,
  transform: BookPartMaterialTransform,
  globalLayerScale = 1,
  globalFlipX = false,
  globalFlipY = false,
  globalRotDeg = 0,
  globalMirror = false
) {
  ctx.save();
  const cx = dstW * 0.5 + transform.offsetX * dstW;
  const cy = dstH * 0.5 + transform.offsetY * dstH;
  ctx.translate(cx, cy);
  const rot = (transform.rotationDeg || 0) + globalRotDeg;
  if (rot) {
    ctx.rotate((rot * Math.PI) / 180);
  }
  const s = Math.max(0.2, transform.scale * globalLayerScale);
  const fx = transform.flipX !== globalFlipX ? -1 : 1;
  const fy = transform.flipY !== globalFlipY ? -1 : 1;
  ctx.scale(s * fx, s * fy);

  // Tile 3x3 when zoomed out or panned so no blank background edge ever exposes
  const tiles = Math.min(6, Math.ceil((rot ? 1.42 : 1) / s / 2 + 0.5)) + (Math.abs(transform.offsetX) > 0.02 || Math.abs(transform.offsetY) > 0.02 ? 1 : 0);
  for (let ty = -tiles; ty <= tiles; ty++) {
    for (let tx = -tiles; tx <= tiles; tx++) {
      // «مرآة»: every other repeat is mirrored so neighbours meet edge-to-edge
      const mx = globalMirror && (tx & 1) ? -1 : 1, my = globalMirror && (ty & 1) ? -1 : 1;
      if (mx < 0 || my < 0) {
        ctx.save();
        ctx.translate(tx * dstW, ty * dstH);
        ctx.scale(mx, my);
        ctx.drawImage(img, srcX, srcY, srcW, srcH, -dstW * 0.5, -dstH * 0.5, dstW, dstH);
        ctx.restore();
        continue;
      }
      ctx.drawImage(
        img,
        srcX,
        srcY,
        srcW,
        srcH,
        -dstW * 0.5 + tx * dstW,
        -dstH * 0.5 + ty * dstH,
        dstW,
        dstH
      );
    }
  }
  ctx.restore();
}

/**
 * Composites a single book part's albedo texture + tint + per-part pan/scale/flip/rotate
 * + optional deep (multiply) or light (screen) shading overlay layer onto `canvas`.
 */
export function composePartLeatherCanvas(params: ComposePartTextureParams): void {
  const {
    canvas,
    partId,
    hasExtraFlap,
    albedoImg,
    baseColorHex,
    colorTransform,
    partTransform,
    overlayEnabled,
    overlayImg,
    overlayBlendMode,
    overlayOpacityPct,
    partOverlayTransform,
    wrapWhole,
    wrapZoomPct,
  } = params;
  const aW = albedoImg ? ((albedoImg as HTMLImageElement).naturalWidth || albedoImg.width) : 0;
  const aH = albedoImg ? ((albedoImg as HTMLImageElement).naturalHeight || albedoImg.height) : 0;
  const aSlice = getPartUnfoldedSlice(partId, hasExtraFlap);
  const zw = Math.max(1, (wrapZoomPct ?? 100) / 100);
  const aSrcX = wrapWhole ? Math.floor((0.5 - 0.5 / zw + aSlice.uStart / zw) * aW) : 0;
  const aSrcW = wrapWhole ? Math.max(1, Math.floor(((aSlice.uEnd - aSlice.uStart) / zw) * aW)) : aW;
  const aSrcY = wrapWhole ? Math.floor((0.5 - 0.5 / zw) * aH) : 0;
  const aSrcH = wrapWhole ? Math.max(1, Math.floor(aH / zw)) : aH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const pTr = partTransform ?? DEFAULT_PART_TRANSFORM;
  const oTr = partOverlayTransform ?? DEFAULT_PART_TRANSFORM;
  const gScale = Math.max(0.2, 100 / Math.max(20, colorTransform?.scalePct ?? 100));

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, w, h);

  // 1. Base color fill (or pure white when multiplying natural leather photo)
  ctx.fillStyle = baseColorHex || '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  // 2. Base leather texture image tinted cleanly by baseColorHex
  if (albedoImg && aW > 0) {
    if (baseColorHex && baseColorHex.toUpperCase() !== '#FFFFFF') {
      // Draw texture onto screen, then multiply tint on top
      drawTransformedImage(
        ctx,
        albedoImg,
        w,
        h,
        aSrcX,
        aSrcY,
        aSrcW,
        aSrcH,
        pTr,
        wrapWhole ? 1 : gScale,
        Boolean(colorTransform?.flipX),
        Boolean(colorTransform?.flipY),
        (colorTransform as { rotationDeg?: number } | undefined)?.rotationDeg ?? 0,
        !wrapWhole && Boolean(colorTransform?.mirrorMode)
      );
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = baseColorHex;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      drawTransformedImage(
        ctx,
        albedoImg,
        w,
        h,
        aSrcX,
        aSrcY,
        aSrcW,
        aSrcH,
        pTr,
        wrapWhole ? 1 : gScale,
        Boolean(colorTransform?.flipX),
        Boolean(colorTransform?.flipY),
        (colorTransform as { rotationDeg?: number } | undefined)?.rotationDeg ?? 0,
        !wrapWhole && Boolean(colorTransform?.mirrorMode)
      );
    }
  }

  // 3. Optional shading / light overlay layer (عميق = multiply, ضوئي = screen)
  if (overlayEnabled && overlayImg && overlayImg.naturalWidth > 0 && overlayOpacityPct > 0) {
    const slice = getPartUnfoldedSlice(partId, hasExtraFlap);
    const srcX = Math.floor(slice.uStart * overlayImg.naturalWidth);
    const srcW = Math.max(1, Math.floor((slice.uEnd - slice.uStart) * overlayImg.naturalWidth));
    const srcH = overlayImg.naturalHeight;

    ctx.globalAlpha = Math.max(0, Math.min(1, overlayOpacityPct / 100));
    ctx.globalCompositeOperation = overlayBlendMode === 'light' ? 'screen' : 'multiply';

    drawTransformedImage(ctx, overlayImg, w, h, srcX, 0, srcW, srcH, oTr, 1, false, false);
  }

  ctx.restore();
}

export function hasCustomPartTransforms(
  transforms?: Partial<Record<BookPartId, BookPartMaterialTransform>>
): boolean {
  if (!transforms) return false;
  return (Object.values(transforms) as Array<BookPartMaterialTransform | undefined>).some(
    (t) =>
      t &&
      (Math.abs(t.offsetX) > 0.001 ||
        Math.abs(t.offsetY) > 0.001 ||
        Math.abs(t.scale - 1) > 0.001 ||
        t.flipX ||
        t.flipY ||
        t.rotationDeg !== 0)
  );
}
