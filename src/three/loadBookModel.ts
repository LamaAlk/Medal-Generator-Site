import * as THREE from 'three';
import { layerFxTexture, applyLayerRotation } from './layerFx';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BUMP_MAP_LIBRARY,
  HARDWARE_FINISH_PRESETS,
  type BookConfig,
  type BookHardwareFinish,
  type MountedCharmItem,
} from '../data/bookPresets';
import {
  BOOK_UNITS_PER_MM,
  type BookComposerPbrMaps,
  type BookPrecisionReliefInput,
  type BuiltBookAssembly,
  type SpineEyeletAnchor,
} from './buildBookModel';

// Lazy raw loaders for root book_*.obj and book_*.mtl — keeps heavy meshes out of the main bundle
const objModules = import.meta.glob('/*.obj', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;

const mtlModules = import.meta.glob('/*.mtl', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;

const parsedTemplateCache = new Map<string, THREE.Group>();
const importedTemplateCache = new Map<string, THREE.Group>();
const loadingPromiseCache = new Map<string, Promise<THREE.Group>>();
const texCache = new Map<string, THREE.Texture>();
const texLoader = new THREE.TextureLoader();

/** Register a dynamically imported 3D book template (OBJ/GLB/GLTF/STL/PLY/FBX/DAE) with zero polygon caps. */
export function registerImportedBookTemplate(modelKey: string, template: THREE.Group) {
  importedTemplateCache.set(modelKey, template);
}

/** Dispose & remove a dynamically imported 3D book template from the registry. */
export function unregisterImportedBookTemplate(modelKey: string) {
  const tpl = importedTemplateCache.get(modelKey);
  if (tpl) {
    tpl.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => m?.dispose?.());
      }
    });
    importedTemplateCache.delete(modelKey);
  }
}

function loadTextureCached(
  url: string,
  isSrgb: boolean,
  maxAniso: number,
  onReady?: () => void
): THREE.Texture {
  const key = `${url}|${isSrgb ? 'srgb' : 'lin'}`;
  const existing = texCache.get(key);
  if (existing) {
    existing.anisotropy = Math.min(8, maxAniso);
    if (existing.image) onReady?.();
    return existing;
  }
  const tex = texLoader.load(url, () => {
    tex.needsUpdate = true;
    onReady?.();
  });
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  texCache.set(key, tex);
  return tex;
}

/** Determine whether a mesh is an empty degenerate artifact or a flat ground shadow quad */
function isIgnoredSubmesh(mesh: THREE.Mesh): boolean {
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position');
  if (!pos || pos.count < 3) return true;

  geo.computeBoundingBox();
  const box = geo.boundingBox;
  if (!box) return true;
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim < 0.002) return true;

  // Filter out 4-vertex flat ground shadow/backdrop quads (e.g. d < 0.6 or negligible thickness)
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const hasSemiTransparent = mats.some(
    (m) => m && 'opacity' in m && typeof m.opacity === 'number' && m.opacity < 0.7
  );
  if (pos.count <= 6 && hasSemiTransparent) return true;

  const dims = [size.x, size.y, size.z].sort((a, b) => a - b);
  if (pos.count <= 6 && dims[0] < maxDim * 0.005) return true;

  return false;
}

/**
 * Weld duplicate vertices sharing exact position/UV coordinates and compute silky smooth normals.
 * Preserves sharp edges along UV seams while eliminating flat-shaded faceting from vn-less OBJs.
 */
function buildSmoothWeldedGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = source.clone();

  // Ensure valid UV coordinates exist so PBR albedo/bump/normal maps sample cleanly on every mesh
  if (!geo.getAttribute('uv')) {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (pos) {
      geo.computeBoundingBox();
      const box = geo.boundingBox ?? new THREE.Box3();
      const size = new THREE.Vector3();
      box.getSize(size);
      const uvs = new Float32Array(pos.count * 2);
      const sx = Math.max(0.001, size.x);
      const sy = Math.max(0.001, size.y);
      const sz = Math.max(0.001, size.z);
      const useXZ = size.y <= size.x && size.y <= size.z;
      const useYZ = size.x <= size.y && size.x <= size.z;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        if (useXZ) {
          uvs[i * 2] = (x - box.min.x) / sx;
          uvs[i * 2 + 1] = (z - box.min.z) / sz;
        } else if (useYZ) {
          uvs[i * 2] = (z - box.min.z) / sz;
          uvs[i * 2 + 1] = (y - box.min.y) / sy;
        } else {
          uvs[i * 2] = (x - box.min.x) / sx;
          uvs[i * 2 + 1] = (y - box.min.y) / sy;
        }
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
  }

  // Drop stale/unsmoothed normals before welding so identical seam-free vertices merge properly
  if (geo.getAttribute('normal')) {
    geo.deleteAttribute('normal');
  }

  // Remove any incompatible extra attributes before mergeVertices
  const allowedAttrs = new Set(['position', 'uv']);
  Object.keys(geo.attributes).forEach((attrName) => {
    if (!allowedAttrs.has(attrName)) {
      geo.deleteAttribute(attrName);
    }
  });

  try {
    const welded = mergeVertices(geo, 1e-4);
    geo.dispose();
    geo = welded;
  } catch {
    // Keep cloned geometry as fallback if merging fails on an unexpected topology
  }

  geo.computeVertexNormals();

  // Guard against degenerate zero-area triangles producing NaN normals
  const nAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (nAttr) {
    let fixed = false;
    for (let i = 0; i < nAttr.count; i++) {
      const nx = nAttr.getX(i);
      const ny = nAttr.getY(i);
      const nz = nAttr.getZ(i);
      if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz) || (nx === 0 && ny === 0 && nz === 0)) {
        nAttr.setXYZ(i, 0, 0, 1);
        fixed = true;
      }
    }
    if (fixed) nAttr.needsUpdate = true;
  }

  return geo;
}

/**
 * Lazily fetches and parses `/${modelKey}.obj` and `/${modelKey}.mtl` from root using
 * OBJLoader / MTLLoader `.parse()` on raw text, normalized upright facing +Z and centered at origin.
 */
