import * as THREE from 'three';
import type { LeatherPalette } from '../data/keychainConfig';

/**
 * Physical millimeter calibration matching the 5.0 mm (0.5 cm) keychain base thickness.
 * Base thickness in world space = 0.34 units === 5.0 mm => 0.068 units / mm.
 */
export const KEYCHAIN_BASE_THICKNESS_MM = 5.0;
export const KEYCHAIN_UNITS_PER_MM = 0.34 / KEYCHAIN_BASE_THICKNESS_MM; // 0.068 units/mm
export const DEFAULT_RELIEF_MAX_MM = 0.2;
export const DEFAULT_RELIEF_MIN_MM = -0.1;
export const DEFAULT_TILE_SIZE_MM = 18.0;
export const RELIEF_MAP_RESOLUTION = 1024;
/** World width of the main leather keychain (~75 mm physically) */
export const KEYCHAIN_WORLD_WIDTH = 5.1;
export const KEYCHAIN_PHYSICAL_WIDTH_MM = KEYCHAIN_WORLD_WIDTH / KEYCHAIN_UNITS_PER_MM; // 75 mm

export type ReliefMapMode = 'creased' | 'pebbled' | 'custom';

export interface ReliefMapConfig {
  mode: ReliefMapMode;
  /** Peak white (sample = 1.0) elevation in millimeters. Default: +0.20 mm */
  maxMm: number;
  /** Deepest black (sample = 0.0) crease in millimeters. Default: -0.10 mm */
  minMm: number;
  /** Physical width in millimeters covered by one seamless repeat of the map. */
  tileSizeMm: number;
  /** Fine micro-normal contrast multiplier. Default: 1.15 */
  strength: number;
}

export const DEFAULT_RELIEF_CONFIG: ReliefMapConfig = {
  mode: 'creased',
  maxMm: DEFAULT_RELIEF_MAX_MM,
  minMm: DEFAULT_RELIEF_MIN_MM,
  tileSizeMm: DEFAULT_TILE_SIZE_MM,
  strength: 1.15,
};

export interface LeatherReliefMaps {
  resolution: number;
  /** Raw normalized [0..1] heightfield (row-major, length = resolution * resolution) */
  heightField: Float32Array;
  heightCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  /** Linear grayscale height / displacement map (NoColorSpace) */
  heightMap: THREE.DataTexture;
  /** Linear physically calibrated OpenGL tangent-space Normal Map (NoColorSpace) */
  normalMap: THREE.DataTexture;
  /** Linear calibrated Roughness Map (NoColorSpace): crests satin, creases matte */
  roughnessMap: THREE.DataTexture;
  /** Linear crevice Ambient Occlusion Map (NoColorSpace) */
  aoMap: THREE.DataTexture;
  /** Subtle SRGB grayscale grain tint map multiplying material color for rich leather creases */
  grainMap: THREE.DataTexture;
  /** Alias kept for legacy bump references */
  bumpMap: THREE.DataTexture;
  /** World displacementScale = (maxMm - minMm) * KEYCHAIN_UNITS_PER_MM */
  displacementScale: number;
  /** World displacementBias = minMm * KEYCHAIN_UNITS_PER_MM */
  displacementBias: number;
  config: ReliefMapConfig;
  dispose: () => void;
}

export type CalligraphyCutDepth = 'heartPuff' | 'heartScallop' | 'backPlate' | 'all';

export interface HeartCalligraphyOptions {
  /** True = carved/debossed cavity (تجويف), false = raised embossed lettering (بارز). */
  debossed: boolean;
  /** Physical relief depth / height in millimeters (0.15 .. 1.40 mm). */
  depthMm: number;
  /** Controls which layer the debossed cavity stops at — or 'all' to pierce straight through every heart layer. */
  stopAtLayer: CalligraphyCutDepth;
  /** Up to 3 RTL Arabic lines (full harakat/diacritics preserved verbatim). */
  lines: [string, string, string];
  /** True = natural darkened blind-debossed leather; false = custom tinted cavity/text color. */
  blindDeboss: boolean;
  /** Optional custom hex color used when blindDeboss is false. */
  textColorHex?: string;
}

export const DEFAULT_CALLIGRAPHY_OPTIONS: HeartCalligraphyOptions = {
  debossed: false,
  depthMm: 0.6,
  stopAtLayer: 'heartPuff',
  lines: ['رَبِّ اجْعَلْ', 'هَٰذَا البَلَدَ', 'آمِنًا'],
  blindDeboss: true,
};

export interface HeartCalligraphyMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  /** Linear stencil cutout mask (white = solid leather, black = pierced letter+harakat cavity). */
  cutoutAlphaMap: THREE.CanvasTexture;
  /** Color albedo map with real alpha=0 punched strictly inside letters+harakat (channel 0, guaranteed on all GPUs). */
  piercedMap: THREE.CanvasTexture;
  /** Raw high-resolution cutout mask canvas used to generate watertight 3D inner cavity walls (بطن التجويفة). */
  cutoutCanvas: HTMLCanvasElement;
  dispose: () => void;
}

export interface LeatherGrainMaps {
  bumpMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
  dispose: () => void;
}

// Deterministic pseudo-random helper so leather grain looks identical across sessions
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast tileable 2D value noise on a toroidal integer period
function createTileableNoise(period: number, seed: number) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }
  return (x: number, y: number): number => {
    const fx = ((x % period) + period) % period;
    const fy = ((y % period) + period) % period;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const n00 = grid[y0 * period + x0];
    const n10 = grid[y0 * period + x1];
    const n01 = grid[y1 * period + x0];
    const n11 = grid[y1 * period + x1];
    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };
}

function createVoronoiField(cellsX: number, cellsY: number, seed: number) {
  const rand = mulberry32(seed);
  const ptsX = new Float32Array(cellsX * cellsY);
  const ptsY = new Float32Array(cellsX * cellsY);
  for (let cy = 0; cy < cellsY; cy++) {
    for (let cx = 0; cx < cellsX; cx++) {
      const i = cy * cellsX + cx;
      ptsX[i] = cx + 0.14 + rand() * 0.72;
      ptsY[i] = cy + 0.14 + rand() * 0.72;
    }
  }
  return { cellsX, cellsY, ptsX, ptsY };
}

