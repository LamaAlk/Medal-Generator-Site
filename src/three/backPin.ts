import * as THREE from 'three';
import { KEYCHAIN_UNITS_PER_MM } from './leatherTextures';

export type BackPinStyle = 'pin' | 'stud';

export interface BackPinOptions {
  /** Toggle visibility of the rear mounting pin/stud (for attaching onto a leather notebook cover). */
  enabled: boolean;
  /** Pin geometry style: tapered mounting pin ('pin') or flat/domed snap rivet ('stud'). */
  style: BackPinStyle;
  /** Distance measured downward from the top edge of the main charm body in mm (default: 10 mm = 1 cm). */
  distanceFromTopMm: number;
  /** Protruding shaft/post length behind the back leather surface in mm (default: 6 mm). */
  lengthMm: number;
  /** Outer shaft diameter in mm (default: 2.2 mm). */
  diameterMm: number;
}

export const DEFAULT_BACK_PIN_OPTIONS: BackPinOptions = {
  enabled: true,
  style: 'pin',
  distanceFromTopMm: 10,
  lengthMm: 6,
  diameterMm: 2.2,
};

/**
 * Rebuilds the rear mounting pin/stud geometry inside `group`, with its flat mounting flange
 * seated cleanly at local z = 0 and the pin/stud shaft protruding straight backward along -Z.
 */
export function rebuildBackPinGroup(
  group: THREE.Group,
  options: BackPinOptions,
  material: THREE.Material
): void {
  // Dispose previous geometries owned by this pin group
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
    }
  }

  group.visible = options.enabled;
  if (!options.enabled) return;

  const u = KEYCHAIN_UNITS_PER_MM;
  const rShaft = Math.max(0.4, options.diameterMm * 0.5) * u;
  const totalLen = Math.max(1.5, options.lengthMm) * u;
  const baseR = Math.max(rShaft * 2.1, 2.8 * u);
  const baseH = Math.min(0.6 * u, totalLen * 0.22);

  // Build rotational lathe profile along Y (0 -> +totalLen), then rotateX(-Math.PI / 2) => -Z!
  const pts: THREE.Vector2[] = [];

  if (options.style === 'pin') {
    const collarR = rShaft * 1.32;
    const collarEnd = baseH + Math.min(0.85 * u, totalLen * 0.16);
    const tipLen = Math.min(totalLen * 0.28, Math.max(rShaft * 2.1, 1.4 * u));
    const shaftEnd = Math.max(collarEnd + 0.3 * u, totalLen - tipLen);
    const gripPos = collarEnd + (shaftEnd - collarEnd) * 0.62;
    const gripHalf = Math.min(0.28 * u, (shaftEnd - collarEnd) * 0.12);

    pts.push(new THREE.Vector2(0, 0));
    pts.push(new THREE.Vector2(baseR, 0));
    pts.push(new THREE.Vector2(baseR, baseH * 0.62));
    pts.push(new THREE.Vector2(baseR * 0.88, baseH));
    pts.push(new THREE.Vector2(collarR, baseH));
    pts.push(new THREE.Vector2(collarR * 0.94, collarEnd * 0.85));
    pts.push(new THREE.Vector2(rShaft, collarEnd));

    // Subtle retention barb/ring so the pin grips tightly through a leather notebook cover
    if (gripPos - gripHalf > collarEnd + 0.08 * u && gripPos + gripHalf < shaftEnd - 0.08 * u) {
      pts.push(new THREE.Vector2(rShaft, gripPos - gripHalf));
      pts.push(new THREE.Vector2(rShaft * 1.18, gripPos - gripHalf * 0.35));
      pts.push(new THREE.Vector2(rShaft * 1.18, gripPos + gripHalf * 0.35));
      pts.push(new THREE.Vector2(rShaft, gripPos + gripHalf));
    }

    pts.push(new THREE.Vector2(rShaft, shaftEnd));
    // Smooth leather-craft rounded point
    pts.push(new THREE.Vector2(rShaft * 0.65, shaftEnd + tipLen * 0.48));
    pts.push(new THREE.Vector2(rShaft * 0.24, shaftEnd + tipLen * 0.86));
    pts.push(new THREE.Vector2(0.002, totalLen));
  } else {
    // 'stud' — Chicago-screw / snap rivet head for clean notebook-cover locking
    const headR = Math.max(rShaft * 1.95, 2.4 * u);
    const headThick = Math.min(1.5 * u, totalLen * 0.36);
    const neckEnd = Math.max(baseH + 0.5 * u, totalLen - headThick);

    pts.push(new THREE.Vector2(0, 0));
    pts.push(new THREE.Vector2(baseR, 0));
    pts.push(new THREE.Vector2(baseR, baseH * 0.65));
    pts.push(new THREE.Vector2(baseR * 0.86, baseH));
    pts.push(new THREE.Vector2(rShaft, baseH));
    pts.push(new THREE.Vector2(rShaft, neckEnd));
    pts.push(new THREE.Vector2(headR * 0.92, neckEnd));
    pts.push(new THREE.Vector2(headR, neckEnd + headThick * 0.24));
    pts.push(new THREE.Vector2(headR, neckEnd + headThick * 0.64));
    pts.push(new THREE.Vector2(headR * 0.78, neckEnd + headThick * 0.88));
    pts.push(new THREE.Vector2(headR * 0.42, totalLen));
    pts.push(new THREE.Vector2(0.002, totalLen));
  }

  const geo = new THREE.LatheGeometry(pts, 64);
  // Rotate so +Y axis points straight backward along -Z
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = options.style === 'pin' ? 'BackMountingPin' : 'BackMountingStud';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

/**
 * Computes the anchor point `(x, y, z)` on the back of a body object strictly at
 * `distanceFromTopMm` below its top edge (`max.y`), flush against its rear face (`min.z`).
 */
export function computeBackPinAnchor(
  root: THREE.Object3D,
  bodyObj: THREE.Object3D,
  distanceFromTopMm: number,
  fallbackX = 0
): THREE.Vector3 {
  const prevRotX = root.rotation.x;
  const prevRotY = root.rotation.y;
  const prevRotZ = root.rotation.z;
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(bodyObj);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const minLocal = new THREE.Vector3(box.min.x, box.min.y, box.min.z).applyMatrix4(invRoot);
  const maxLocal = new THREE.Vector3(box.max.x, box.max.y, box.max.z).applyMatrix4(invRoot);

  root.rotation.set(prevRotX, prevRotY, prevRotZ);
  root.updateMatrixWorld(true);

  const centerX = Number.isFinite(minLocal.x) ? (minLocal.x + maxLocal.x) * 0.5 : fallbackX;
  const anchorY = Number.isFinite(maxLocal.y)
    ? maxLocal.y - distanceFromTopMm * KEYCHAIN_UNITS_PER_MM
    : 1.5;
  // Embed flange 0.15 mm slightly into rear face to prevent any hairline z-gap in closeups/exports
  const anchorZ = Number.isFinite(minLocal.z)
    ? minLocal.z + 0.15 * KEYCHAIN_UNITS_PER_MM
    : -0.16;

  return new THREE.Vector3(centerX, anchorY, anchorZ);
}
