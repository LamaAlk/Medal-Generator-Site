import * as THREE from 'three';

export type AlphaBrushMode = 'orbit' | 'paint' | 'erase';

export interface AlphaBrushSettings {
  mode: AlphaBrushMode;
  /** Brush radius as percentage of canvas side (3..45) */
  sizePercent: number;
  /** Edge feather softness 0 (crisp hard edge) .. 100 (silky soft feather) */
  softnessPercent: number;
  /** Stroke opacity 5..100 */
  opacityPercent: number;
}

export const DEFAULT_ALPHA_BRUSH: AlphaBrushSettings = {
  mode: 'orbit',
  sizePercent: 18,
  softnessPercent: 65,
  opacityPercent: 85,
};

/**
 * Self-contained real-time offscreen relief composer & local paint/erase alpha mask controller.
 * Combines:
 *  - Uploaded alpha/height/normal source image (sampled cleanly to grayscale height pixels)
 *  - Independent Upper Relief (raised > 0.5) & Lower Relief (recessed < 0.5) multipliers
 *  - Invert toggle
 *  - Paintable / erasable 512x512 local mask canvas with brush size, edge softness & opacity
 *  - Zero-lag live THREE.CanvasTexture bound directly as linear bumpMap on the leather cover
 */
export class AlphaReliefComposer {
  readonly size: number;
  readonly maskCanvas: HTMLCanvasElement;
  readonly maskCtx: CanvasRenderingContext2D;
  readonly outputCanvas: HTMLCanvasElement;
  readonly outputCtx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;

  readonly clearcoatCanvas: HTMLCanvasElement;
  readonly clearcoatCtx: CanvasRenderingContext2D;
  readonly clearcoatTexture: THREE.CanvasTexture;

  readonly roughnessCanvas: HTMLCanvasElement;
  readonly roughnessCtx: CanvasRenderingContext2D;
  readonly roughnessTexture: THREE.CanvasTexture;

  readonly aoCanvas: HTMLCanvasElement;
  readonly aoCtx: CanvasRenderingContext2D;
  readonly aoTexture: THREE.CanvasTexture;

  private sourceGray: Float32Array;
  private extraGrayCache = new Map<string, Float32Array>();
  private extraLoadingUrls = new Set<string>();
  private composedHeight: Float32Array;
  private sourceLoadedUrl: string | null = null;
  private loadingUrl: string | null = null;
  private outputImageData: ImageData;
  private clearcoatImageData: ImageData;
  private roughnessImageData: ImageData;
  private aoImageData: ImageData;

  constructor(size = 512) {
    this.size = size;

    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = size;
    this.maskCanvas.height = size;
    this.maskCtx = this.maskCanvas.getContext('2d', { willReadFrequently: true })!;
    this.fillMask(true);

    const makeLinearTex = (canvas: HTMLCanvasElement) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return tex;
    };

    this.outputCanvas = document.createElement('canvas');
    this.outputCanvas.width = size;
    this.outputCanvas.height = size;
    this.outputCtx = this.outputCanvas.getContext('2d')!;
    this.outputImageData = this.outputCtx.createImageData(size, size);
    this.texture = makeLinearTex(this.outputCanvas);

    this.clearcoatCanvas = document.createElement('canvas');
    this.clearcoatCanvas.width = size;
    this.clearcoatCanvas.height = size;
    this.clearcoatCtx = this.clearcoatCanvas.getContext('2d')!;
    this.clearcoatImageData = this.clearcoatCtx.createImageData(size, size);
    this.clearcoatTexture = makeLinearTex(this.clearcoatCanvas);

    this.roughnessCanvas = document.createElement('canvas');
    this.roughnessCanvas.width = size;
    this.roughnessCanvas.height = size;
    this.roughnessCtx = this.roughnessCanvas.getContext('2d')!;
    this.roughnessImageData = this.roughnessCtx.createImageData(size, size);
    this.roughnessTexture = makeLinearTex(this.roughnessCanvas);

    this.aoCanvas = document.createElement('canvas');
    this.aoCanvas.width = size;
    this.aoCanvas.height = size;
    this.aoCtx = this.aoCanvas.getContext('2d')!;
    this.aoImageData = this.aoCtx.createImageData(size, size);
    this.aoTexture = makeLinearTex(this.aoCanvas);
    // Use primary UV channel (uv) so aoMap works identically on procedural and OBJ meshes
    this.aoTexture.channel = 0;