function sampleVoronoiEdge(
  field: { cellsX: number; cellsY: number; ptsX: Float32Array; ptsY: Float32Array },
  u: number,
  v: number
): number {
  const { cellsX, cellsY, ptsX, ptsY } = field;
  const gx = (((u % 1) + 1) % 1) * cellsX;
  const gy = (((v % 1) + 1) % 1) * cellsY;
  const cx0 = Math.floor(gx);
  const cy0 = Math.floor(gy);
  let d1 = 99;
  let d2 = 99;
  for (let oy = -1; oy <= 1; oy++) {
    const ncy = (cy0 + oy + cellsY) % cellsY;
    const rowOff = ncy * cellsX;
    for (let ox = -1; ox <= 1; ox++) {
      const ncx = (cx0 + ox + cellsX) % cellsX;
      const idx = rowOff + ncx;
      const wx = ptsX[idx] + (cx0 + ox - ncx);
      const wy = ptsY[idx] + (cy0 + oy - ncy);
      const dx = gx - wx;
      const dy = gy - wy;
      const d = Math.hypot(dx, dy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return d2 - d1;
}

// Module-level cached heightfields so slider changes re-bake normals in ~25 ms instead of regenerating Voronoi
const cachedHeightFields = new Map<string, Float32Array>();

/**
 * Generates an ultra-sharp seamless 1024×1024 creased/tumbled full-grain leather heightfield
 * matching natural veined cowhide/calfskin displacement maps:
 * deep sharp branching creases (0.0 -> -0.1 mm), pillowed irregular hide ridges (1.0 -> +0.2 mm),
 * and fine skin-pore micro-grain.
 */
function buildCreasedLeatherHeightField(size: number): Float32Array {
  const cacheKey = `creased_${size}`;
  const existing = cachedHeightFields.get(cacheKey);
  if (existing) return existing;

  const h = new Float32Array(size * size);

  // Anisotropic warp noise (tilted diagonally like real tumbled hide tension creases)
  const warpX1 = createTileableNoise(8, 1021);
  const warpY1 = createTileableNoise(8, 2027);
  const warpX2 = createTileableNoise(16, 3037);
  const warpY2 = createTileableNoise(16, 4049);
  const macroFbm = createTileableNoise(6, 5051);
  const midFbm = createTileableNoise(18, 6067);
  const fineNoise = createTileableNoise(64, 7079);
  const poreNoise = createTileableNoise(128, 8087);

  // Three scales of Voronoi veins: major fold creases, medium hide cells, fine micro-cracks
  const vMajor = createVoronoiField(6, 5, 9103);
  const vMed = createVoronoiField(14, 11, 9209);
  const vFine = createVoronoiField(28, 24, 9311);

  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let y = 0; y < size; y++) {
    const v0 = y / size;
    for (let x = 0; x < size; x++) {
      const u0 = x / size;

      // Multi-scale toroidal domain warp for organic branching leather creases
      const wx1 = (warpX1(u0 * 8, v0 * 8) - 0.5) * 0.085;
      const wy1 = (warpY1(u0 * 8, v0 * 8) - 0.5) * 0.085;
      const wx2 = (warpX2(u0 * 16, v0 * 16) - 0.5) * 0.028;
      const wy2 = (warpY2(u0 * 16, v0 * 16) - 0.5) * 0.028;

      const u = u0 + wx1 + wx2;
      const v = v0 + wy1 + wy2;

      // Slightly rotated diagonal coordinate for realistic grain flow
      const ud = u + v * 0.35;
      const vd = v - u * 0.2;

      const eMaj = sampleVoronoiEdge(vMajor, ud, vd);
      const eMed = sampleVoronoiEdge(vMed, u + 0.13 * v, v - 0.08 * u);
      const eFin = sampleVoronoiEdge(vFine, u + wx2 * 0.5, v + wy2 * 0.5);

      // Sharp deep valley curves (1 - exp(-k * edge)) produce authentic tight leather fold lines
      const majorFold = 1 - Math.exp(-eMaj * 6.8);
      const medCrease = 1 - Math.exp(-eMed * 5.2);
      const fineCrack = 1 - Math.exp(-eFin * 4.4);

      // Secondary ridged diagonal tension wrinkles using abs(noise - 0.5)
      const wRidge1 = 1 - Math.abs(macroFbm((u + v * 0.5) * 6, (v - u * 0.25) * 6) * 2 - 1);
      const wRidge2 = 1 - Math.abs(midFbm((u - v * 0.3) * 18, (v + u * 0.4) * 18) * 2 - 1);
      const ridgeCrease = Math.pow(Math.max(0, wRidge1), 0.72) * 0.55 + Math.pow(Math.max(0, wRidge2), 0.8) * 0.45;

      // Fine leather pore texture
      const micro = fineNoise(u0 * 64, v0 * 64) * 0.6 + poreNoise(u0 * 128, v0 * 128) * 0.4;

      // Combine: deep sharp creases cut cleanly beneath plump raised ridges
      const combined =
        majorFold * 0.34 +
        medCrease * 0.33 +
        fineCrack * 0.13 +
        ridgeCrease * 0.14 +
        micro * 0.06;

      // Emphasize natural leather crease contrast (tight valleys, broad slightly flattened domes)
      const shaped = Math.pow(Math.min(1, Math.max(0, combined)), 0.82);
      h[y * size + x] = shaped;
      if (shaped < minVal) minVal = shaped;
      if (shaped > maxVal) maxVal = shaped;
    }
  }

  // Stretch strictly to [0.0, 1.0] so min height === exact minMm (-0.1 mm) and max === exact maxMm (+0.2 mm)
  const range = maxVal - minVal || 1;
  for (let i = 0; i < h.length; i++) {
    // Gentle percentile-free smooth contrast curve for crisp full-grain realism
    const norm = (h[i] - minVal) / range;
    h[i] = Math.min(1, Math.max(0, norm * norm * (3 - 2 * norm) * 0.35 + norm * 0.65));
  }

  cachedHeightFields.set(cacheKey, h);
  return h;
}

/**
 * Classic pebbled calfskin Voronoi heightfield (1024×1024 seamless).
 */
function buildPebbledLeatherHeightField(size: number): Float32Array {
  const cacheKey = `pebbled_${size}`;
  const existing = cachedHeightFields.get(cacheKey);
  if (existing) return existing;

  const h = new Float32Array(size * size);
  const vCells = createVoronoiField(20, 20, 4217);
  const micro = createTileableNoise(96, 5113);
  const warpX = createTileableNoise(12, 6121);
  const warpY = createTileableNoise(12, 7127);

  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let y = 0; y < size; y++) {
    const v0 = y / size;
    for (let x = 0; x < size; x++) {
      const u0 = x / size;
      const wx = (warpX(u0 * 12, v0 * 12) - 0.5) * 0.018;
      const wy = (warpY(u0 * 12, v0 * 12) - 0.5) * 0.018;
      const e = sampleVoronoiEdge(vCells, u0 + wx, v0 + wy);
      const dome = Math.pow(Math.min(1, Math.max(0, e * 2.55)), 0.52);
      const val = dome * 0.9 + micro(u0 * 96, v0 * 96) * 0.1;
      h[y * size + x] = val;
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    }
  }

  const range = maxVal - minVal || 1;
  for (let i = 0; i < h.length; i++) {
    h[i] = (h[i] - minVal) / range;
  }

  cachedHeightFields.set(cacheKey, h);
  return h;
}

/**
 * Extracts a normalized [0.0..1.0] grayscale heightfield from a user-uploaded heightmap image.
 */
function buildCustomHeightField(img: HTMLImageElement, size: number): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  const h = new Float32Array(size * size);
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (let i = 0; i < h.length; i++) {
    const p = i * 4;
    const lum = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
    h[i] = lum;
    if (lum < minVal) minVal = lum;
    if (lum > maxVal) maxVal = lum;
  }

  // Only normalize if the image has reasonable contrast (avoids magnifying flat solid colors)
  const range = maxVal - minVal;
  if (range > 0.08) {
    for (let i = 0; i < h.length; i++) {
      h[i] = (h[i] - minVal) / range;
    }
  }
  return h;
}