export async function loadBookTemplate(modelKey: string): Promise<THREE.Group> {
  const imported = importedTemplateCache.get(modelKey);
  if (imported) return imported;

  const cached = parsedTemplateCache.get(modelKey);
  if (cached) return cached;

  const inflight = loadingPromiseCache.get(modelKey);
  if (inflight) return inflight;

  const objPath = `/${modelKey}.obj`;
  const mtlPath = `/${modelKey}.mtl`;
  const objLoaderFn = objModules[objPath];
  const mtlLoaderFn = mtlModules[mtlPath];

  if (!objLoaderFn) {
    throw new Error(`OBJ model not found: ${objPath}`);
  }

  const promise = (async () => {
    const [objText, mtlText] = await Promise.all([
      objLoaderFn(),
      mtlLoaderFn ? mtlLoaderFn() : Promise.resolve(''),
    ]);

    const objLoader = new OBJLoader();
    if (mtlText) {
      const mtlLoader = new MTLLoader();
      const materials = mtlLoader.parse(mtlText, '');
      materials.preload();
      objLoader.setMaterials(materials);
    }

    const parsed = objLoader.parse(objText);
    const cleaned = new THREE.Group();
    cleaned.name = `ObjBookTemplate_${modelKey}`;

    const meshes: THREE.Mesh[] = [];
    parsed.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (!isIgnoredSubmesh(child)) {
          meshes.push(child);
        }
      }
    });

    // Compute aggregate bounds before orientation
    const rawBox = new THREE.Box3();
    meshes.forEach((m) => {
      m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox) {
        rawBox.union(m.geometry.boundingBox);
      }
    });
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    // Check whether MTL/OBJ actually embeds any real image texture maps
    let hasEmbeddedMaps = false;
    const pivot = new THREE.Group();
    meshes.forEach((m) => {
      const geo = buildSmoothWeldedGeometry(m.geometry);
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        if (
          mat &&
          (('map' in mat && Boolean((mat as THREE.MeshStandardMaterial).map)) ||
            ('normalMap' in mat && Boolean((mat as THREE.MeshStandardMaterial).normalMap)))
        ) {
          hasEmbeddedMaps = true;
        }
      });
      const meshClone = new THREE.Mesh(geo, m.material);
      meshClone.name = m.name || 'ObjSubmesh';
      meshClone.castShadow = true;
      meshClone.receiveShadow = true;
      pivot.add(meshClone);
    });

    // Orient upright facing +Z with spine toward -X:
    //  - Shelf books (thickness along X): rotateY(-90°) sends spine (+Z) -> -X and cover (+X) -> +Z
    //  - Flat large books (thickness along Y): rotateX(+90°) stands cover (+Y) facing +Z
    if (rawSize.x < rawSize.y && rawSize.x < rawSize.z) {
      pivot.rotation.y = -Math.PI * 0.5;
    } else if (rawSize.y < rawSize.x && rawSize.y < rawSize.z) {
      pivot.rotation.x = Math.PI * 0.5;
    }
    pivot.updateMatrixWorld(true);

    // Center the rotated model precisely at origin (0, 0, 0)
    const orientedBox = new THREE.Box3().setFromObject(pivot);
    const orientedCenter = new THREE.Vector3();
    const orientedSize = new THREE.Vector3();
    orientedBox.getCenter(orientedCenter);
    orientedBox.getSize(orientedSize);

    pivot.position.sub(orientedCenter);
    cleaned.add(pivot);
    cleaned.userData.orientedSize = orientedSize;
    cleaned.userData.modelKey = modelKey;
    cleaned.userData.isShelfBook = rawSize.x < rawSize.y && rawSize.x < rawSize.z;
    cleaned.userData.hasEmbeddedMaps = hasEmbeddedMaps;

    parsedTemplateCache.set(modelKey, cleaned);
    loadingPromiseCache.delete(modelKey);
    return cleaned;
  })();

  loadingPromiseCache.set(modelKey, promise);
  return promise;
}

function getHardwarePreset(finish: BookHardwareFinish) {
  return HARDWARE_FINISH_PRESETS.find((p) => p.id === finish) ?? HARDWARE_FINISH_PRESETS[0];
}

function makeHardwareMaterial(finish: BookHardwareFinish): THREE.MeshPhysicalMaterial {
  const preset = getHardwarePreset(finish);
  return new THREE.MeshPhysicalMaterial({
    name: 'إكسسوار معدني',
    color: new THREE.Color(preset.colorHex),
    metalness: preset.metalness,
    roughness: preset.roughness,
    clearcoat: 0.45,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.45,
  });
}

function buildEyeletNode(
  innerR: number,
  tubeR: number,
  metalMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(innerR, tubeR, 24, 56), metalMat);
  torus.castShadow = true;
  g.add(torus);
  const bore = new THREE.Mesh(
    new THREE.CylinderGeometry(innerR * 0.9, innerR * 0.9, tubeR * 1.4, 32),
    darkMat
  );
  bore.rotation.x = Math.PI * 0.5;
  g.add(bore);
  return g;
}

type ObjPartRole =
  | 'cover'
  | 'suede'
  | 'paper'
  | 'paper-tint'
  | 'cord'
  | 'metal'
  | 'accent';