    this.sourceGray = new Float32Array(size * size);
    this.sourceGray.fill(0.5);
    this.composedHeight = new Float32Array(size * size);
    this.composedHeight.fill(0.5);
  }

  /** Reset mask completely white (active everywhere) or black (smooth everywhere). */
  fillMask(active: boolean) {
    this.maskCtx.save();
    this.maskCtx.globalAlpha = 1;
    this.maskCtx.globalCompositeOperation = 'source-over';
    this.maskCtx.fillStyle = active ? '#FFFFFF' : '#000000';
    this.maskCtx.fillRect(0, 0, this.size, this.size);
    this.maskCtx.restore();
  }

  /**
   * Paint or erase directly at UV coordinates `(u, v)` with brush size, edge softness & opacity.
   * Respects `repeat` so strokes always land right underneath the user's cursor!
   */
  dabAtUV(
    u: number,
    v: number,
    mode: 'paint' | 'erase',
    settings: AlphaBrushSettings,
    repeat = 1.0
  ) {
    const r = Math.max(0.25, repeat);
    // Normalize UV to [0..1) inside the repeating tile so strokes map intuitively onto the cover
    const tiledU = ((u * r) % 1 + 1) % 1;
    const tiledV = ((1 - v) * r) % 1;
    const wrappedV = tiledV < 0 ? tiledV + 1 : tiledV;

    const cx = tiledU * this.size;
    const cy = wrappedV * this.size;
    const radius = Math.max(4, (settings.sizePercent / 100) * this.size * 0.5);
    const softness = Math.max(0, Math.min(0.98, settings.softnessPercent / 100));
    const innerRadius = radius * (1 - softness);
    const alpha = Math.max(0.02, Math.min(1, settings.opacityPercent / 100));

    const ctx = this.maskCtx;
    const colorRgb = mode === 'paint' ? '255,255,255' : '0,0,0';

    // Stamp at center + tile wrap offsets so strokes crossing tile borders stay seamless
    const offsets = [0, -this.size, this.size];
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    for (const ox of offsets) {
      for (const oy of offsets) {
        const px = cx + ox;
        const py = cy + oy;
        if (px + radius < 0 || px - radius > this.size || py + radius < 0 || py - radius > this.size) {
          continue;
        }
        const grad = ctx.createRadialGradient(px, py, innerRadius, px, py, radius);
        grad.addColorStop(0, `rgba(${colorRgb},${alpha})`);
        grad.addColorStop(1, `rgba(${colorRgb},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Ensure source grayscale heightfield is loaded from `url` (supports both grayscale alphas and purple normal maps). */
  loadSource(url: string, isNormalMap: boolean, onLoaded: () => void) {
    if (this.sourceLoadedUrl === url || this.loadingUrl === url) return;
    this.loadingUrl = url;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (this.loadingUrl !== url) return;
      this.loadingUrl = null;
      this.sourceLoadedUrl = url;
      const tmp = document.createElement('canvas');
      tmp.width = this.size;
      tmp.height = this.size;
      const tCtx = tmp.getContext('2d')!;
      tCtx.drawImage(img, 0, 0, this.size, this.size);
      const data = tCtx.getImageData(0, 0, this.size, this.size).data;
      const total = this.size * this.size;
      for (let i = 0; i < total; i++) {
        const idx = i * 4;
        if (isNormalMap) {
          // Approximate local height contrast nicely from tangent-space normal X/Y slope + Z convexity
          const nx = data[idx] / 255 - 0.5;
          const ny = data[idx + 1] / 255 - 0.5;
          const nz = data[idx + 2] / 255;
          this.sourceGray[i] = Math.max(0, Math.min(1, nz * 0.72 + (nx - ny) * 0.65 + 0.14));
        } else {
          this.sourceGray[i] =
            (data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114) / 255;
        }
      }
      onLoaded();
    };
    img.onerror = () => {
      if (this.loadingUrl === url) this.loadingUrl = null;
    };
    img.src = url;
  }

  /** Lazily load an additional stacked relief layer image into grayscale cache. */
  loadExtraSource(url: string, onLoaded: () => void) {
    if (!url || this.extraGrayCache.has(url) || this.extraLoadingUrls.has(url)) return;
    this.extraLoadingUrls.add(url);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      this.extraLoadingUrls.delete(url);
      const tmp = document.createElement('canvas');
      tmp.width = this.size;
      tmp.height = this.size;
      const tCtx = tmp.getContext('2d')!;
      tCtx.drawImage(img, 0, 0, this.size, this.size);
      const data = tCtx.getImageData(0, 0, this.size, this.size).data;
      const buf = new Float32Array(this.size * this.size);
      for (let i = 0; i < buf.length; i++) {
        const idx = i * 4;
        buf[i] = (data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114) / 255;
      }
      this.extraGrayCache.set(url, buf);
      onLoaded();
    };
    img.onerror = () => {
      this.extraLoadingUrls.delete(url);
    };
    img.src = url;
  }

  /**
   * Re-compose the live 512x512 heightfield AND derived PBR maps:
   *  - `texture`: composed bump/displacement heightfield centered around mid-gray (128)
   *  - `clearcoatTexture`: glossy clearcoat strictly on bright white raised relief plates
   *  - `roughnessTexture`: smooth satin raised peaks transitioning smoothly into matte valleys
   *  - `aoTexture` (channel 0): soft ambient shadow concentrated along narrow transition slopes (|∇h|) & valleys
   */
  compose(
    upperStrength: number,
    lowerStrength: number,
    invert: boolean,
    repeat = 1.0,
    transitionWidth = 6.8,
    domeCurve = 0.55,
    edgeFlexibility = 0.35,
    advanced?: {
      glossIntensity?: number; // 0..1
      rimLightIntensity?: number; // 0..1
      edgeFadePct?: number; // 0..100
      overlapPct?: number; // 0..100
      flipX?: boolean;
      flipY?: boolean;
      mirrorMode?: boolean;
      extraLayers?: Array<{ url: string; enabled: boolean; upper: number; lower: number; opacity: number }>;
    }
  ) {
    const s = this.size;
    const total = s * s;
    const maskPixels = this.maskCtx.getImageData(0, 0, s, s).data;
    const out = this.outputImageData.data;
    const ccOut = this.clearcoatImageData.data;
    const rOut = this.roughnessImageData.data;
    const aoOut = this.aoImageData.data;
    const heights = this.composedHeight;

    const upMul = Math.max(0, Math.min(2.5, upperStrength));
    const lowMul = Math.max(0, Math.min(2.5, Math.abs(lowerStrength)));
    const slopeGain = Math.max(2.0, Math.min(16.0, transitionWidth));
    // Higher domeCurve (0..1) => lower exponent (<1) creating a fuller rounded convex dome/pillow!
    const domePow = Math.max(0.42, Math.min(1.85, 1.38 - domeCurve * 0.96));
    const flexAmount = Math.max(0, Math.min(1, edgeFlexibility));
    const glossStr = Math.max(0, Math.min(1.2, advanced?.glossIntensity ?? 0.55));
    const rimStr = Math.max(0, Math.min(1.2, advanced?.rimLightIntensity ?? 0.6));
    const edgeFade = Math.max(0, Math.min(0.48, ((advanced?.edgeFadePct ?? 0) / 100) * 0.45));
    const flipX = Boolean(advanced?.flipX);
    const flipY = Boolean(advanced?.flipY);
    const mirror = Boolean(advanced?.mirrorMode);
    const overlapShift = ((advanced?.overlapPct ?? 0) / 100) * 0.5;

    // Sample primary sourceGray with flip / overlap / edge fade
    for (let y = 0; y < s; y++) {
      let sy = flipY ? s - 1 - y : y;
      const v = y / (s - 1);
      const fadeY =
        edgeFade > 0.002
          ? Math.min(1, Math.min(v, 1 - v) / edgeFade)
          : 1;
      for (let x = 0; x < s; x++) {
        let sx = (x + Math.round(overlapShift * s)) % s;
        if (flipX) sx = s - 1 - sx;
        const u = x / (s - 1);
        const fadeX =
          edgeFade > 0.002
            ? Math.min(1, Math.min(u, 1 - u) / edgeFade)
            : 1;
        const edgeWeight = Math.min(fadeX, fadeY);

        const i = y * s + x;
        const mIdx = i * 4;
        const mask = maskPixels[mIdx] / 255; // 0 = erased (smooth), 1 = active relief
        let h = this.sourceGray[sy * s + sx];
        if (invert) h = 1 - h;

        // Split symmetrically around neutral mid-gray (0.5) so upper & lower strengths operate independently!
        const delta = h - 0.5;
        let shaped: number;
        if (delta >= 0) {
          const normUp = Math.min(1, delta * 2);
          shaped = Math.pow(normUp, domePow) * 0.5 * upMul;
        } else {
          shaped = delta * lowMul;
        }
        heights[i] = Math.max(0, Math.min(1, 0.5 + shaped * mask * edgeWeight));
      }
    }

    // Blend any additional stacked relief layers (`إضافة طبقة تضاريس أخرى`)
    if (advanced?.extraLayers && advanced.extraLayers.length > 0) {
      for (const layer of advanced.extraLayers) {
        if (!layer.enabled || !layer.url) continue;
        const buf = this.extraGrayCache.get(layer.url);
        if (!buf) continue;
        const lUp = Math.max(0, Math.min(2.5, layer.upper));
        const lLow = Math.max(0, Math.min(2.5, Math.abs(layer.lower)));
        const lOp = Math.max(0, Math.min(1, layer.opacity));
        for (let i = 0; i < total; i++) {
          const d = buf[i] - 0.5;
          const add = (d >= 0 ? d * lUp : d * lLow) * lOp;
          heights[i] = Math.max(0, Math.min(1, heights[i] + add));
        }
      }
    }

    // Optional supple leather edge softening pass (`نعومة الحواف`)
    if (flexAmount > 0.02) {
      const temp = new Float32Array(heights);
      const blend = Math.min(0.72, flexAmount * 0.72);
      for (let y = 0; y < s; y++) {
        const yU = ((y - 1 + s) % s) * s;
        const yC = y * s;
        const yD = ((y + 1) % s) * s;
        for (let x = 0; x < s; x++) {
          const xL = (x - 1 + s) % s;
          const xR = (x + 1) % s;
          const i = yC + x;
          const avg =
            (temp[yU + x] + temp[yD + x] + temp[yC + xL] + temp[yC + xR] + temp[i] * 2) / 6;
          heights[i] = temp[i] + (avg - temp[i]) * blend;
        }
      }
    }

    for (let i = 0; i < total; i++) {
      const mIdx = i * 4;
      const finalByte = Math.max(0, Math.min(255, Math.round(heights[i] * 255)));
      out[mIdx] = finalByte;
      out[mIdx + 1] = finalByte;
      out[mIdx + 2] = finalByte;
      out[mIdx + 3] = 255;
    }

    const smoothstep = (e0: number, e1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    // Pass 2: derive rim-hugging gloss (white area on the edges of elevation), paired roughness & narrow transition AO
    for (let y = 0; y < s; y++) {
      const yU = ((y - 1 + s) % s) * s;
      const yC = y * s;
      const yD = ((y + 1) % s) * s;
      for (let x = 0; x < s; x++) {
        const xL = (x - 1 + s) % s;
        const xR = (x + 1) % s;
        const i = yC + x;
        const pIdx = i * 4;

        const h = heights[i];
        const gx = heights[yC + xR] - heights[yC + xL];
        const gy = heights[yD + x] - heights[yU + x];
        // Gradient magnitude highlights the narrow transition zone between white plates and dark crevices
        const slope = Math.min(1, Math.hypot(gx, gy) * slopeGain);

        // Light & gloss sit softly in the WHITE area along the rounded edges/shoulders of raised elevations
        const whiteArea = smoothstep(0.50, 0.90, h);
        const edgeRim = Math.min(1, slope * 1.45) * smoothstep(0.42, 0.78, h);
        const glossMask = Math.min(1, edgeRim * 0.9 * rimStr + whiteArea * 0.45 * glossStr);
        const ccByte = Math.round(glossMask * 185);
        ccOut[pIdx] = ccByte;
        ccOut[pIdx + 1] = ccByte;
        ccOut[pIdx + 2] = ccByte;
        ccOut[pIdx + 3] = 255;

        // Roughness: natural satin leather rim/shoulders (~0.48..0.64), softer top (~0.70), matte valleys (~0.98)
        const rough = Math.max(0.48, Math.min(1.0, 0.98 - glossMask * 0.46));
        const rByte = Math.round(rough * 255);
        rOut[pIdx] = rByte;
        rOut[pIdx + 1] = rByte;
        rOut[pIdx + 2] = rByte;
        rOut[pIdx + 3] = 255;

        // AO cavity shading aligned precisely with the narrow transition slopes + recessed valleys
        const valleyDepth = Math.max(0, 0.52 - h) * 0.92;
        const ao = Math.max(0.24, Math.min(1.0, 1.0 - slope * 0.48 - valleyDepth * 0.52));
        const aoByte = Math.round(ao * 255);
        aoOut[pIdx] = aoByte;
        aoOut[pIdx + 1] = aoByte;
        aoOut[pIdx + 2] = aoByte;
        aoOut[pIdx + 3] = 255;
      }
    }

    this.outputCtx.putImageData(this.outputImageData, 0, 0);
    this.clearcoatCtx.putImageData(this.clearcoatImageData, 0, 0);
    this.roughnessCtx.putImageData(this.roughnessImageData, 0, 0);
    this.aoCtx.putImageData(this.aoImageData, 0, 0);

    const wrap = mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    [this.texture, this.clearcoatTexture, this.roughnessTexture, this.aoTexture].forEach((t) => {
      t.wrapS = wrap;
      t.wrapT = wrap;
      t.repeat.set(repeat, repeat);
      t.needsUpdate = true;
    });
  }

  getMaskPreviewDataUrl(): string {
    return this.maskCanvas.toDataURL('image/png');
  }

  dispose() {
    this.texture.dispose();
    this.clearcoatTexture.dispose();
    this.roughnessTexture.dispose();
    this.aoTexture.dispose();
  }
}