/**
 * Seamless bilinear height lookup in millimeters strictly calibrated to [minMm, maxMm].
 */
export function sampleHeightMm(
  heightField: Float32Array,
  resolution: number,
  u: number,
  v: number,
  minMm: number,
  maxMm: number
): number {
  const fu = (((u % 1) + 1) % 1) * resolution;
  const fv = (((v % 1) + 1) % 1) * resolution;
  const x0 = Math.floor(fu) % resolution;
  const y0 = Math.floor(fv) % resolution;
  const x1 = (x0 + 1) % resolution;
  const y1 = (y0 + 1) % resolution;
  const tx = fu - Math.floor(fu);
  const ty = fv - Math.floor(fv);

  const h00 = heightField[y0 * resolution + x0];
  const h10 = heightField[y0 * resolution + x1];
  const h01 = heightField[y1 * resolution + x0];
  const h11 = heightField[y1 * resolution + x1];

  const top = h00 + (h10 - h00) * tx;
  const bot = h01 + (h11 - h01) * tx;
  const norm = top + (bot - top) * ty;
  return minMm + norm * (maxMm - minMm);
}

/**
 * Builds the complete physically calibrated leather PBR relief texture set from a heightfield:
 * - Linear Height / Displacement Map (1024×1024)
 * - Exact physical Sobel Tangent-Space Normal Map computed from (maxMm - minMm) / tileSizeMm
 * - Crevice Ambient Occlusion Map (aoMap)
 * - Calibrated Roughness Map (crests satin, creases matte)
 */
export function createLeatherReliefMaps(
  config: ReliefMapConfig,
  maxAnisotropy: number,
  customImage?: HTMLImageElement | null
): LeatherReliefMaps {
  const size = RELIEF_MAP_RESOLUTION;
  let heightField: Float32Array;
  if (config.mode === 'custom' && customImage) {
    heightField = buildCustomHeightField(customImage, size);
  } else if (config.mode === 'pebbled') {
    heightField = buildPebbledLeatherHeightField(size);
  } else {
    heightField = buildCreasedLeatherHeightField(size);
  }

  const spanMm = config.maxMm - config.minMm; // Default: +0.20 - (-0.10) = +0.30 mm
  const mmPerTexel = Math.max(0.001, config.tileSizeMm / size);
  // Physical slope scale for exact Sobel gradient: Sobel kernel sum = 8 texel steps
  const slopeFactor = (spanMm * Math.max(0.05, config.strength)) / (8 * mmPerTexel);

  const heightRGBA = new Uint8Array(size * size * 4);
  const normalRGBA = new Uint8Array(size * size * 4);
  const roughRGBA = new Uint8Array(size * size * 4);
  const aoRGBA = new Uint8Array(size * size * 4);
  const grainRGBA = new Uint8Array(size * size * 4);

  const hAt = (x: number, y: number) =>
    heightField[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      const idx = rowOff + x;
      const p = idx * 4;
      const hC = heightField[idx];

      // 3×3 Sobel derivative with toroidal wrap (zero seams across repeats)
      const tl = hAt(x - 1, y - 1);
      const t = hAt(x, y - 1);
      const tr = hAt(x + 1, y - 1);
      const l = hAt(x - 1, y);
      const r = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1);
      const b = hAt(x, y + 1);
      const br = hAt(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      // OpenGL tangent-space normal (+X right, +Y up, +Z out)
      // Note: image Y increases downward, so flip dY sign for standard GL +Y up normals
      let nx = -dX * slopeFactor;
      let ny = dY * slopeFactor;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      normalRGBA[p] = Math.round((nx * 0.5 + 0.5) * 255);
      normalRGBA[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalRGBA[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalRGBA[p + 3] = 255;

      // Exact grayscale heightmap (0 -> minMm, 255 -> maxMm)
      const hv = Math.round(hC * 255);
      heightRGBA[p] = hv;
      heightRGBA[p + 1] = hv;
      heightRGBA[p + 2] = hv;
      heightRGBA[p + 3] = 255;

      // Crevice ambient occlusion from broader neighborhood mean (radius 4)
      const nMean =
        (hAt(x - 4, y) +
          hAt(x + 4, y) +
          hAt(x, y - 4) +
          hAt(x, y + 4) +
          hAt(x - 3, y - 3) +
          hAt(x + 3, y - 3) +
          hAt(x - 3, y + 3) +
          hAt(x + 3, y + 3)) *
        0.125;
      const cavityDelta = Math.max(0, nMean - hC);
      const ao = Math.min(1, Math.max(0.38, 1 - cavityDelta * 2.4 - (1 - hC) * 0.22));
      const aov = Math.round(ao * 255);
      aoRGBA[p] = aov;
      aoRGBA[p + 1] = aov;
      aoRGBA[p + 2] = aov;
      aoRGBA[p + 3] = 255;

      // Physically calibrated leather roughness: crests satin (~0.52), deep valleys matte (~0.92)
      const rough = Math.min(0.95, Math.max(0.45, 0.92 - hC * 0.36));
      const rv = Math.round(rough * 255);
      roughRGBA[p] = rv;
      roughRGBA[p + 1] = rv;
      roughRGBA[p + 2] = rv;
      roughRGBA[p + 3] = 255;

      // Subtle SRGB leather albedo/grain tint: valleys slightly darker (~0.76), crests bright (1.0)
      const grainShade = Math.min(1, Math.max(0.74, 0.78 + hC * 0.24 - cavityDelta * 0.55));
      const gv = Math.round(grainShade * 255);
      grainRGBA[p] = gv;
      grainRGBA[p + 1] = gv;
      grainRGBA[p + 2] = gv;
      grainRGBA[p + 3] = 255;
    }
  }

  // Create crisp offscreen preview/export canvases
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;
  const hImgData = new ImageData(new Uint8ClampedArray(heightRGBA.buffer), size, size);
  hCtx.putImageData(hImgData, 0, 0);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImgData = new ImageData(new Uint8ClampedArray(normalRGBA.buffer), size, size);
  nCtx.putImageData(nImgData, 0, 0);

  const makeTex = (data: Uint8Array): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = THREE.NoColorSpace; // Strictly linear data map
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = maxAnisotropy;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
  };

  const heightMap = makeTex(heightRGBA);
  const normalMap = makeTex(normalRGBA);
  const roughnessMap = makeTex(roughRGBA);
  const aoMap = makeTex(aoRGBA);
  const grainMap = makeTex(grainRGBA);
  grainMap.colorSpace = THREE.SRGBColorSpace;
  grainMap.needsUpdate = true;

  // World-space physical repeat calibrated so 1 tile == tileSizeMm on a 75 mm keychain
  const repeatCount = KEYCHAIN_PHYSICAL_WIDTH_MM / Math.max(2, config.tileSizeMm);
  [heightMap, normalMap, roughnessMap, aoMap, grainMap].forEach((t) => {
    t.repeat.set(repeatCount, repeatCount);
  });

  const displacementScale = spanMm * KEYCHAIN_UNITS_PER_MM;
  const displacementBias = config.minMm * KEYCHAIN_UNITS_PER_MM;

  return {
    resolution: size,
    heightField,
    heightCanvas,
    normalCanvas,
    heightMap,
    normalMap,
    roughnessMap,
    aoMap,
    grainMap,
    bumpMap: heightMap,
    displacementScale,
    displacementBias,
    config: { ...config },
    dispose: () => {
      heightMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
      grainMap.dispose();
    },
  };
}