/** Semantic classification of every submesh/material across all 12 root OBJ notebook models */
function classifyMeshRole(
  mat: THREE.Material,
  modelKey: string,
  isShelfBook: boolean,
  largestMatName: string
): ObjPartRole {
  const matName = (mat.name || '').toLowerCase();

  // 9 shelf books share identical mat_0..mat_4 layout
  if (isShelfBook || modelKey.includes('shelf_book') || ['book_tahsin', 'book_cowhide', 'book_zebra', 'book_dalmatian', 'book_buffalo_crisscross'].includes(modelKey)) {
    if (matName === 'mat_2') return 'cover';
    if (matName === 'mat_1') return 'suede';
    if (matName === 'mat_0') return 'paper';
    if (matName === 'mat_3') return 'cord';
    if (matName === 'mat_4') return 'metal';
  }

  // book_traveler_pen_1_notebook (open spread + leather flap + elastic + gold/silver trim)
  if (modelKey === 'book_traveler_pen_1_notebook') {
    if (matName === 'mat_0') return 'cover';
    if (matName === 'mat_4' || matName === 'mat_1') return 'suede';
    if (matName === 'mat_2') return 'accent';
    if (matName === 'mat_3' || matName === 'mat_10' || matName === 'mat_13' || matName === 'mat_15' || matName === 'mat_16') return 'paper';
    if (matName === 'mat_11' || matName === 'mat_12') return 'paper-tint';
    if (matName === 'mat_7' || matName === 'mat_8') return 'cord';
    if (matName === 'mat_5' || matName === 'mat_9' || matName === 'mat_17' || matName === 'mat_18') return 'metal';
  }

  // book_laced_flap_pen (closed cover + braided spine lacing + wide strap + gold pen)
  if (modelKey === 'book_laced_flap_pen') {
    if (matName === 'mat_0') return 'cover';
    if (matName === 'mat_1' || matName === 'mat_3' || matName === 'mat_8') return 'paper';
    if (matName === 'mat_2' || matName === 'mat_15') return 'suede';
    if (matName === 'mat_12' || matName === 'mat_13') return 'cord';
    if (matName === 'mat_14' || matName === 'mat_16') return 'metal';
  }

  // book_deckle_grimoire (leather cover + layered antiqued deckle pages + strap + metal clasp)
  if (modelKey === 'book_deckle_grimoire') {
    if (matName === 'mat_0') return 'cover';
    if (matName === 'mat_1' || matName === 'mat_3' || matName === 'mat_8') return 'paper';
    if (matName === 'mat_2') return 'suede';
    if (['mat_12', 'mat_13', 'mat_14', 'mat_15', 'mat_16', 'mat_17', 'mat_18'].includes(matName)) return 'paper-tint';
    if (matName === 'mat_19') return 'cord';
    if (matName === 'mat_20') return 'metal';
  }

  // Generic fallback for any user-imported OBJ/GLB/STL models
  if (matName === largestMatName) return 'cover';
  if ('color' in mat && mat.color instanceof THREE.Color) {
    const c = mat.color;
    const avg = (c.r + c.g + c.b) / 3;
    const sat = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
    if (c.r > 0.8 && c.g > 0.74 && c.b > 0.6 && sat < 0.25) return 'paper';
    if (c.r > 0.7 && c.g > 0.5 && c.b < 0.25) return 'metal';
    if (avg < 0.18) return 'cord';
  }
  return 'accent';
}

/**
 * Instantiates a loaded OBJ book template into a full `BuiltBookAssembly` compatible with
 * `BookStudio3D`: centered at origin, scaled to chosen width/height/thickness, recolored &
 * textured dynamically, with optional closure cord/strap and full medallion mounting anchors.
 */
