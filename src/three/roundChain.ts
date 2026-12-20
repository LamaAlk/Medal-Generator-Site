import * as THREE from 'three';
import { KEYCHAIN_UNITS_PER_MM } from './leatherTextures';

export interface ChainDimensions {
  /** Total span of the hanging circular chain segment in millimeters (unbounded > 0). */
  lengthMm: number;
  /** Outer diameter of each circular chain link in millimeters (unbounded > 0). */
  linkDiameterMm: number;
  /** Wire cross-section thickness (diameter) of each link in millimeters (unbounded > 0). */
  wireThicknessMm: number;
  /** Inner/centerline radius of the top double-coil split keyring in millimeters (unbounded > 0). */
  ringRadiusMm: number;
}

export const DEFAULT_CHAIN_DIMS: ChainDimensions = {
  lengthMm: 34,
  linkDiameterMm: 9.5,
  wireThicknessMm: 1.9,
  ringRadiusMm: 10.5,
};

export interface RoundChainBuildOptions {
  /** Compact geometry segments so sculpted mode always stays strictly <= 10,000 polygons. */
  lowPoly?: boolean;
  /** Anchor Y coordinate where the base bail eyelet attaches to the charm top edge. */
  baseY?: number;
  /** Anchor Z coordinate for the chain centerline. */
  baseZ?: number;
}

/**
 * Computes the exact number of interlocking alternating circular links needed for `dims`.
 */
export function computeChainLinkLayout(dims: ChainDimensions): {
  linkCount: number;
  linkRadius: number;
  tubeRadius: number;
  pitch: number;
  ringRadius: number;
  ringTube: number;
} {
  const safeLenMm = Math.max(4, Number(dims.lengthMm) || 4);
  const safeOuterMm = Math.max(3, Number(dims.linkDiameterMm) || 3);
  const safeWireMm = Math.max(0.5, Math.min(safeOuterMm * 0.42, Number(dims.wireThicknessMm) || 0.5));
  const safeRingMm = Math.max(4, Number(dims.ringRadiusMm) || 4);

  const outerUnits = safeOuterMm * KEYCHAIN_UNITS_PER_MM;
  const wireUnits = safeWireMm * KEYCHAIN_UNITS_PER_MM;
  const tubeRadius = wireUnits * 0.5;
  const linkRadius = Math.max(tubeRadius * 1.45, (outerUnits - wireUnits) * 0.5);

  // Inner opening along Y is 2*(linkRadius - tubeRadius); subtract a small clearance so adjacent
  // perpendicular circular rings physically hook through each other with zero floating gap.
  const pitch = Math.max(tubeRadius * 2.2, 2 * (linkRadius - tubeRadius) * 0.88);
  const lenUnits = safeLenMm * KEYCHAIN_UNITS_PER_MM;
  const linkCount = Math.max(2, Math.min(48, Math.round(lenUnits / pitch)));

  const ringRadius = safeRingMm * KEYCHAIN_UNITS_PER_MM;
  const ringTube = Math.max(tubeRadius * 0.95, Math.min(ringRadius * 0.24, 0.072));

  return {
    linkCount,
    linkRadius,
    tubeRadius,
    pitch,
    ringRadius,
    ringTube,
  };
}

/**
 * Disposes any existing meshes/geometries inside `group` and rebuilds an authentic
 * interlocking circular metal chain: bail eyelet -> alternating 0°/90° torus links -> split keyring.
 */
export function rebuildRoundChainGroup(
  group: THREE.Group,
  dims: ChainDimensions,
  material: THREE.Material,
  options: RoundChainBuildOptions = {}
): { linkCount: number } {
  while (group.children.length > 0) {
    const child = group.children.pop()!;
    child.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
      }
    });
  }

  const lowPoly = Boolean(options.lowPoly);
  const baseY = options.baseY ?? 2.02;
  const baseZ = options.baseZ ?? 0.0;

  const { linkCount, linkRadius, tubeRadius, pitch, ringRadius, ringTube } =
    computeChainLinkLayout(dims);

  const radialSegs = lowPoly ? 12 : 28;
  const tubularSegs = lowPoly ? 28 : 64;
  const ringRadialSegs = lowPoly ? 14 : 32;
  const ringTubularSegs = lowPoly ? 40 : 96;

  // 1. Anchored base jump-ring / bail eyelet seated snugly in the charm's upper cleft
  const bailGeo = new THREE.TorusGeometry(
    Math.max(0.11, linkRadius * 0.86),
    Math.max(0.035, tubeRadius * 1.05),
    radialSegs,
    tubularSegs
  );
  const bailMesh = new THREE.Mesh(bailGeo, material);
  bailMesh.name = 'ChainBailEyelet';
  bailMesh.position.set(0, baseY + linkRadius * 0.35, baseZ);
  bailMesh.rotation.y = Math.PI * 0.5;
  bailMesh.castShadow = true;
  bailMesh.receiveShadow = true;
  group.add(bailMesh);

  // 2. Interlocking alternating perpendicular circular torus links (0° / 90° / 0° / 90°)
  const linkGeo = new THREE.TorusGeometry(linkRadius, tubeRadius, radialSegs, tubularSegs);
  const firstLinkY = bailMesh.position.y + pitch;
  for (let i = 0; i < linkCount; i++) {
    const linkMesh = new THREE.Mesh(linkGeo, material);
    linkMesh.name = `RoundChainLink_${i + 1}`;
    linkMesh.position.set(0, firstLinkY + i * pitch, baseZ);
    // Alternate XY-facing (front) and YZ-facing (side) so rings genuinely interlock
    linkMesh.rotation.y = i % 2 === 0 ? 0 : Math.PI * 0.5;
    linkMesh.castShadow = true;
    linkMesh.receiveShadow = true;
    group.add(linkMesh);
  }

  // 3. Heavy double-coil circular split keyring attached to the final link
  const lastLinkY = firstLinkY + (linkCount - 1) * pitch;
  const topRingCenterY = lastLinkY + linkRadius + ringRadius - tubeRadius - ringTube * 1.1;

  const coil1Geo = new THREE.TorusGeometry(ringRadius, ringTube, ringRadialSegs, ringTubularSegs);
  const coil1 = new THREE.Mesh(coil1Geo, material);
  coil1.name = 'ChainSplitRingCoilA';
  coil1.position.set(0, topRingCenterY, baseZ - ringTube * 0.45);
  coil1.castShadow = true;
  coil1.receiveShadow = true;
  group.add(coil1);

  const coil2Geo = new THREE.TorusGeometry(ringRadius, ringTube, ringRadialSegs, ringTubularSegs);
  const coil2 = new THREE.Mesh(coil2Geo, material);
  coil2.name = 'ChainSplitRingCoilB';
  coil2.position.set(0, topRingCenterY, baseZ + ringTube * 0.65);
  coil2.rotation.z = Math.PI * 0.08;
  coil2.castShadow = true;
  coil2.receiveShadow = true;
  group.add(coil2);

  // Small split-ring gap bevel collar at top side
  const collarGeo = new THREE.TorusGeometry(
    ringTube * 1.25,
    ringTube * 0.42,
    lowPoly ? 10 : 18,
    lowPoly ? 20 : 36
  );
  const collarMesh = new THREE.Mesh(collarGeo, material);
  collarMesh.name = 'ChainTopCollar';
  collarMesh.position.set(0, lastLinkY + linkRadius - tubeRadius * 0.35, baseZ);
  collarMesh.rotation.x = Math.PI * 0.5;
  group.add(collarMesh);

  return { linkCount };
}
