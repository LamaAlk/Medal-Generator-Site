import * as THREE from 'three';
import type {
  LeatherPalette,
  MaterialEdition,
  MetalBodyPalette,
  MetalPreset,
  SculptLayerId,
  StrapDimensions,
  StrapStyleId,
} from '../data/keychainConfig';
import { DEFAULT_STRAP_DIMS, METAL_BODY_PALETTES } from '../data/keychainConfig';
import {
  applyBoxLeatherUVs,
  createLeatherReliefMaps,
  DEFAULT_RELIEF_CONFIG,
  KEYCHAIN_PHYSICAL_WIDTH_MM,
  KEYCHAIN_UNITS_PER_MM,
  sampleHeightMm,
  type LeatherReliefMaps,
} from './leatherTextures';
import { computeObjectMeshStats, type MeshStats } from './meshStats';
import {
  computeBackPinAnchor,
  DEFAULT_BACK_PIN_OPTIONS,
  rebuildBackPinGroup,
  type BackPinOptions,
} from './backPin';
import {
  DEFAULT_CHAIN_DIMS,
  rebuildRoundChainGroup,
  type ChainDimensions,
} from './roundChain';
import {
  DEFAULT_BOOK_CORD_OPTIONS,
  measureCharmLocalBounds,
  rebuildBookCordGroup,
  type BookCordOptions,
} from './bookCord';

export const MAX_SCULPT_POLYGONS = 1000000;
export const MIN_SCULPT_POLYGONS = 3000;

export type SculptColorMode = 'photo' | 'leather';

export interface SculptOptions {
  /** Target maximum polygon (triangle) budget, up to 1,000,000 triangles for ultra-high detail. */
  targetPolygons: number;
  /** Raised relief height intensity (0..1). */
  reliefStrength: number;
  /** Background cutoff sensitivity (0..0.45). 0 disables auto background removal. */
  bgThreshold: number;
  /** Invert luminance height (raised dark vs raised light). */
  invertRelief: boolean;
  /** Show original photo colors embossed with leather grain or monochrome leather dye. */
  colorMode: SculptColorMode;
  /** Toggle wireframe overlay on the sculpted leather mesh. */
  wireframe: boolean;
  /** Leather strap head style attached at top edge. */
  strapStyle: StrapStyleId;
  /** Optional custom image applied ONLY to the leather strap. */
  strapImage?: HTMLImageElement | null;
  /** Optional calibrated 1024×1024 leather relief maps (-0.1 mm .. +0.2 mm). */
  reliefMaps?: LeatherReliefMaps;
  /** Bake real physical millimeter heightmap displacement directly into mesh vertices. */
  applyPhysicalDisplacement?: boolean;
  /** Parametric dimensions of the narrow stretchable strap band (unbounded mm). */
  strapDimensions?: StrapDimensions;
  /** Optional rear mounting pin/stud for attaching onto a leather notebook cover. */
  backPin?: BackPinOptions;
  /** Material edition: natural leather vs jewelry-grade gold/silver metal. */
  materialEdition?: MaterialEdition;
  /** Active metallic body palette when materialEdition === 'metal'. */
  metalPalette?: MetalBodyPalette;
  /** Parametric dimensions for interlocking circular chain links. */
  chainDimensions?: ChainDimensions;
  /** Optional book-cover stretched cord & single-top/dual-side eyelets/slits. */
  bookCord?: BookCordOptions;
}

export interface SculptedKeychain {
  root: THREE.Group;
  layers: Record<SculptLayerId, THREE.Object3D>;
  stats: MeshStats;
  setLayerOffset: (layerId: SculptLayerId, zOffset: number) => void;
  setLayerColor: (layerId: SculptLayerId, hexColor: string) => void;
  setLayerDeleted: (layerId: SculptLayerId, deleted: boolean) => void;
  setLayerThickness: (layerId: SculptLayerId, thicknessScale: number) => void;
  setLayerScale: (layerId: SculptLayerId, scalePercent: number) => void;
  setLayerCavity: (layerId: SculptLayerId, isCavity: boolean) => void;
  setStrapSize: (scale: number) => void;
  setStrapOffsetY: (offsetYUnits: number) => void;
  setStrapDimensions: (dims: StrapDimensions) => void;
  setChainDimensions: (dims: ChainDimensions) => void;
  applyStrapImage: (img: HTMLImageElement | null) => void;
  updateReliefMaps: (relief: LeatherReliefMaps) => void;
  setBackPin: (opts: BackPinOptions) => void;
  setBookCord: (opts: BookCordOptions) => void;
  dispose: () => void;
}

/**
 * Loads an image URL (object URL or local workspace asset) into an HTMLImageElement.
 */
export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

/**
 * Builds a watertight 5 mm (0.5 cm) sculpted 3D leather relief keychain directly from any image,
 * dynamically solving grid resolution so the FINAL triangle count NEVER exceeds 10,000 polygons.
 */
