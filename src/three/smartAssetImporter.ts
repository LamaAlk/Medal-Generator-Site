import JSZip from 'jszip';
import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import {
  type BookConfig,
  type BookStylePreset,
  type BumpLibraryItem,
  type TextureLibraryItem,
} from '../data/bookPresets';
import { registerImportedBookTemplate } from './loadBookModel';

export interface SmartImportResult {
  addedPresets: BookStylePreset[];
  addedTextures: TextureLibraryItem[];
  addedBumpMaps: BumpLibraryItem[];
  totalTriangles: number;
  summaryAr: string;
  warnings: string[];
}

interface RawEntry {
  fullPath: string;
  fileName: string;
  baseName: string;
  ext: string;
  getBlob: () => Promise<Blob>;
  getText: () => Promise<string>;
  getArrayBuffer: () => Promise<ArrayBuffer>;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif', 'gif', 'svg']);
const MODEL_3D_EXTS = new Set(['obj', 'glb', 'gltf', 'stl', 'ply', 'fbx', 'dae']);
const IGNORE_PATTERNS = ['__macosx/', '.ds_store', 'thumbs.db', 'desktop.ini'];

function getFileName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function getBaseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

function getExt(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(dot + 1).toLowerCase() : '';
}

function shouldIgnorePath(path: string): boolean {
  const lower = path.toLowerCase();
  return IGNORE_PATTERNS.some((p) => lower.includes(p)) || getFileName(path).startsWith('._');
}

function prettyNameAr(raw: string): string {
  return raw
    .replace(/^book_/i, '')
    .replace(/_1_shelf_book|_shelf_book|_1_notebook|_book$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim() || 'نمط مستورد';
}

function formatCount(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

function countObjectTriangles(obj: THREE.Object3D): number {
  let tris = 0;
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      const geo = child.geometry;
      if (geo.index) {
        tris += Math.floor(geo.index.count / 3);
      } else {
        const pos = geo.getAttribute('position');
        if (pos) tris += Math.floor(pos.count / 3);
      }
    }
  });
  return tris;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Pixel-level smart image analyzer:
 *  - Detects tangent-space Normal Maps (bluish-purple R~128, G~128, B>175)
 *  - Detects Alpha / Height / Bump Maps (grayscale / low chroma)
 *  - Extracts dominant color hex, roughness & clearcoat estimate for leather albedo textures
 */
async function analyzeImageSmart(
  dataUrl: string,
  fileName: string
): Promise<{
  kind: 'normal' | 'bump' | 'albedo';
  dominantHex: string;
  roughness: number;
  clearcoat: number;
}> {
  const lower = fileName.toLowerCase();
  const isNormalName = /(normal|norm|_nrm|_n\b|tangent)/i.test(lower);
  const isBumpName = /(alpha|height|bump|disp|relief|emboss|rough|cavity|ao|_h\b|_b\b)/i.test(lower);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode image'));
    el.src = dataUrl;
  });

  const sampleSize = 64;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
  const data = ctx.getImageData(0, 0, sampleSize, sampleSize).data;

  let sumR = 0, sumG = 0, sumB = 0;
  let sumChroma = 0;
  let normalPixels = 0;
  let sumLum = 0;
  let sumLumSq = 0;
  const total = sampleSize * sampleSize;

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    sumR += r;
    sumG += g;
    sumB += b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    sumChroma += maxC - minC;

    if (b > 175 && Math.abs(r - 128) < 62 && Math.abs(g - 128) < 62 && b > r + 25 && b > g + 25) {
      normalPixels++;
    }

    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    sumLum += lum;
    sumLumSq += lum * lum;
  }

  const avgR = Math.round(sumR / total);
  const avgG = Math.round(sumG / total);
  const avgB = Math.round(sumB / total);
  const avgChroma = sumChroma / total;
  const normalRatio = normalPixels / total;
  const meanLum = sumLum / total;
  const stdLum = Math.sqrt(Math.max(0, sumLumSq / total - meanLum * meanLum));

  const dominantHex = `#${[avgR, avgG, avgB].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

  if (isNormalName || normalRatio > 0.65) {
    return { kind: 'normal', dominantHex: '#7D3F4B', roughness: 0.48, clearcoat: 0.25 };
  }
  if (isBumpName || avgChroma < 11) {
    return { kind: 'bump', dominantHex: '#5A4A44', roughness: 0.52, clearcoat: 0.2 };
  }
  // High local contrast suggests glossy embossed leather; soft low contrast suggests suede/matte
  const roughness = THREE.MathUtils.clamp(0.84 - stdLum * 1.45, 0.26, 0.9);
  const clearcoat = stdLum > 0.22 ? THREE.MathUtils.clamp((stdLum - 0.18) * 2.2, 0.1, 0.65) : 0.05;
  return { kind: 'albedo', dominantHex, roughness, clearcoat };
}

/** Generate a sleek thumbnail canvas card for imported 3D models that have no paired image texture */
function createModelBadgeThumbnail(label: string, accentHex: string, triCount: number): string {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 160);
  grad.addColorStop(0, accentHex);
  grad.addColorStop(1, '#241B19');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 160);

  // Subtle geometric book wireframe mark
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(86, 26, 84, 108);
  ctx.beginPath();
  ctx.moveTo(100, 26);
  ctx.lineTo(100, 134);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label.slice(0, 18), 128, 76);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '14px monospace';
  ctx.fillText(`${formatCount(triCount)} tris`, 128, 104);

  return c.toDataURL('image/png');
}

/** Normalize ANY parsed 3D model upright facing +Z, centered at (0,0,0), zero polygon loss! */
function normalizeImported3DGroup(rawRoot: THREE.Object3D, modelKey: string): {
  group: THREE.Group;
  triangles: number;
  accentHex: string;
} {
  const pivot = new THREE.Group();
  const meshes: THREE.Mesh[] = [];

  rawRoot.updateMatrixWorld(true);
  rawRoot.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !child.geometry) return;
    const pos = child.geometry.getAttribute('position');
    if (!pos || pos.count < 3) return;
    meshes.push(child);
  });

  if (meshes.length === 0) {
    throw new Error('لم يتم العثور على أسطح ثلاثية الأبعاد صالحة داخل الملف');
  }

  let accentHex = '#5C3A33';
  for (const m of meshes) {
    const geo = m.geometry.clone();
    geo.applyMatrix4(m.matrixWorld);
    if (!geo.getAttribute('normal')) {
      geo.computeVertexNormals();
    }
    const meshClone = new THREE.Mesh(geo, m.material);
    meshClone.name = m.name || 'ImportedMesh';
    meshClone.castShadow = true;
    meshClone.receiveShadow = true;

    const firstMat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (firstMat && 'color' in firstMat && firstMat.color instanceof THREE.Color) {
      const c = firstMat.color;
      // Pick first non-white rich color as preset badge accent
      if (!(c.r > 0.94 && c.g > 0.94 && c.b > 0.94) && c.r + c.g + c.b > 0.12) {
        accentHex = `#${c.getHexString()}`;
      }
    }
    pivot.add(meshClone);
  }

  const rawBox = new THREE.Box3().setFromObject(pivot);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  // Detect natural book orientation automatically
  if (rawSize.x < rawSize.y && rawSize.x < rawSize.z) {
    pivot.rotation.y = -Math.PI * 0.5;
  } else if (rawSize.y < rawSize.x && rawSize.y < rawSize.z) {
    pivot.rotation.x = Math.PI * 0.5;
  }
  pivot.updateMatrixWorld(true);

  const orientedBox = new THREE.Box3().setFromObject(pivot);
  const orientedCenter = new THREE.Vector3();
  const orientedSize = new THREE.Vector3();
  orientedBox.getCenter(orientedCenter);
  orientedBox.getSize(orientedSize);

  pivot.position.sub(orientedCenter);

  const cleaned = new THREE.Group();
  cleaned.name = `SmartImported_${modelKey}`;
  cleaned.add(pivot);
  cleaned.userData.orientedSize = orientedSize;
  cleaned.userData.modelKey = modelKey;
  cleaned.userData.isShelfBook = rawSize.x < rawSize.y && rawSize.x < rawSize.z;

  const triangles = countObjectTriangles(cleaned);
  return { group: cleaned, triangles, accentHex };
}

