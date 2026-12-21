import * as THREE from 'three';

export type MaterialTextureSlot = 'map' | 'normalMap' | 'bumpMap' | 'roughnessMap';

export interface InspectedMaterialInfo {
  id: string;
  matUuid: string;
  name: string;
  colorHex: string;
  roughness: number;
  metalness: number;
  opacity: number;
  clearcoat: number;
  sheen: number;
  aoMapIntensity: number;
  isPhysical: boolean;
  hasMap: boolean;
  hasDisabledMap: boolean;
  mapPreviewUrl: string | null;
  hasNormalMap: boolean;
  hasBumpMap: boolean;
  hasRoughnessMap: boolean;
  repeatX: number;
  repeatY: number;
  wireframe: boolean;
  sideDouble: boolean;
  meshNames: string[];
  material: THREE.Material;
}

export interface InspectedPartInfo {
  id: string;
  name: string;
  triangles: number;
  vertices: number;
  visible: boolean;
  materialUuid: string;
  materialName: string;
  colorHex: string;
  mesh: THREE.Mesh;
}

export interface ModelInspectionResult {
  materials: InspectedMaterialInfo[];
  parts: InspectedPartInfo[];
  totalTriangles: number;
  totalVertices: number;
}

interface StoredBaseTransform {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
  visible: boolean;
  dir: [number, number, number];
}

function getBaseTransform(mesh: THREE.Mesh, rootCenter: THREE.Vector3): StoredBaseTransform {
  const existing = mesh.userData.__inspectorBase as StoredBaseTransform | undefined;
  if (existing) return existing;

  mesh.geometry.computeBoundingBox();
  const localCenter = new THREE.Vector3();
  if (mesh.geometry.boundingBox) {
    mesh.geometry.boundingBox.getCenter(localCenter);
  }
  const worldCenter = localCenter.clone().applyMatrix4(mesh.matrixWorld);
  const dir = worldCenter.sub(rootCenter);
  if (dir.lengthSq() < 1e-4) {
    dir.set(0, 0, 1);
  } else {
    dir.normalize();
  }

  const stored: StoredBaseTransform = {
    pos: [mesh.position.x, mesh.position.y, mesh.position.z],
    rot: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z],
    scale: [mesh.scale.x, mesh.scale.y, mesh.scale.z],
    visible: mesh.visible,
    dir: [dir.x, dir.y, dir.z],
  };
  mesh.userData.__inspectorBase = stored;
  return stored;
}

function friendlyMeshName(raw: string, index: number): string {
  const clean = raw.trim();
  const map: Record<string, string> = {
    BookFrontCover: 'الغلاف الأمامي (السطح)',
    BookFrontCoverCore: 'الغلاف الأمامي (القلب)',
    BookBackCover: 'الغلاف الخلفي (السطح)',
    BookBackCoverCore: 'الغلاف الخلفي (القلب)',
    BookCurvedSpine: 'الكعب المنحني (السطح)',
    BookCurvedSpineCore: 'الكعب المنحني (القلب)',
    BookTrifoldOverlapFlap: 'اللسان الثلاثي (السطح)',
    BookTrifoldOverlapFlapCore: 'اللسان الثلاثي (القلب)',
    BookPageBlock: 'كتلة الصفحات',
    BookBookmarkRibbon: 'شريط الفاصل الحريري',
    BookBrassPlate: 'اللوحة المعدنية',
    BookInnerSuede: 'البطانة الداخلية (شامواه)',
    BookStitchThread: 'خيط التطريز',
    BookCordLoop: 'خيط الإغلاق',
    BookRingPlate: 'لوح سستة الحلق',
    RingRivet: 'مسمار سستة الحلق',
    BookForeEdgeWrapHinge: 'ثنية اللسان (السطح)',
    BookForeEdgeWrapHingeCore: 'ثنية اللسان (القلب)',
  };
  if (/^BookRing\d+$/.test(clean)) return `حلقة معدنية ${clean.replace('BookRing', '')}`;
  if (map[clean]) return map[clean];
  if (clean.startsWith('BookSpineEyelet_')) return `حلقة الكعب ${clean.split('_')[1] ?? ''}`;
  if (clean.startsWith('LoadedSpineEyelet_')) return `حلقة الكعب ${clean.split('_')[1] ?? ''}`;
  if (clean.startsWith('ObjSubmesh')) return `جزء ${index + 1}`;
  return clean || `جزء ${index + 1}`;
}

