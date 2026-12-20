import * as THREE from 'three';
import type {
  LeatherPalette,
  MaterialEdition,
  MetalBodyPalette,
  MetalPreset,
  ProceduralLayerId,
  StrapDimensions,
  StrapStyleId,
} from '../data/keychainConfig';
import { DEFAULT_STRAP_DIMS, METAL_BODY_PALETTES } from '../data/keychainConfig';
import {
  applyBoxLeatherUVs,
  buildCalligraphyCavityWallGeometry,
  createClockDialTexture,
  createHeartCalligraphyMaps,
  createLeatherReliefMaps,
  DEFAULT_CALLIGRAPHY_OPTIONS,
  DEFAULT_RELIEF_CONFIG,
  KEYCHAIN_UNITS_PER_MM,
  KEYCHAIN_WORLD_WIDTH,
  type HeartCalligraphyMaps,
  type HeartCalligraphyOptions,
  type LeatherReliefMaps,
  type ReliefMapConfig,
} from './leatherTextures';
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

export interface KeychainAssembly {
  root: THREE.Group;
  layers: {
    backPlate: THREE.Group;
    heartScallop: THREE.Group;
    heartPuff: THREE.Group;
    stitchesAndBeads: THREE.Group;
    skylineBack: THREE.Group;
    skylineFront: THREE.Group;
    strapGroup: THREE.Group;
    hardwareGroup: THREE.Group;
  };
  applyPalette: (palette: LeatherPalette) => void;
  applyMetal: (metal: MetalPreset) => void;
  applyMaterialEdition: (
    edition: MaterialEdition,
    metalPreset: MetalPreset,
    metalPalette?: MetalBodyPalette
  ) => void;
  applyStrapStyle: (style: StrapStyleId) => void;
  applyStrapImage: (img: HTMLImageElement | null) => void;
  setLayerOffset: (layerId: ProceduralLayerId, zOffset: number) => void;
  setLayerColor: (layerId: ProceduralLayerId, hexColor: string) => void;
  setLayerDeleted: (layerId: ProceduralLayerId, deleted: boolean) => void;
  setLayerThickness: (layerId: ProceduralLayerId, thicknessScale: number) => void;
  setLayerScale: (layerId: ProceduralLayerId, scalePercent: number) => void;
  setLayerCavity: (layerId: ProceduralLayerId, isCavity: boolean) => void;
  setStrapLength: (lengthScale: number) => void;
  setStrapOffsetY: (offsetYUnits: number) => void;
  setMetalRadius: (radiusScale: number) => void;
  setStrapDimensions: (dims: StrapDimensions) => void;
  setChainDimensions: (dims: ChainDimensions) => void;
  updateReliefMaps: (relief: LeatherReliefMaps) => void;
  updateCalligraphy: (opts: HeartCalligraphyOptions) => void;
  setBackPin: (opts: BackPinOptions) => void;
  setBookCord: (opts: BookCordOptions) => void;
  setExplode: (amount: number) => void;
  dispose: () => void;
}

/**
 * Evaluates a point along the classic heart curve centered at (0, 0.72).
 */
function sampleHeartPoint(t: number, scaleX: number, scaleY: number, centerY: number) {
  const x = 16 * Math.pow(Math.sin(t), 3) * scaleX;
  const y =
    (13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)) *
      scaleY +
    centerY;
  return new THREE.Vector2(x, y);
}

/**
 * Builds a clean smooth heart THREE.Shape.
 */
function createHeartShape(scaleX: number, scaleY: number, centerY: number, segments = 128) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const p = sampleHeartPoint(t, scaleX, scaleY, centerY);
    if (i === 0) shape.moveTo(p.x, p.y);
    else shape.lineTo(p.x, p.y);
  }
  shape.closePath();
  return shape;
}

/**
 * Builds the iconic scalloped outer heart rim matching the reference felt/leather ornament.
 */
function createScallopedHeartShape(
  scaleX: number,
  scaleY: number,
  centerY: number,
  scallopCount = 26,
  scallopAmp = 0.088
) {
  const shape = new THREE.Shape();
  const samples = scallopCount * 10;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const t = u * Math.PI * 2;
    const base = sampleHeartPoint(t, scaleX, scaleY, centerY);
    // Outward normal from finite difference
    const eps = 0.005;
    const prev = sampleHeartPoint(t - eps, scaleX, scaleY, centerY);
    const next = sampleHeartPoint(t + eps, scaleX, scaleY, centerY);
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    // Clockwise traversal -> outward normal is (-ty, tx)
    const nx = -ty / len;
    const ny = tx / len;

    // Rounded scallop bump (abs sin creates crisp scalloped arches)
    const lobe = Math.abs(Math.sin(u * scallopCount * Math.PI));
    const radial = Math.pow(lobe, 0.55) * scallopAmp;
    const px = base.x + nx * radial;
    const py = base.y + ny * radial;

    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  return shape;
}

/**
 * Normalizes a geometry's UVs onto its XY bounding box so CanvasTextures map cleanly 1:1.
 */
function normalizeXYUVs(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  const sizeX = bb.max.x - bb.min.x || 1;
  const sizeY = bb.max.y - bb.min.y || 1;
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - bb.min.x) / sizeX;
    uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / sizeY;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('uv1', new THREE.BufferAttribute(uv.slice(), 2));
}

/**
 * Assigns uniform physical-scale world UVs (+ uv1 for crevice AO) onto any extruded leather geometry
 * so the 1024×1024 relief tile has identical millimeter scale across the entire keychain.
 */
function applyWorldPhysicalUVs(geometry: THREE.BufferGeometry) {
  const pos = geometry.attributes.position;
  if (!pos) return;
  const uv = new Float32Array(pos.count * 2);
  const invSpan = 1 / KEYCHAIN_WORLD_WIDTH;
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + KEYCHAIN_WORLD_WIDTH * 0.5) * invSpan;
    uv[i * 2 + 1] = (pos.getY(i) + KEYCHAIN_WORLD_WIDTH * 0.5) * invSpan;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('uv1', new THREE.BufferAttribute(uv.slice(), 2));
}

/**
 * Gently pillows the front face of the extruded heart cushion for a stuffed 3D leather look.
 */