/** Rewrite map_Kd / map_Bump / etc. references inside MTL text to extracted object/data URLs */
function rewriteMtlTextureUrls(mtlText: string, textureMap: Map<string, string>): string {
  const lines = mtlText.split(/\r?\n/);
  return lines
    .map((line) => {
      const m = line.match(/^(\s*(?:map_Kd|map_Ka|map_Ks|map_Bump|bump|norm|map_Ns|map_d)\s+)(.+)$/i);
      if (!m) return line;
      const prefix = m[1];
      const refRaw = m[2].trim();
      const refFile = getFileName(refRaw.replace(/^["']|["']$/g, '')).toLowerCase();
      const resolved = textureMap.get(refFile);
      return resolved ? `${prefix}${resolved}` : line;
    })
    .join('\n');
}

/** Flatten any mixture of user-picked files & ZIP archives into uniform RawEntry items */
async function expandAllInputs(files: File[], warnings: string[]): Promise<RawEntry[]> {
  const entries: RawEntry[] = [];

  for (const file of files) {
    const ext = getExt(file.name);
    if (ext === 'zip') {
      try {
        const buf = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(buf);
        const zipFiles = Object.values(zip.files).filter(
          (zf) => !zf.dir && !shouldIgnorePath(zf.name)
        );
        for (const zf of zipFiles) {
          const fn = getFileName(zf.name);
          const fExt = getExt(fn);
          entries.push({
            fullPath: zf.name,
            fileName: fn,
            baseName: getBaseName(fn),
            ext: fExt,
            getBlob: () => zf.async('blob'),
            getText: () => zf.async('text'),
            getArrayBuffer: () => zf.async('arraybuffer'),
          });
        }
      } catch {
        warnings.push(`تعذر فك ضغط الملف: ${file.name}`);
      }
    } else if (!shouldIgnorePath(file.name)) {
      entries.push({
        fullPath: file.name,
        fileName: file.name,
        baseName: getBaseName(file.name),
        ext,
        getBlob: async () => file,
        getText: () => file.text(),
        getArrayBuffer: () => file.arrayBuffer(),
      });
    }
  }

  return entries;
}

/**
 * Smart multi-format asset importer supporting:
 *  - ZIP archives (auto-extracting nested 3D models, MTLs, textures, alpha/normal maps & JSON presets)
 *  - 3D formats with NO polygon reduction up to 1,000,000+ triangles:
 *      OBJ (+MTL + paired textures), GLB, GLTF (+BIN + textures), STL, PLY, FBX, DAE
 *  - Smart image classifier (Normal Map vs Alpha/Height Relief vs Leather Albedo Book Style)
 *  - JSON preset configs
 */
export async function importSmartAssetFiles(
  fileList: FileList | File[],
  fallbackConfig: BookConfig
): Promise<SmartImportResult> {
  const files = Array.from(fileList);
  const warnings: string[] = [];
  const entries = await expandAllInputs(files, warnings);

  const addedPresets: BookStylePreset[] = [];
  const addedTextures: TextureLibraryItem[] = [];
  const addedBumpMaps: BumpLibraryItem[] = [];
  let totalTriangles = 0;

  // Build quick lookup tables for paired assets inside ZIP or multi-file drops
  const imageUrlByLowerName = new Map<string, string>();
  const mtlByLowerBase = new Map<string, RawEntry>();
  const binUrlByLowerName = new Map<string, string>();

  // First pass: register textures, MTLs, and GLTF .bin buffers
  for (const entry of entries) {
    if (IMAGE_EXTS.has(entry.ext)) {
      try {
        const blob = await entry.getBlob();
        const mime = blob.type || (entry.ext === 'svg' ? 'image/svg+xml' : `image/${entry.ext === 'jpg' ? 'jpeg' : entry.ext}`);
        const typedBlob = blob.type ? blob : new Blob([blob], { type: mime });
        const dataUrl = await blobToDataUrl(typedBlob);
        imageUrlByLowerName.set(entry.fileName.toLowerCase(), dataUrl);
      } catch {
        warnings.push(`تعذر قراءة الصورة: ${entry.fileName}`);
      }
    } else if (entry.ext === 'mtl') {
      mtlByLowerBase.set(entry.baseName.toLowerCase(), entry);
    } else if (entry.ext === 'bin') {
      const blob = await entry.getBlob();
      binUrlByLowerName.set(entry.fileName.toLowerCase(), URL.createObjectURL(blob));
    }
  }

  // Track images explicitly bound to MTL files so we don't also spam them as standalone styles unless useful
  const usedAsModelTexture = new Set<string>();

  // Second pass: parse ALL 3D models (up to 1,000,000+ triangles, ZERO decimation!)
  const stamp = Date.now();
  let modelIdx = 0;

  for (const entry of entries) {
    if (!MODEL_3D_EXTS.has(entry.ext)) continue;
    modelIdx++;
    const uid = `imported-${stamp}-${modelIdx}`;
    const labelAr = prettyNameAr(entry.baseName);

    try {
      let parsedObj: THREE.Object3D;

      if (entry.ext === 'obj') {
        const objText = await entry.getText();
        const objLoader = new OBJLoader();
        const mtlEntry = mtlByLowerBase.get(entry.baseName.toLowerCase());
        if (mtlEntry) {
          let mtlText = await mtlEntry.getText();
          // Track referenced texture images
          imageUrlByLowerName.forEach((_, lowerName) => {
            if (mtlText.toLowerCase().includes(lowerName)) {
              usedAsModelTexture.add(lowerName);
            }
          });
          mtlText = rewriteMtlTextureUrls(mtlText, imageUrlByLowerName);
          const mtlLoader = new MTLLoader();
          const materials = mtlLoader.parse(mtlText, '');
          materials.preload();
          objLoader.setMaterials(materials);
        }
        parsedObj = objLoader.parse(objText);
      } else if (entry.ext === 'glb' || entry.ext === 'gltf') {
        const buf = await entry.getArrayBuffer();
        const manager = new THREE.LoadingManager();
        manager.setURLModifier((url) => {
          const clean = getFileName(url.split('?')[0]).toLowerCase();
          return binUrlByLowerName.get(clean) || imageUrlByLowerName.get(clean) || url;
        });
        const gltfLoader = new GLTFLoader(manager);
        const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
          gltfLoader.parse(buf, '', (res) => resolve(res), (err) => reject(err));
        });
        parsedObj = gltf.scene;
      } else if (entry.ext === 'stl') {
        const buf = await entry.getArrayBuffer();
        const geo = new STLLoader().parse(buf);
        geo.computeVertexNormals();
        parsedObj = new THREE.Mesh(
          geo,
          new THREE.MeshStandardMaterial({ color: '#6E4735', roughness: 0.52 })
        );
      } else if (entry.ext === 'ply') {
        const buf = await entry.getArrayBuffer();
        const geo = new PLYLoader().parse(buf);
        geo.computeVertexNormals();
        parsedObj = new THREE.Mesh(
          geo,
          new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            vertexColors: Boolean(geo.getAttribute('color')),
            roughness: 0.55,
          })
        );
      } else if (entry.ext === 'fbx') {
        const buf = await entry.getArrayBuffer();
        const manager = new THREE.LoadingManager();
        manager.setURLModifier((url) => {
          const clean = getFileName(url.split('?')[0]).toLowerCase();
          return imageUrlByLowerName.get(clean) || url;
        });
        parsedObj = new FBXLoader(manager).parse(buf, '');
      } else {
        // Collada .dae
        const daeText = await entry.getText();
        const collada = new ColladaLoader().parse(daeText, '');
        if (!collada?.scene) {
          warnings.push(`تعذر تحليل ملف DAE: ${entry.fileName}`);
          continue;
        }
        parsedObj = collada.scene;
      }

      const { group, triangles, accentHex } = normalizeImported3DGroup(parsedObj, uid);
      registerImportedBookTemplate(uid, group);
      totalTriangles += triangles;

      // Pick matching thumbnail image if available by basename, else crisp generated badge
      const matchingImg =
        imageUrlByLowerName.get(`${entry.baseName.toLowerCase()}.png`) ||
        imageUrlByLowerName.get(`${entry.baseName.toLowerCase()}.jpg`) ||
        imageUrlByLowerName.get(`${entry.baseName.toLowerCase()}.webp`);
      const thumbUrl = matchingImg || createModelBadgeThumbnail(labelAr, accentHex, triangles);

      addedPresets.push({
        id: uid,
        nameAr: labelAr,
        subtitleAr: `${entry.ext.toUpperCase()} · ${formatCount(triangles)} مثلث`,
        thumbnailUrl: thumbUrl,
        accentHex,
        modelCategory: 'obj',
        config: {
          ...fallbackConfig,
          objModelKey: uid,
          textureUrl: matchingImg ?? fallbackConfig.textureUrl,
          coverColorHex: '#FFFFFF',
        },
      });
    } catch {
      warnings.push(`تعذر استيراد النموذج ثلاثي الأبعاد: ${entry.fileName}`);
    }
  }

  // Third pass: smartly classify standalone images (Normal Map vs Alpha/Bump Relief vs Leather Albedo Style)
  let imgIdx = 0;
  for (const [lowerName, dataUrl] of imageUrlByLowerName.entries()) {
    imgIdx++;
    const origEntry = entries.find((e) => e.fileName.toLowerCase() === lowerName);
    const displayName = prettyNameAr(origEntry?.baseName ?? `asset-${imgIdx}`);
    const id = `smart-img-${stamp}-${imgIdx}`;

    try {
      const analysis = await analyzeImageSmart(dataUrl, lowerName);

      if (analysis.kind === 'normal' || analysis.kind === 'bump') {
        addedBumpMaps.push({
          id,
          nameAr: displayName,
          url: dataUrl,
          mapType: analysis.kind,
        });
      } else {
        addedTextures.push({
          id,
          nameAr: displayName,
          category: analysis.roughness > 0.72 ? 'suede' : analysis.clearcoat > 0.35 ? 'croc' : 'smooth',
          url: dataUrl,
          defaultTint: '#FFFFFF',
          defaultRoughness: analysis.roughness,
          defaultClearcoat: analysis.clearcoat,
          defaultBumpId: fallbackConfig.bumpId,
          defaultBumpScale: 0.024,
        });

        // If it wasn't only consumed as a paired model texture, also create a ready-made Book Style!
        if (!usedAsModelTexture.has(lowerName)) {
          addedPresets.push({
            id: `preset-${id}`,
            nameAr: displayName,
            subtitleAr: 'خامة جلد مستوردة تلقائياً',
            thumbnailUrl: dataUrl,
            accentHex: analysis.dominantHex,
            modelCategory: 'procedural',
            config: {
              ...fallbackConfig,
              objModelKey: undefined,
              textureId: id,
              textureUrl: dataUrl,
              coverColorHex: '#FFFFFF',
              roughness: analysis.roughness,
              clearcoat: analysis.clearcoat,
              reliefDepthMm: fallbackConfig.reliefDepthMm ?? 0.5,
            },
          });
        }
      }
    } catch {
      warnings.push(`تعذر تحليل الصورة: ${displayName}`);
    }
  }

  // Fourth pass: read JSON preset configs if supplied
  for (const entry of entries) {
    if (entry.ext !== 'json') continue;
    try {
      const parsed = JSON.parse(await entry.getText());
      const list = Array.isArray(parsed) ? parsed : [parsed];
      list.forEach((raw, i) => {
        if (raw && typeof raw === 'object' && ('widthMm' in raw || 'config' in raw)) {
          const cfg = (raw.config ?? raw) as Partial<BookConfig>;
          const id = `json-${stamp}-${i}`;
          const nameAr = String(raw.nameAr ?? cfg.nameAr ?? prettyNameAr(entry.baseName));
          addedPresets.push({
            id,
            nameAr,
            subtitleAr: 'نمط مستورد من JSON',
            thumbnailUrl: String(raw.thumbnailUrl ?? cfg.textureUrl ?? fallbackConfig.textureUrl ?? ''),
            accentHex: String(raw.accentHex ?? cfg.coverColorHex ?? '#7D3F4B'),
            modelCategory: cfg.objModelKey ? 'obj' : 'procedural',
            config: {
              ...fallbackConfig,
              ...cfg,
            },
          });
        }
      });
    } catch {
      warnings.push(`تعذر قراءة ملف JSON: ${entry.fileName}`);
    }
  }

  const parts: string[] = [];
  if (addedPresets.length > 0) parts.push(`${addedPresets.length} نمط`);
  if (addedTextures.length > 0) parts.push(`${addedTextures.length} خامة`);
  if (addedBumpMaps.length > 0) parts.push(`${addedBumpMaps.length} خريطة Alpha/Normal`);
  if (totalTriangles > 0) parts.push(`(${formatCount(totalTriangles)} مثلث)`);

  const summaryAr =
    parts.length > 0
      ? `تمت إضافة: ${parts.join(' · ')}`
      : 'لم يتم العثور على ملفات مدعومة (3D / ZIP / صور / JSON)';

  return {
    addedPresets,
    addedTextures,
    addedBumpMaps,
    totalTriangles,
    summaryAr,
    warnings,
  };
}