function extractTexturePreview(tex: THREE.Texture | null | undefined): string | null {
  if (!tex || !tex.image) return null;
  try {
    const img = tex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | { width?: number; height?: number };
    const w = 'width' in img && typeof img.width === 'number' ? img.width : 0;
    const h = 'height' in img && typeof img.height === 'number' ? img.height : 0;
    if (w <= 0 || h <= 0) return null;

    if (img instanceof HTMLImageElement && img.src && img.src.startsWith('data:')) {
      return img.src;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img as CanvasImageSource, 0, 0, 64, 64);
    return canvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return null;
  }
}

function getMaterialColorHex(mat: THREE.Material): string {
  if ('color' in mat && mat.color instanceof THREE.Color) {
    return `#${mat.color.getHexString()}`;
  }
  return '#888888';
}

function shouldSkipInspectorObject(obj: THREE.Object3D): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.userData?.__isMountedCharmSlot) return true;
    if (curr.name?.startsWith('MountedCharm_')) return true;
    // visual helpers drawn on the leather (soft shadows, needle holes, paper holes) are not parts of the book
    if (['StitchShadow', 'StitchHoles', 'BookFoldContactShadow', 'RingPaperHole'].includes(curr.name)) return true;
    curr = curr.parent;
  }
  return false;
}

/**
 * Inspects any loaded or procedural 3D book assembly and returns a live editable inventory
 * of its unique materials, textures, and mesh parts with exact triangle/vertex counts.
 */
export function inspectBookAssembly(root: THREE.Object3D): ModelInspectionResult {
  root.updateMatrixWorld(true);
  const overallBox = new THREE.Box3().setFromObject(root);
  const rootCenter = new THREE.Vector3();
  overallBox.getCenter(rootCenter);

  const materialsMap = new Map<string, InspectedMaterialInfo>();
  const parts: InspectedPartInfo[] = [];
  let totalTriangles = 0;
  let totalVertices = 0;
  let meshIdx = 0;

  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (shouldSkipInspectorObject(child)) return;
    const geo = child.geometry;
    if (!geo) return;

    const posAttr = geo.getAttribute('position');
    const vertices = posAttr ? posAttr.count : 0;
    const triangles = geo.index
      ? Math.floor(geo.index.count / 3)
      : Math.floor(vertices / 3);
    totalTriangles += triangles;
    totalVertices += vertices;

    getBaseTransform(child, rootCenter);

    const matArray = Array.isArray(child.material) ? child.material : [child.material];
    const primaryMat = matArray[0];
    const partName = friendlyMeshName(child.name || '', meshIdx++);

    parts.push({
      id: child.uuid,
      name: partName,
      triangles,
      vertices,
      visible: child.visible,
      materialUuid: primaryMat?.uuid ?? '',
      materialName: primaryMat?.name || `خامة ${materialsMap.size + 1}`,
      colorHex: primaryMat ? getMaterialColorHex(primaryMat) : '#888888',
      mesh: child,
    });

    matArray.forEach((mat) => {
      if (!mat) return;
      const existing = materialsMap.get(mat.uuid);
      if (existing) {
        if (!existing.meshNames.includes(partName)) {
          existing.meshNames.push(partName);
        }
        return;
      }

      const std = mat as THREE.MeshStandardMaterial;
      const phys = mat as THREE.MeshPhysicalMaterial;
      const isPhysical = mat instanceof THREE.MeshPhysicalMaterial;
      const mapTex = 'map' in std ? std.map : null;
      const disabledMapTex = (mat.userData?.__disabledColorMap as THREE.Texture | undefined) ?? null;
      const normalTex = 'normalMap' in std ? std.normalMap : null;
      const bumpTex = 'bumpMap' in std ? std.bumpMap : null;
      const roughTex = 'roughnessMap' in std ? std.roughnessMap : null;
      const activeRepeatTex = mapTex || normalTex || bumpTex;

      const niceName =
        mat.name && mat.name.trim().length > 0
          ? mat.name.trim()
          : `${partName} · خامة ${materialsMap.size + 1}`;

      materialsMap.set(mat.uuid, {
        id: mat.uuid,
        matUuid: mat.uuid,
        name: niceName,
        colorHex: getMaterialColorHex(mat),
        roughness: 'roughness' in std && typeof std.roughness === 'number' ? std.roughness : 0.65,
        metalness: 'metalness' in std && typeof std.metalness === 'number' ? std.metalness : 0,
        opacity: typeof mat.opacity === 'number' ? mat.opacity : 1,
        clearcoat: isPhysical && typeof phys.clearcoat === 'number' ? phys.clearcoat : 0,
        sheen: isPhysical && typeof phys.sheen === 'number' ? phys.sheen : 0,
        aoMapIntensity: 'aoMapIntensity' in std && typeof std.aoMapIntensity === 'number' ? std.aoMapIntensity : 0.65,
        isPhysical,
        hasMap: Boolean(mapTex),
        hasDisabledMap: Boolean(disabledMapTex),
        mapPreviewUrl: extractTexturePreview(mapTex || disabledMapTex),
        hasNormalMap: Boolean(normalTex),
        hasBumpMap: Boolean(bumpTex),
        hasRoughnessMap: Boolean(roughTex),
        repeatX: activeRepeatTex ? activeRepeatTex.repeat.x : 1,
        repeatY: activeRepeatTex ? activeRepeatTex.repeat.y : 1,
        wireframe: 'wireframe' in std ? Boolean(std.wireframe) : false,
        sideDouble: mat.side === THREE.DoubleSide,
        meshNames: [partName],
        material: mat,
      });
    });
  });

  return {
    materials: Array.from(materialsMap.values()),
    parts,
    totalTriangles,
    totalVertices,
  };
}