/**
 * Legacy helper wrapper kept for backward compatibility (now backed by the 1024×1024 relief engine).
 */
export function createLeatherGrainMaps(maxAnisotropy: number): LeatherGrainMaps {
  const relief = createLeatherReliefMaps(DEFAULT_RELIEF_CONFIG, maxAnisotropy);
  return {
    bumpMap: relief.heightMap,
    roughnessMap: relief.roughnessMap,
    normalMap: relief.normalMap,
    aoMap: relief.aoMap,
    dispose: relief.dispose,
  };
}

/**
 * Generates high-resolution albedo, composite physical tangent-space normal map, bump, and roughness
 * textures for the puffy heart face containing BOTH the exact calibrated leather relief map (-0.1..+0.2 mm)
 * AND the raised 3D embossed Arabic calligraphy: "رَبِّ اجْعَلْ هَٰذَا الْبَلَدَ آمِناً".
 */
export function createHeartCalligraphyMaps(
  palette: LeatherPalette,
  relief: LeatherReliefMaps,
  maxAnisotropy: number,
  options: HeartCalligraphyOptions = DEFAULT_CALLIGRAPHY_OPTIONS
): HeartCalligraphyMaps {
  const size = 1024;
  const activeLines = options.lines.map((l) => l.trim()).filter((l) => l.length > 0);
  const drawContentLines = activeLines.length > 0 ? activeLines : ['رَبِّ اجْعَلْ', 'هَٰذَا البَلَدَ', 'آمِنًا'];
  const lineCount = drawContentLines.length;
  const lineYPositions =
    lineCount === 1
      ? [size * 0.54]
      : lineCount === 2
        ? [size * 0.43, size * 0.66]
        : [size * 0.34, size * 0.55, size * 0.77];
  const baseFontPx =
    lineCount === 1 ? 210 : lineCount === 2 ? 190 : 178;
  const isDebossed = options.debossed;
  const depthMm = Math.max(0.1, Math.min(1.8, options.depthMm || 0.55));
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d', { willReadFrequently: true })!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Tile physical heightmap cleanly onto the heart UV space (matching physical tileSizeMm)
  const tileRepeat = Math.max(
    1,
    Math.round((46 / Math.max(4, relief.config.tileSizeMm)) * 10) / 10
  );
  const drawTiledHeight = (ctx: CanvasRenderingContext2D, alpha = 1) => {
    const tilePx = size / tileRepeat;
    ctx.save();
    ctx.globalAlpha = alpha;
    const count = Math.ceil(tileRepeat) + 1;
    for (let ty = 0; ty < count; ty++) {
      for (let tx = 0; tx < count; tx++) {
        ctx.drawImage(relief.heightCanvas, tx * tilePx, ty * tilePx, tilePx, tilePx);
      }
    }
    ctx.restore();
  };

  // 1. Base leather albedo with soft radial pillow gradient + crisp micro-crease shading
  aCtx.fillStyle = palette.heartHex;
  aCtx.fillRect(0, 0, size, size);

  const grad = aCtx.createRadialGradient(
    size * 0.5,
    size * 0.44,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.54
  );
  grad.addColorStop(0, 'rgba(255,255,255,0.14)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  // Subtle multiply crease darkening so deep -0.1 mm veins show authentic leather dye pooling
  aCtx.save();
  aCtx.globalCompositeOperation = 'overlay';
  drawTiledHeight(aCtx, 0.28);
  aCtx.restore();

  // 2. Build composite heightfield canvas (calibrated leather relief + raised calligraphy)
  bCtx.fillStyle = '#000000';
  bCtx.fillRect(0, 0, size, size);
  drawTiledHeight(bCtx, 1.0);

  // 3. Base roughness (calfskin crests smoother, valleys matte)
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);
  rCtx.save();
  rCtx.globalCompositeOperation = 'multiply';
  drawTiledHeight(rCtx, 0.35);
  rCtx.restore();

  // 4. Draw crisp Arabic calligraphy + full diacritics (harakat) mask
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = size;
  maskCanvas.height = size;
  const mCtx = maskCanvas.getContext('2d')!;

  const drawLines = (ctx: CanvasRenderingContext2D, strokeWidth = 0) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i < drawContentLines.length; i++) {
      const text = drawContentLines[i];
      const y = lineYPositions[i];
      // Auto-scale font slightly if a custom line is long so text + harakat fit inside the heart
      const charScale = text.length > 16 ? Math.max(0.58, 16 / text.length) : 1;
      const fontPx = Math.round(baseFontPx * charScale);
      ctx.font = `700 ${fontPx}px "Amiri", "Traditional Arabic", "Geeza Pro", Georgia, serif`;
      if (strokeWidth > 0) {
        ctx.lineWidth = strokeWidth;
        ctx.strokeText(text, size * 0.5, y);
      }
      ctx.fillText(text, size * 0.5, y);
    }
  };

  // Reinforce delicate harakat (shadda, sukun, fatha, kasra, dagger alif, tanwin) cleanly
  mCtx.fillStyle = '#ffffff';
  mCtx.strokeStyle = '#ffffff';
  drawLines(mCtx, isDebossed ? 3.5 : 1.5);

  // Compute physical leather normal map from the tiled leather height BEFORE calligraphy
  const leatherPx = bCtx.getImageData(0, 0, size, size).data;
  const leatherSpanMm = relief.config.maxMm - relief.config.minMm;
  const mmPerTexel = Math.max(0.001, 46 / size);
  const leatherSlope = (leatherSpanMm * Math.max(0.05, relief.config.strength)) / (8 * mmPerTexel);

  // Composite soft beveled calligraphy height (positive = embossed, negative = engraved cavity)
  const calligCanvas = document.createElement('canvas');
  calligCanvas.width = size;
  calligCanvas.height = size;
  const cCtx = calligCanvas.getContext('2d', { willReadFrequently: true })!;
  cCtx.fillStyle = '#000000';
  cCtx.fillRect(0, 0, size, size);
  cCtx.save();
  cCtx.filter = isDebossed ? 'blur(5.5px)' : 'blur(7px)';
  cCtx.drawImage(maskCanvas, 0, 0);
  cCtx.restore();
  cCtx.save();
  cCtx.filter = isDebossed ? 'blur(1.4px)' : 'blur(2px)';
  cCtx.globalAlpha = 0.98;
  cCtx.drawImage(maskCanvas, 0, 0);
  cCtx.restore();
  const calligPx = cCtx.getImageData(0, 0, size, size).data;

  // Invert Sobel slope for carved cavity (تجويف النص بالحركات)
  const signedDepthMm = isDebossed ? -depthMm : depthMm;
  const calligSlope = signedDepthMm / (8 * mmPerTexel);

  // Albedo: authentic blind-debossed / tinted engraved cavity vs. raised hot-stamped lettering
  if (isDebossed) {
    // 1. Subtle lower-lip catchlight simulating light grazing the bottom rim of a carved groove
    aCtx.save();
    aCtx.globalAlpha = 0.22;
    aCtx.shadowColor = 'rgba(255, 255, 255, 0.75)';
    aCtx.shadowBlur = 4;
    aCtx.shadowOffsetX = 0;
    aCtx.shadowOffsetY = 2.5;
    aCtx.fillStyle = palette.heartHex;
    drawLines(aCtx, 2.0);
    aCtx.restore();

    // 2. Darkened recessed cavity base (burnished dark leather or custom cavity tint)
    const cavityBase = new THREE.Color(
      options.blindDeboss ? palette.edgeHex : options.textColorHex || palette.edgeHex
    );
    if (options.blindDeboss) {
      cavityBase.multiplyScalar(0.66);
    }
    const cavityHex = `#${cavityBase.getHexString()}`;

    aCtx.save();
    aCtx.fillStyle = cavityHex;
    aCtx.strokeStyle = cavityHex;
    aCtx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    aCtx.shadowBlur = 5;
    aCtx.shadowOffsetX = 0;
    aCtx.shadowOffsetY = -2;
    drawLines(aCtx, 2.8);
    aCtx.restore();

    // 3. Crisp top inner-wall shadow + deeper center floor confined strictly inside the carved mask
    aCtx.save();
    aCtx.globalAlpha = 0.35;
    aCtx.fillStyle = '#000000';
    aCtx.strokeStyle = '#000000';
    aCtx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    aCtx.shadowBlur = 3.5;
    aCtx.shadowOffsetX = 0;
    aCtx.shadowOffsetY = -1.8;
    drawLines(aCtx, 1.2);
    aCtx.restore();

    aCtx.save();
    aCtx.globalAlpha = 0.8;
    aCtx.fillStyle = cavityHex;
    aCtx.strokeStyle = cavityHex;
    drawLines(aCtx, 1.5);
    aCtx.restore();

    // Subtract engraved calligraphy depth cleanly per-pixel from bumpCanvas height reference
    const bImg = bCtx.getImageData(0, 0, size, size);
    const bData = bImg.data;
    const dipStrength = Math.min(220, Math.round(95 + depthMm * 85));
    for (let p = 0; p < bData.length; p += 4) {
      const m = calligPx[p] / 255;
      if (m > 0.005) {
        const sub = m * dipStrength;
        bData[p] = Math.max(0, bData[p] - sub);
        bData[p + 1] = Math.max(0, bData[p + 1] - sub);
        bData[p + 2] = Math.max(0, bData[p + 2] - sub);
      }
    }
    bCtx.putImageData(bImg, 0, 0);
  } else {
    const raisedHex = options.blindDeboss
      ? palette.calligraphyHex
      : options.textColorHex || palette.calligraphyHex;
    aCtx.save();
    aCtx.shadowColor = 'rgba(0, 0, 0, 0.34)';
    aCtx.shadowBlur = 12;
    aCtx.shadowOffsetX = 0;
    aCtx.shadowOffsetY = 5;
    aCtx.fillStyle = raisedHex;
    drawLines(aCtx, 0);
    aCtx.restore();

    aCtx.save();
    aCtx.strokeStyle = 'rgba(255,255,255,0.42)';
    drawLines(aCtx, 3.5);
    aCtx.restore();

    bCtx.save();
    bCtx.globalAlpha = Math.min(1, 0.5 + depthMm * 0.45);
    bCtx.drawImage(calligCanvas, 0, 0);
    bCtx.restore();
  }

  // Build razor-sharp composite tangent-space Normal Map (linear DataTexture)
  const nData = new Uint8Array(size * size * 4);
  const sampleL = (px: Uint8ClampedArray, x: number, y: number) =>
    px[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const cMask = calligPx[i] / 255;

      // Leather gradient
      const ldx =
        sampleL(leatherPx, x + 1, y - 1) + 2 * sampleL(leatherPx, x + 1, y) + sampleL(leatherPx, x + 1, y + 1) -
        (sampleL(leatherPx, x - 1, y - 1) + 2 * sampleL(leatherPx, x - 1, y) + sampleL(leatherPx, x - 1, y + 1));
      const ldy =
        sampleL(leatherPx, x - 1, y + 1) + 2 * sampleL(leatherPx, x, y + 1) + sampleL(leatherPx, x + 1, y + 1) -
        (sampleL(leatherPx, x - 1, y - 1) + 2 * sampleL(leatherPx, x, y - 1) + sampleL(leatherPx, x + 1, y - 1));

      // Calligraphy + harakat gradient
      const cdx =
        sampleL(calligPx, x + 1, y - 1) + 2 * sampleL(calligPx, x + 1, y) + sampleL(calligPx, x + 1, y + 1) -
        (sampleL(calligPx, x - 1, y - 1) + 2 * sampleL(calligPx, x - 1, y) + sampleL(calligPx, x - 1, y + 1));
      const cdy =
        sampleL(calligPx, x - 1, y + 1) + 2 * sampleL(calligPx, x, y + 1) + sampleL(calligPx, x + 1, y + 1) -
        (sampleL(calligPx, x - 1, y - 1) + 2 * sampleL(calligPx, x, y - 1) + sampleL(calligPx, x + 1, y - 1));

      // Dampen leather creases inside the hot-stamped / debossed lettering floor
      const lWeight = 1 - cMask * (isDebossed ? 0.78 : 0.65);
      let nx = -(ldx * leatherSlope * lWeight + cdx * calligSlope);
      let ny = ldy * leatherSlope * lWeight + cdy * calligSlope;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      nData[i] = Math.round((nx * 0.5 + 0.5) * 255);
      nData[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nData[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nData[i + 3] = 255;
    }
  }

  // Roughness: hot-debossed floor slightly burnished (~0.44); raised foil satin (~0.32)
  rCtx.save();
  rCtx.fillStyle = isDebossed ? '#707070' : '#505050';
  rCtx.strokeStyle = isDebossed ? '#707070' : '#505050';
  drawLines(rCtx, isDebossed ? 2.5 : 0);
  rCtx.restore();

  // Build inverted stencil cutout mask (white = solid leather, black = pierced letter+harakat opening)
  const cutoutCanvas = document.createElement('canvas');
  cutoutCanvas.width = size;
  cutoutCanvas.height = size;
  const coCtx = cutoutCanvas.getContext('2d')!;
  coCtx.fillStyle = '#ffffff';
  coCtx.fillRect(0, 0, size, size);
  coCtx.fillStyle = '#000000';
  coCtx.strokeStyle = '#000000';
  drawLines(coCtx, 3.2);
  // Guarantee a pure white border so ClampToEdgeWrapping never clips outer scalloped heart lobes
  coCtx.strokeStyle = '#ffffff';
  coCtx.lineWidth = 24;
  coCtx.strokeRect(0, 0, size, size);

  // Build channel-0 pierced albedo texture (exact same leather+shading, real alpha=0 punched inside letters+harakat)
  const piercedCanvas = document.createElement('canvas');
  piercedCanvas.width = size;
  piercedCanvas.height = size;
  const pCtx = piercedCanvas.getContext('2d')!;
  pCtx.drawImage(albedoCanvas, 0, 0);
  pCtx.save();
  pCtx.globalCompositeOperation = 'destination-out';
  pCtx.fillStyle = '#000000';
  pCtx.strokeStyle = '#000000';
  drawLines(pCtx, 3.2);
  pCtx.restore();

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const piercedMap = new THREE.CanvasTexture(piercedCanvas);
  piercedMap.colorSpace = THREE.SRGBColorSpace;
  piercedMap.anisotropy = maxAnisotropy;

  const normalMap = new THREE.DataTexture(nData, size, size, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.anisotropy = maxAnisotropy;
  normalMap.flipY = true; // Matches CanvasTexture UV orientation on heart puff
  normalMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const cutoutAlphaMap = new THREE.CanvasTexture(cutoutCanvas);
  cutoutAlphaMap.colorSpace = THREE.NoColorSpace;
  cutoutAlphaMap.wrapS = THREE.ClampToEdgeWrapping;
  cutoutAlphaMap.wrapT = THREE.ClampToEdgeWrapping;
  cutoutAlphaMap.anisotropy = maxAnisotropy;
  cutoutAlphaMap.flipY = true;
  cutoutAlphaMap.needsUpdate = true;

  return {
    map,
    normalMap,
    bumpMap,
    roughnessMap,
    cutoutAlphaMap,
    piercedMap,
    cutoutCanvas,
    dispose: () => {
      map.dispose();
      piercedMap.dispose();
      normalMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      cutoutAlphaMap.dispose();
    },
  };
}

export interface CavityWallParams {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** Base front Z of heartPuff (before dome displacement). */
  zFrontBase: number;
  /** Target bottom floor Z where the cavity wall stops (or back face for 'all'). */
  zFloor: number;
  /** Heart puff dome parameters so wall lip tracks the curved pillow face seamlessly. */
  domeCenterY: number;
  domeHalfW: number;
  domeHalfH: number;
  domeStrength: number;
  /** True when piercing straight through to the rear open face ('all'). */
  isThroughCut: boolean;
  /** Contour sampling grid resolution (higher = smoother zoom-in curves). */
  resolution?: number;
}

/**
 * Generates a solid, continuous, watertight 3D inner cavity wall tunnel (بطن التجويفة)
 * directly from the Arabic calligraphy + harakat cutout mask using smoothed sub-pixel
 * Marching Squares. Completely eliminates hollow paper-thin gaps between stacked layers.
 */
export function buildCalligraphyCavityWallGeometry(
  cutoutCanvas: HTMLCanvasElement,
  params: CavityWallParams
): THREE.BufferGeometry {
  const res = params.resolution ?? 260;
  const w = res;
  const h = res;

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = w;
  sampleCanvas.height = h;
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })!;
  sCtx.fillStyle = '#ffffff';
  sCtx.fillRect(0, 0, w, h);
  sCtx.drawImage(cutoutCanvas, 0, 0, w, h);
  const raw = sCtx.getImageData(0, 0, w, h).data;

  // Normalize scalar field: 1.0 = solid leather, 0.0 = pierced hole
  const f0 = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    f0[i] = raw[i * 4] / 255;
  }

  // Light separable 3-tap box blur pass so curved Arabic strokes & harakat produce buttery-smooth walls
  const tmp = new Float32Array(w * h);
  const field = new Float32Array(w * h);
  for (let r = 0; r < h; r++) {
    const row = r * w;
    for (let c = 0; c < w; c++) {
      const l = Math.max(0, c - 1);
      const ri = Math.min(w - 1, c + 1);
      tmp[row + c] = f0[row + l] * 0.25 + f0[row + c] * 0.5 + f0[row + ri] * 0.25;
    }
  }
  for (let r = 0; r < h; r++) {
    const up = Math.max(0, r - 1) * w;
    const mid = r * w;
    const dn = Math.min(h - 1, r + 1) * w;
    for (let c = 0; c < w; c++) {
      field[mid + c] = tmp[up + c] * 0.25 + tmp[mid + c] * 0.5 + tmp[dn + c] * 0.25;
    }
  }

  const iso = 0.5;
  const spanX = params.maxX - params.minX || 1;
  const spanY = params.maxY - params.minY || 1;
  const worldX = (c: number) => params.minX + (c / (w - 1)) * spanX;
  const worldY = (r: number) => params.maxY - (r / (h - 1)) * spanY;

  const evalDomeZ = (x: number, y: number) => {
    const dx = x / Math.max(0.1, params.domeHalfW);
    const dy = (y - params.domeCenterY) / Math.max(0.1, params.domeHalfH);
    const r2 = Math.min(1, dx * dx + dy * dy);
    return Math.max(0, Math.cos(r2 * Math.PI * 0.48) * params.domeStrength);
  };

  // Sample smoothed field gradient in grid space for exact inward cavity normal
  const sampleField = (r: number, c: number) => {
    const rr = Math.max(0, Math.min(h - 1, Math.round(r)));
    const cc = Math.max(0, Math.min(w - 1, Math.round(c)));
    return field[rr * w + cc];
  };

  const interp = (
    v1: number,
    v2: number,
    c1: number,
    r1: number,
    c2: number,
    r2: number
  ): [number, number] => {
    const d = v2 - v1;
    const t = Math.abs(d) < 1e-5 ? 0.5 : (iso - v1) / d;
    const tt = Math.max(0, Math.min(1, t));
    return [c1 + (c2 - c1) * tt, r1 + (r2 - r1) * tt];
  };

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];

  // Rich depth AO gradient: bright near front cut lip, deeply shaded near cavity floor
  const topR = 0.96, topG = 0.92, topB = 0.92;
  const botR = params.isThroughCut ? 0.62 : 0.4;
  const botG = params.isThroughCut ? 0.56 : 0.33;
  const botB = params.isThroughCut ? 0.58 : 0.35;

  // Flush lip seating: tuck wall 0.002 units BEHIND front face so it NEVER protrudes past the leather surface
  const nudgeSolid = 0.002;
  const zFrontLipPad = -0.002;
  const zFloorPad = params.isThroughCut ? 0.002 : 0.0;

  const pushSegmentQuad = (a: [number, number], b: [number, number]) => {
    const midC = (a[0] + b[0]) * 0.5;
    const midR = (a[1] + b[1]) * 0.5;

    let ax = worldX(a[0]);
    let ay = worldY(a[1]);
    let bx = worldX(b[0]);
    let by = worldY(b[1]);

    // Edge tangent in world XY
    const tx = bx - ax;
    const ty = by - ay;
    const tLen = Math.hypot(tx, ty);
    if (tLen < 1e-5) return;

    // Gradient pointing toward SOLID (increasing field) => inward wall normal points into HOLE (-grad)
    const gx = sampleField(midR, midC + 1) - sampleField(midR, midC - 1);
    const gyCanvas = sampleField(midR + 1, midC) - sampleField(midR - 1, midC);
    // Flip Y gradient because canvas row increases downward while world Y increases upward
    const gxW = -gx;
    const gyW = gyCanvas;
    let nx = gxW;
    let ny = gyW;
    const nLen = Math.hypot(nx, ny);
    if (nLen > 1e-5) {
      nx /= nLen;
      ny /= nLen;
    } else {
      // Fallback perpendicular to segment
      nx = -ty / tLen;
      ny = tx / tLen;
    }

    // Tuck slightly toward solid material (opposite of hole normal) so cut lip overlaps tightly
    ax -= nx * nudgeSolid;
    ay -= ny * nudgeSolid;
    bx -= nx * nudgeSolid;
    by -= ny * nudgeSolid;

    // Guarantee consistent CCW winding so front-face normal matches (nx, ny, 0)
    const crossZ = (bx - ax) * ny - (by - ay) * nx;
    if (crossZ < 0) {
      const tmpX = ax; ax = bx; bx = tmpX;
      const tmpY = ay; ay = by; by = tmpY;
    }

    const zaFront = params.zFrontBase + evalDomeZ(ax, ay) + zFrontLipPad;
    const zbFront = params.zFrontBase + evalDomeZ(bx, by) + zFrontLipPad;
    const zBack = Math.min(Math.min(zaFront, zbFront) - 0.005, params.zFloor + zFloorPad);

    // Simple world-scaled UV coordinates for leather micro-grain along the inner wall
    const uA = (ax + ay) * 0.55;
    const uB = (bx + by) * 0.55;
    const vTop = 1.0;
    const vBot = 0.0;

    // Quad = two triangles: (aF, bF, bB) and (aF, bB, aB)
    positions.push(
      ax, ay, zaFront,
      bx, by, zbFront,
      bx, by, zBack,
      ax, ay, zaFront,
      bx, by, zBack,
      ax, ay, zBack
    );
    normals.push(
      nx, ny, 0,
      nx, ny, 0,
      nx, ny, 0,
      nx, ny, 0,
      nx, ny, 0,
      nx, ny, 0
    );
    uvs.push(
      uA, vTop,
      uB, vTop,
      uB, vBot,
      uA, vTop,
      uB, vBot,
      uA, vBot
    );
    colors.push(
      topR, topG, topB,
      topR, topG, topB,
      botR, botG, botB,
      topR, topG, topB,
      botR, botG, botB,
      botR, botG, botB
    );
  };

  // Standard 16-case Marching Squares contour extraction (edges: 0=top, 1=right, 2=bottom, 3=left)
  for (let r = 0; r < h - 1; r++) {
    for (let c = 0; c < w - 1; c++) {
      const tl = field[r * w + c];
      const tr = field[r * w + (c + 1)];
      const br = field[(r + 1) * w + (c + 1)];
      const bl = field[(r + 1) * w + c];

      const mask =
        (tl >= iso ? 8 : 0) |
        (tr >= iso ? 4 : 0) |
        (br >= iso ? 2 : 0) |
        (bl >= iso ? 1 : 0);
      if (mask === 0 || mask === 15) continue;

      const eTop = () => interp(tl, tr, c, r, c + 1, r);
      const eRight = () => interp(tr, br, c + 1, r, c + 1, r + 1);
      const eBottom = () => interp(bl, br, c, r + 1, c + 1, r + 1);
      const eLeft = () => interp(tl, bl, c, r, c, r + 1);

      switch (mask) {
        case 1:
        case 14:
          pushSegmentQuad(eLeft(), eBottom());
          break;
        case 2:
        case 13:
          pushSegmentQuad(eBottom(), eRight());
          break;
        case 3:
        case 12:
          pushSegmentQuad(eLeft(), eRight());
          break;
        case 4:
        case 11:
          pushSegmentQuad(eTop(), eRight());
          break;
        case 5: {
          const avg = (tl + tr + br + bl) * 0.25;
          if (avg >= iso) {
            pushSegmentQuad(eLeft(), eTop());
            pushSegmentQuad(eBottom(), eRight());
          } else {
            pushSegmentQuad(eLeft(), eBottom());
            pushSegmentQuad(eTop(), eRight());
          }
          break;
        }
        case 6:
        case 9:
          pushSegmentQuad(eTop(), eBottom());
          break;
        case 7:
        case 8:
          pushSegmentQuad(eLeft(), eTop());
          break;
        case 10: {
          const avg = (tl + tr + br + bl) * 0.25;
          if (avg >= iso) {
            pushSegmentQuad(eLeft(), eBottom());
            pushSegmentQuad(eTop(), eRight());
          } else {
            pushSegmentQuad(eLeft(), eTop());
            pushSegmentQuad(eBottom(), eRight());
          }
          break;
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uvs.slice(), 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates crisp blind-debossed clock dial texture for the Makkah Clock Tower.
 */
export function createClockDialTexture(
  palette: LeatherPalette,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = palette.skylineSecondaryHex;
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;

  // Outer engraved bezel ring
  ctx.strokeStyle = palette.skylineLineHex;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
  ctx.stroke();

  // Hour tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const inner = i % 3 === 0 ? r * 0.63 : r * 0.72;
    ctx.lineWidth = i % 3 === 0 ? 6 : 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
    ctx.stroke();
  }

  // Clock hands (10:10 classic luxury watch pose)
  ctx.lineCap = 'round';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx - r * 0.4, cy - r * 0.25);
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + r * 0.48, cy - r * 0.32);
  ctx.stroke();

  ctx.fillStyle = palette.skylineLineHex;
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates honed travertine stone texture for the subtle studio plinth.
 */
export function createTravertineTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const rand = mulberry32(8913);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E8E2D8';
  ctx.fillRect(0, 0, size, size);

  // Subtle sedimentary horizontal veins
  for (let i = 0; i < 65; i++) {
    const y = rand() * size;
    const h = 1 + rand() * 8;
    const tone = rand() > 0.5 ? 'rgba(255,252,247,0.32)' : 'rgba(168,154,136,0.16)';
    ctx.fillStyle = tone;
    ctx.fillRect(0, y, size, h);
  }

  // Fine mineral pores
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 14;
    const h = 0.8 + rand() * 1.8;
    ctx.fillStyle = 'rgba(128,114,96,0.16)';
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Soft radial ground contact shadow texture beneath the hanging/displayed keychain.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(28, 25, 23, 0.34)');
  g.addColorStop(0.5, 'rgba(28, 25, 23, 0.14)');
  g.addColorStop(1, 'rgba(28, 25, 23, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

/**
 * Downloads either the 1024×1024 grayscale heightmap or tangent-space normal map as PNG.
 */
export function downloadReliefCanvasAsPng(canvas: HTMLCanvasElement, fileName: string): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

/**
 * Projects triplanar box UVs (+ uv1 for crevice AO) in physical world units so narrow
 * straps, curved loops, extruded edges, locking heads, and collars all share crisp,
 * non-stretched millimeter leather relief matching the main keychain body.
 */
export function applyBoxLeatherUVs(
  geometry: THREE.BufferGeometry,
  worldSpan = KEYCHAIN_WORLD_WIDTH
): void {
  const pos = geometry.attributes.position;
  if (!pos) return;
  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
  }
  const nrm = geometry.attributes.normal;
  const invSpan = 1 / Math.max(0.1, worldSpan);
  const uv = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(nrm ? nrm.getX(i) : 0);
    const ay = Math.abs(nrm ? nrm.getY(i) : 0);
    const az = Math.abs(nrm ? nrm.getZ(i) : 1);

    if (az >= ax && az >= ay) {
      // Front / back faces
      uv[i * 2] = (x + worldSpan * 0.5) * invSpan;
      uv[i * 2 + 1] = (y + worldSpan * 0.5) * invSpan;
    } else if (ax >= ay) {
      // Left / right thickness sides
      uv[i * 2] = (z + worldSpan * 0.5) * invSpan;
      uv[i * 2 + 1] = (y + worldSpan * 0.5) * invSpan;
    } else {
      // Top / bottom curved arches and caps
      uv[i * 2] = (x + worldSpan * 0.5) * invSpan;
      uv[i * 2 + 1] = (z + worldSpan * 0.5) * invSpan;
    }
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('uv1', new THREE.BufferAttribute(uv.slice(), 2));
}
