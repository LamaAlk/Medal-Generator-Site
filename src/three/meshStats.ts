import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { LeatherPalette, MetalPreset, StrapStyleId } from '../data/keychainConfig';

export interface MeshStats {
  triangles: number;
  vertices: number;
}

export interface ExportMetadata {
  mode: 'sculpted' | 'procedural';
  thicknessMm: number;
  palette: LeatherPalette;
  metal: MetalPreset;
  stats: MeshStats;
  colorMode?: 'photo' | 'leather';
  strapStyle?: StrapStyleId;
  hasStrapImage?: boolean;
  layerOffsets?: Record<string, number>;
  layerColors?: Record<string, string>;
  layerThickness?: Record<string, number>;
  layerCavity?: Record<string, boolean>;
  deletedLayers?: string[];
  strapLengthScale?: number;
  metalRadiusScale?: number;
  strapDimensionsMm?: {
    lengthMm: number;
    widthMm: number;
    thicknessMm: number;
    metalRadiusMm: number;
  };
  reliefMap?: {
    mode: string;
    maxMm: number;
    minMm: number;
    spanMm: number;
    unitsPerMm: number;
    tileSizeMm: number;
    strength: number;
    resolution: number;
  };
}

/**
 * Computes exact live triangle and vertex counts across all visible meshes and InstancedMeshes.
 */
export function computeObjectMeshStats(root: THREE.Object3D): MeshStats {
  let triangles = 0;
  let vertices = 0;

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.visible) {
      const geo = obj.geometry;
      const posAttr = geo.attributes.position;
      if (!posAttr) return;

      const meshVerts = posAttr.count;
      const meshTris = geo.index
        ? geo.index.count / 3
        : meshVerts / 3;

      const instances =
        obj instanceof THREE.InstancedMesh ? obj.count : 1;

      triangles += Math.round(meshTris) * instances;
      vertices += meshVerts * instances;
    }
  });

  return { triangles, vertices };
}

/**
 * Helper to trigger a browser file download from a Blob.
 */
function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports a THREE.Object3D group's visible meshes into a clean standard Wavefront .OBJ file
 * PLUS a matching .MTL material library file containing exact live colors & PBR values.
 */
export function exportObjectToOBJ(root: THREE.Object3D, fileName: string): void {
  root.updateMatrixWorld(true);
  const mtlFileName = fileName.replace(/\.obj$/i, '') + '.mtl';
  const lines: string[] = [
    '# 3D Leather Keychain Export (Thickness: 5mm / 0.5cm)',
    `mtllib ${mtlFileName}`,
  ];
  const mtlLines: string[] = [
    '# 3D Leather Keychain Materials (.MTL)',
  ];
  const seenMaterials = new Set<string>();
  let vertexOffset = 1;
  const _v = new THREE.Vector3();
  const _uv = new THREE.Vector2();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;

    const geo = obj.geometry;
    const pos = geo.attributes.position;
    if (!pos) return;
    const uv = geo.attributes.uv;
    const index = geo.index;

    const primaryMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const stdMat = primaryMat as THREE.MeshStandardMaterial;
    const partBase = (obj.name || 'LeatherPart').replace(/\s+/g, '_');
    const matName = `mat_${partBase}`;

    if (!seenMaterials.has(matName)) {
      seenMaterials.add(matName);
      const col = stdMat?.color ?? new THREE.Color('#c98591');
      const rough = typeof stdMat?.roughness === 'number' ? stdMat.roughness : 0.72;
      const metal = typeof stdMat?.metalness === 'number' ? stdMat.metalness : 0.0;
      const shininess = Math.max(2, Math.round((1 - rough) * 180));
      mtlLines.push(
        '',
        `newmtl ${matName}`,
        `Ka ${(col.r * 0.25).toFixed(4)} ${(col.g * 0.25).toFixed(4)} ${(col.b * 0.25).toFixed(4)}`,
        `Kd ${col.r.toFixed(4)} ${col.g.toFixed(4)} ${col.b.toFixed(4)}`,
        `Ks ${(0.18 + metal * 0.75).toFixed(4)} ${(0.18 + metal * 0.75).toFixed(4)} ${(0.18 + metal * 0.75).toFixed(4)}`,
        `Ns ${shininess}`,
        `Pm ${metal.toFixed(3)}`,
        `Pr ${rough.toFixed(3)}`,
        'd 1.0'
      );
    }

    const instanceCount = obj instanceof THREE.InstancedMesh ? obj.count : 1;
    const instanceMat = new THREE.Matrix4();
    const combinedMat = new THREE.Matrix4();

    for (let inst = 0; inst < instanceCount; inst++) {
      if (obj instanceof THREE.InstancedMesh) {
        obj.getMatrixAt(inst, instanceMat);
        combinedMat.multiplyMatrices(obj.matrixWorld, instanceMat);
      } else {
        combinedMat.copy(obj.matrixWorld);
      }

      const partName =
        instanceCount > 1 ? `${partBase}_${inst + 1}` : partBase;
      lines.push(`o ${partName}`);
      lines.push(`usemtl ${matName}`);

      for (let i = 0; i < pos.count; i++) {
        _v.fromBufferAttribute(pos, i).applyMatrix4(combinedMat);
        lines.push(`v ${_v.x.toFixed(4)} ${_v.y.toFixed(4)} ${_v.z.toFixed(4)}`);
      }

      if (uv) {
        for (let i = 0; i < uv.count; i++) {
          _uv.fromBufferAttribute(uv, i);
          lines.push(`vt ${_uv.x.toFixed(4)} ${_uv.y.toFixed(4)}`);
        }
      }

      const triCount = index ? index.count / 3 : pos.count / 3;
      for (let t = 0; t < triCount; t++) {
        const a = (index ? index.getX(t * 3) : t * 3) + vertexOffset;
        const b = (index ? index.getX(t * 3 + 1) : t * 3 + 1) + vertexOffset;
        const c = (index ? index.getX(t * 3 + 2) : t * 3 + 2) + vertexOffset;
        if (uv) {
          lines.push(`f ${a}/${a} ${b}/${b} ${c}/${c}`);
        } else {
          lines.push(`f ${a} ${b} ${c}`);
        }
      }

      vertexOffset += pos.count;
    }
  });

  triggerBlobDownload(
    new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }),
    fileName
  );
  window.setTimeout(() => {
    triggerBlobDownload(
      new Blob([mtlLines.join('\n')], { type: 'text/plain;charset=utf-8' }),
      mtlFileName
    );
  }, 220);
}