export interface MaterialPatch {
  colorHex?: string;
  roughness?: number;
  metalness?: number;
  opacity?: number;
  clearcoat?: number;
  sheen?: number;
  aoMapIntensity?: number;
  repeatX?: number;
  repeatY?: number;
  wireframe?: boolean;
  sideDouble?: boolean;
}

/** Mutates a live Three.js material immediately without rebuilding the 3D scene. */
export function applyMaterialPatch(mat: THREE.Material, patch: MaterialPatch): void {
  const std = mat as THREE.MeshStandardMaterial;
  const phys = mat as THREE.MeshPhysicalMaterial;

  if (patch.colorHex && 'color' in std && std.color instanceof THREE.Color) {
    std.color.set(patch.colorHex);
  }
  if (typeof patch.roughness === 'number' && 'roughness' in std) {
    std.roughness = THREE.MathUtils.clamp(patch.roughness, 0.02, 1);
  }
  if (typeof patch.metalness === 'number' && 'metalness' in std) {
    std.metalness = THREE.MathUtils.clamp(patch.metalness, 0, 1);
  }
  if (typeof patch.opacity === 'number') {
    mat.opacity = THREE.MathUtils.clamp(patch.opacity, 0.05, 1);
    mat.transparent = mat.opacity < 0.99;
    mat.needsUpdate = true;
  }
  if (typeof patch.clearcoat === 'number' && mat instanceof THREE.MeshPhysicalMaterial) {
    phys.clearcoat = THREE.MathUtils.clamp(patch.clearcoat, 0, 1);
  }
  if (typeof patch.sheen === 'number' && mat instanceof THREE.MeshPhysicalMaterial) {
    phys.sheen = THREE.MathUtils.clamp(patch.sheen, 0, 1);
  }
  if (typeof patch.aoMapIntensity === 'number' && 'aoMapIntensity' in std) {
    std.aoMapIntensity = THREE.MathUtils.clamp(patch.aoMapIntensity, 0, 1.8);
  }
  if (typeof patch.wireframe === 'boolean' && 'wireframe' in std) {
    std.wireframe = patch.wireframe;
  }
  if (typeof patch.sideDouble === 'boolean') {
    mat.side = patch.sideDouble ? THREE.DoubleSide : THREE.FrontSide;
    mat.needsUpdate = true;
  }
  if (typeof patch.repeatX === 'number' || typeof patch.repeatY === 'number') {
    const rx = patch.repeatX ?? (std.map?.repeat.x || std.normalMap?.repeat.x || std.bumpMap?.repeat.x || 1);
    const ry = patch.repeatY ?? (std.map?.repeat.y || std.normalMap?.repeat.y || std.bumpMap?.repeat.y || 1);
    [std.map, std.normalMap, std.bumpMap, std.roughnessMap].forEach((t) => {
      if (t) {
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
        t.needsUpdate = true;
      }
    });
  }
}