export function buildLoadedBookAssembly(
  template: THREE.Group,
  config: BookConfig,
  maxAniso: number,
  onTextureReady?: () => void,
  overrideReliefMap?: THREE.Texture | null,
  precisionRelief?: BookPrecisionReliefInput | null,
  composerPbrMaps?: BookComposerPbrMaps | null
): BuiltBookAssembly {
  const root = new THREE.Group();
  root.name = `LoadedBookRoot_${config.presetId}`;

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTexs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTexs.push(t);
    return t;
  };

  const targetW = Math.max(2.4, config.widthMm * BOOK_UNITS_PER_MM);
  const targetH = Math.max(3.2, config.heightMm * BOOK_UNITS_PER_MM);
  const targetT = Math.max(0.55, config.thicknessMm * BOOK_UNITS_PER_MM);

  const modelKey = String(template.userData.modelKey || config.objModelKey || '');
  const orientedSize: THREE.Vector3 =
    template.userData.orientedSize ?? new THREE.Vector3(targetW, targetH, targetT);
  const isShelfBook = Boolean(template.userData.isShelfBook);
  const hasEmbeddedMaps = Boolean(template.userData.hasEmbeddedMaps);
  // Only default to preserving raw MTL/GLB materials when embedded texture maps actually exist;
  // untextured root OBJs with Kd-only white materials always upgrade to full PBR library materials!
  const preserveOriginal =
    config.preserveOriginalMaterials === true && hasEmbeddedMaps
      ? true
      : config.preserveOriginalMaterials === false
        ? false
        : hasEmbeddedMaps;

  // Clone template hierarchy so cached original stays untouched
  const modelClone = template.clone(true);

  // Uniform proportional scale matching target size so books & medallions sit in harmony
  const scaleX = targetW / Math.max(0.01, orientedSize.x);
  const scaleY = targetH / Math.max(0.01, orientedSize.y);
  const scaleZ = targetT / Math.max(0.01, orientedSize.z);
  const isLandscapeSpread = orientedSize.x > orientedSize.y * 1.25;

  if (preserveOriginal) {
    const uniform = Math.min(scaleX, scaleY) * (isShelfBook ? 1.0 : 1.08);
    modelClone.scale.setScalar(uniform);
  } else if (isShelfBook) {
    // Keep shelf book slightly rounded and proportional to chosen size
    const uniform = Math.min(scaleX, scaleY);
    const clampedZ = THREE.MathUtils.clamp(scaleZ, uniform * 0.72, uniform * 1.25);
    modelClone.scale.set(uniform, uniform, clampedZ);
  } else if (isLandscapeSpread) {
    // Open flat spread (e.g. traveler_pen): fill width gracefully while preserving natural page aspect ratio
    const spreadScale = (targetW * 1.16) / Math.max(0.01, orientedSize.x);
    modelClone.scale.setScalar(spreadScale);
  } else {
    const uniformXY = Math.min(scaleX, scaleY) * 1.06;
    const clampedZ = THREE.MathUtils.clamp(scaleZ, uniformXY * 0.65, uniformXY * 1.45);
    modelClone.scale.set(uniformXY, uniformXY, clampedZ);
  }
  root.add(modelClone);
  modelClone.updateMatrixWorld(true);

  // Final normalized world dimensions centered cleanly at (0, 0, 0)
  const finalBox = new THREE.Box3().setFromObject(modelClone);
  const finalSize = new THREE.Vector3();
  const finalCenter = new THREE.Vector3();
  finalBox.getSize(finalSize);
  finalBox.getCenter(finalCenter);
  modelClone.position.sub(finalCenter);
  modelClone.updateMatrixWorld(true);

  // Prepare cover leather/albedo, paper, and relief maps from project libraries
  const useColorImage = !preserveOriginal && config.textureEnabled !== false && Boolean(config.textureUrl);
  const albedoMap =
    useColorImage && config.textureUrl
      ? loadTextureCached(config.textureUrl, true, maxAniso, onTextureReady)
      : null;
  const effectiveCoverHex =
    !albedoMap && (!config.coverColorHex || config.coverColorHex.toUpperCase() === '#FFFFFF')
      ? '#622B24'
      : config.coverColorHex || '#FFFFFF';

  const paperUrl = config.paperUrl || '/assets/aistudio/paper_cream_9f8a938f.jpg';
  const paperMap = !preserveOriginal
    ? loadTextureCached(paperUrl, true, maxAniso, onTextureReady)
    : null;

  const alphaActive = !preserveOriginal && config.alphaEnabled !== false;
  const reliefGlossOn = alphaActive && config.reliefGlossEnabled !== false;
  const smartShadeOn = alphaActive && config.smartTransitionShading !== false;
  const transitionAoIntensity = THREE.MathUtils.clamp(config.transitionShadowStrength ?? 0.65, 0, 1.5);
  const bumpMeta = BUMP_MAP_LIBRARY.find((b) => b.id === config.bumpId || b.url === config.bumpUrl);
  const isNormalMap = bumpMeta?.mapType === 'normal';
  const bumpRepeat = THREE.MathUtils.clamp(config.bumpRepeat ?? 1.0, 0.4, 5.0);
  const bumpInvertSign = config.bumpInvert ? -1 : 1;

  let reliefTex: THREE.Texture | null = null;
  if (alphaActive && overrideReliefMap) {
    reliefTex = overrideReliefMap;
    reliefTex.repeat.set(bumpRepeat, bumpRepeat);
  } else if (alphaActive && config.bumpUrl) {
    const baseRelief = loadTextureCached(config.bumpUrl, false, maxAniso, onTextureReady);
    reliefTex = trackTex(baseRelief.clone());
    if (baseRelief.image) reliefTex.image = baseRelief.image;
    reliefTex.wrapS = THREE.RepeatWrapping;
    reliefTex.wrapT = THREE.RepeatWrapping;
    reliefTex.repeat.set(bumpRepeat, bumpRepeat);
    reliefTex.needsUpdate = true;
  }

  const useNormal = Boolean(reliefTex && isNormalMap && !overrideReliefMap);
  const effectiveInvertSign = overrideReliefMap ? 1 : bumpInvertSign;
  const normalStrength = Math.max(0.15, Math.min(2.5, config.bumpScale * 42)) * effectiveInvertSign;

  const usePrecision = Boolean(precisionRelief && alphaActive);
  let precisionNormalMap: THREE.DataTexture | null = null;
  let precisionHeightMap: THREE.DataTexture | null = null;
  let precisionRoughMap: THREE.DataTexture | null = null;
  let precisionAoMap: THREE.DataTexture | null = null;
  let precisionNormalStrength = 1.15;
  let precisionDispScale = 0;
  let precisionDispBias = 0;

  if (usePrecision && precisionRelief) {
    const pCfg = precisionRelief.maps.config;
    const tileMm = Math.max(4, pCfg.tileSizeMm);
    const repX = Math.max(1, config.widthMm / tileMm);
    const repY = Math.max(1, config.heightMm / tileMm);
    precisionNormalMap = precisionRelief.maps.normalMap;
    precisionHeightMap = precisionRelief.maps.heightMap;
    precisionRoughMap = precisionRelief.maps.roughnessMap;
    precisionAoMap = precisionRelief.maps.aoMap;
    [precisionNormalMap, precisionHeightMap, precisionRoughMap, precisionAoMap].forEach((m) => {
      m.wrapS = THREE.RepeatWrapping;
      m.wrapT = THREE.RepeatWrapping;
      m.repeat.set(repX, repY);
      m.needsUpdate = true;
    });
    precisionAoMap.channel = 0;
    precisionNormalStrength = Math.max(0.1, pCfg.strength);
    if (precisionRelief.physicalDisplacement) {
      precisionDispScale = (pCfg.maxMm - pCfg.minMm) * BOOK_UNITS_PER_MM * 0.5;
      precisionDispBias = pCfg.minMm * BOOK_UNITS_PER_MM * 0.5;
    }
  } else if (composerPbrMaps && alphaActive) {
    composerPbrMaps.clearcoatMap.repeat.set(bumpRepeat, bumpRepeat);
    composerPbrMaps.roughnessMap.repeat.set(bumpRepeat, bumpRepeat);
    composerPbrMaps.aoMap.repeat.set(bumpRepeat, bumpRepeat);
    composerPbrMaps.aoMap.channel = 0;
  }

  const activeClearcoatMap = reliefGlossOn
    ? usePrecision && precisionHeightMap
      ? precisionHeightMap
      : composerPbrMaps?.clearcoatMap ?? null
    : null;
  const activeRoughnessMap =
    reliefGlossOn || smartShadeOn
      ? usePrecision && precisionRoughMap
        ? precisionRoughMap
        : composerPbrMaps?.roughnessMap ?? null
      : null;
  const activeAoMap = smartShadeOn
    ? usePrecision && precisionAoMap
      ? precisionAoMap
      : composerPbrMaps?.aoMap ?? null
    : null;
  const baseLeatherClearcoat = THREE.MathUtils.clamp(config.clearcoat, 0, 1);
  const effectiveClearcoat = activeClearcoatMap
    ? THREE.MathUtils.clamp(baseLeatherClearcoat * 0.6, 0.08, 0.44)
    : THREE.MathUtils.clamp(baseLeatherClearcoat * 0.45, 0, 0.36);

  // Note: avoid GPU vertex displacement on open-seam OBJ meshes unless precision physical displacement is enabled
  const coverMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      name: 'غلاف جلد (Cover)',
      color: new THREE.Color(effectiveCoverHex),
      map: albedoMap ?? undefined,
      ...(usePrecision && precisionNormalMap && precisionHeightMap
        ? {
            normalMap: precisionNormalMap,
            normalScale: new THREE.Vector2(precisionNormalStrength, precisionNormalStrength),
            ...(precisionRelief?.physicalDisplacement
              ? {
                  displacementMap: precisionHeightMap,
                  displacementScale: precisionDispScale,
                  displacementBias: precisionDispBias,
                }
              : {}),
          }
        : useNormal && reliefTex
          ? {
              normalMap: reliefTex,
              normalScale: new THREE.Vector2(normalStrength, normalStrength),
            }
          : reliefTex
            ? {
                bumpMap: reliefTex,
                bumpScale: Math.max(0.014, config.bumpScale * (overrideReliefMap ? 2.6 : 2.15)) * effectiveInvertSign,
              }
            : {}),
      ...(activeClearcoatMap ? { clearcoatMap: activeClearcoatMap } : {}),
      ...(activeRoughnessMap ? { roughnessMap: activeRoughnessMap } : {}),
      ...(activeAoMap ? { aoMap: activeAoMap, aoMapIntensity: transitionAoIntensity } : {}),
      roughness: activeRoughnessMap ? 1.0 : THREE.MathUtils.clamp(Math.max(0.5, config.roughness), 0.45, 0.96),
      metalness: 0.0,
      specularIntensity: 0.36,
      clearcoat: effectiveClearcoat,
      clearcoatRoughness: 0.5,
      sheen: config.clearcoat < 0.25 ? 0.35 : 0.16,
      sheenRoughness: 0.85,
      envMapIntensity: 0.48,
    })
  );

  let finalObjAlbedo: THREE.Texture | null = albedoMap;
  if (albedoMap && config.colorLayerTransform) {
    const ct = config.colorLayerTransform;
    const fxA = layerFxTexture(albedoMap, ct)!;
    finalObjAlbedo = trackTex(fxA.clone());
    if (fxA.image) finalObjAlbedo.image = fxA.image;
    const repC = THREE.MathUtils.clamp(100 / Math.max(15, ct.scalePct ?? 100), 0.25, 5);
    finalObjAlbedo.wrapS = ct.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    finalObjAlbedo.wrapT = ct.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    finalObjAlbedo.repeat.set(ct.flipX ? -repC : repC, ct.flipY ? -repC : repC);
    finalObjAlbedo.offset.set(
      (ct.flipX ? 1 : 0),
      ct.flipY ? 1 : 0
    );
    applyLayerRotation(finalObjAlbedo, ct);
    finalObjAlbedo.needsUpdate = true;
    coverMat.map = finalObjAlbedo;
    coverMat.needsUpdate = true;
  }

  const useSuedeImage =
    !preserveOriginal && config.suedeTextureEnabled !== false && Boolean(config.suedeTextureUrl);
  const rawSuedeTex =
    useSuedeImage && config.suedeTextureUrl
      ? loadTextureCached(config.suedeTextureUrl, true, maxAniso, onTextureReady)
      : null;
  let suedeTexMap: THREE.Texture | null = null;
  if (rawSuedeTex) {
    const st = config.suedeLayerTransform;
    const fxS = layerFxTexture(rawSuedeTex, st)!;
    suedeTexMap = trackTex(fxS.clone());
    if (fxS.image) suedeTexMap.image = fxS.image;
    const repS = THREE.MathUtils.clamp(100 / Math.max(15, st?.scalePct ?? 100), 0.25, 5);
    suedeTexMap.wrapS = st?.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    suedeTexMap.wrapT = st?.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    suedeTexMap.repeat.set(st?.flipX ? -repS : repS, st?.flipY ? -repS : repS);
    suedeTexMap.offset.set(
      (st?.flipX ? 1 : 0),
      st?.flipY ? 1 : 0
    );
    applyLayerRotation(suedeTexMap, st);
    suedeTexMap.needsUpdate = true;
  }

  const suedeDarkMul = THREE.MathUtils.clamp(1 - ((config.suedeDarknessPct ?? 15) / 100) * 0.65, 0.25, 1.0);
  const suedeContrastNorm = THREE.MathUtils.clamp((config.suedeContrastPct ?? 100) / 100, 0.25, 1.5);
  const suedeColorObj = new THREE.Color(
    suedeTexMap ? (config.suedeColorHex || '#FFFFFF') : (config.suedeColorHex || '#3E2726')
  ).multiplyScalar(suedeDarkMul);

  // Subtle suede inner lining / edge binding material
  const suedeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      name: 'بطانة شامواه (Suede)',
      color: suedeColorObj,
      map: suedeTexMap ?? undefined,
      roughness: THREE.MathUtils.clamp(0.98 - (suedeContrastNorm - 0.5) * 0.14, 0.72, 0.99),
      metalness: 0.0,
      sheen: THREE.MathUtils.clamp(0.45 * suedeContrastNorm, 0.1, 1.0),
      sheenRoughness: 0.85,
      ...(config.suedeGrainEnabled !== false && reliefTex && !useNormal
        ? { bumpMap: reliefTex, bumpScale: Math.max(0.008, config.bumpScale * 0.65) * effectiveInvertSign }
        : {}),
      envMapIntensity: 0.25,
    })
  );

  // Secondary leather accent (e.g. coaster/pocket card in traveler_pen)
  const accentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      name: 'جلد ثانوي (Accent)',
      color: new THREE.Color(config.edgeColorHex || '#4A2C2A').lerp(
        new THREE.Color(config.suedeColorHex || '#6B443A'),
        0.55
      ),
      map: albedoMap ?? undefined,
      ...(reliefTex && !useNormal
        ? { bumpMap: reliefTex, bumpScale: Math.max(0.008, config.bumpScale * 0.9) * effectiveInvertSign }
        : {}),
      roughness: THREE.MathUtils.clamp(config.roughness + 0.12, 0.35, 0.95),
      metalness: 0.02,
      clearcoat: THREE.MathUtils.clamp(config.clearcoat * 0.45, 0, 0.6),
      sheen: 0.22,
      envMapIntensity: 0.9,
    })
  );

  // Determine the largest primary material name as fallback for unknown imported OBJs
  const matVertexCounts = new Map<string, number>();
  modelClone.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mat = Array.isArray(child.material) ? child.material[0] : child.material;
    if (!mat) return;
    const mName = (mat.name || '').toLowerCase();
    const pos = child.geometry.getAttribute('position');
    if (pos) {
      matVertexCounts.set(mName, (matVertexCounts.get(mName) ?? 0) + pos.count);
    }
  });
  let largestMatName = 'mat_2';
  let maxVerts = -1;
  matVertexCounts.forEach((cnt, name) => {
    if (cnt > maxVerts) {
      maxVerts = cnt;
      largestMatName = name;
    }
  });

  const paintableMeshes: THREE.Mesh[] = [];
  const hardwareMat = trackMat(makeHardwareMaterial(config.hardwareFinish));
  const darkBoreMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#181213', roughness: 0.95, metalness: 0.05 })
  );

  const cordColor = new THREE.Color(config.cordColorHex || '#3B181B');
  const pageTint = new THREE.Color(config.paperEdgeHex || '#E8DAC2');

  const cordMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      name: 'خيط / حزام ربط (Cord)',
      color: cordColor,
      roughness: config.cordStyle === 'wide-strap' ? 0.8 : 0.56,
      metalness: 0.04,
      sheen: 0.45,
      sheenRoughness: 0.55,
      clearcoat: config.cordStyle === 'wide-strap' ? 0.1 : 0.16,
      ...(reliefTex && !useNormal
        ? { bumpMap: reliefTex, bumpScale: Math.max(0.006, config.bumpScale * 0.6) * effectiveInvertSign }
        : {}),
      envMapIntensity: 0.92,
    })
  );

  const paperBaseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      name: 'ورق كريمي (Paper)',
      color: pageTint,
      map: paperMap ?? undefined,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.1,
      sheenRoughness: 0.95,
      envMapIntensity: 0.65,
    })
  );

  // Cache tinted paper layers so deckle-edge grimoire & stacked page layers keep rich depth
  const paperLayerCache = new Map<string, THREE.MeshPhysicalMaterial>();
  const getTintedPaperMat = (origMat: THREE.Material, label: string): THREE.MeshPhysicalMaterial => {
    const origColor =
      'color' in origMat && origMat.color instanceof THREE.Color
        ? origMat.color.clone()
        : pageTint.clone();
    // Blend original warm deckle/layer tint with chosen cream paper color so pages never turn harsh white
    const blended = origColor.clone().lerp(pageTint, 0.42);
    const key = blended.getHexString();
    const existing = paperLayerCache.get(key);
    if (existing) return existing;
    const mat = trackMat(
      new THREE.MeshPhysicalMaterial({
        name: `ورق طبقات (${label})`,
        color: blended,
        map: paperMap ?? undefined,
        roughness: 0.95,
        metalness: 0.0,
        sheen: 0.08,
        sheenRoughness: 0.95,
        envMapIntensity: 0.62,
      })
    );
    paperLayerCache.set(key, mat);
    return mat;
  };

  // Helper: faithfully clone/upgrade an original exported MTL/GLB/FBX material when preserving embedded maps
  const cloneMap = new Map<string, THREE.Material>();
  const preserveMaterialFidelity = (origMat: THREE.Material): THREE.Material => {
    const cached = cloneMap.get(origMat.uuid);
    if (cached) return cached;

    let result: THREE.Material;
    if (origMat instanceof THREE.MeshPhysicalMaterial || origMat instanceof THREE.MeshStandardMaterial) {
      result = origMat.clone();
      result.name = origMat.name;
      const stdRes = result as THREE.MeshStandardMaterial;
      if (stdRes.map) stdRes.map.anisotropy = Math.min(8, maxAniso);
      if (stdRes.normalMap) stdRes.normalMap.anisotropy = Math.min(8, maxAniso);
      if (stdRes.bumpMap) stdRes.bumpMap.anisotropy = Math.min(8, maxAniso);
      if (stdRes.roughnessMap) stdRes.roughnessMap.anisotropy = Math.min(8, maxAniso);
    } else if (origMat instanceof THREE.MeshPhongMaterial) {
      const roughness = THREE.MathUtils.clamp(1.0 - Math.sqrt(Math.max(0, origMat.shininess)) / 15, 0.16, 0.94);
      const hasSpecular = origMat.specular ? (origMat.specular.r + origMat.specular.g + origMat.specular.b) / 3 : 0;
      const isMetallic = hasSpecular > 0.55 && origMat.shininess > 35;
      const stdMat = new THREE.MeshPhysicalMaterial({
        name: origMat.name,
        color: origMat.color.clone(),
        map: origMat.map ?? undefined,
        normalMap: origMat.normalMap ?? undefined,
        bumpMap: origMat.bumpMap ?? undefined,
        bumpScale: origMat.bumpScale ?? 1,
        emissive: origMat.emissive?.clone() ?? new THREE.Color(0x000000),
        emissiveIntensity: origMat.emissiveIntensity ?? 1,
        roughness,
        metalness: isMetallic ? 0.85 : 0.04,
        transparent: origMat.transparent || origMat.opacity < 0.99,
        opacity: origMat.opacity,
        side: origMat.side,
        envMapIntensity: isMetallic ? 1.35 : 0.85,
      });
      if (stdMat.map) stdMat.map.anisotropy = Math.min(8, maxAniso);
      result = stdMat;
    } else {
      result = origMat.clone();
      result.name = origMat.name;
    }
    trackMat(result);
    cloneMap.set(origMat.uuid, result);
    return result;
  };

  // Track which meshes are pages vs cover vs built-in cords
  const allModelMeshes: THREE.Mesh[] = [];
  const meshRoles = new WeakMap<THREE.Mesh, ObjPartRole>();
  let hasBuiltInCord = false;

  modelClone.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    allModelMeshes.push(child);

    if (preserveOriginal) {
      if (Array.isArray(child.material)) {
        child.material = child.material.map((m) => (m ? preserveMaterialFidelity(m) : m));
      } else if (child.material) {
        child.material = preserveMaterialFidelity(child.material);
      }
      paintableMeshes.push(child);
      child.castShadow = true;
      child.receiveShadow = true;
      return;
    }

    const origMat = Array.isArray(child.material) ? child.material[0] : child.material;
    if (!origMat) return;
    const role = classifyMeshRole(origMat, modelKey, isShelfBook, largestMatName);
    meshRoles.set(child, role);

    if (role === 'cover') {
      const origMap =
        'map' in origMat && origMat.map instanceof THREE.Texture ? origMat.map : null;
      if (origMap && !albedoMap) {
        const embeddedCoverMat = trackMat(coverMat.clone());
        embeddedCoverMat.map = origMap;
        embeddedCoverMat.needsUpdate = true;
        child.material = embeddedCoverMat;
      } else {
        child.material = coverMat;
      }
      paintableMeshes.push(child);
    } else if (role === 'suede') {
      child.material = suedeMat;
    } else if (role === 'cord') {
      hasBuiltInCord = true;
      if (!config.cordEnabled) {
        child.visible = false;
      } else {
        child.visible = true;
        child.material = cordMat;
      }
    } else if (role === 'paper') {
      child.material = paperBaseMat;
    } else if (role === 'paper-tint') {
      child.material = getTintedPaperMat(origMat, origMat.name || 'deckle');
    } else if (role === 'metal') {
      child.material = hardwareMat;
    } else {
      child.material = accentMat;
    }

    child.castShadow = true;
    child.receiveShadow = true;
  });

  // Expose front cover & cord coordinates normalized to `root`
  const halfW = finalSize.x * 0.5;
  const halfH = finalSize.y * 0.5;
  const halfT = finalSize.z * 0.5;

  // Support real cover opening hinge on multi-part loaded notebooks when openAmount > 0
  const openAngle = THREE.MathUtils.clamp(config.openAmount, 0, 1) * (Math.PI * 0.85);
  const frontCoverPivot = new THREE.Group();
  frontCoverPivot.name = 'LoadedBookFrontPivot';
  frontCoverPivot.position.set(-halfW, 0, 0);
  root.add(frontCoverPivot);

  if (openAngle > 0.01 && allModelMeshes.length > 1) {
    root.updateMatrixWorld(true);
    const worldBox = new THREE.Box3();
    const worldCenter = new THREE.Vector3();
    const worldSize = new THREE.Vector3();
    allModelMeshes.forEach((m) => {
      worldBox.setFromObject(m);
      worldBox.getCenter(worldCenter);
      worldBox.getSize(worldSize);
      // Move thin front-side cover parts onto the spine hinge pivot cleanly before swinging open
      const role = meshRoles.get(m);
      const isPage = role === 'paper' || role === 'paper-tint';
      if (!isPage && worldCenter.z > halfT * 0.14 && worldSize.z < finalSize.z * 0.62) {
        frontCoverPivot.attach(m);
      }
    });
    frontCoverPivot.rotation.y = -openAngle;
  }

  // Optional overlay closure cord/wide strap (skip when model already has a built-in sculpted cord/strap
  // unless user explicitly chooses a different cord style or shifts vertical offset)
  const cordCenterY = THREE.MathUtils.clamp(config.cordOffsetYRatio, -0.42, 0.42) * finalSize.y;
  const cordDia = Math.max(0.055, config.cordDiameterMm * BOOK_UNITS_PER_MM);
  const cordRad = cordDia * 0.5;
  const strapW = Math.max(0.28, config.strapWidthMm * BOOK_UNITS_PER_MM);
  const cordFrontZ = halfT + cordRad * 1.1;
  const cordBackZ = -halfT - cordRad * 1.1;

  const cordOverlayGroup = new THREE.Group();
  cordOverlayGroup.name = 'LoadedCordOverlay';
  root.add(cordOverlayGroup);

  const needsOverlayCord =
    !preserveOriginal &&
    config.cordEnabled &&
    (!hasBuiltInCord ||
      config.cordStyle === 'double-cord' ||
      (!isShelfBook && config.cordStyle === 'wide-strap' && modelKey === 'book_traveler_pen_1_notebook') ||
      Math.abs(config.cordOffsetYRatio) > 0.04);

  if (needsOverlayCord) {
    const isWide = config.cordStyle === 'wide-strap';
    const cordMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: cordColor,
        roughness: isWide ? 0.82 : 0.62,
        sheen: 0.38,
        sheenRoughness: 0.6,
      })
    );

    const addBandAtY = (yPos: number) => {
      if (isWide) {
        const fMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(finalSize.x + 0.06, strapW, cordDia)),
          cordMat
        );
        fMesh.position.set(0, yPos, halfT + cordDia * 0.55);
        fMesh.castShadow = true;
        cordOverlayGroup.add(fMesh);

        const bMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(finalSize.x + 0.06, strapW, cordDia)),
          cordMat
        );
        bMesh.position.set(0, yPos, -halfT - cordDia * 0.55);
        bMesh.castShadow = true;
        cordOverlayGroup.add(bMesh);

        const bendR = Math.max(0.1, halfT + cordDia * 0.55);
        const rightBend = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(bendR, bendR, strapW, 36, 1, false, 0, Math.PI)),
          cordMat
        );
        rightBend.position.set(halfW + 0.02, yPos, 0);
        cordOverlayGroup.add(rightBend);

        const leftBendGeo = trackGeo(
          new THREE.CylinderGeometry(bendR, bendR, strapW, 36, 1, false, 0, Math.PI)
        );
        leftBendGeo.rotateY(Math.PI);
        const leftBend = new THREE.Mesh(leftBendGeo, cordMat);
        leftBend.position.set(-halfW - 0.02, yPos, 0);
        cordOverlayGroup.add(leftBend);
      } else {
        const loopCurve = new THREE.CatmullRomCurve3(
          [
            new THREE.Vector3(-halfW, yPos, cordFrontZ),
            new THREE.Vector3(0, yPos, cordFrontZ + 0.015),
            new THREE.Vector3(halfW, yPos, cordFrontZ),
            new THREE.Vector3(halfW + cordRad * 1.1, yPos, 0),
            new THREE.Vector3(halfW, yPos, cordBackZ),
            new THREE.Vector3(0, yPos, cordBackZ - 0.015),
            new THREE.Vector3(-halfW, yPos, cordBackZ),
            new THREE.Vector3(-halfW - cordRad * 1.1, yPos, 0),
          ],
          true,
          'centripetal',
          0.35
        );
        const tube = new THREE.Mesh(
          trackGeo(new THREE.TubeGeometry(loopCurve, 128, cordRad, 22, true)),
          cordMat
        );
        tube.castShadow = true;
        cordOverlayGroup.add(tube);
      }
    };

    if (config.cordStyle === 'double-cord') {
      addBandAtY(cordCenterY + 0.14);
      addBandAtY(cordCenterY - 0.14);
    } else {
      addBandAtY(cordCenterY);
    }
  }

  // Provide spine eyelet anchors along the left edge so spine-eyelet charms attach cleanly
  const spineEyeletAnchors: SpineEyeletAnchor[] = [];
  if (!preserveOriginal && isShelfBook && config.spineEyeletPairs > 0) {
    const pairYs: number[] = [];
    if (config.spineEyeletPairs === 2) {
      pairYs.push(finalSize.y * 0.37, -finalSize.y * 0.37);
    } else if (config.spineEyeletPairs === 4) {
      pairYs.push(finalSize.y * 0.39, finalSize.y * 0.29, -finalSize.y * 0.29, -finalSize.y * 0.39);
    } else {
      pairYs.push(
        finalSize.y * 0.4,
        finalSize.y * 0.31,
        finalSize.y * 0.22,
        -finalSize.y * 0.22,
        -finalSize.y * 0.31,
        -finalSize.y * 0.4
      );
    }
    pairYs.forEach((ey, i) => {
      const eyelet = buildEyeletNode(0.11, 0.04, hardwareMat, darkBoreMat);
      const ex = -halfW + 0.05;
      const ez = halfT * 0.92;
      eyelet.position.set(ex, ey, ez);
      eyelet.lookAt(ex - 0.5, ey, ez + 0.85);
      eyelet.name = `LoadedSpineEyelet_${i}`;
      root.add(eyelet);

      spineEyeletAnchors.push({
        position: new THREE.Vector3(ex, ey, ez + 0.06),
        normal: new THREE.Vector3(-0.45, 0, 0.89).normalize(),
      });
    });
  } else {
    [finalSize.y * 0.37, -finalSize.y * 0.37].forEach((ey) => {
      spineEyeletAnchors.push({
        position: new THREE.Vector3(-halfW + 0.05, ey, halfT * 0.96),
        normal: new THREE.Vector3(-0.45, 0, 0.89).normalize(),
      });
    });
  }

  // Mounted charms container
  const mountedCharmsGroup = new THREE.Group();
  mountedCharmsGroup.name = 'LoadedBookMountedCharms';
  root.add(mountedCharmsGroup);

  const getMountedCharmWorldAnchor = (item: MountedCharmItem) => {
    const xRatio = THREE.MathUtils.clamp(item.offsetXRatio, -0.45, 0.45);
    const yMm = item.offsetYMm * BOOK_UNITS_PER_MM;
    const zMm = item.offsetZMm * BOOK_UNITS_PER_MM;

    if (item.attachMode === 'spine-eyelet' && spineEyeletAnchors.length > 0) {
      const idx = Math.abs(item.spineEyeletIndex) % spineEyeletAnchors.length;
      const anchor = spineEyeletAnchors[idx];
      return {
        parent: mountedCharmsGroup,
        position: new THREE.Vector3(
          anchor.position.x + xRatio * 0.5,
          anchor.position.y - 0.68 + yMm,
          anchor.position.z + zMm + 0.06
        ),
        rotation: new THREE.Euler(0, -0.18, THREE.MathUtils.degToRad(item.rotationDeg)),
      };
    }

    const localX = halfW + finalSize.x * xRatio;
    let localY = cordCenterY + yMm;
    let localZ = halfT + zMm;

    if (item.attachMode === 'cord-dual') {
      localY = cordCenterY + yMm;
      localZ = cordFrontZ + 0.095 + zMm;
    } else if (item.attachMode === 'cord-top') {
      const userScale = THREE.MathUtils.clamp(item.scalePercent, 25, 220) / 100;
      const bailDrop =
        item.starterKind === 'leaf-gold'
          ? 0.65 * 1.38 * userScale
          : item.starterKind === 'medallion-silver'
            ? 0.54 * 1.38 * userScale
            : 0.72 * userScale;
      localY = cordCenterY - bailDrop + yMm;
      localZ = cordFrontZ + 0.02 + zMm;
    } else {
      localY = yMm;
      localZ = halfT + 0.065 + zMm;
    }

    return {
      parent: frontCoverPivot,
      position: new THREE.Vector3(localX, localY, localZ),
      rotation: new THREE.Euler(0, 0, THREE.MathUtils.degToRad(item.rotationDeg)),
    };
  };

  return {
    root,
    frontCoverPivot,
    mountedCharmsGroup,
    paintableMeshes,
    outerLeatherMaterial: coverMat,
    frontCoverSurfaceZ: halfT,
    cordSurfaceZ: cordFrontZ,
    cordCenterY,
    bookWidth: finalSize.x,
    bookHeight: finalSize.y,
    bookThickness: finalSize.z,
    spineEyeletAnchors,
    getMountedCharmWorldAnchor,
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTexs.forEach((t) => t.dispose());
      modelClone.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
        }
      });
    },
  };
}