function applyPuffyDisplacement(geometry: THREE.BufferGeometry, centerY: number, strength: number) {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  const halfW = (bb.max.x - bb.min.x) * 0.5 || 1;
  const halfH = (bb.max.y - bb.min.y) * 0.5 || 1;
  const maxZ = bb.max.z;

  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    if (z > maxZ * 0.55) {
      const dx = pos.getX(i) / halfW;
      const dy = (pos.getY(i) - centerY) / halfH;
      const r2 = Math.min(1, dx * dx + dy * dy);
      const dome = Math.cos(r2 * Math.PI * 0.48) * strength;
      pos.setZ(i, z + Math.max(0, dome));
    }
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

/**
 * Constructs a composite, multi-part procedural 3D leather keychain matching the user's design.
 */
export function buildKeychain(
  initialPalette: LeatherPalette,
  initialMetal: MetalPreset,
  maxAnisotropy: number,
  initialRelief?: LeatherReliefMaps
): KeychainAssembly {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Shared physically calibrated 1024×1024 leather relief maps (-0.1 mm .. +0.2 mm)
  let currentPalette: LeatherPalette = { ...initialPalette };
  let currentEdition: MaterialEdition = 'leather';
  let currentMetalPalette: MetalBodyPalette = METAL_BODY_PALETTES[0];
  let currentChainDims: ChainDimensions = { ...DEFAULT_CHAIN_DIMS };
  const ownsInitialRelief = !initialRelief;
  let reliefMaps: LeatherReliefMaps =
    initialRelief ?? createLeatherReliefMaps(DEFAULT_RELIEF_CONFIG, maxAnisotropy);
  let currentCalligOptions: HeartCalligraphyOptions = {
    ...DEFAULT_CALLIGRAPHY_OPTIONS,
    lines: [...DEFAULT_CALLIGRAPHY_OPTIONS.lines] as [string, string, string],
  };
  let heartMaps: HeartCalligraphyMaps = createHeartCalligraphyMaps(
    currentPalette,
    reliefMaps,
    maxAnisotropy,
    currentCalligOptions
  );
  let clockTex = createClockDialTexture(currentPalette, maxAnisotropy);
  let customStrapTex: THREE.CanvasTexture | null = null;
  let currentStrapStyle: StrapStyleId = 'luggage-loop';

  const reliefUserData = (cfg: ReliefMapConfig) => ({
    minMm: cfg.minMm,
    maxMm: cfg.maxMm,
    spanMm: Number((cfg.maxMm - cfg.minMm).toFixed(3)),
    tileSizeMm: cfg.tileSizeMm,
  });

  // Materials (calibrated physical tangent-space normalMap + roughnessMap + crevice aoMap)
  const backLeatherMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialPalette.edgeHex,
      roughness: 1.0,
      metalness: 0.0,
      normalMap: reliefMaps.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: reliefMaps.roughnessMap,
      aoMap: reliefMaps.aoMap,
      aoMapIntensity: 0.65,
      sheen: 0.25,
      sheenRoughness: 0.85,
    })
  );
  backLeatherMat.userData.reliefMm = reliefUserData(reliefMaps.config);

  const heartRimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialPalette.heartDarkHex,
      roughness: 0.95,
      metalness: 0.02,
      normalMap: reliefMaps.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: reliefMaps.roughnessMap,
      aoMap: reliefMaps.aoMap,
      aoMapIntensity: 0.72,
      clearcoat: 0.14,
      clearcoatRoughness: 0.48,
    })
  );
  heartRimMat.userData.reliefMm = reliefUserData(reliefMaps.config);

  const heartEdgeBurnishMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialPalette.edgeHex,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.42,
      clearcoatRoughness: 0.3,
    })
  );

  const heartPuffFaceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: heartMaps.map,
      normalMap: heartMaps.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: heartMaps.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
      clearcoat: 0.12,
      clearcoatRoughness: 0.45,
      sheen: 0.3,
      sheenRoughness: 0.72,
    })
  );
  heartPuffFaceMat.userData.reliefMm = reliefUserData(reliefMaps.config);

  const heartSideMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialPalette.heartHex,
      roughness: 0.95,
      metalness: 0.0,
      normalMap: reliefMaps.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: reliefMaps.roughnessMap,
      aoMap: reliefMaps.aoMap,
      aoMapIntensity: 0.65,
    })
  );

  const skylinePrimaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialPalette.skylinePrimaryHex,
      roughness: 0.98,
      metalness: 0.0,
      normalMap: reliefMaps.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: reliefMaps.roughnessMap,
      aoMap: reliefMaps.aoMap,
      aoMapIntensity: 0.72,
    })
  );

  const skylineSecondaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialPalette.skylineSecondaryHex,
      roughness: 0.95,
      metalness: 0.0,
      normalMap: reliefMaps.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: reliefMaps.roughnessMap,
      aoMap: reliefMaps.aoMap,
      aoMapIntensity: 0.68,
    })
  );

  const skylineBaseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialPalette.skylineBaseHex,
      roughness: 1.0,
      metalness: 0.0,
      normalMap: reliefMaps.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: reliefMaps.roughnessMap,
      aoMap: reliefMaps.aoMap,
      aoMapIntensity: 0.75,
    })
  );

  const lineDebossMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialPalette.skylineLineHex,
      roughness: 0.85,
      metalness: 0.0,
    })
  );

  const stitchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialPalette.stitchHex,
      roughness: 0.58,
      metalness: 0.04,
    })
  );

  const beadMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialPalette.beadHex,
      roughness: 0.38,
      metalness: 0.08,
      clearcoat: 0.35,
      clearcoatRoughness: 0.35,
    })
  );

  const strapMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialPalette.heartHex,
      map: reliefMaps.grainMap,
      roughness: 0.92,
      metalness: 0.0,
      normalMap: reliefMaps.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: reliefMaps.roughnessMap,
      aoMap: reliefMaps.aoMap,
      aoMapIntensity: 0.85,
    })
  );

  const clockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: clockTex,
      roughness: 0.5,
      metalness: 0.05,
    })
  );

  const hardwareMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: initialMetal.colorHex,
      metalness: initialMetal.metalness,
      roughness: initialMetal.roughness,
      anisotropy: 0.55,
      anisotropyRotation: Math.PI / 4,
      clearcoat: 0.25,
      clearcoatRoughness: 0.2,
    })
  );

  // Layer groups for exploded view & independent per-layer distance control
  const backPlate = new THREE.Group();
  backPlate.name = 'BackPlate';
  const heartScallop = new THREE.Group();
  heartScallop.name = 'HeartScallop';
  const heartPuff = new THREE.Group();
  heartPuff.name = 'HeartPuff';
  const stitchesAndBeads = new THREE.Group();
  stitchesAndBeads.name = 'StitchesAndBeads';
  const skylineBack = new THREE.Group();
  skylineBack.name = 'SkylineBack';
  const skylineFront = new THREE.Group();
  skylineFront.name = 'SkylineFront';
  const strapGroup = new THREE.Group();
  strapGroup.name = 'LeatherStrap';
  const hardwareGroup = new THREE.Group();
  hardwareGroup.name = 'MetalHardware';
  const backPinGroup = new THREE.Group();
  backPinGroup.name = 'BackMountingPinGroup';

  // Watertight inner wall lining (بطن التجويفة) connecting pierced front face down to cavity floor
  // Uses clean matte burnished leather + smooth lip-to-floor vertex AO (no noisy vertical normal stippling)
  const cavityWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialPalette.edgeHex).multiplyScalar(0.76),
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const cavityWallMesh = new THREE.Mesh(new THREE.BufferGeometry(), cavityWallMat);
  cavityWallMesh.name = 'CalligraphyCavityInnerWall';
  cavityWallMesh.visible = false;
  cavityWallMesh.castShadow = false;
  cavityWallMesh.receiveShadow = true;

  // Dedicated sub-groups for the 4 selectable leather strap styles + interlocking circular metal chain
  const claspTabGroup = new THREE.Group();
  claspTabGroup.name = 'StrapStyle_ClaspTab';
  const luggageLoopGroup = new THREE.Group();
  luggageLoopGroup.name = 'StrapStyle_LuggageLoop';
  const keyholeWideGroup = new THREE.Group();
  keyholeWideGroup.name = 'StrapStyle_KeyholeWide';
  const taperedKnotGroup = new THREE.Group();
  taperedKnotGroup.name = 'StrapStyle_TaperedKnot';
  const roundChainGroup = new THREE.Group();
  roundChainGroup.name = 'StrapStyle_RoundChain';
  rebuildRoundChainGroup(roundChainGroup, currentChainDims, hardwareMat, {
    baseY: 2.02,
    baseZ: 0,
  });
  strapGroup.add(
    claspTabGroup,
    luggageLoopGroup,
    keyholeWideGroup,
    taperedKnotGroup,
    roundChainGroup
  );

  const charmBodyGroup = new THREE.Group();
  charmBodyGroup.name = 'CharmBodyGroup';
  charmBodyGroup.add(
    backPlate,
    heartScallop,
    heartPuff,
    stitchesAndBeads,
    skylineBack,
    skylineFront,
    backPinGroup,
    cavityWallMesh
  );

  const bookCordGroup = new THREE.Group();
  bookCordGroup.name = 'BookCoverCordGroup';
  bookCordGroup.visible = false;

  root.add(charmBodyGroup, strapGroup, hardwareGroup, bookCordGroup);

  // Heart center and proportions
  const heartCenterY = 0.92;
  const scallopShape = createScallopedHeartShape(0.112, 0.114, heartCenterY, 26, 0.095);
  const puffShape = createHeartShape(0.099, 0.101, heartCenterY, 128);

  // ── 1. Back Leather Plate (gives clean finished rear view, calibrated for 5 mm total depth) ─
  // Dedicated material clone so optional calligraphy cutout piercing never clips the skyline rear plate
  const backHeartMat = trackMat(backLeatherMat.clone());
  const backHeartGeo = trackGeo(
    new THREE.ExtrudeGeometry(scallopShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.022,
      bevelSegments: 10,
      curveSegments: 80,
    })
  );
  applyBoxLeatherUVs(backHeartGeo);
  const backHeartMesh = new THREE.Mesh(backHeartGeo, backHeartMat);
  backHeartMesh.position.z = -0.14;
  backHeartMesh.castShadow = true;
  backHeartMesh.receiveShadow = true;
  backPlate.add(backHeartMesh);

  // Smooth rounded rear support silhouette tucked cleanly behind skyline towers
  const rawBackPts: Array<[number, number]> = [
    [-2.5, -2.35],
    [-2.48, -2.52],
    [2.58, -2.52],
    [2.6, -2.35],
    [2.58, -1.06],
    [2.32, -0.94],
    [2.04, -0.84],
    [1.96, -0.58],
    [1.46, -0.5],
    [1.24, -0.22],
    [1.06, 0.24],
    [0.84, 0.3],
    [0.64, -0.46],
    [0.2, -0.68],
    [-0.58, -0.72],
    [-0.82, -0.34],
    [-1.28, -0.34],
    [-1.58, -0.06],
    [-1.82, -0.42],
    [-1.98, -0.12],
    [-2.16, 1.02],
    [-2.32, 0.96],
    [-2.48, -0.88],
  ];
  // Multi-pass Chaikin corner smoothing for ultra-soft organic hand-cut leather edges
  let smoothPts = rawBackPts;
  for (let pass = 0; pass < 3; pass++) {
    const nextPts: Array<[number, number]> = [];
    const n = smoothPts.length;
    for (let i = 0; i < n; i++) {
      const a = smoothPts[i];
      const b = smoothPts[(i + 1) % n];
      nextPts.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      nextPts.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    smoothPts = nextPts;
  }
  const backSkylineShape = new THREE.Shape();
  const sLen = smoothPts.length;
  const startMidX = (smoothPts[sLen - 1][0] + smoothPts[0][0]) * 0.5;
  const startMidY = (smoothPts[sLen - 1][1] + smoothPts[0][1]) * 0.5;
  backSkylineShape.moveTo(startMidX, startMidY);
  for (let i = 0; i < sLen; i++) {
    const curr = smoothPts[i];
    const next = smoothPts[(i + 1) % sLen];
    backSkylineShape.quadraticCurveTo(
      curr[0],
      curr[1],
      (curr[0] + next[0]) * 0.5,
      (curr[1] + next[1]) * 0.5
    );
  }
  backSkylineShape.closePath();

  const backSkylineGeo = trackGeo(
    new THREE.ExtrudeGeometry(backSkylineShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.028,
      bevelSegments: 10,
      curveSegments: 72,
    })
  );
  applyBoxLeatherUVs(backSkylineGeo);
  const backSkylineMesh = new THREE.Mesh(backSkylineGeo, backLeatherMat);
  backSkylineMesh.position.z = -0.14;
  backSkylineMesh.castShadow = true;
  backSkylineMesh.receiveShadow = true;
  backPlate.add(backSkylineMesh);

  // ── 2. Scalloped Heart Outer Leather Layer ────────────────────────────────
  const scallopGeo = trackGeo(
    new THREE.ExtrudeGeometry(scallopShape, {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 8,
      curveSegments: 72,
    })
  );
  applyWorldPhysicalUVs(scallopGeo);
  // Group 0 = front/back faces, Group 1 = burnished edge walls
  const scallopMesh = new THREE.Mesh(scallopGeo, [heartRimMat, heartEdgeBurnishMat]);
  scallopMesh.position.z = -0.07;
  scallopMesh.castShadow = true;
  scallopMesh.receiveShadow = true;
  heartScallop.add(scallopMesh);

  // ── 3. Puffy Inner Heart Cushion with Embossed Arabic Calligraphy ─────────
  const puffGeo = trackGeo(
    new THREE.ExtrudeGeometry(puffShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.065,
      bevelSegments: 10,
      curveSegments: 96,
    })
  );
  applyPuffyDisplacement(puffGeo, heartCenterY, 0.06);
  normalizeXYUVs(puffGeo);

  // Compute puffGeo exact XY bounds so multi-layer cutout masks & inner walls align pixel-for-pixel
  puffGeo.computeBoundingBox();
  const puffBox = puffGeo.boundingBox!;
  const puffSpanX = puffBox.max.x - puffBox.min.x || 1;
  const puffSpanY = puffBox.max.y - puffBox.min.y || 1;

  // Bulletproof object-XY cutout shader injection for heartRimMat & backHeartMat so leather grain UV
  // and crevice AO uv1 remain 100% untouched AND piercing works on every GPU/WebGL driver.
  const cutoutUniforms = {
    uCutoutMask: { value: heartMaps.cutoutAlphaMap },
    uPuffMin: { value: new THREE.Vector2(puffBox.min.x, puffBox.min.y) },
    uPuffSpan: { value: new THREE.Vector2(puffSpanX, puffSpanY) },
    uCutScallop: { value: 0.0 },
    uCutBack: { value: 0.0 },
  };
  const attachCutoutDiscard = (
    mat: THREE.MeshPhysicalMaterial,
    toggleUniform: { value: number },
    cacheKey: string
  ) => {
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCutoutMask = cutoutUniforms.uCutoutMask;
      shader.uniforms.uPuffMin = cutoutUniforms.uPuffMin;
      shader.uniforms.uPuffSpan = cutoutUniforms.uPuffSpan;
      shader.uniforms.uCutEnabled = toggleUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec2 vCutObjXY;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvCutObjXY = position.xy;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D uCutoutMask;
uniform vec2 uPuffMin;
uniform vec2 uPuffSpan;
uniform float uCutEnabled;
varying vec2 vCutObjXY;`
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
if (uCutEnabled > 0.5) {
  vec2 cUv = (vCutObjXY - uPuffMin) / uPuffSpan;
  if (cUv.x >= 0.0 && cUv.x <= 1.0 && cUv.y >= 0.0 && cUv.y <= 1.0) {
    if (texture2D(uCutoutMask, cUv).r < 0.5) discard;
  }
}`
        );
    };
    mat.needsUpdate = true;
  };
  attachCutoutDiscard(heartRimMat, cutoutUniforms.uCutScallop, 'scallop-callig-cut-v1');
  attachCutoutDiscard(backHeartMat, cutoutUniforms.uCutBack, 'back-callig-cut-v1');

  const puffMesh = new THREE.Mesh(puffGeo, [heartPuffFaceMat, heartSideMat]);
  puffMesh.position.z = 0.01;
  puffMesh.castShadow = true;
  puffMesh.receiveShadow = true;
  heartPuff.add(puffMesh);

  // ── 4. Running Saddle Stitches & Embossed Knot Beads (InstancedMesh) ──────
  const heartStitchCount = 64;
  const baseStitchCount = 26;
  const totalStitches = heartStitchCount + baseStitchCount;
  const stitchGeo = trackGeo(new THREE.CapsuleGeometry(0.017, 0.062, 8, 16));
  const stitchInst = new THREE.InstancedMesh(stitchGeo, stitchMat, totalStitches);
  const dummy = new THREE.Object3D();

  // Stitches tracking inside the heart bevel perimeter
  for (let i = 0; i < heartStitchCount; i++) {
    const t = (i / heartStitchCount) * Math.PI * 2;
    const p = sampleHeartPoint(t, 0.097, 0.099, heartCenterY);
    const pNext = sampleHeartPoint(t + 0.04, 0.097, 0.099, heartCenterY);
    const angle = Math.atan2(pNext.y - p.y, pNext.x - p.x);

    dummy.position.set(p.x, p.y, 0.145);
    dummy.rotation.set(0, 0, angle + Math.PI / 2);
    dummy.scale.setScalar(0.92);
    dummy.updateMatrix();
    stitchInst.setMatrixAt(i, dummy.matrix);
  }

  // Stitches running neatly along the bottom skyline base strip
  for (let i = 0; i < baseStitchCount; i++) {
    const x = THREE.MathUtils.lerp(-2.42, 2.52, i / (baseStitchCount - 1));
    dummy.position.set(x, -2.47, 0.195);
    dummy.rotation.set(0, 0, Math.PI / 2);
    dummy.scale.setScalar(0.88);
    dummy.updateMatrix();
    stitchInst.setMatrixAt(heartStitchCount + i, dummy.matrix);
  }
  stitchInst.instanceMatrix.needsUpdate = true;
  stitchInst.computeBoundingSphere();
  stitchesAndBeads.add(stitchInst);

  // Decorative embossed French-knot beads echoing the reference clusters around the calligraphy
  const beadCoords: Array<[number, number]> = [
    // Top-right cluster
    [0.52, 2.02], [0.68, 2.06], [0.85, 1.98], [0.98, 1.88], [0.76, 1.92],
    // Top-left cluster
    [-0.52, 2.02], [-0.68, 2.06], [-0.85, 1.98], [-0.98, 1.88], [-0.76, 1.92],
    // Mid-right cluster
    [1.18, 1.28], [1.26, 1.12], [1.14, 1.02], [1.05, 1.19],
    // Mid-left cluster
    [-1.18, 1.28], [-1.26, 1.12], [-1.14, 1.02], [-1.05, 1.19],
    // Lower-right & lower-left framing accents
    [0.64, 0.25], [0.78, 0.14], [0.54, 0.10],
    [-0.64, 0.25], [-0.78, 0.14], [-0.54, 0.10],
  ];
  const beadGeo = trackGeo(new THREE.SphereGeometry(0.034, 24, 18));
  beadGeo.scale(1, 1, 0.45);
  const beadInst = new THREE.InstancedMesh(beadGeo, beadMat, beadCoords.length);
  beadCoords.forEach(([bx, by], idx) => {
    dummy.position.set(bx, by, 0.172);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.85 + (idx % 3) * 0.15);
    dummy.updateMatrix();
    beadInst.setMatrixAt(idx, dummy.matrix);
  });
  beadInst.instanceMatrix.needsUpdate = true;
  beadInst.computeBoundingSphere();
  stitchesAndBeads.add(beadInst);

  // ── 5. Multi-Layered Saudi Skyline Landmarks (left-to-right faithful match) ─
  const addExtrudedLayer = (
    parent: THREE.Group,
    shape: THREE.Shape,
    depth: number,
    z: number,
    faceMat: THREE.Material,
    bevel = 0.025
  ) => {
    const geo = trackGeo(
      new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel * 0.85,
        bevelSegments: 7,
      })
    );
    applyWorldPhysicalUVs(geo);
    const mesh = new THREE.Mesh(geo, [faceMat, heartEdgeBurnishMat]);
    mesh.position.z = z;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // (a) Leftmost Tall Tapered Spire (Jeddah-inspired needle tower with side cantilever balcony)
  const spireShape = new THREE.Shape();
  spireShape.moveTo(-2.58, -2.55);
  spireShape.lineTo(-1.82, -2.55);
  spireShape.lineTo(-2.06, -0.35);
  spireShape.lineTo(-2.14, 0.48);
  spireShape.lineTo(-2.19, 1.48);
  spireShape.lineTo(-2.24, 1.48);
  spireShape.lineTo(-2.30, 0.34);
  spireShape.lineTo(-2.54, 0.12); // iconic left cantilever terrace
  spireShape.lineTo(-2.34, 0.02);
  spireShape.lineTo(-2.58, -2.55);
  addExtrudedLayer(skylineBack, spireShape, 0.105, 0.01, skylinePrimaryMat, 0.016);

  // Raised blush strip on left spire
  const spireInlay = new THREE.Shape();
  spireInlay.moveTo(-2.40, -2.42);
  spireInlay.lineTo(-2.02, -2.42);
  spireInlay.lineTo(-2.16, 0.6);
  spireInlay.lineTo(-2.26, 0.6);
  spireInlay.lineTo(-2.40, -2.42);
  addExtrudedLayer(skylineFront, spireInlay, 0.035, 0.11, skylineSecondaryMat, 0.01);

  // (b) Al Faisaliah Tower (triangular spire with cross-lattice grooves)
  const faisaliahShape = new THREE.Shape();
  faisaliahShape.moveTo(-1.84, -2.55);
  faisaliahShape.lineTo(-0.88, -2.55);
  faisaliahShape.lineTo(-1.32, 0.18);
  faisaliahShape.lineTo(-1.40, 0.18);
  faisaliahShape.lineTo(-1.84, -2.55);
  addExtrudedLayer(skylineBack, faisaliahShape, 0.11, 0.01, skylineSecondaryMat, 0.016);

  // Debossed lattice lines across Al Faisaliah
  for (let i = 0; i < 6; i++) {
    const ly = -2.2 + i * 0.36;
    const halfSpan = THREE.MathUtils.lerp(0.38, 0.1, i / 6);
    const barGeo = trackGeo(new THREE.BoxGeometry(halfSpan * 2, 0.026, 0.022));
    const bar = new THREE.Mesh(barGeo, lineDebossMat);
    bar.position.set(-1.36, ly, 0.138);
    skylineFront.add(bar);
  }
  const faisaliahSpineGeo = trackGeo(new THREE.BoxGeometry(0.028, 2.35, 0.024));
  const faisaliahSpine = new THREE.Mesh(faisaliahSpineGeo, lineDebossMat);
  faisaliahSpine.position.set(-1.36, -1.2, 0.138);
  skylineFront.add(faisaliahSpine);

  // Iconic Al Faisaliah glass sphere relief dot near peak
  const faisaliahSphereGeo = trackGeo(new THREE.SphereGeometry(0.085, 36, 28));
  faisaliahSphereGeo.scale(1, 0.9, 0.42);
  const faisaliahSphere = new THREE.Mesh(faisaliahSphereGeo, skylinePrimaryMat);
  faisaliahSphere.position.set(-1.36, -0.35, 0.135);
  skylineFront.add(faisaliahSphere);

  // (c) Kingdom Centre Tower (curved top silhouette with REAL punched-out arch hole!)
  const kingdomShape = new THREE.Shape();
  kingdomShape.moveTo(-1.05, -2.55);
  kingdomShape.lineTo(-0.22, -2.55);
  kingdomShape.lineTo(-0.24, -0.25);
  kingdomShape.quadraticCurveTo(-0.25, -0.02, -0.42, -0.02);
  kingdomShape.lineTo(-0.50, -0.06);
  kingdomShape.lineTo(-0.78, -0.06);
  kingdomShape.lineTo(-0.88, 0.0);
  kingdomShape.quadraticCurveTo(-1.04, -0.02, -1.04, -0.26);
  kingdomShape.lineTo(-1.05, -2.55);

  const kingdomHole = new THREE.Path();
  kingdomHole.moveTo(-0.84, -0.18);
  kingdomHole.quadraticCurveTo(-0.64, -0.95, -0.44, -0.18);
  kingdomHole.closePath();
  kingdomShape.holes.push(kingdomHole);
  addExtrudedLayer(skylineBack, kingdomShape, 0.105, 0.005, skylinePrimaryMat, 0.015);

  // (d) Masjid al-Haram Facade Plaque (layered blush-pink center-left architectural relief)
  const haramShape = new THREE.Shape();
  haramShape.moveTo(-0.58, -2.55);
  haramShape.lineTo(0.84, -2.55);
  haramShape.lineTo(0.84, -1.16);
  haramShape.quadraticCurveTo(0.62, -0.98, 0.38, -0.98);
  haramShape.lineTo(-0.28, -1.04);
  haramShape.quadraticCurveTo(-0.52, -1.08, -0.58, -1.32);
  haramShape.closePath();
  addExtrudedLayer(skylineFront, haramShape, 0.075, 0.08, skylineSecondaryMat, 0.014);

  // Subtle debossed courtyard framing lines & Kaaba relief on the Haram plaque
  const kaabaFrameGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.42, 0.02));
  const kaabaFrame = new THREE.Mesh(kaabaFrameGeo, skylineBaseMat);
  kaabaFrame.position.set(0.08, -1.85, 0.165);
  skylineFront.add(kaabaFrame);

  const kaabaInnerGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.026));
  const kaabaInner = new THREE.Mesh(kaabaInnerGeo, skylineSecondaryMat);
  kaabaInner.position.set(0.08, -1.85, 0.169);
  skylineFront.add(kaabaInner);

  // Side vertical arch flank tower left of Haram
  const midFlankShape = new THREE.Shape();
  midFlankShape.moveTo(-0.62, -2.55);
  midFlankShape.lineTo(-0.34, -2.55);
  midFlankShape.lineTo(-0.34, -1.2);
  midFlankShape.lineTo(-0.62, -1.2);
  midFlankShape.closePath();
  addExtrudedLayer(skylineFront, midFlankShape, 0.085, 0.07, skylinePrimaryMat, 0.013);

  // (e) Makkah Clock Tower (Abraj Al Bait) with Clock Dial & Crescent Finial
  const clockTowerShape = new THREE.Shape();
  clockTowerShape.moveTo(0.62, -2.55);
  clockTowerShape.lineTo(1.42, -2.55);
  clockTowerShape.lineTo(1.42, -0.78);
  clockTowerShape.lineTo(1.36, -0.68);
  clockTowerShape.lineTo(1.36, -0.35);
  clockTowerShape.lineTo(1.24, -0.22);
  clockTowerShape.lineTo(1.24, 0.08);
  clockTowerShape.lineTo(1.12, 0.22);
  clockTowerShape.lineTo(1.06, 0.45);
  clockTowerShape.lineTo(0.98, 0.45);
  clockTowerShape.lineTo(0.92, 0.22);
  clockTowerShape.lineTo(0.80, 0.08);
  clockTowerShape.lineTo(0.80, -0.22);
  clockTowerShape.lineTo(0.68, -0.35);
  clockTowerShape.lineTo(0.68, -0.68);
  clockTowerShape.lineTo(0.62, -0.78);
  clockTowerShape.closePath();
  addExtrudedLayer(skylineFront, clockTowerShape, 0.11, 0.07, skylineSecondaryMat, 0.016);

  // Clock dial medallion
  const dialGeo = trackGeo(new THREE.CylinderGeometry(0.19, 0.19, 0.024, 64));
  dialGeo.rotateX(Math.PI / 2);
  const dialMesh = new THREE.Mesh(dialGeo, [heartEdgeBurnishMat, clockMat, clockMat]);
  dialMesh.position.set(1.02, -0.38, 0.198);
  skylineFront.add(dialMesh);

  // Ribbed vertical grooves on clock tower shaft
  for (let i = -2; i <= 2; i++) {
    const ribGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.85, 0.018));
    const rib = new THREE.Mesh(ribGeo, lineDebossMat);
    rib.position.set(1.02 + i * 0.12, -1.25, 0.194);
    skylineFront.add(rib);
  }

  // Crescent finial atop Clock Tower
  const crescentGeo = trackGeo(new THREE.TorusGeometry(0.085, 0.022, 24, 56, Math.PI * 1.45));
  const crescentMesh = new THREE.Mesh(crescentGeo, hardwareMat);
  crescentMesh.position.set(1.02, 0.56, 0.14);
  crescentMesh.rotation.z = Math.PI * 0.32;
  skylineFront.add(crescentMesh);

  // (f) Right Secondary Arch Tower (with real arch cutout)
  const rightArchShape = new THREE.Shape();
  rightArchShape.moveTo(1.36, -2.55);
  rightArchShape.lineTo(2.08, -2.55);
  rightArchShape.lineTo(2.08, -0.72);
  rightArchShape.lineTo(1.72, -0.58);
  rightArchShape.lineTo(1.36, -0.74);
  rightArchShape.closePath();

  const rightHole = new THREE.Path();
  rightHole.moveTo(1.54, -0.82);
  rightHole.quadraticCurveTo(1.72, -1.35, 1.9, -0.82);
  rightHole.closePath();
  rightArchShape.holes.push(rightHole);
  addExtrudedLayer(skylineBack, rightArchShape, 0.1, 0.01, skylinePrimaryMat, 0.015);

  // (g) Far-right Stepped Building
  const farRightShape = new THREE.Shape();
  farRightShape.moveTo(2.04, -2.55);
  farRightShape.lineTo(2.68, -2.55);
  farRightShape.lineTo(2.68, -1.16);
  farRightShape.lineTo(2.50, -1.16);
  farRightShape.lineTo(2.50, -0.98);
  farRightShape.lineTo(2.04, -0.98);
  farRightShape.closePath();
  addExtrudedLayer(skylineBack, farRightShape, 0.095, 0.015, skylinePrimaryMat, 0.014);

  // Narrow highlight accent on far right tower
  const rightAccentGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.12, 0.028));
  const rightAccent = new THREE.Mesh(rightAccentGeo, skylineSecondaryMat);
  rightAccent.position.set(2.36, -1.85, 0.13);
  skylineFront.add(rightAccent);

  // (h) Bottom Layered Ground Plinth Strip (clean, NO watermark text!)
  const baseStripShape = new THREE.Shape();
  baseStripShape.moveTo(-2.62, -2.58);
  baseStripShape.lineTo(2.70, -2.58);
  baseStripShape.lineTo(2.70, -2.35);
  baseStripShape.quadraticCurveTo(1.85, -2.18, 1.18, -2.35);
  baseStripShape.lineTo(-0.35, -2.35);
  baseStripShape.quadraticCurveTo(-0.98, -2.18, -1.55, -2.36);
  baseStripShape.lineTo(-2.62, -2.36);
  baseStripShape.closePath();
  addExtrudedLayer(skylineFront, baseStripShape, 0.055, 0.125, skylineBaseMat, 0.012);

  // ── 6. Four Selectable Parametric Leather Strap Head Assemblies ───────────
  // Only the narrow stretchable band segment marked by the user changes in
  // length, width, and thickness (unbounded mm). Anchors, collars, locking heads,
  // and pointed tips keep 100% true undistorted proportions and translate smoothly.
  let currentStrapDims: StrapDimensions = { ...DEFAULT_STRAP_DIMS[currentStrapStyle] };

  const makeBandGeo = (
    y0: number,
    lenUnits: number,
    zBase: number,
    zBow: number,
    halfW: number,
    halfT: number,
    steps = 24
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
      steps: Math.min(64, Math.max(20, Math.round(steps + safeLen * 6))),
      bevelEnabled: false,
    });
    applyBoxLeatherUVs(geo);
    return geo;
  };

  // (a) Classic folded leather tab + brass rivet (paired with metal keyring & clasp)
  const claspBaseY = 2.02;
  const strapMesh = new THREE.Mesh(
    makeBandGeo(claspBaseY, DEFAULT_STRAP_DIMS.clasp.lengthMm * KEYCHAIN_UNITS_PER_MM, -0.1, -0.1, 0.28, 0.042, 24),
    strapMat
  );
  strapMesh.name = 'ClaspStrapTab';
  strapMesh.castShadow = true;
  strapMesh.receiveShadow = true;
  claspTabGroup.add(strapMesh);

  const rivetGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.28, 48));
  rivetGeo.rotateX(Math.PI / 2);
  const rivetMesh = new THREE.Mesh(rivetGeo, hardwareMat);
  rivetMesh.name = 'ClaspStrapRivet';
  rivetMesh.position.set(0, 2.26, 0.0);
  rivetMesh.castShadow = true;
  claspTabGroup.add(rivetMesh);

  // (b) Slip-through luggage-tag strap (Anchor FIXED | Cord STRETCHES | Head+Tip TRANSLATE)
  const lugAnchorShape = new THREE.Shape();
  lugAnchorShape.moveTo(-0.34, 1.92);
  lugAnchorShape.lineTo(0.34, 1.92);
  lugAnchorShape.quadraticCurveTo(0.36, 2.28, 0.26, 2.34);
  lugAnchorShape.lineTo(-0.26, 2.34);
  lugAnchorShape.quadraticCurveTo(-0.36, 2.28, -0.34, 1.92);
  const lugAnchorGeo = trackGeo(
    new THREE.ExtrudeGeometry(lugAnchorShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 6,
    })
  );
  applyBoxLeatherUVs(lugAnchorGeo);
  const lugAnchorMesh = new THREE.Mesh(lugAnchorGeo, strapMat);
  lugAnchorMesh.name = 'LuggageStrapAnchor';
  lugAnchorMesh.position.z = -0.07;
  lugAnchorMesh.castShadow = true;
  lugAnchorMesh.receiveShadow = true;
  luggageLoopGroup.add(lugAnchorMesh);

  const lugBaseY = 2.16;
  const lugDefaultLenUnits = DEFAULT_STRAP_DIMS['luggage-loop'].lengthMm * KEYCHAIN_UNITS_PER_MM; // ~1.70
  const lugLoopMesh = new THREE.Mesh(
    makeBandGeo(lugBaseY, lugDefaultLenUnits, 0.09, 0.22, 0.15, 0.036, 24),
    strapMat
  );
  lugLoopMesh.name = 'LuggageLoopCord';
  lugLoopMesh.castShadow = true;
  lugLoopMesh.receiveShadow = true;
  luggageLoopGroup.add(lugLoopMesh);

  // Flared rounded-rectangle locking head with horizontal slot cutout (kept 100% undistorted)
  const lugHeadGroup = new THREE.Group();
  lugHeadGroup.name = 'LuggageHeadAssembly';
  const lugHeadShape = new THREE.Shape();
  lugHeadShape.moveTo(-0.19, 3.28);
  lugHeadShape.quadraticCurveTo(-0.26, 3.55, -0.39, 3.74);
  lugHeadShape.quadraticCurveTo(-0.44, 3.98, -0.26, 4.04);
  lugHeadShape.lineTo(0.26, 4.04);
  lugHeadShape.quadraticCurveTo(0.44, 3.98, 0.39, 3.74);
  lugHeadShape.quadraticCurveTo(0.26, 3.55, 0.19, 3.28);
  lugHeadShape.closePath();
  const lugSlot = new THREE.Path();
  lugSlot.moveTo(-0.22, 3.74);
  lugSlot.lineTo(0.22, 3.74);
  lugSlot.lineTo(0.22, 3.86);
  lugSlot.lineTo(-0.22, 3.86);
  lugSlot.closePath();
  lugHeadShape.holes.push(lugSlot);
  const lugHeadGeo = trackGeo(
    new THREE.ExtrudeGeometry(lugHeadShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 6,
    })
  );
  applyBoxLeatherUVs(lugHeadGeo);
  const lugHeadMesh = new THREE.Mesh(lugHeadGeo, strapMat);
  lugHeadMesh.name = 'LuggageLockHead';
  lugHeadMesh.position.z = -0.07;
  lugHeadMesh.castShadow = true;
  lugHeadMesh.receiveShadow = true;
  lugHeadGroup.add(lugHeadMesh);

  // Rounded tip "A" protruding upward through the locking head slot
  const lugTipGeo = trackGeo(new THREE.CapsuleGeometry(0.125, 0.26, 10, 20));
  lugTipGeo.scale(1, 1, 0.36);
  applyBoxLeatherUVs(lugTipGeo);
  const lugTipMesh = new THREE.Mesh(lugTipGeo, strapMat);
  lugTipMesh.name = 'LuggageTipA';
  lugTipMesh.position.set(0, 4.14, 0.01);
  lugTipMesh.castShadow = true;
  lugHeadGroup.add(lugTipMesh);
  luggageLoopGroup.add(lugHeadGroup);

  // Center seam line stitch on front of cord (tracks elongated cord length dynamically)
  const lugSeamGeo = trackGeo(new THREE.BoxGeometry(0.022, 1.0, 0.02));
  const lugSeam = new THREE.Mesh(lugSeamGeo, stitchMat);
  lugSeam.name = 'LuggageCenterSeam';
  lugSeam.position.set(0, 2.86, 0.21);
  luggageLoopGroup.add(lugSeam);

  // (c) Wide keyhole fold-over strap (Collar FIXED circular | Upper wide band STRETCHES)
  const keyCollarShape = new THREE.Shape();
  keyCollarShape.moveTo(-0.2, 1.94);
  keyCollarShape.lineTo(0.2, 1.94);
  keyCollarShape.lineTo(0.2, 2.38);
  keyCollarShape.lineTo(0.56, 2.66);
  keyCollarShape.quadraticCurveTo(0.6, 3.06, 0, 3.12);
  keyCollarShape.quadraticCurveTo(-0.6, 3.06, -0.56, 2.66);
  keyCollarShape.lineTo(-0.2, 2.38);
  keyCollarShape.closePath();
  const keyHole = new THREE.Path();
  keyHole.absarc(0, 2.76, 0.26, 0, Math.PI * 2, true);
  keyCollarShape.holes.push(keyHole);
  const keyCollarGeo = trackGeo(
    new THREE.ExtrudeGeometry(keyCollarShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 6,
      curveSegments: 48,
    })
  );
  applyBoxLeatherUVs(keyCollarGeo);
  const keyCollarMesh = new THREE.Mesh(keyCollarGeo, strapMat);
  keyCollarMesh.name = 'KeyholeCollar';
  keyCollarMesh.position.z = -0.07;
  keyCollarMesh.castShadow = true;
  keyholeWideGroup.add(keyCollarMesh);

  const keyBaseY = 2.82;
  const keyDefaultLenUnits = DEFAULT_STRAP_DIMS['keyhole-wide'].lengthMm * KEYCHAIN_UNITS_PER_MM; // ~1.36
  const keyWideMesh = new THREE.Mesh(
    makeBandGeo(keyBaseY, keyDefaultLenUnits, 0.09, 0.24, 0.44, 0.045, 48),
    strapMat
  );
  keyWideMesh.name = 'KeyholeWideBand';
  keyWideMesh.castShadow = true;
  keyholeWideGroup.add(keyWideMesh);

  // (d) Tapered pointed leather head (Band STRETCHES | Keeper wraps width | Arrowhead TRANSLATES)
  const tapBaseY = 2.02;
  const tapDefaultLenUnits = DEFAULT_STRAP_DIMS['tapered-knot'].lengthMm * KEYCHAIN_UNITS_PER_MM; // ~1.73
  const tapLoopMesh = new THREE.Mesh(
    makeBandGeo(tapBaseY, tapDefaultLenUnits, 0.08, 0.2, 0.22, 0.04, 48),
    strapMat
  );
  tapLoopMesh.name = 'TaperedStrapBand';
  tapLoopMesh.castShadow = true;
  taperedKnotGroup.add(tapLoopMesh);

  const keeperGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.28, 0.34));
  applyBoxLeatherUVs(keeperGeo);
  const keeperMesh = new THREE.Mesh(keeperGeo, strapMat);
  keeperMesh.name = 'TaperedKeeperCollar';
  keeperMesh.position.set(0, 2.68, 0);
  keeperMesh.castShadow = true;
  taperedKnotGroup.add(keeperMesh);

  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-0.24, 3.62);
  arrowShape.lineTo(0.24, 3.62);
  arrowShape.lineTo(0.22, 3.92);
  arrowShape.lineTo(0, 4.28);
  arrowShape.lineTo(-0.22, 3.92);
  arrowShape.closePath();
  const arrowGeo = trackGeo(
    new THREE.ExtrudeGeometry(arrowShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 6,
    })
  );
  applyBoxLeatherUVs(arrowGeo);
  const arrowMesh = new THREE.Mesh(arrowGeo, strapMat);
  arrowMesh.name = 'TaperedPointedHead';
  arrowMesh.position.z = -0.04;
  arrowMesh.castShadow = true;
  taperedKnotGroup.add(arrowMesh);

  const keeperRivetGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.38, 40));
  keeperRivetGeo.rotateX(Math.PI / 2);
  const keeperRivet = new THREE.Mesh(keeperRivetGeo, hardwareMat);
  keeperRivet.name = 'TaperedKeeperRivet';
  keeperRivet.position.set(0, 2.68, 0);
  taperedKnotGroup.add(keeperRivet);

  // ── 7. Full Metallic Keychain Hardware Assembly ───────────────────────────
  // Split keyring (double-coil overlapping torus for authentic thickness)
  const keyRing1Geo = trackGeo(new THREE.TorusGeometry(0.62, 0.072, 32, 96));
  const keyRing1 = new THREE.Mesh(keyRing1Geo, hardwareMat);
  keyRing1.position.set(0, 3.36, -0.025);
  keyRing1.castShadow = true;
  hardwareGroup.add(keyRing1);

  const keyRing2Geo = trackGeo(new THREE.TorusGeometry(0.62, 0.072, 32, 96));
  const keyRing2 = new THREE.Mesh(keyRing2Geo, hardwareMat);
  keyRing2.position.set(0, 3.36, 0.055);
  keyRing2.castShadow = true;
  hardwareGroup.add(keyRing2);

  // Side connector jump ring
  const jumpRingGeo = trackGeo(new THREE.TorusGeometry(0.28, 0.058, 24, 64));
  const jumpRing = new THREE.Mesh(jumpRingGeo, hardwareMat);
  jumpRing.position.set(0.66, 3.44, 0.02);
  jumpRing.rotation.y = Math.PI * 0.25;
  jumpRing.castShadow = true;
  hardwareGroup.add(jumpRing);

  // Turned swivel barrel (LatheGeometry)
  const swivelPts = [
    new THREE.Vector2(0.001, -0.22),
    new THREE.Vector2(0.11, -0.22),
    new THREE.Vector2(0.13, -0.14),
    new THREE.Vector2(0.09, -0.06),
    new THREE.Vector2(0.15, 0.0),
    new THREE.Vector2(0.15, 0.14),
    new THREE.Vector2(0.09, 0.18),
    new THREE.Vector2(0.11, 0.25),
    new THREE.Vector2(0.001, 0.26),
  ];
  const swivelGeo = trackGeo(new THREE.LatheGeometry(swivelPts, 64));
  const swivelMesh = new THREE.Mesh(swivelGeo, hardwareMat);
  swivelMesh.position.set(1.06, 3.55, 0.02);
  swivelMesh.rotation.z = -Math.PI * 0.36;
  swivelMesh.castShadow = true;
  hardwareGroup.add(swivelMesh);

  // Sculpted lobster clasp hook
  const claspGroup = new THREE.Group();
  claspGroup.position.set(1.16, 3.58, 0.02);
  claspGroup.rotation.z = 0.26;
  const claspCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.1, -0.05, 0),
      new THREE.Vector3(0.55, -0.16, 0),
      new THREE.Vector3(0.88, -0.06, 0),
      new THREE.Vector3(0.95, 0.16, 0),
      new THREE.Vector3(0.76, 0.34, 0),
      new THREE.Vector3(0.32, 0.32, 0),
      new THREE.Vector3(0.12, 0.14, 0),
    ],
    false
  );
  const claspGeo = trackGeo(new THREE.TubeGeometry(claspCurve, 72, 0.072, 28, false));
  const claspBody = new THREE.Mesh(claspGeo, hardwareMat);
  claspBody.castShadow = true;
  claspGroup.add(claspBody);

  // Thumb trigger lever
  const leverGeo = trackGeo(new THREE.CapsuleGeometry(0.048, 0.16, 10, 20));
  const lever = new THREE.Mesh(leverGeo, hardwareMat);
  lever.position.set(0.32, -0.24, 0);
  lever.rotation.z = 0.3;
  claspGroup.add(lever);

  hardwareGroup.add(claspGroup);

  // Center entire charm vertically for balanced orbiting
  root.position.set(-0.08, -0.35, 0);

  // Track independent per-layer Z offsets, deletion, thickness (Z scale), and cavity mode
  const layerMap: Record<ProceduralLayerId, THREE.Group> = {
    backPlate,
    heartScallop,
    heartPuff,
    stitchesAndBeads,
    skylineBack,
    skylineFront,
    strapGroup,
    hardwareGroup,
  };
  const layerOffsets: Record<ProceduralLayerId, number> = {
    backPlate: 0,
    heartScallop: 0,
    heartPuff: 0,
    stitchesAndBeads: 0,
    skylineBack: 0,
    skylineFront: 0,
    strapGroup: 0,
    hardwareGroup: 0,
  };
  const layerDeleted: Record<ProceduralLayerId, boolean> = {
    backPlate: false,
    heartScallop: false,
    heartPuff: false,
    stitchesAndBeads: false,
    skylineBack: false,
    skylineFront: false,
    strapGroup: false,
    hardwareGroup: false,
  };
  const layerCavity: Record<ProceduralLayerId, boolean> = {
    backPlate: false,
    heartScallop: false,
    heartPuff: false,
    stitchesAndBeads: false,
    skylineBack: false,
    skylineFront: false,
    strapGroup: false,
    hardwareGroup: false,
  };
  const cavityMaterialCache = new Map<
    THREE.Mesh,
    {
      orig: THREE.Material | THREE.Material[];
      cavity: THREE.Material | THREE.Material[];
    }
  >();

  let currentExplodeAmount = 0;
  let currentStrapLength = 1.0;
  let currentStrapOffsetY = 0;
  let currentMetalRadius = 1.0;
  const layerScales: Record<ProceduralLayerId, number> = {
    backPlate: 1,
    heartScallop: 1,
    heartPuff: 1,
    stitchesAndBeads: 1,
    skylineBack: 1,
    skylineFront: 1,
    strapGroup: 1,
    hardwareGroup: 1,
  };
  let currentBackPinOptions: BackPinOptions = { ...DEFAULT_BACK_PIN_OPTIONS };
  let currentBookCordOptions: BookCordOptions = { ...DEFAULT_BOOK_CORD_OPTIONS };

  const syncBackPinAnchor = () => {
    if (!currentBackPinOptions.enabled) {
      backPinGroup.visible = false;
      return;
    }
    backPinGroup.visible = true;
    const anchorTarget = layerDeleted.backPlate ? heartScallop : backPlate;
    const anchor = computeBackPinAnchor(
      charmBodyGroup,
      anchorTarget,
      currentBackPinOptions.distanceFromTopMm,
      0
    );
    backPinGroup.position.copy(anchor);
  };

  const syncBookCord = () => {
    const scale = currentBookCordOptions.enabled
      ? THREE.MathUtils.clamp(currentBookCordOptions.charmScalePercent, 25, 200) / 100
      : 1.0;
    charmBodyGroup.scale.setScalar(scale);

    const hideTopStrap =
      currentBookCordOptions.enabled && currentBookCordOptions.hideKeychainStrap;
    strapGroup.visible = !hideTopStrap && !layerDeleted.strapGroup;
    hardwareGroup.visible =
      !hideTopStrap && currentStrapStyle === 'clasp' && !layerDeleted.hardwareGroup;

    if (!currentBookCordOptions.enabled) {
      bookCordGroup.visible = false;
      return;
    }

    const bounds = measureCharmLocalBounds(root, charmBodyGroup);
    rebuildBookCordGroup(bookCordGroup, currentBookCordOptions, bounds, hardwareMat, {
      lowPoly: false,
      reliefMaps,
    });
  };

  const setBackPin = (opts: BackPinOptions) => {
    currentBackPinOptions = { ...opts };
    rebuildBackPinGroup(backPinGroup, currentBackPinOptions, hardwareMat);
    syncBackPinAnchor();
    if (currentBookCordOptions.enabled) syncBookCord();
  };

  const setBookCord = (opts: BookCordOptions) => {
    currentBookCordOptions = { ...opts };
    syncBookCord();
  };

  const applyLayerScaleXY = (id: ProceduralLayerId) => {
    const s = layerScales[id];
    if (id === 'hardwareGroup') {
      hardwareGroup.scale.set(
        currentMetalRadius * s,
        currentMetalRadius * s,
        hardwareGroup.scale.z
      );
    } else {
      layerMap[id].scale.set(s, s, layerMap[id].scale.z);
    }
  };

  const updateLayerTransforms = () => {
    const t = THREE.MathUtils.clamp(currentExplodeAmount, 0, 1);
    const recess = (id: ProceduralLayerId) => (layerCavity[id] ? -0.09 : 0);
    backPlate.position.z = -1.35 * t + layerOffsets.backPlate + recess('backPlate');
    heartScallop.position.z = -0.52 * t + layerOffsets.heartScallop + recess('heartScallop');
    heartPuff.position.z = 0.25 * t + layerOffsets.heartPuff + recess('heartPuff');
    stitchesAndBeads.position.z = 1.12 * t + layerOffsets.stitchesAndBeads + recess('stitchesAndBeads');
    skylineBack.position.z = 0.72 * t + layerOffsets.skylineBack + recess('skylineBack');
    skylineFront.position.z = 1.55 * t + layerOffsets.skylineFront + recess('skylineFront');

    // Keep per-layer X/Y scale percentage strictly synchronized without distorting Z thickness
    (Object.keys(layerScales) as ProceduralLayerId[]).forEach(applyLayerScaleXY);

    strapGroup.position.set(
      0,
      0.35 * t + currentStrapOffsetY,
      -0.15 * t + layerOffsets.strapGroup + recess('strapGroup')
    );

    // Anchor metal hardware at top of clasp strap tab; follows strap up/down offset seamlessly
    const claspAnchorY = claspBaseY + currentStrapDims.lengthMm * KEYCHAIN_UNITS_PER_MM + 0.02;
    const hwScale = currentMetalRadius * layerScales.hardwareGroup;
    hardwareGroup.scale.set(hwScale, hwScale, hardwareGroup.scale.z);
    hardwareGroup.position.set(
      0,
      0.92 * t + currentStrapOffsetY + claspAnchorY - 2.86 * hwScale,
      layerOffsets.hardwareGroup + recess('hardwareGroup')
    );

    syncBackPinAnchor();
    if (currentBookCordOptions.enabled) {
      syncBookCord();
    }
    // Hide the continuous inner tunnel only while user pulls layers apart in exploded view
    cavityWallMesh.visible =
      currentCalligOptions.debossed &&
      currentCalligOptions.stopAtLayer !== 'heartPuff' &&
      currentExplodeAmount <= 0.02;
  };

  // Build default rear mounting pin 10 mm (1 cm) below the top edge on mount
  setBackPin(currentBackPinOptions);

  const applyStrapDimensions = (dims: StrapDimensions) => {
    const lengthMm = Math.max(2, Number(dims.lengthMm) || 2);
    const widthMm = Math.max(0.5, Number(dims.widthMm) || 0.5);
    const thicknessMm = Math.max(0.2, Number(dims.thicknessMm) || 0.2);
    const metalRadiusMm = Math.max(3, Number(dims.metalRadiusMm) || 3);

    currentStrapDims = { lengthMm, widthMm, thicknessMm, metalRadiusMm };
    currentMetalRadius = metalRadiusMm / 18;

    const lenUnits = lengthMm * KEYCHAIN_UNITS_PER_MM;
    const halfW = (widthMm * KEYCHAIN_UNITS_PER_MM) * 0.5;
    const halfT = (thicknessMm * KEYCHAIN_UNITS_PER_MM) * 0.5;

    const swapGeo = (mesh: THREE.Mesh, nextGeo: THREE.BufferGeometry) => {
      const old = mesh.geometry;
      mesh.geometry = nextGeo;
      old.dispose();
    };

    if (currentStrapStyle === 'clasp') {
      swapGeo(strapMesh, makeBandGeo(claspBaseY, lenUnits, -0.1, -0.1, halfW, halfT, 24));
      rivetMesh.position.y = claspBaseY + Math.min(0.32, lenUnits * 0.35);
    } else if (currentStrapStyle === 'luggage-loop') {
      // ONLY stretch the narrow middle cord; anchor stays at base & head+tip translate undistorted
      swapGeo(lugLoopMesh, makeBandGeo(lugBaseY, lenUnits, 0.09, 0.22, halfW, halfT, 24));
      const deltaY = lenUnits - lugDefaultLenUnits;
      lugHeadGroup.position.y = deltaY;
      const seamLen = Math.max(0.18, lenUnits - 0.52);
      lugSeam.scale.y = seamLen;
      lugSeam.position.set(0, lugBaseY + lenUnits * 0.43, 0.2 + halfT * 0.9);
    } else if (currentStrapStyle === 'keyhole-wide') {
      // ONLY stretch the upper loop band; circular keyhole collar stays 100% undistorted
      swapGeo(keyWideMesh, makeBandGeo(keyBaseY, lenUnits, 0.09, 0.24, halfW, halfT, 24));
    } else if (currentStrapStyle === 'tapered-knot') {
      // ONLY stretch the narrow loop band; arrowhead tip translates undistorted & keeper wraps width
      swapGeo(tapLoopMesh, makeBandGeo(tapBaseY, lenUnits, 0.08, 0.2, halfW, halfT, 22));
      const deltaY = lenUnits - tapDefaultLenUnits;
      arrowMesh.position.y = deltaY;
      keeperMesh.scale.x = Math.max(0.55, (halfW * 2 + 0.16) / 0.62);
      keeperMesh.scale.z = Math.max(0.75, (0.26 + halfT * 2) / 0.34);
      const keeperY = tapBaseY + Math.min(0.72, lenUnits * 0.38);
      keeperMesh.position.y = keeperY;
      keeperRivet.position.y = keeperY;
    } else if (currentStrapStyle === 'round-chain') {
      currentChainDims = {
        lengthMm: Math.max(4, lengthMm),
        linkDiameterMm: Math.max(3, widthMm),
        wireThicknessMm: Math.max(0.5, thicknessMm),
        ringRadiusMm: Math.max(4, metalRadiusMm),
      };
      rebuildRoundChainGroup(roundChainGroup, currentChainDims, hardwareMat, {
        baseY: 2.02,
        baseZ: 0,
      });
    }

    updateLayerTransforms();
  };

  const setChainDimensions = (dims: ChainDimensions) => {
    currentChainDims = {
      lengthMm: Math.max(4, Number(dims.lengthMm) || 4),
      linkDiameterMm: Math.max(3, Number(dims.linkDiameterMm) || 3),
      wireThicknessMm: Math.max(0.5, Number(dims.wireThicknessMm) || 0.5),
      ringRadiusMm: Math.max(4, Number(dims.ringRadiusMm) || 4),
    };
    rebuildRoundChainGroup(roundChainGroup, currentChainDims, hardwareMat, {
      baseY: 2.02,
      baseZ: 0,
    });
    updateLayerTransforms();
  };

  // ── Dynamic Colorway, Strap, Texture & Layer Updaters ─────────────────────
  const applyStrapStyle = (style: StrapStyleId) => {
    currentStrapStyle = style;
    const hideTopStrap =
      currentBookCordOptions.enabled && currentBookCordOptions.hideKeychainStrap;
    claspTabGroup.visible = style === 'clasp';
    strapGroup.visible = !hideTopStrap && !layerDeleted.strapGroup;
    hardwareGroup.visible =
      !hideTopStrap && style === 'clasp' && !layerDeleted.hardwareGroup;
    luggageLoopGroup.visible = style === 'luggage-loop';
    keyholeWideGroup.visible = style === 'keyhole-wide';
    taperedKnotGroup.visible = style === 'tapered-knot';
    roundChainGroup.visible = style === 'round-chain';
  };
  applyStrapStyle(currentStrapStyle);

  const applyStrapImage = (img: HTMLImageElement | null) => {
    if (customStrapTex) {
      customStrapTex.dispose();
      customStrapTex = null;
    }
    if (!img) {
      strapMat.map = reliefMaps.grainMap;
      strapMat.color.set(currentPalette.heartHex);
      strapMat.needsUpdate = true;
      return;
    }
    const w = img.naturalWidth || img.width || 512;
    const h = img.naturalHeight || img.height || 512;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1024, Math.max(256, w));
    canvas.height = Math.min(1024, Math.max(256, h));
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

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

  const getActiveMapPalette = (): LeatherPalette => {
    if (currentEdition !== 'metal') return currentPalette;
    const mp = currentMetalPalette;
    return {
      id: 'charcoal',
      nameAr: mp.nameAr,
      subtitleAr: mp.subtitleAr,
      swatchHex: mp.swatchHex,
      heartHex: mp.heartPuffHex,
      heartDarkHex: mp.heartScallopHex,
      edgeHex: mp.edgeHex,
      beadHex: mp.beadHex,
      calligraphyHex: mp.calligraphyHex,
      stitchHex: mp.stitchHex,
      skylinePrimaryHex: mp.skylinePrimaryHex,
      skylineSecondaryHex: mp.skylineSecondaryHex,
      skylineBaseHex: mp.skylineBaseHex,
      skylineLineHex: mp.skylineLineHex,
      defaultMetal: mp.defaultMetal,
    };
  };

  const syncCavityWallColor = () => {
    const activePal = getActiveMapPalette();
    if (currentEdition === 'metal') {
      cavityWallMat.metalness = 0.92;
      cavityWallMat.roughness = 0.36;
    } else {
      cavityWallMat.metalness = 0.0;
      cavityWallMat.roughness = 0.88;
    }
    if (currentCalligOptions.blindDeboss) {
      cavityWallMat.color.set(activePal.edgeHex).multiplyScalar(0.76);
    } else {
      cavityWallMat.color.set(currentCalligOptions.textColorHex || activePal.edgeHex);
    }
    cavityWallMat.needsUpdate = true;
  };

  const syncLayerCutouts = () => {
    const isDeb = currentCalligOptions.debossed;
    const stop = currentCalligOptions.stopAtLayer;
    const piercePuff = isDeb && (stop === 'heartScallop' || stop === 'backPlate' || stop === 'all');
    const pierceScallop = isDeb && (stop === 'backPlate' || stop === 'all');
    const pierceBack = isDeb && stop === 'all';

    // Channel-0 RGBA alpha cutout directly inside piercedMap works unconditionally on every WebGL driver
    heartPuffFaceMat.map = piercePuff ? heartMaps.piercedMap : heartMaps.map;
    heartPuffFaceMat.alphaMap = null;
    heartPuffFaceMat.alphaTest = piercePuff ? 0.5 : 0;
    heartPuffFaceMat.side = THREE.FrontSide;
    heartPuffFaceMat.needsUpdate = true;

    // Object-XY shader cutout on scallop & back heart layers (preserves leather grain UV & crevice AO uv1)
    cutoutUniforms.uCutoutMask.value = heartMaps.cutoutAlphaMap;
    cutoutUniforms.uCutScallop.value = pierceScallop ? 1.0 : 0.0;
    cutoutUniforms.uCutBack.value = pierceBack ? 1.0 : 0.0;

    syncCavityWallColor();

    if (!piercePuff) {
      cavityWallMesh.visible = false;
      return;
    }

    // Compute EXACT live Z coordinates accounting for each layer's position AND thickness (scale.z)
    const puffScaleZ = heartPuff.scale.z;
    const scallopScaleZ = heartScallop.scale.z;
    const backScaleZ = backPlate.scale.z;
    const zFrontBase = heartPuff.position.z + (puffMesh.position.z + 0.075 + 0.055) * puffScaleZ;
    const zFloor =
      stop === 'heartScallop'
        ? heartScallop.position.z + (scallopMesh.position.z + 0.095 + 0.022) * scallopScaleZ
        : stop === 'backPlate'
          ? backPlate.position.z + (backHeartMesh.position.z + 0.055 + 0.024) * backScaleZ
          : backPlate.position.z + (backHeartMesh.position.z - 0.024) * backScaleZ;

    if (zFrontBase <= zFloor + 0.008) {
      cavityWallMesh.visible = false;
      return;
    }

    const oldWallGeo = cavityWallMesh.geometry;
    cavityWallMesh.geometry = buildCalligraphyCavityWallGeometry(
      heartMaps.cutoutCanvas,
      {
        minX: puffBox.min.x,
        maxX: puffBox.max.x,
        minY: puffBox.min.y,
        maxY: puffBox.max.y,
        zFrontBase,
        zFloor,
        domeCenterY: heartCenterY,
        domeHalfW: puffSpanX * 0.5,
        domeHalfH: puffSpanY * 0.5,
        domeStrength: 0.06 * puffScaleZ,
        isThroughCut: stop === 'all',
        resolution: 260,
      }
    );
    oldWallGeo.dispose();
    cavityWallMesh.scale.set(layerScales.heartPuff, layerScales.heartPuff, 1);
    cavityWallMesh.visible = currentExplodeAmount <= 0.02;
  };

  const refreshHeartMaps = () => {
    const oldHeartMaps = heartMaps;
    heartMaps = createHeartCalligraphyMaps(
      getActiveMapPalette(),
      reliefMaps,
      maxAnisotropy,
      currentCalligOptions
    );
    heartPuffFaceMat.normalMap = heartMaps.normalMap;
    heartPuffFaceMat.roughnessMap = heartMaps.roughnessMap;
    heartPuffFaceMat.userData.reliefMm = reliefUserData(reliefMaps.config);
    heartPuffFaceMat.userData.calligraphy = {
      debossed: currentCalligOptions.debossed,
      depthMm: currentCalligOptions.depthMm,
      stopAtLayer: currentCalligOptions.stopAtLayer,
      lines: currentCalligOptions.lines,
    };
    syncLayerCutouts();
    oldHeartMaps.dispose();
  };

  const syncMaterialPBR = () => {
    const isMetal = currentEdition === 'metal';
    const mp = currentMetalPalette;
    const baseRough = isMetal ? mp.bodyRoughness : 0.96;
    const bodyNormalScale = isMetal ? 0.16 : 1.0;

    const configurePhys = (
      mat: THREE.MeshPhysicalMaterial,
      rough: number,
      metal: number,
      aoInt: number,
      sheen: number,
      coat: number,
      coatRough: number,
      nScale = bodyNormalScale
    ) => {
      mat.roughness = rough;
      mat.metalness = metal;
      mat.aoMapIntensity = aoInt;
      mat.sheen = sheen;
      mat.clearcoat = coat;
      mat.clearcoatRoughness = coatRough;
      if (mat.normalScale) mat.normalScale.set(nScale, nScale);
      if (isMetal) {
        mat.roughnessMap = null;
        mat.anisotropy = 0.45;
        mat.anisotropyRotation = Math.PI / 5;
      } else {
        mat.roughnessMap = mat === heartPuffFaceMat ? heartMaps.roughnessMap : reliefMaps.roughnessMap;
        mat.anisotropy = 0;
      }
      mat.needsUpdate = true;
    };

    if (isMetal) {
      configurePhys(backLeatherMat, baseRough + 0.08, mp.bodyMetalness, 0.22, 0, 0.24, 0.2);
      configurePhys(backHeartMat, baseRough + 0.08, mp.bodyMetalness, 0.22, 0, 0.24, 0.2);
      configurePhys(heartRimMat, baseRough + 0.02, mp.bodyMetalness, 0.22, 0, 0.3, 0.16);
      configurePhys(heartEdgeBurnishMat, Math.max(0.11, baseRough - 0.05), 0.99, 0.1, 0, 0.35, 0.12, 0.12);
      configurePhys(heartPuffFaceMat, baseRough - 0.02, mp.bodyMetalness, 0.18, 0, 0.3, 0.15, 0.18);
      configurePhys(heartSideMat, baseRough, mp.bodyMetalness, 0.2, 0, 0.28, 0.18);
      configurePhys(skylinePrimaryMat, baseRough + 0.06, mp.bodyMetalness, 0.24, 0, 0.22, 0.22);
      configurePhys(skylineSecondaryMat, Math.max(0.12, baseRough - 0.03), mp.bodyMetalness, 0.2, 0, 0.32, 0.15);
      configurePhys(skylineBaseMat, baseRough + 0.1, mp.bodyMetalness, 0.26, 0, 0.18, 0.24);
      configurePhys(beadMat, Math.max(0.1, baseRough - 0.08), 0.99, 0, 0, 0.38, 0.1, 0.1);
      configurePhys(strapMat, baseRough, mp.bodyMetalness, 0.2, 0, 0.26, 0.18, 0.2);
      stitchMat.metalness = 0.97;
      stitchMat.roughness = 0.16;
      lineDebossMat.metalness = 0.88;
      lineDebossMat.roughness = 0.38;
    } else {
      configurePhys(backLeatherMat, 1.0, 0.0, 0.65, 0.25, 0, 0.5);
      configurePhys(backHeartMat, 1.0, 0.0, 0.65, 0.25, 0, 0.5);
      configurePhys(heartRimMat, 0.95, 0.02, 0.72, 0, 0.14, 0.48);
      configurePhys(heartEdgeBurnishMat, 0.36, 0.04, 0, 0, 0.42, 0.3, 1.0);
      configurePhys(heartPuffFaceMat, 0.94, 0.02, 0, 0.3, 0.12, 0.45, 1.0);
      configurePhys(heartSideMat, 0.95, 0.0, 0.65, 0, 0, 0.5);
      configurePhys(skylinePrimaryMat, 0.98, 0.0, 0.72, 0, 0, 0.5);
      configurePhys(skylineSecondaryMat, 0.95, 0.0, 0.68, 0, 0, 0.5);
      configurePhys(skylineBaseMat, 1.0, 0.0, 0.75, 0, 0, 0.5);
      configurePhys(beadMat, 0.38, 0.08, 0, 0, 0.35, 0.35, 1.0);
      configurePhys(strapMat, 0.92, 0.0, 0.85, 0, 0, 0.5, 1.4);
      stitchMat.metalness = 0.04;
      stitchMat.roughness = 0.58;
      lineDebossMat.metalness = 0.0;
      lineDebossMat.roughness = 0.85;
    }
    stitchMat.needsUpdate = true;
    lineDebossMat.needsUpdate = true;
    syncCavityWallColor();
  };

  const updateCalligraphy = (opts: HeartCalligraphyOptions) => {
    currentCalligOptions = {
      ...opts,
      lines: [...opts.lines] as [string, string, string],
    };
    refreshHeartMaps();
  };

  const applyColorsFromActiveEdition = () => {
    const pal = getActiveMapPalette();
    refreshHeartMaps();

    const oldClock = clockTex;
    clockTex = createClockDialTexture(pal, maxAnisotropy);
    clockMat.map = clockTex;
    clockMat.needsUpdate = true;
    oldClock.dispose();

    const backHex = currentEdition === 'metal' ? currentMetalPalette.backPlateHex : currentPalette.edgeHex;
    backLeatherMat.color.set(backHex);
    backHeartMat.color.set(backHex);
    heartRimMat.color.set(pal.heartDarkHex);
    heartEdgeBurnishMat.color.set(pal.edgeHex);
    heartSideMat.color.set(pal.heartHex);
    skylinePrimaryMat.color.set(pal.skylinePrimaryHex);
    skylineSecondaryMat.color.set(pal.skylineSecondaryHex);
    skylineBaseMat.color.set(pal.skylineBaseHex);
    lineDebossMat.color.set(pal.skylineLineHex);
    stitchMat.color.set(pal.stitchHex);
    beadMat.color.set(pal.beadHex);
    if (!customStrapTex) {
      strapMat.color.set(pal.heartHex);
    }
  };

  const applyPalette = (palette: LeatherPalette) => {
    currentPalette = { ...palette };
    if (currentEdition === 'leather') {
      applyColorsFromActiveEdition();
    }
  };

  const applyMetal = (metal: MetalPreset) => {
    hardwareMat.color.set(metal.colorHex);
    hardwareMat.metalness = metal.metalness;
    hardwareMat.roughness = metal.roughness;
    hardwareMat.needsUpdate = true;
  };

  const applyMaterialEdition = (
    edition: MaterialEdition,
    metalPreset: MetalPreset,
    metalPalette?: MetalBodyPalette
  ) => {
    currentEdition = edition;
    if (metalPalette) {
      currentMetalPalette = metalPalette;
    }
    applyMetal(metalPreset);
    syncMaterialPBR();
    applyColorsFromActiveEdition();
  };

  const setLayerOffset = (layerId: ProceduralLayerId, zOffset: number) => {
    layerOffsets[layerId] = zOffset;
    updateLayerTransforms();
    if (
      currentCalligOptions.debossed &&
      currentCalligOptions.stopAtLayer !== 'heartPuff' &&
      (layerId === 'heartPuff' || layerId === 'heartScallop' || layerId === 'backPlate')
    ) {
      syncLayerCutouts();
    }
  };

  const setLayerColor = (layerId: ProceduralLayerId, hexColor: string) => {
    switch (layerId) {
      case 'backPlate':
        backLeatherMat.color.set(hexColor);
        backHeartMat.color.set(hexColor);
        break;
      case 'heartScallop':
        heartRimMat.color.set(hexColor);
        heartEdgeBurnishMat.color.set(hexColor);
        break;
      case 'heartPuff': {
        currentPalette = { ...currentPalette, heartHex: hexColor };
        refreshHeartMaps();
        heartSideMat.color.set(hexColor);
        break;
      }
      case 'stitchesAndBeads':
        stitchMat.color.set(hexColor);
        beadMat.color.set(hexColor);
        break;
      case 'skylineBack':
        skylinePrimaryMat.color.set(hexColor);
        skylineBaseMat.color.set(hexColor);
        break;
      case 'skylineFront': {
        skylineSecondaryMat.color.set(hexColor);
        currentPalette = { ...currentPalette, skylineSecondaryHex: hexColor };
        const oldClock = clockTex;
        clockTex = createClockDialTexture(currentPalette, maxAnisotropy);
        clockMat.map = clockTex;
        clockMat.needsUpdate = true;
        oldClock.dispose();
        break;
      }
      case 'strapGroup':
        if (customStrapTex) {
          strapMat.color.set(hexColor);
        } else {
          currentPalette = { ...currentPalette, heartHex: hexColor };
          strapMat.color.set(hexColor);
        }
        break;
      case 'hardwareGroup':
        hardwareMat.color.set(hexColor);
        break;
    }
  };

  const cloneToCavityMaterial = (mat: THREE.Material): THREE.Material => {
    const cloned = mat.clone() as THREE.MeshPhysicalMaterial;
    cloned.side = THREE.BackSide;
    cloned.roughness = 0.95;
    cloned.metalness = 0.0;
    if ('clearcoat' in cloned) cloned.clearcoat = 0;
    if ('envMapIntensity' in cloned) cloned.envMapIntensity = 0.18;
    if (cloned.color) {
      cloned.color.multiplyScalar(0.46);
    }
    cloned.needsUpdate = true;
    disposables.push(cloned);
    return cloned;
  };

  const setLayerDeleted = (layerId: ProceduralLayerId, deleted: boolean) => {
    layerDeleted[layerId] = deleted;
    const hideTopStrap =
      currentBookCordOptions.enabled && currentBookCordOptions.hideKeychainStrap;
    if (layerId === 'hardwareGroup') {
      hardwareGroup.visible = !hideTopStrap && !deleted && currentStrapStyle === 'clasp';
    } else if (layerId === 'strapGroup') {
      strapGroup.visible = !hideTopStrap && !deleted;
    } else {
      layerMap[layerId].visible = !deleted;
    }
    if (currentBookCordOptions.enabled) syncBookCord();
  };

  const setLayerThickness = (layerId: ProceduralLayerId, thicknessScale: number) => {
    const clamped = THREE.MathUtils.clamp(thicknessScale, 0.2, 3.0);
    layerMap[layerId].scale.z = clamped;
    syncBackPinAnchor();
    if (
      currentCalligOptions.debossed &&
      currentCalligOptions.stopAtLayer !== 'heartPuff' &&
      (layerId === 'heartPuff' || layerId === 'heartScallop' || layerId === 'backPlate')
    ) {
      syncLayerCutouts();
    }
  };

  const setLayerScale = (layerId: ProceduralLayerId, scalePercent: number) => {
    const clampedPct = THREE.MathUtils.clamp(scalePercent, 20, 250);
    layerScales[layerId] = clampedPct / 100;
    updateLayerTransforms();
    if (
      currentCalligOptions.debossed &&
      currentCalligOptions.stopAtLayer !== 'heartPuff' &&
      layerId === 'heartPuff'
    ) {
      cavityWallMesh.scale.set(layerScales.heartPuff, layerScales.heartPuff, 1);
    }
  };

  const setStrapLength = (lengthScale: number) => {
    currentStrapLength = THREE.MathUtils.clamp(lengthScale, 0.6, 1.85);
    updateLayerTransforms();
  };

  const setStrapOffsetY = (offsetYUnits: number) => {
    currentStrapOffsetY = offsetYUnits;
    updateLayerTransforms();
  };

  const setMetalRadius = (radiusScale: number) => {
    currentMetalRadius = THREE.MathUtils.clamp(radiusScale, 0.6, 1.85);
    updateLayerTransforms();
  };

  const setLayerCavity = (layerId: ProceduralLayerId, isCavity: boolean) => {
    layerCavity[layerId] = isCavity;
    const grp = layerMap[layerId];
    grp.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      let entry = cavityMaterialCache.get(child);
      if (!entry && isCavity) {
        const orig = child.material;
        const cavity = Array.isArray(orig)
          ? orig.map(cloneToCavityMaterial)
          : cloneToCavityMaterial(orig);
        entry = { orig, cavity };
        cavityMaterialCache.set(child, entry);
      }
      if (entry) {
        child.material = isCavity ? entry.cavity : entry.orig;
        child.castShadow = !isCavity;
        child.receiveShadow = true;
      }
    });
    updateLayerTransforms();
  };

  const updateReliefMaps = (nextRelief: LeatherReliefMaps) => {
    reliefMaps = nextRelief;
    const sharedLeatherMats = [
      backLeatherMat,
      backHeartMat,
      heartRimMat,
      heartSideMat,
      skylinePrimaryMat,
      skylineSecondaryMat,
      skylineBaseMat,
      strapMat,
    ];
    for (const mat of sharedLeatherMats) {
      mat.normalMap = nextRelief.normalMap;
      mat.roughnessMap = currentEdition === 'metal' ? null : nextRelief.roughnessMap;
      mat.aoMap = nextRelief.aoMap;
      mat.userData.reliefMm = reliefUserData(nextRelief.config);
      mat.needsUpdate = true;
    }
    if (!customStrapTex) {
      strapMat.map = nextRelief.grainMap;
      strapMat.needsUpdate = true;
    }
    refreshHeartMaps();
    if (currentEdition === 'metal') {
      syncMaterialPBR();
    }
  };

  const setExplode = (amount: number) => {
    currentExplodeAmount = THREE.MathUtils.clamp(amount, 0, 1);
    updateLayerTransforms();
  };

  const dispose = () => {
    if (ownsInitialRelief) {
      reliefMaps.dispose();
    }
    heartMaps.dispose();
    clockTex.dispose();
    if (customStrapTex) {
      customStrapTex.dispose();
      customStrapTex = null;
    }
    strapMesh.geometry.dispose();
    lugLoopMesh.geometry.dispose();
    keyWideMesh.geometry.dispose();
    tapLoopMesh.geometry.dispose();
    backPinGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    });
    roundChainGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    });
    bookCordGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (m.userData.__bookCordOwned) m.dispose();
        });
      }
    });
    cavityWallMesh.geometry.dispose();
    disposables.forEach((item) => item.dispose());
  };

  return {
    root,
    layers: {
      backPlate,
      heartScallop,
      heartPuff,
      stitchesAndBeads,
      skylineBack,
      skylineFront,
      strapGroup,
      hardwareGroup,
    },
    applyPalette,
    applyMetal,
    applyMaterialEdition,
    applyStrapStyle,
    applyStrapImage,
    setLayerOffset,
    setLayerColor,
    setLayerDeleted,
    setLayerThickness,
    setLayerScale,
    setLayerCavity,
    setStrapLength,
    setStrapOffsetY,
    setMetalRadius,
    setStrapDimensions: applyStrapDimensions,
    setChainDimensions,
    updateReliefMaps,
    updateCalligraphy,
    setBackPin,
    setBookCord,
    setExplode,
    dispose,
  };
}