/** Loads a local image File and assigns it directly to any material texture slot. */
export function replaceMaterialTextureFromFile(
  mat: THREE.Material,
  slot: MaterialTextureSlot,
  file: File,
  maxAniso = 8
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const loader = new THREE.TextureLoader();
      loader.load(
        dataUrl,
        (tex) => {
          tex.colorSpace = slot === 'map' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.anisotropy = Math.min(8, maxAniso);
          tex.needsUpdate = true;

          const std = mat as THREE.MeshStandardMaterial;
          std[slot] = tex;
          if (slot === 'map' && std.color instanceof THREE.Color) {
            // Reset overly dark color multipliers so newly applied photos read faithfully
            if (std.color.r + std.color.g + std.color.b < 0.25) {
              std.color.set('#FFFFFF');
            }
          }
          mat.needsUpdate = true;
          resolve(dataUrl);
        },
        undefined,
        (err) => reject(err)
      );
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Temporarily hides or restores a material's albedo color image map without deleting it. */
export function toggleMaterialColorMap(mat: THREE.Material, enabled: boolean): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (enabled) {
    const saved = mat.userData?.__disabledColorMap as THREE.Texture | undefined;
    if (saved) {
      std.map = saved;
      delete mat.userData.__disabledColorMap;
      mat.needsUpdate = true;
    }
  } else if (std.map) {
    mat.userData.__disabledColorMap = std.map;
    std.map = null;
    if (std.color instanceof THREE.Color && std.color.r > 0.95 && std.color.g > 0.95 && std.color.b > 0.95) {
      std.color.set('#622B24');
    }
    mat.needsUpdate = true;
  }
}

/** Removes a texture slot cleanly from a material. */
export function clearMaterialTexture(mat: THREE.Material, slot: MaterialTextureSlot): void {
  const std = mat as THREE.MeshStandardMaterial;
  std[slot] = null;
  if (slot === 'map' && mat.userData?.__disabledColorMap) {
    delete mat.userData.__disabledColorMap;
  }
  mat.needsUpdate = true;
}

/** Spreads model parts outward smoothly to inspect hidden internal layers/details. */
export function applyPartsExplode(parts: InspectedPartInfo[], explodeAmount: number): void {
  const amt = THREE.MathUtils.clamp(explodeAmount, 0, 1) * 2.2;
  parts.forEach((p) => {
    const base = p.mesh.userData.__inspectorBase as StoredBaseTransform | undefined;
    if (!base) return;
    p.mesh.position.set(
      base.pos[0] + base.dir[0] * amt,
      base.pos[1] + base.dir[1] * amt,
      base.pos[2] + base.dir[2] * amt
    );
  });
}

/** Applies live position/scale/visibility edits to a single mesh part. */
export function applyPartTransform(
  mesh: THREE.Mesh,
  patch: {
    visible?: boolean;
    offsetX?: number;
    offsetY?: number;
    offsetZ?: number;
    scaleMul?: number;
  }
): void {
  const base = mesh.userData.__inspectorBase as StoredBaseTransform | undefined;
  if (typeof patch.visible === 'boolean') {
    mesh.visible = patch.visible;
  }
  if (base) {
    if (
      typeof patch.offsetX === 'number' ||
      typeof patch.offsetY === 'number' ||
      typeof patch.offsetZ === 'number'
    ) {
      mesh.position.set(
        base.pos[0] + (patch.offsetX ?? 0),
        base.pos[1] + (patch.offsetY ?? 0),
        base.pos[2] + (patch.offsetZ ?? 0)
      );
    }
    if (typeof patch.scaleMul === 'number') {
      const s = THREE.MathUtils.clamp(patch.scaleMul, 0.2, 2.5);
      mesh.scale.set(base.scale[0] * s, base.scale[1] * s, base.scale[2] * s);
    }
  }
}

/** Restores every mesh part back to its exact original transform & visibility. */
export function resetAllParts(parts: InspectedPartInfo[]): void {
  parts.forEach((p) => {
    const base = p.mesh.userData.__inspectorBase as StoredBaseTransform | undefined;
    if (!base) return;
    p.mesh.position.set(...base.pos);
    p.mesh.rotation.set(...base.rot);
    p.mesh.scale.set(...base.scale);
    p.mesh.visible = base.visible;
  });
}