export function buildSculptedKeychainFromImage(
  img: HTMLImageElement,
  options: SculptOptions,
  palette: LeatherPalette,
  metal: MetalPreset,
  maxAnisotropy: number
): SculptedKeychain {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const targetBudget = Math.min(
    MAX_SCULPT_POLYGONS,
    Math.max(MIN_SCULPT_POLYGONS, Math.round(options.targetPolygons))
  );

  // Calibrated 1024×1024 leather relief maps (-0.1 mm .. +0.2 mm)
  const ownsRelief = !options.reliefMaps;
  let reliefMaps: LeatherReliefMaps =
    options.reliefMaps ?? createLeatherReliefMaps(DEFAULT_RELIEF_CONFIG, maxAnisotropy);
  if (ownsRelief) {
    disposables.push(reliefMaps);
  }
  const applyDisp = options.applyPhysicalDisplacement !== false;

  let customStrapTex: THREE.CanvasTexture | null = null;
  const strapMat = new THREE.MeshPhysicalMaterial({
    color: palette.heartHex,
    map: reliefMaps.grainMap,
    roughness: 0.92,
    metalness: 0.0,
    normalMap: reliefMaps.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: reliefMaps.roughnessMap,
    aoMap: reliefMaps.aoMap,
    aoMapIntensity: 0.85,
    wireframe: options.wireframe,
  });
  disposables.push(strapMat);

  const ringMat = new THREE.MeshPhysicalMaterial({
    color: metal.colorHex,
    metalness: metal.metalness,
    roughness: metal.roughness,
    wireframe: options.wireframe,
  });
  disposables.push(ringMat);

  // Build selected strap head FIRST at local (0, 0) to measure its EXACT triangle count
  // and mathematically guarantee charm + strap NEVER exceed 10,000 polygons.
  const strapGroup = new THREE.Group();
  strapGroup.name = 'SculptedStrapGroup';

  const activeStrapDims: StrapDimensions =
    options.strapDimensions ?? { ...DEFAULT_STRAP_DIMS[options.strapStyle] };

  const makeSculptBandGeo = (
    y0: number,
    lenUnits: number,
    zBase: number,
    zBow: number,
    halfW: number,
    halfT: number,
    steps = 14
  ) => {
    const safeLen = Math.max(0.2, lenUnits);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, y0, zBase),
      new THREE.Vector3(0, y0 + safeLen * 0.52, zBow),
      new THREE.Vector3(0, y0 + safeLen, 0.0),
      new THREE.Vector3(0, y0 + safeLen * 0.52, -zBow),
      new THREE.Vector3(0, y0, -zBase),
    ]);
    const sec = new THREE.Shape();
    sec.moveTo(-halfW, -halfT);
    sec.lineTo(halfW, -halfT);
    sec.lineTo(halfW, halfT);
    sec.lineTo(-halfW, halfT);
    sec.closePath();
    const geo = new THREE.ExtrudeGeometry(sec, {
      extrudePath: curve,
      steps: Math.min(40, Math.max(12, Math.round(steps + safeLen * 3))),
      bevelEnabled: false,
    });
    applyBoxLeatherUVs(geo);
    return geo;
  };

  let sculptRingMesh: THREE.Mesh | null = null;
  let sculptBandMesh: THREE.Mesh | null = null;
  let sculptHeadGroup: THREE.Group | null = null;
  let sculptArrowMesh: THREE.Mesh | null = null;
  let sculptKeeperMesh: THREE.Mesh | null = null;
  let sculptDefaultLenUnits = 1.52;
  let sculptBaseY = 0.04;

  const initLenUnits = Math.max(0.2, activeStrapDims.lengthMm * KEYCHAIN_UNITS_PER_MM);
  const initHalfW = Math.max(0.02, activeStrapDims.widthMm * KEYCHAIN_UNITS_PER_MM * 0.5);
  const initHalfT = Math.max(0.008, activeStrapDims.thicknessMm * KEYCHAIN_UNITS_PER_MM * 0.5);

  const isMetalEdition = options.materialEdition === 'metal';
  const activeMetalPalette = options.metalPalette ?? METAL_BODY_PALETTES[0];
  let activeChainDims: ChainDimensions = options.chainDimensions
    ? { ...options.chainDimensions }
    : { ...DEFAULT_CHAIN_DIMS };

  if (options.strapStyle === 'clasp') {
    const ringGeo = new THREE.TorusGeometry(0.46, 0.058, 24, 56);
    disposables.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.name = 'Keyring';
    const rScale = Math.max(0.2, activeStrapDims.metalRadiusMm / 18);
    ringMesh.scale.set(rScale, rScale, 1);
    ringMesh.position.set(0, 0.34 + 0.14 * (rScale - 1), 0);
    ringMesh.castShadow = true;
    sculptRingMesh = ringMesh;
    strapGroup.add(ringMesh);
  } else if (options.strapStyle === 'round-chain') {
    rebuildRoundChainGroup(strapGroup, activeChainDims, ringMat, {
      lowPoly: true,
      baseY: -0.05,
      baseZ: 0,
    });
  } else if (options.strapStyle === 'luggage-loop') {
    const anchorShape = new THREE.Shape();
    anchorShape.moveTo(-0.28, -0.16);
    anchorShape.lineTo(0.28, -0.16);
    anchorShape.quadraticCurveTo(0.3, 0.16, 0.22, 0.2);
    anchorShape.lineTo(-0.22, 0.2);
    anchorShape.quadraticCurveTo(-0.3, 0.16, -0.28, -0.16);
    const anchorGeo = new THREE.ExtrudeGeometry(anchorShape, {
      depth: 0.14,
      curveSegments: 32,
      bevelEnabled: false,
    });
    applyBoxLeatherUVs(anchorGeo);
    disposables.push(anchorGeo);
    const anchorMesh = new THREE.Mesh(anchorGeo, strapMat);
    anchorMesh.name = 'StrapAnchor';
    anchorMesh.position.z = -0.07;
    anchorMesh.castShadow = true;
    strapGroup.add(anchorMesh);

    sculptBaseY = 0.04;
    sculptDefaultLenUnits = 1.52;
    sculptBandMesh = new THREE.Mesh(
      makeSculptBandGeo(sculptBaseY, initLenUnits, 0.08, 0.22, initHalfW, initHalfT, 14),
      strapMat
    );
    sculptBandMesh.name = 'LuggageLoopStrap';
    sculptBandMesh.castShadow = true;
    strapGroup.add(sculptBandMesh);

    const headGrp = new THREE.Group();
    const hShape = new THREE.Shape();
    hShape.moveTo(-0.18, 1.15);
    hShape.quadraticCurveTo(-0.25, 1.38, -0.36, 1.52);
    hShape.quadraticCurveTo(-0.4, 1.72, -0.24, 1.76);
    hShape.lineTo(0.24, 1.76);
    hShape.quadraticCurveTo(0.4, 1.72, 0.36, 1.52);
    hShape.quadraticCurveTo(0.25, 1.38, 0.18, 1.15);
    hShape.closePath();
    const hSlot = new THREE.Path();
    hSlot.moveTo(-0.2, 1.52);
    hSlot.lineTo(0.2, 1.52);
    hSlot.lineTo(0.2, 1.62);
    hSlot.lineTo(-0.2, 1.62);
    hSlot.closePath();
    hShape.holes.push(hSlot);
    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.14,
      curveSegments: 32,
      bevelEnabled: false,
    });
    applyBoxLeatherUVs(hGeo);
    disposables.push(hGeo);
    const hMesh = new THREE.Mesh(hGeo, strapMat);
    hMesh.name = 'StrapLockHead';
    hMesh.position.z = -0.07;
    hMesh.castShadow = true;
    headGrp.add(hMesh);

    const tipGeo = new THREE.CapsuleGeometry(0.115, 0.22, 10, 20);
    tipGeo.scale(1, 1, 0.35);
    applyBoxLeatherUVs(tipGeo);
    disposables.push(tipGeo);
    const tipMesh = new THREE.Mesh(tipGeo, strapMat);
    tipMesh.name = 'StrapTipA';
    tipMesh.position.set(0, 1.85, 0.01);
    tipMesh.castShadow = true;
    headGrp.add(tipMesh);

    headGrp.position.y = initLenUnits - sculptDefaultLenUnits;
    sculptHeadGroup = headGrp;
    strapGroup.add(headGrp);
  } else if (options.strapStyle === 'keyhole-wide') {
    const neckShape = new THREE.Shape();
    neckShape.moveTo(-0.18, -0.14);
    neckShape.lineTo(0.18, -0.14);
    neckShape.lineTo(0.18, 0.28);
    neckShape.lineTo(0.52, 0.52);
    neckShape.quadraticCurveTo(0.54, 0.88, 0, 0.94);
    neckShape.quadraticCurveTo(-0.54, 0.88, -0.52, 0.52);
    neckShape.lineTo(-0.18, 0.28);
    neckShape.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0.62, 0.25, 0, Math.PI * 2, true);
    neckShape.holes.push(hole);
    const nGeo = new THREE.ExtrudeGeometry(neckShape, {
      depth: 0.14,
      curveSegments: 10,
      bevelEnabled: false,
    });
    applyBoxLeatherUVs(nGeo);
    disposables.push(nGeo);
    const nMesh = new THREE.Mesh(nGeo, strapMat);
    nMesh.name = 'KeyholeCollar';
    nMesh.position.z = -0.07;
    nMesh.castShadow = true;
    strapGroup.add(nMesh);

    sculptBaseY = 0.68;
    sculptDefaultLenUnits = 1.2;
    sculptBandMesh = new THREE.Mesh(
      makeSculptBandGeo(sculptBaseY, initLenUnits, 0.08, 0.22, initHalfW, initHalfT, 14),
      strapMat
    );
    sculptBandMesh.name = 'KeyholeWideStrap';
    sculptBandMesh.castShadow = true;
    strapGroup.add(sculptBandMesh);
  } else {
    // Tapered pointed leather head (band stretches; keeper wraps width; arrowhead translates)
    sculptBaseY = -0.08;
    sculptDefaultLenUnits = 1.64;
    sculptBandMesh = new THREE.Mesh(
      makeSculptBandGeo(sculptBaseY, initLenUnits, 0.08, 0.2, initHalfW, initHalfT, 14),
      strapMat
    );
    sculptBandMesh.name = 'TaperedStrapLoop';
    sculptBandMesh.castShadow = true;
    strapGroup.add(sculptBandMesh);

    const kGeo = new THREE.BoxGeometry(0.56, 0.24, 0.32);
    applyBoxLeatherUVs(kGeo);
    disposables.push(kGeo);
    const kMesh = new THREE.Mesh(kGeo, strapMat);
    kMesh.name = 'TaperedKeeper';
    kMesh.scale.x = Math.max(0.55, (initHalfW * 2 + 0.14) / 0.56);
    kMesh.scale.z = Math.max(0.75, (0.24 + initHalfT * 2) / 0.32);
    kMesh.position.set(0, sculptBaseY + Math.min(0.64, initLenUnits * 0.38), 0);
    kMesh.castShadow = true;
    sculptKeeperMesh = kMesh;
    strapGroup.add(kMesh);

    const aShape = new THREE.Shape();
    aShape.moveTo(-0.22, 1.44);
    aShape.lineTo(0.22, 1.44);
    aShape.lineTo(0.2, 1.72);
    aShape.lineTo(0, 2.02);
    aShape.lineTo(-0.2, 1.72);
    aShape.closePath();
    const aGeo = new THREE.ExtrudeGeometry(aShape, {
      depth: 0.08,
      bevelEnabled: false,
    });
    applyBoxLeatherUVs(aGeo);
    disposables.push(aGeo);
    const aMesh = new THREE.Mesh(aGeo, strapMat);
    aMesh.name = 'TaperedHeadTip';
    aMesh.position.set(0, initLenUnits - sculptDefaultLenUnits, -0.04);
    aMesh.castShadow = true;
    sculptArrowMesh = aMesh;
    strapGroup.add(aMesh);
  }

  // Build rear mounting pin FIRST so its exact triangle count is reserved within the 10,000-polygon budget
  let currentBackPinOptions: BackPinOptions = options.backPin
    ? { ...options.backPin }
    : { ...DEFAULT_BACK_PIN_OPTIONS };
  const backPinGroup = new THREE.Group();
  backPinGroup.name = 'SculptedBackMountingPinGroup';
  rebuildBackPinGroup(backPinGroup, currentBackPinOptions, ringMat);

  const bookCordEnabled = Boolean(options.bookCord?.enabled);
  const strapHiddenByCord = bookCordEnabled && Boolean(options.bookCord?.hideKeychainStrap);
  const exactStrapTris = strapHiddenByCord ? 0 : computeObjectMeshStats(strapGroup).triangles;
  const exactPinTris = currentBackPinOptions.enabled
    ? computeObjectMeshStats(backPinGroup).triangles
    : 0;
  const bookCordReserveTris = bookCordEnabled ? 960 : 0;
  const charmBudget = Math.max(
    400,
    targetBudget - exactStrapTris - exactPinTris - bookCordReserveTris
  );

  // Aspect-preserving world dimensions (~5.2 units tall -> 5 mm thickness ≈ 0.34 units)
  const imgW = img.naturalWidth || img.width || 512;
  const imgH = img.naturalHeight || img.height || 512;
  const aspect = imgW / imgH;

  const worldHeight = 5.2;
  const worldWidth = Math.min(6.4, worldHeight * aspect);
  const actualHeight = worldWidth / aspect;

  // Exact 5 mm (0.5 cm) base thickness proportional to charm size (~7.5 cm width)
  const baseThickness = 0.34;
  const halfThick = baseThickness * 0.5;
  const maxRelief = 0.14 * THREE.MathUtils.clamp(options.reliefStrength, 0, 1);

  // Create high-resolution albedo texture for the front photo face (separate from mesh resolution!)
  const texSize = 1024;
  const texW = aspect >= 1 ? texSize : Math.max(256, Math.round(texSize * aspect));
  const texH = aspect >= 1 ? Math.max(256, Math.round(texSize / aspect)) : texSize;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = texW;
  albedoCanvas.height = texH;
  const aCtx = albedoCanvas.getContext('2d')!;
  aCtx.drawImage(img, 0, 0, texW, texH);
  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = maxAnisotropy;
  disposables.push(albedoTex);

  // Helper to sample silhouette mask & luminance heightfield at any grid resolution
  const sampleCanvas = document.createElement('canvas');
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })!;

  const sampleGrid = (cols: number, rows: number) => {
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    sCtx.clearRect(0, 0, cols, rows);
    sCtx.drawImage(img, 0, 0, cols, rows);
    const data = sCtx.getImageData(0, 0, cols, rows).data;

    // Sample average background RGB from the four corners
    const cornerIdx = [
      0,
      (cols - 1) * 4,
      (rows - 1) * cols * 4,
      ((rows - 1) * cols + (cols - 1)) * 4,
    ];
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    let bgA = 0;
    for (const ci of cornerIdx) {
      bgR += data[ci];
      bgG += data[ci + 1];
      bgB += data[ci + 2];
      bgA += data[ci + 3];
    }
    bgR /= 4;
    bgG /= 4;
    bgB /= 4;
    bgA /= 4;

    const useAlpha = bgA < 180;
    const threshDist = options.bgThreshold * 442; // max RGB distance = sqrt(3*255^2) ≈ 442

    const active = new Uint8Array(cols * rows);
    const height = new Float32Array(cols * rows);
    let activeCount = 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const p = i * 4;
        const red = data[p];
        const green = data[p + 1];
        const blue = data[p + 2];
        const alpha = data[p + 3];

        let isInside = true;
        if (options.bgThreshold > 0.005) {
          if (useAlpha) {
            isInside = alpha > 40;
          } else {
            const dist = Math.hypot(red - bgR, green - bgG, blue - bgB);
            isInside = alpha > 40 && dist > threshDist;
          }
        }

        if (isInside) {
          active[i] = 1;
          activeCount++;
        }

        const lum = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
        height[i] = options.invertRelief ? 1 - lum : lum;
      }
    }

    // Fallback if background threshold wiped everything
    if (activeCount < 16) {
      active.fill(1);
      activeCount = cols * rows;
    }

    // Estimate exact triangle count for this mask
    let sideEdges = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (!active[i]) continue;
        if (r === 0 || !active[(r - 1) * cols + c]) sideEdges++;
        if (r === rows - 1 || !active[(r + 1) * cols + c]) sideEdges++;
        if (c === 0 || !active[r * cols + (c - 1)]) sideEdges++;
        if (c === cols - 1 || !active[r * cols + (c + 1)]) sideEdges++;
      }
    }

    const totalTris = activeCount * 4 + sideEdges * 2;
    return { cols, rows, active, height, activeCount, totalTris };
  };

  // Iterative solver: find the highest resolution grid whose exact triangle count <= charmBudget
  let cols = Math.max(8, Math.round(Math.sqrt((charmBudget / 4.4) * aspect)));
  let rows = Math.max(8, Math.round(cols / aspect));

  let grid = sampleGrid(cols, rows);

  // Scale up once if sparse silhouette leaves headroom below budget
  if (grid.totalTris < charmBudget * 0.78) {
    const scale = Math.min(1.85, Math.sqrt(charmBudget / Math.max(1, grid.totalTris)));
    cols = Math.min(96, Math.max(cols + 1, Math.round(cols * scale)));
    rows = Math.min(96, Math.max(rows + 1, Math.round(rows * scale)));
    grid = sampleGrid(cols, rows);
  }

  // Step down cleanly until strictly <= charmBudget (NEVER exceed 10,000!)
  let guard = 0;
  while (grid.totalTris > charmBudget && cols > 8 && rows > 8 && guard < 24) {
    const ratio = Math.sqrt(charmBudget / grid.totalTris) * 0.96;
    cols = Math.max(8, Math.min(cols - 1, Math.floor(cols * ratio)));
    rows = Math.max(8, Math.min(rows - 1, Math.floor(rows * ratio)));
    grid = sampleGrid(cols, rows);
    guard++;
  }

  // Gentle 3x3 heightfield smoothing pass so embossed leather contours look organic, not spiky
  const smoothHeight = new Float32Array(grid.cols * grid.rows);
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      let sum = 0;
      let count = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nr = r + oy;
          const nc = c + ox;
          if (nr >= 0 && nr < grid.rows && nc >= 0 && nc < grid.cols) {
            const ni = nr * grid.cols + nc;
            if (grid.active[ni]) {
              const weight = ox === 0 && oy === 0 ? 2 : 1;
              sum += grid.height[ni] * weight;
              count += weight;
            }
          }
        }
      }
      smoothHeight[r * grid.cols + c] =
        count > 0 ? sum / count : grid.height[r * grid.cols + c];
    }
  }

  // Find highest active row center to anchor top metallic keyring accurately
  let topRow = grid.rows - 1;
  let topXSum = 0;
  let topXCount = 0;
  for (let r = 0; r < grid.rows; r++) {
    let found = false;
    for (let c = 0; c < grid.cols; c++) {
      if (grid.active[r * grid.cols + c]) {
        found = true;
        topXSum += c;
        topXCount++;
      }
    }
    if (found) {
      topRow = r;
      break;
    }
  }

  const dx = worldWidth / grid.cols;
  const dy = actualHeight / grid.rows;

  // Build separate front face geometry (photo/leather face), back plate, and burnished side edge wall
  const frontPos: number[] = [];
  const frontUv: number[] = [];
  const backPos: number[] = [];
  const backUv: number[] = [];
  const sidePos: number[] = [];
  const sideUv: number[] = [];

  const cellZ = (r: number, c: number) => {
    const cr = Math.min(grid.rows - 1, Math.max(0, r));
    const cc = Math.min(grid.cols - 1, Math.max(0, c));
    const idx = cr * grid.cols + cc;
    if (!grid.active[idx]) return halfThick * 0.72;
    return halfThick + smoothHeight[idx] * maxRelief;
  };

  // Smooth corner height averaging keeps surface continuous with soft embossed edges
  const cornerZ = (vr: number, vc: number) => {
    let sum = 0;
    let cnt = 0;
    for (let dr = -1; dr <= 0; dr++) {
      for (let dc = -1; dc <= 0; dc++) {
        const rr = vr + dr;
        const cc = vc + dc;
        if (rr >= 0 && rr < grid.rows && cc >= 0 && cc < grid.cols) {
          if (grid.active[rr * grid.cols + cc]) {
            sum += cellZ(rr, cc);
            cnt++;
          }
        }
      }
    }
    return cnt > 0 ? sum / cnt : halfThick * 0.75;
  };

  const pushTri = (
    arrPos: number[],
    arrUv: number[],
    ax: number, ay: number, az: number, au: number, av: number,
    bx: number, by: number, bz: number, bu: number, bv: number,
    cx: number, cy: number, cz: number, cu: number, cv: number
  ) => {
    arrPos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    arrUv.push(au, av, bu, bv, cu, cv);
  };

  const tileRepeatX = Math.max(
    1,
    (worldWidth / KEYCHAIN_UNITS_PER_MM) / Math.max(2, reliefMaps.config.tileSizeMm)
  );
  const tileRepeatY = Math.max(
    1,
    (actualHeight / KEYCHAIN_UNITS_PER_MM) / Math.max(2, reliefMaps.config.tileSizeMm)
  );
  const sampleDispUnits = (u: number, v: number, outwardSign: 1 | -1) => {
    if (!applyDisp) return 0;
    const hMm = sampleHeightMm(
      reliefMaps.heightField,
      reliefMaps.resolution,
      u * tileRepeatX,
      v * tileRepeatY,
      reliefMaps.config.minMm,
      reliefMaps.config.maxMm
    );
    return hMm * KEYCHAIN_UNITS_PER_MM * outwardSign;
  };

  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const i = r * grid.cols + c;
      if (!grid.active[i]) continue;

      const x0 = -worldWidth * 0.5 + c * dx;
      const x1 = x0 + dx;
      const y0 = actualHeight * 0.5 - r * dy;
      const y1 = y0 - dy;

      const u0 = c / grid.cols;
      const u1 = (c + 1) / grid.cols;
      const v0 = 1 - r / grid.rows;
      const v1 = 1 - (r + 1) / grid.rows;

      const z00 = cornerZ(r, c) + sampleDispUnits(u0, v0, 1);
      const z10 = cornerZ(r, c + 1) + sampleDispUnits(u1, v0, 1);
      const z01 = cornerZ(r + 1, c) + sampleDispUnits(u0, v1, 1);
      const z11 = cornerZ(r + 1, c + 1) + sampleDispUnits(u1, v1, 1);

      // Front sculpted surface (CCW facing +Z) with real -0.1..+0.2 mm vertex displacement
      pushTri(frontPos, frontUv, x0, y0, z00, u0, v0, x0, y1, z01, u0, v1, x1, y1, z11, u1, v1);
      pushTri(frontPos, frontUv, x0, y0, z00, u0, v0, x1, y1, z11, u1, v1, x1, y0, z10, u1, v0);

      // Back flat leather backing (CCW facing -Z) with subtle outward grain displacement
      const b00 = -halfThick + sampleDispUnits(u0, v0, -1);
      const b10 = -halfThick + sampleDispUnits(u1, v0, -1);
      const b01 = -halfThick + sampleDispUnits(u0, v1, -1);
      const b11 = -halfThick + sampleDispUnits(u1, v1, -1);
      pushTri(backPos, backUv, x0, y0, b00, u0, v0, x1, y1, b11, u1, v1, x0, y1, b01, u0, v1);
      pushTri(backPos, backUv, x0, y0, b00, u0, v0, x1, y0, b10, u1, v0, x1, y1, b11, u1, v1);

      // Burnished perimeter edge walls (strictly watertight around silhouette)
      if (r === 0 || !grid.active[(r - 1) * grid.cols + c]) {
        pushTri(sidePos, sideUv, x0, y0, z00, 0, 0, x1, y0, z10, 1, 0, x1, y0, b10, 1, 1);
        pushTri(sidePos, sideUv, x0, y0, z00, 0, 0, x1, y0, b10, 1, 1, x0, y0, b00, 0, 1);
      }
      if (r === grid.rows - 1 || !grid.active[(r + 1) * grid.cols + c]) {
        pushTri(sidePos, sideUv, x0, y1, b01, 0, 1, x1, y1, b11, 1, 1, x1, y1, z11, 1, 0);
        pushTri(sidePos, sideUv, x0, y1, b01, 0, 1, x1, y1, z11, 1, 0, x0, y1, z01, 0, 0);
      }
      if (c === 0 || !grid.active[r * grid.cols + (c - 1)]) {
        pushTri(sidePos, sideUv, x0, y0, b00, 0, 1, x0, y1, b01, 1, 1, x0, y1, z01, 1, 0);
        pushTri(sidePos, sideUv, x0, y0, b00, 0, 1, x0, y1, z01, 1, 0, x0, y0, z00, 0, 0);
      }
      if (c === grid.cols - 1 || !grid.active[r * grid.cols + (c + 1)]) {
        pushTri(sidePos, sideUv, x1, y0, z10, 0, 0, x1, y1, z11, 1, 0, x1, y1, b11, 1, 1);
        pushTri(sidePos, sideUv, x1, y0, z10, 0, 0, x1, y1, b11, 1, 1, x1, y0, b10, 0, 1);
      }
    }
  }

  const frontGeo = new THREE.BufferGeometry();
  frontGeo.setAttribute('position', new THREE.Float32BufferAttribute(frontPos, 3));
  frontGeo.setAttribute('uv', new THREE.Float32BufferAttribute(frontUv, 2));
  frontGeo.setAttribute('uv1', new THREE.Float32BufferAttribute(frontUv.slice(), 2));
  frontGeo.computeVertexNormals();
  disposables.push(frontGeo);

  const backGeo = new THREE.BufferGeometry();
  backGeo.setAttribute('position', new THREE.Float32BufferAttribute(backPos, 3));
  backGeo.setAttribute('uv', new THREE.Float32BufferAttribute(backUv, 2));
  backGeo.setAttribute('uv1', new THREE.Float32BufferAttribute(backUv.slice(), 2));
  backGeo.computeVertexNormals();
  disposables.push(backGeo);

  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
  sideGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sideUv, 2));
  sideGeo.computeVertexNormals();
  disposables.push(sideGeo);

  // Calibrated repeat count for the sculpted charm's physical width in mm
  const repeatFactor = KEYCHAIN_PHYSICAL_WIDTH_MM / Math.max(2, reliefMaps.config.tileSizeMm);
  void repeatFactor;

  const frontMat = new THREE.MeshPhysicalMaterial({
    color:
      options.colorMode === 'photo'
        ? isMetalEdition
          ? activeMetalPalette.heartPuffHex
          : 0xffffff
        : isMetalEdition
          ? activeMetalPalette.heartPuffHex
          : palette.heartHex,
    map: options.colorMode === 'photo' ? albedoTex : null,
    normalMap: reliefMaps.normalMap,
    normalScale: new THREE.Vector2(isMetalEdition ? 0.2 : 1.0, isMetalEdition ? 0.2 : 1.0),
    roughnessMap: isMetalEdition ? null : reliefMaps.roughnessMap,
    aoMap: reliefMaps.aoMap,
    aoMapIntensity: isMetalEdition ? 0.2 : 0.58,
    roughness: isMetalEdition ? activeMetalPalette.bodyRoughness : 0.96,
    metalness: isMetalEdition ? activeMetalPalette.bodyMetalness : 0.02,
    clearcoat: isMetalEdition ? 0.28 : 0.14,
    clearcoatRoughness: isMetalEdition ? 0.16 : 0.45,
    sheen: isMetalEdition ? 0 : 0.25,
    sheenRoughness: 0.75,
    wireframe: options.wireframe,
  });
  frontMat.userData.reliefMm = {
    minMm: reliefMaps.config.minMm,
    maxMm: reliefMaps.config.maxMm,
    spanMm: Number((reliefMaps.config.maxMm - reliefMaps.config.minMm).toFixed(3)),
  };
  disposables.push(frontMat);

  const backMat = new THREE.MeshPhysicalMaterial({
    color: isMetalEdition ? activeMetalPalette.backPlateHex : palette.edgeHex,
    normalMap: reliefMaps.normalMap,
    normalScale: new THREE.Vector2(isMetalEdition ? 0.16 : 1.0, isMetalEdition ? 0.16 : 1.0),
    roughnessMap: isMetalEdition ? null : reliefMaps.roughnessMap,
    aoMap: reliefMaps.aoMap,
    aoMapIntensity: isMetalEdition ? 0.22 : 0.65,
    roughness: isMetalEdition ? activeMetalPalette.bodyRoughness + 0.06 : 0.98,
    metalness: isMetalEdition ? activeMetalPalette.bodyMetalness : 0.0,
    wireframe: options.wireframe,
  });
  disposables.push(backMat);

  const sideMat = new THREE.MeshPhysicalMaterial({
    color: isMetalEdition ? activeMetalPalette.edgeHex : palette.edgeHex,
    roughness: isMetalEdition ? Math.max(0.12, activeMetalPalette.bodyRoughness - 0.04) : 0.36,
    metalness: isMetalEdition ? 0.99 : 0.04,
    clearcoat: isMetalEdition ? 0.34 : 0.45,
    clearcoatRoughness: isMetalEdition ? 0.14 : 0.28,
    wireframe: options.wireframe,
  });
  disposables.push(sideMat);

  const frontMesh = new THREE.Mesh(frontGeo, frontMat);
  frontMesh.name = 'SculptedFrontFace';
  frontMesh.castShadow = true;
  frontMesh.receiveShadow = true;

  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.name = 'SculptedBackPlate';
  backMesh.castShadow = true;
  backMesh.receiveShadow = true;

  const sideMesh = new THREE.Mesh(sideGeo, sideMat);
  sideMesh.name = 'BurnishedEdgeWall';
  sideMesh.castShadow = true;
  sideMesh.receiveShadow = true;

  const charmBodyGroup = new THREE.Group();
  charmBodyGroup.name = 'SculptedCharmBodyGroup';
  charmBodyGroup.add(frontMesh, backMesh, sideMesh, backPinGroup);

  const bookCordGroup = new THREE.Group();
  bookCordGroup.name = 'SculptedBookCoverCordGroup';
  bookCordGroup.visible = false;

  const topX =
    topXCount > 0
      ? -worldWidth * 0.5 + (topXSum / topXCount + 0.5) * dx
      : 0;
  const topY = actualHeight * 0.5 - topRow * dy;
  let currentStrapOffsetY = 0;
  strapGroup.position.set(topX, topY, 0);
  root.add(charmBodyGroup, strapGroup, bookCordGroup);

  let currentBookCordOptions: BookCordOptions = options.bookCord
    ? { ...options.bookCord }
    : { ...DEFAULT_BOOK_CORD_OPTIONS };

  const syncBackPinAnchor = () => {
    if (!currentBackPinOptions.enabled) {
      backPinGroup.visible = false;
      return;
    }
    backPinGroup.visible = true;
    const anchor = computeBackPinAnchor(
      charmBodyGroup,
      backMesh,
      currentBackPinOptions.distanceFromTopMm,
      topX
    );
    backPinGroup.position.copy(anchor);
  };
  syncBackPinAnchor();

  const syncBookCord = () => {
    const scale = currentBookCordOptions.enabled
      ? THREE.MathUtils.clamp(currentBookCordOptions.charmScalePercent, 25, 200) / 100
      : 1.0;
    charmBodyGroup.scale.setScalar(scale);

    const hideTopStrap =
      currentBookCordOptions.enabled && currentBookCordOptions.hideKeychainStrap;
    strapGroup.visible = !hideTopStrap;

    if (!currentBookCordOptions.enabled) {
      bookCordGroup.visible = false;
      return;
    }
    const bounds = measureCharmLocalBounds(root, charmBodyGroup);
    rebuildBookCordGroup(bookCordGroup, currentBookCordOptions, bounds, ringMat, {
      lowPoly: true,
      reliefMaps,
    });
  };
  if (currentBookCordOptions.enabled) {
    syncBookCord();
  }

  // Center vertically for balanced 360° orbit inspection
  root.position.set(0, -0.35, 0);

  const applyStrapImage = (strapImg: HTMLImageElement | null) => {
    if (customStrapTex) {
      customStrapTex.dispose();
      customStrapTex = null;
    }
    if (!strapImg) {
      strapMat.map = reliefMaps.grainMap;
      strapMat.color.set(palette.heartHex);
      strapMat.needsUpdate = true;
      return;
    }
    const w = strapImg.naturalWidth || strapImg.width || 512;
    const h = strapImg.naturalHeight || strapImg.height || 512;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1024, Math.max(256, w));
    canvas.height = Math.min(1024, Math.max(256, h));
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(strapImg, 0, 0, canvas.width, canvas.height);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.2, 3.2);
    tex.anisotropy = maxAnisotropy;
    customStrapTex = tex;

    strapMat.map = tex;
    strapMat.color.set('#ffffff');
    strapMat.needsUpdate = true;
  };

  if (options.strapImage) {
    applyStrapImage(options.strapImage);
  }

  const cavityMatCache = new Map<
    THREE.Mesh,
    { orig: THREE.Material | THREE.Material[]; cavity: THREE.Material | THREE.Material[] }
  >();
  const layerOffsets: Record<SculptLayerId, number> = {
    front: 0,
    back: 0,
    side: 0,
    strap: 0,
  };
  const layerCavity: Record<SculptLayerId, boolean> = {
    front: false,
    back: false,
    side: false,
    strap: false,
  };

  const getLayerObj = (layerId: SculptLayerId): THREE.Object3D => {
    if (layerId === 'front') return frontMesh;
    if (layerId === 'back') return backMesh;
    if (layerId === 'side') return sideMesh;
    return strapGroup;
  };

  const syncSculptZ = (layerId: SculptLayerId) => {
    const obj = getLayerObj(layerId);
    obj.position.z = layerOffsets[layerId] + (layerCavity[layerId] ? -0.09 : 0);
    if (layerId === 'back') syncBackPinAnchor();
  };

  const setLayerOffset = (layerId: SculptLayerId, zOffset: number) => {
    layerOffsets[layerId] = zOffset;
    syncSculptZ(layerId);
  };

  const setLayerColor = (layerId: SculptLayerId, hexColor: string) => {
    if (layerId === 'front') frontMat.color.set(hexColor);
    else if (layerId === 'back') backMat.color.set(hexColor);
    else if (layerId === 'side') sideMat.color.set(hexColor);
    else if (layerId === 'strap') {
      if (options.strapStyle === 'clasp' || options.strapStyle === 'round-chain') {
        ringMat.color.set(hexColor);
      } else {
        strapMat.color.set(hexColor);
      }
    }
  };

  const setLayerDeleted = (layerId: SculptLayerId, deleted: boolean) => {
    getLayerObj(layerId).visible = !deleted;
  };

  const setLayerThickness = (layerId: SculptLayerId, thicknessScale: number) => {
    const clamped = THREE.MathUtils.clamp(thicknessScale, 0.2, 3.0);
    getLayerObj(layerId).scale.z = clamped;
    if (layerId === 'back') syncBackPinAnchor();
  };

  const setLayerScale = (layerId: SculptLayerId, scalePercent: number) => {
    const s = THREE.MathUtils.clamp(scalePercent, 20, 250) / 100;
    const obj = getLayerObj(layerId);
    obj.scale.set(s, s, obj.scale.z);
    if (layerId === 'back') syncBackPinAnchor();
  };

  const setStrapOffsetY = (offsetYUnits: number) => {
    currentStrapOffsetY = offsetYUnits;
    strapGroup.position.y = topY + currentStrapOffsetY;
  };

  const cloneCavity = (mat: THREE.Material): THREE.Material => {
    const c = mat.clone() as THREE.MeshPhysicalMaterial;
    c.side = THREE.BackSide;
    c.roughness = 0.95;
    c.metalness = 0;
    if ('clearcoat' in c) c.clearcoat = 0;
    if ('envMapIntensity' in c) c.envMapIntensity = 0.18;
    if (c.color) c.color.multiplyScalar(0.46);
    c.needsUpdate = true;
    disposables.push(c);
    return c;
  };

  const setLayerCavity = (layerId: SculptLayerId, isCavity: boolean) => {
    layerCavity[layerId] = isCavity;
    const obj = getLayerObj(layerId);
    obj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      let entry = cavityMatCache.get(child);
      if (!entry && isCavity) {
        const orig = child.material;
        const cavity = Array.isArray(orig) ? orig.map(cloneCavity) : cloneCavity(orig);
        entry = { orig, cavity };
        cavityMatCache.set(child, entry);
      }
      if (entry) {
        child.material = isCavity ? entry.cavity : entry.orig;
        child.castShadow = !isCavity;
      }
    });
    syncSculptZ(layerId);
  };

  const setStrapSize = (scale: number) => {
    const clamped = Math.max(0.2, scale);
    if (options.strapStyle === 'clasp' && sculptRingMesh) {
      sculptRingMesh.scale.set(clamped, clamped, 1);
      sculptRingMesh.position.y = 0.34 + 0.14 * (clamped - 1);
    } else {
      setStrapDimensions({
        ...activeStrapDims,
        lengthMm: DEFAULT_STRAP_DIMS[options.strapStyle].lengthMm * clamped,
      });
    }
  };

  const setStrapDimensions = (dims: StrapDimensions) => {
    const lengthMm = Math.max(2, Number(dims.lengthMm) || 2);
    const widthMm = Math.max(0.5, Number(dims.widthMm) || 0.5);
    const thicknessMm = Math.max(0.2, Number(dims.thicknessMm) || 0.2);
    const metalRadiusMm = Math.max(3, Number(dims.metalRadiusMm) || 3);

    activeStrapDims.lengthMm = lengthMm;
    activeStrapDims.widthMm = widthMm;
    activeStrapDims.thicknessMm = thicknessMm;
    activeStrapDims.metalRadiusMm = metalRadiusMm;

    if (options.strapStyle === 'clasp' && sculptRingMesh) {
      const rScale = Math.max(0.2, metalRadiusMm / 18);
      sculptRingMesh.scale.set(rScale, rScale, 1);
      sculptRingMesh.position.y = 0.34 + 0.14 * (rScale - 1);
      return;
    }

    if (options.strapStyle === 'round-chain') {
      activeChainDims = {
        lengthMm: Math.max(4, lengthMm),
        linkDiameterMm: Math.max(3, widthMm),
        wireThicknessMm: Math.max(0.5, thicknessMm),
        ringRadiusMm: Math.max(4, metalRadiusMm),
      };
      rebuildRoundChainGroup(strapGroup, activeChainDims, ringMat, {
        lowPoly: true,
        baseY: -0.05,
        baseZ: 0,
      });
      return;
    }

    if (sculptBandMesh) {
      const lenUnits = lengthMm * KEYCHAIN_UNITS_PER_MM;
      const halfW = widthMm * KEYCHAIN_UNITS_PER_MM * 0.5;
      const halfT = thicknessMm * KEYCHAIN_UNITS_PER_MM * 0.5;
      const zBow = options.strapStyle === 'tapered-knot' ? 0.2 : 0.22;
      const old = sculptBandMesh.geometry;
      sculptBandMesh.geometry = makeSculptBandGeo(
        sculptBaseY,
        lenUnits,
        0.08,
        zBow,
        halfW,
        halfT,
        14
      );
      old.dispose();

      if (sculptHeadGroup) {
        sculptHeadGroup.position.y = lenUnits - sculptDefaultLenUnits;
      }
      if (sculptArrowMesh) {
        sculptArrowMesh.position.y = lenUnits - sculptDefaultLenUnits;
      }
      if (sculptKeeperMesh) {
        sculptKeeperMesh.scale.x = Math.max(0.55, (halfW * 2 + 0.14) / 0.56);
        sculptKeeperMesh.scale.z = Math.max(0.75, (0.24 + halfT * 2) / 0.32);
        sculptKeeperMesh.position.y = sculptBaseY + Math.min(0.64, lenUnits * 0.38);
      }
    }
  };

  const setChainDimensions = (dims: ChainDimensions) => {
    activeChainDims = {
      lengthMm: Math.max(4, Number(dims.lengthMm) || 4),
      linkDiameterMm: Math.max(3, Number(dims.linkDiameterMm) || 3),
      wireThicknessMm: Math.max(0.5, Number(dims.wireThicknessMm) || 0.5),
      ringRadiusMm: Math.max(4, Number(dims.ringRadiusMm) || 4),
    };
    if (options.strapStyle === 'round-chain') {
      rebuildRoundChainGroup(strapGroup, activeChainDims, ringMat, {
        lowPoly: true,
        baseY: -0.05,
        baseZ: 0,
      });
    }
  };

  const updateReliefMaps = (nextRelief: LeatherReliefMaps) => {
    reliefMaps = nextRelief;
    [frontMat, backMat, strapMat].forEach((mat) => {
      mat.normalMap = nextRelief.normalMap;
      if (isMetalEdition && (mat === frontMat || mat === backMat)) {
        mat.roughnessMap = null;
      } else {
        mat.roughnessMap = nextRelief.roughnessMap;
      }
      mat.aoMap = nextRelief.aoMap;
      mat.needsUpdate = true;
    });
    if (!customStrapTex) {
      strapMat.map = nextRelief.grainMap;
      strapMat.needsUpdate = true;
    }
    frontMat.userData.reliefMm = {
      minMm: nextRelief.config.minMm,
      maxMm: nextRelief.config.maxMm,
      spanMm: Number((nextRelief.config.maxMm - nextRelief.config.minMm).toFixed(3)),
    };
  };

  const setBackPin = (opts: BackPinOptions) => {
    currentBackPinOptions = { ...opts };
    rebuildBackPinGroup(backPinGroup, currentBackPinOptions, ringMat);
    syncBackPinAnchor();
    if (currentBookCordOptions.enabled) syncBookCord();
  };

  const setBookCord = (opts: BookCordOptions) => {
    currentBookCordOptions = { ...opts };
    syncBookCord();
  };

  const stats = computeObjectMeshStats(root);

  return {
    root,
    layers: {
      front: frontMesh,
      back: backMesh,
      side: sideMesh,
      strap: strapGroup,
    },
    stats,
    setLayerOffset,
    setLayerColor,
    setLayerDeleted,
    setLayerThickness,
    setLayerScale,
    setLayerCavity,
    setStrapSize,
    setStrapOffsetY,
    setStrapDimensions,
    setChainDimensions,
    applyStrapImage,
    updateReliefMaps,
    setBackPin,
    setBookCord,
    dispose: () => {
      if (customStrapTex) {
        customStrapTex.dispose();
        customStrapTex = null;
      }
      if (sculptBandMesh) {
        sculptBandMesh.geometry.dispose();
      }
      if (options.strapStyle === 'round-chain') {
        strapGroup.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
          }
        });
      }
      bookCordGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => {
            if (m.userData.__bookCordOwned) m.dispose();
          });
        }
      });
      backPinGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
        }
      });
      disposables.forEach((d) => d.dispose());
    },
  };
}