/**
 * Exports a THREE.Object3D hierarchy as a real binary GLB (glTF 2.0) 3D model
 * embedding geometry, UVs, PBR colors, metalness, roughness, and textures.
 */
export function exportObjectToGLB(
  root: THREE.Object3D,
  fileName: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          triggerBlobDownload(
            new Blob([result], { type: 'model/gltf-binary' }),
            fileName
          );
          resolve();
        } else {
          const json = JSON.stringify(result, null, 2);
          triggerBlobDownload(
            new Blob([json], { type: 'application/json' }),
            fileName.replace(/\.glb$/i, '.gltf')
          );
          resolve();
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
}

/**
 * Exports the active 3D model, exact polygon count, PBR colors, and a runnable Three.js builder
 * as a clean standalone JavaScript ES module (.js) code file.
 */
export function exportObjectToCodeFile(
  root: THREE.Object3D,
  meta: ExportMetadata,
  fileName: string
): void {
  root.updateMatrixWorld(true);
  const _v = new THREE.Vector3();
  const _n = new THREE.Vector3();
  const _normalMat = new THREE.Matrix3();

  interface SerializedPart {
    name: string;
    color: string;
    metalness: number;
    roughness: number;
    clearcoat: number;
    positions: number[];
    normals: number[];
    uvs: number[];
    indices: number[] | null;
  }

  const parts: SerializedPart[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    if (obj instanceof THREE.InstancedMesh) return;

    const geo = obj.geometry;
    const pos = geo.attributes.position;
    if (!pos) return;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const index = geo.index;

    const primaryMat = Array.isArray(obj.material)
      ? obj.material[0]
      : obj.material;

    const stdMat = primaryMat as THREE.MeshPhysicalMaterial;
    const colorHex =
      stdMat && stdMat.color ? `#${stdMat.color.getHexString()}` : '#c98591';
    const metalness =
      typeof stdMat?.metalness === 'number'
        ? Number(stdMat.metalness.toFixed(3))
        : 0;
    const roughness =
      typeof stdMat?.roughness === 'number'
        ? Number(stdMat.roughness.toFixed(3))
        : 0.72;
    const clearcoat =
      typeof stdMat?.clearcoat === 'number'
        ? Number(stdMat.clearcoat.toFixed(3))
        : 0;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];

    _normalMat.getNormalMatrix(obj.matrixWorld);

    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      positions.push(
        Number(_v.x.toFixed(4)),
        Number(_v.y.toFixed(4)),
        Number(_v.z.toFixed(4))
      );

      if (norm) {
        _n.fromBufferAttribute(norm, i).applyMatrix3(_normalMat).normalize();
        normals.push(
          Number(_n.x.toFixed(3)),
          Number(_n.y.toFixed(3)),
          Number(_n.z.toFixed(3))
        );
      }

      if (uv) {
        uvs.push(Number(uv.getX(i).toFixed(4)), Number(uv.getY(i).toFixed(4)));
      }
    }

    let indices: number[] | null = null;
    if (index) {
      indices = [];
      for (let i = 0; i < index.count; i++) {
        indices.push(index.getX(i));
      }
    }

    parts.push({
      name: obj.name || `Part_${parts.length + 1}`,
      color: colorHex,
      metalness,
      roughness,
      clearcoat,
      positions,
      normals,
      uvs,
      indices,
    });
  });

  const code = `/**
 * 3D Leather Keychain — Exported Model, Materials & Code (Three.js ES Module)
 * Thickness: ${meta.thicknessMm} mm (0.5 cm)
 * Polygons (Triangles): ${meta.stats.triangles.toLocaleString('en-US')}
 * Vertices: ${meta.stats.vertices.toLocaleString('en-US')}
 * Leather Palette: ${meta.palette.nameAr} (${meta.palette.id})
 * Strap Head Style: ${meta.strapStyle ?? 'luggage-loop'}
 * Metal Hardware: ${meta.metal.nameAr} (${meta.metal.id})
 */

export const KEYCHAIN_SPEC = ${JSON.stringify(
    {
      mode: meta.mode,
      thicknessMm: meta.thicknessMm,
      polygons: meta.stats.triangles,
      vertices: meta.stats.vertices,
      strapStyle: meta.strapStyle ?? 'luggage-loop',
      hasStrapImage: Boolean(meta.hasStrapImage),
      colorMode: meta.colorMode ?? 'photo',
      layerOffsets: meta.layerOffsets ?? {},
      layerColors: meta.layerColors ?? {},
      layerThickness: meta.layerThickness ?? {},
      layerCavity: meta.layerCavity ?? {},
      deletedLayers: meta.deletedLayers ?? [],
      strapLengthScale: meta.strapLengthScale ?? 1.0,
      metalRadiusScale: meta.metalRadiusScale ?? 1.0,
      strapDimensionsMm: meta.strapDimensionsMm ?? {
        lengthMm: 25,
        widthMm: 4.5,
        thicknessMm: 1.1,
        metalRadiusMm: 18,
      },
      reliefMap: meta.reliefMap ?? {
        mode: 'creased',
        maxMm: 0.2,
        minMm: -0.1,
        spanMm: 0.3,
        unitsPerMm: 0.068,
        tileSizeMm: 18,
        strength: 1.15,
        resolution: 1024,
      },
      colors: {
        heart: meta.palette.heartHex,
        heartDark: meta.palette.heartDarkHex,
        burnishedEdge: meta.palette.edgeHex,
        calligraphy: meta.palette.calligraphyHex,
        stitching: meta.palette.stitchHex,
        beads: meta.palette.beadHex,
        skylinePrimary: meta.palette.skylinePrimaryHex,
        skylineSecondary: meta.palette.skylineSecondaryHex,
        skylineBase: meta.palette.skylineBaseHex,
        metalHardware: meta.metal.colorHex,
      },
      metalPBR: {
        metalness: meta.metal.metalness,
        roughness: meta.metal.roughness,
      },
    },
    null,
    2
  )};

export const KEYCHAIN_PARTS = ${JSON.stringify(parts)};

/**
 * Rebuilds the complete colored 3D keychain mesh group inside any Three.js scene.
 * Usage: import * as THREE from 'three'; const group = createKeychainGroup(THREE); scene.add(group);
 */
export function createKeychainGroup(THREE) {
  const group = new THREE.Group();
  group.name = 'LeatherKeychain3D';

  for (const part of KEYCHAIN_PARTS) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
    if (part.normals && part.normals.length > 0) {
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(part.normals, 3));
    }
    if (part.uvs && part.uvs.length > 0) {
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(part.uvs, 2));
    }
    if (part.indices) {
      geometry.setIndex(part.indices);
    }
    if (!part.normals || part.normals.length === 0) {
      geometry.computeVertexNormals();
    }

    const material = new THREE.MeshPhysicalMaterial({
      color: part.color,
      metalness: part.metalness,
      roughness: part.roughness,
      clearcoat: part.clearcoat || 0,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = part.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return group;
}
`;

  triggerBlobDownload(
    new Blob([code], { type: 'text/javascript;charset=utf-8' }),
    fileName
  );
}
