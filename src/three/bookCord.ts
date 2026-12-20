import * as THREE from 'three';
import {
  applyBoxLeatherUVs,
  KEYCHAIN_UNITS_PER_MM,
  type LeatherReliefMaps,
} from './leatherTextures';

export type BookCordAttachMode = 'single-top' | 'dual-sides';
export type BookCordOpeningType = 'hole' | 'slit';
export type BookCordType = 'cord' | 'wide-strap';

export interface BookCordOptions {
  /** Enable stretched notebook-cover cord / wide leather band mounting system. */
  enabled: boolean;
  /** Charm suspension: single top hole/slit or dual left & right holes/slits. */
  attachMode: BookCordAttachMode;
  /** Opening hardware shape: round eyelet hole or rectangular pass-through slit. */
  openingType: BookCordOpeningType;
  /** Stretched band material/profile: round elastic/cord or wide flat leather strap. */
  cordType: BookCordType;
  /** Scale percentage of the entire charm body relative to the fixed-size cord (25%..200%). */
  charmScalePercent: number;
  /** Total span of the stretched cord/band in millimeters. */
  cordLengthMm: number;
  /** Round cord diameter in millimeters (when cordType === 'cord'). */
  cordDiameterMm: number;
  /** Flat wide leather strap width in millimeters (when cordType === 'wide-strap'). */
  strapWidthMm: number;
  /** Flat wide leather strap thickness in millimeters (when cordType === 'wide-strap'). */
  strapThicknessMm: number;
  /** Vertical offset of the dual-side openings/cord in millimeters (0 = balanced middle). */
  openingOffsetYMm: number;
  /** Front/back Z offset of the cord/band relative to charm center in millimeters. */
  cordOffsetZMm: number;
  /** Color tint hex for the stretched cord or wide leather strap. */
  cordColorHex: string;
  /** Automatically hide the top keychain strap/chain while book-cord mounting is active. */
  hideKeychainStrap: boolean;
}

export const DEFAULT_BOOK_CORD_OPTIONS: BookCordOptions = {
  enabled: false,
  attachMode: 'dual-sides',
  openingType: 'hole',
  cordType: 'cord',
  charmScalePercent: 72,
  cordLengthMm: 145,
  cordDiameterMm: 2.8,
  strapWidthMm: 16,
  strapThicknessMm: 2.0,
  openingOffsetYMm: 0,
  cordOffsetZMm: 0,
  cordColorHex: '#7D3F4B',
  hideKeychainStrap: true,
};

export interface BookCordBuildOptions {
  /** Use lower segment counts so sculpted mode stays strictly <= 10,000 polygons. */
  lowPoly?: boolean;
  /** Optional 1024px leather relief maps for wide flat leather strap realism. */
  reliefMaps?: LeatherReliefMaps | null;
}

/**
 * Measures a charm object's local bounding box inside `spaceRoot`, temporarily resetting
 * rotation on `spaceRoot` so world rotations don't skew the axis-aligned span.
 */
export function measureCharmLocalBounds(
  spaceRoot: THREE.Object3D,
  charmTarget: THREE.Object3D
): THREE.Box3 {
  const prevRX = spaceRoot.rotation.x;
  const prevRY = spaceRoot.rotation.y;
  const prevRZ = spaceRoot.rotation.z;
  spaceRoot.rotation.set(0, 0, 0);
  spaceRoot.updateMatrixWorld(true);

  const worldBox = new THREE.Box3().setFromObject(charmTarget);
  const localBox = new THREE.Box3();
  if (!worldBox.isEmpty()) {
    const inv = new THREE.Matrix4().copy(spaceRoot.matrixWorld).invert();
    localBox.copy(worldBox).applyMatrix4(inv);
  } else {
    localBox.set(new THREE.Vector3(-2.5, -2.5, -0.2), new THREE.Vector3(2.5, 2.5, 0.2));
  }

  spaceRoot.rotation.set(prevRX, prevRY, prevRZ);
  spaceRoot.updateMatrixWorld(true);
  return localBox;
}

function disposeGroupMeshes(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children.pop()!;
    child.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((m) => {
          if (m.userData.__bookCordOwned) {
            m.dispose();
          }
        });
      }
    });
  }
}

/**
 * Builds a hollow beveled rectangular slit frame (opening sized accurately to pass the cord or strap).
 */
function createSlitFrameGeometry(
  outerW: number,
  outerH: number,
  holeW: number,
  holeH: number,
  depth: number,
  bevel: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const r = Math.min(outerW, outerH) * 0.22;
  const hw = outerW * 0.5;
  const hh = outerH * 0.5;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  shape.closePath();

  const hole = new THREE.Path();
  const ihw = Math.min(hw - 0.03, holeW * 0.5);
  const ihh = Math.min(hh - 0.03, holeH * 0.5);
  const ir = Math.min(ihw, ihh) * 0.25;
  hole.moveTo(-ihw + ir, -ihh);
  hole.lineTo(ihw - ir, -ihh);
  hole.quadraticCurveTo(ihw, -ihh, ihw, -ihh + ir);
  hole.lineTo(ihw, ihh - ir);
  hole.quadraticCurveTo(ihw, ihh, ihw - ir, ihh);
  hole.lineTo(-ihw + ir, ihh);
  hole.quadraticCurveTo(-ihw, ihh, -ihw, ihh - ir);
  hole.lineTo(-ihw, -ihh + ir);
  hole.quadraticCurveTo(-ihw, -ihh, -ihw + ir, -ihh);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.75,
    bevelSegments: 6,
    curveSegments: 28,
  });
  geo.center();
  return geo;
}

/**
 * Builds a beveled flat rectangular leather band segment with world-scale leather UVs.
 */
function createWideStrapSegmentGeometry(
  lengthX: number,
  widthY: number,
  thickZ: number,
  horizontal: boolean
): THREE.BufferGeometry {
  const safeL = Math.max(0.05, lengthX);
  const safeW = Math.max(0.08, widthY);
  const safeT = Math.max(0.025, thickZ);
  const hw = (horizontal ? safeL : safeW) * 0.5;
  const hh = (horizontal ? safeW : safeL) * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: safeT,
    bevelEnabled: true,
    bevelThickness: Math.min(0.018, safeT * 0.28),
    bevelSize: Math.min(0.016, safeW * 0.04),
    bevelSegments: 5,
    curveSegments: 16,
  });
  geo.center();
  applyBoxLeatherUVs(geo);
  return geo;
}

/**
 * Rebuilds the book-cover stretched cord / wide leather strap and single-top or dual-side
 * eyelets/slits tightly anchored against `charmBounds` (keeping the cord at true 1:1 scale
 * regardless of how small or large the user scales the whole charm!).
 */
export function rebuildBookCordGroup(
  group: THREE.Group,
  opts: BookCordOptions,
  charmBounds: THREE.Box3,
  metalMaterial: THREE.Material,
  buildOpts: BookCordBuildOptions = {}
): void {
  disposeGroupMeshes(group);

  if (!opts.enabled) {
    group.visible = false;
    return;
  }
  group.visible = true;

  const lowPoly = Boolean(buildOpts.lowPoly);
  const reliefMaps = buildOpts.reliefMaps ?? null;

  const isWideStrap = opts.cordType === 'wide-strap';
  const cordDiam = Math.max(0.8, Number(opts.cordDiameterMm) || 2.8) * KEYCHAIN_UNITS_PER_MM;
  const cordRad = cordDiam * 0.5;
  const strapW = Math.max(3, Number(opts.strapWidthMm) || 16) * KEYCHAIN_UNITS_PER_MM;
  const strapT = Math.max(0.6, Number(opts.strapThicknessMm) || 2.0) * KEYCHAIN_UNITS_PER_MM;
  const totalSpan = Math.max(20, Number(opts.cordLengthMm) || 145) * KEYCHAIN_UNITS_PER_MM;
  const zOffset = (Number(opts.cordOffsetZMm) || 0) * KEYCHAIN_UNITS_PER_MM;
  const yOffset = (Number(opts.openingOffsetYMm) || 0) * KEYCHAIN_UNITS_PER_MM;

  // Dedicated cord / wide leather strap material (owned & disposed on rebuild)
  const cordMat = new THREE.MeshPhysicalMaterial({
    color: opts.cordColorHex || '#7D3F4B',
    roughness: isWideStrap ? 0.9 : 0.62,
    metalness: 0.0,
    sheen: isWideStrap ? 0.25 : 0.42,
    sheenRoughness: isWideStrap ? 0.8 : 0.6,
    ...(isWideStrap && reliefMaps
      ? {
          map: reliefMaps.grainMap,
          normalMap: reliefMaps.normalMap,
          normalScale: new THREE.Vector2(1.25, 1.25),
          roughnessMap: reliefMaps.roughnessMap,
          aoMap: reliefMaps.aoMap,
          aoMapIntensity: 0.78,
        }
      : {}),
  });
  cordMat.userData.__bookCordOwned = true;

  // Dark inner aperture liner so punched holes & slits read crisp and hollow from any angle
  const holeDarkMat = new THREE.MeshStandardMaterial({
    color: '#1A1415',
    roughness: 0.95,
    metalness: 0.05,
  });
  holeDarkMat.userData.__bookCordOwned = true;

  // Subtle metallic/brass ferrule caps at outer cord ends
  const endCapMat = metalMaterial;

  const centerX = (charmBounds.min.x + charmBounds.max.x) * 0.5;
  const centerY = (charmBounds.min.y + charmBounds.max.y) * 0.5;
  const centerZ = (charmBounds.min.z + charmBounds.max.z) * 0.5 + zOffset;
  const backZ = charmBounds.min.z + zOffset;
  const frontZ = charmBounds.max.z + zOffset;

  const bandThick = isWideStrap ? strapT : cordDiam;
  const bandVisualWidth = isWideStrap ? strapW : cordDiam;

  const radialSegs = lowPoly ? 16 : 36;
  const torusRadSegs = lowPoly ? 14 : 28;
  const torusTubSegs = lowPoly ? 32 : 72;

  // Helper to place a crisp single opening (either round eyelet grommet hole OR rectangular slit)
  const addOpening = (
    x: number,
    y: number,
    z: number,
    orientation: 'top' | 'left' | 'right'
  ) => {
    const oGrp = new THREE.Group();
    oGrp.position.set(x, y, z);

    if (opts.openingType === 'hole') {
      const innerR = Math.max(0.085, (isWideStrap ? strapW * 0.36 : cordRad * 1.45));
      const tubeR = Math.max(0.042, innerR * 0.36);

      const grommetGeo = new THREE.TorusGeometry(innerR, tubeR, torusRadSegs, torusTubSegs);
      const grommet = new THREE.Mesh(grommetGeo, metalMaterial);
      grommet.name = `BookCordEyelet_${orientation}`;
      grommet.castShadow = true;
      grommet.receiveShadow = true;
      oGrp.add(grommet);

      // Dark inner aperture disc giving unmistakable real punched-hole depth
      const holeDiscGeo = new THREE.CylinderGeometry(innerR * 0.92, innerR * 0.92, tubeR * 1.5, radialSegs);
      holeDiscGeo.rotateX(Math.PI * 0.5);
      const holeDisc = new THREE.Mesh(holeDiscGeo, holeDarkMat);
      holeDisc.name = `BookCordHoleAperture_${orientation}`;
      oGrp.add(holeDisc);

      return { group: oGrp, outerR: innerR + tubeR, innerR };
    } else {
      // Rectangular pass-through slit bracket aligned cleanly to the cord/strap orientation
      const isSide = orientation === 'left' || orientation === 'right';
      const slitHoleW = isSide
        ? Math.max(0.075, bandThick * 1.35)
        : Math.max(0.16, bandVisualWidth * 1.18);
      const slitHoleH = isSide
        ? Math.max(0.18, bandVisualWidth * 1.18)
        : Math.max(0.08, bandThick * 1.35);
      const framePad = Math.max(0.06, bandThick * 0.65);
      const slitDepth = Math.max(0.12, (frontZ - backZ) * 0.62);

      const frameGeo = createSlitFrameGeometry(
        slitHoleW + framePad * 2,
        slitHoleH + framePad * 2,
        slitHoleW,
        slitHoleH,
        slitDepth,
        Math.min(0.025, framePad * 0.32)
      );
      const frameMesh = new THREE.Mesh(frameGeo, metalMaterial);
      frameMesh.name = `BookCordSlit_${orientation}`;
      frameMesh.castShadow = true;
      frameMesh.receiveShadow = true;
      oGrp.add(frameMesh);

      const apertureGeo = new THREE.BoxGeometry(slitHoleW * 0.96, slitHoleH * 0.96, slitDepth * 0.9);
      const apertureMesh = new THREE.Mesh(apertureGeo, holeDarkMat);
      apertureMesh.name = `BookCordSlitAperture_${orientation}`;
      oGrp.add(apertureMesh);

      return {
        group: oGrp,
        outerR: (isSide ? slitHoleW : slitHoleH) * 0.5 + framePad,
        innerR: (isSide ? slitHoleW : slitHoleH) * 0.5,
      };
    }
  };

  if (opts.attachMode === 'single-top') {
    // ── SINGLE TOP EYELET/SLIT WITH TAUT VERTICAL CORD (like image_98c49950.png) ──
    const openingPad = Math.max(0.1, bandThick * 0.6);
    const eyeY = charmBounds.max.y + openingPad + (opts.openingType === 'hole' ? Math.max(0.08, cordRad * 0.5) : 0);
    const opening = addOpening(centerX, eyeY, centerZ, 'top');
    group.add(opening.group);

    // Taut vertical stretched cord/strap rising cleanly up from the top eyelet/slit
    const cordBottomY = eyeY + opening.innerR * 0.35;
    const cordTopY = Math.max(cordBottomY + 1.8, eyeY + totalSpan * 0.55);
    const cordLen = cordTopY - cordBottomY;

    if (isWideStrap) {
      const segGeo = createWideStrapSegmentGeometry(cordLen, strapW, strapT, false);
      const segMesh = new THREE.Mesh(segGeo, cordMat);
      segMesh.name = 'BookCordTopVerticalStrap';
      segMesh.position.set(centerX, cordBottomY + cordLen * 0.5, centerZ);
      segMesh.castShadow = true;
      segMesh.receiveShadow = true;
      group.add(segMesh);

      // Folded loop wrap passing through the top eyelet/slit
      const wrapGeo = new THREE.CylinderGeometry(strapT * 0.85, strapT * 0.85, strapW * 0.94, radialSegs);
      wrapGeo.rotateZ(Math.PI * 0.5);
      const wrapMesh = new THREE.Mesh(wrapGeo, cordMat);
      wrapMesh.position.set(centerX, eyeY + opening.innerR * 0.25, centerZ);
      group.add(wrapMesh);

      // Top end ferrule cap
      const capGeo = new THREE.BoxGeometry(strapW * 1.06, Math.max(0.12, strapT * 1.2), strapT * 1.45);
      const cap = new THREE.Mesh(capGeo, endCapMat);
      cap.position.set(centerX, cordTopY, centerZ);
      group.add(cap);
    } else {
      const segGeo = new THREE.CylinderGeometry(cordRad, cordRad, cordLen, radialSegs);
      const segMesh = new THREE.Mesh(segGeo, cordMat);
      segMesh.name = 'BookCordTopVerticalCord';
      segMesh.position.set(centerX, cordBottomY + cordLen * 0.5, centerZ);
      segMesh.castShadow = true;
      segMesh.receiveShadow = true;
      group.add(segMesh);

      // Neat lark's-head knot loop wrapping cleanly through the top eyelet
      const knotGeo = new THREE.TorusGeometry(
        Math.max(cordRad * 1.6, opening.innerR * 0.72),
        cordRad * 0.88,
        torusRadSegs,
        torusTubSegs
      );
      const knotMesh = new THREE.Mesh(knotGeo, cordMat);
      knotMesh.position.set(centerX, eyeY + opening.innerR * 0.55, centerZ);
      knotMesh.rotation.y = Math.PI * 0.5;
      knotMesh.castShadow = true;
      group.add(knotMesh);

      // Top crimp ferrule cap
      const capGeo = new THREE.CylinderGeometry(cordRad * 1.35, cordRad * 1.35, Math.max(0.12, cordRad * 1.9), radialSegs);
      const cap = new THREE.Mesh(capGeo, endCapMat);
      cap.position.set(centerX, cordTopY, centerZ);
      group.add(cap);
    }
  } else {
    // ── DUAL LEFT & RIGHT HOLES/SLITS WITH TAUT HORIZONTAL CORD (like image_3824ac02.png & image_86c08c85.png) ──
    const eyeY = centerY + yOffset;
    const holeInset = opts.openingType === 'hole' ? Math.max(0.02, cordRad * 0.25) : 0;
    const leftEyeX = charmBounds.min.x - holeInset - (opts.openingType === 'hole' ? Math.max(0.08, cordRad * 0.5) : 0.04);
    const rightEyeX = charmBounds.max.x + holeInset + (opts.openingType === 'hole' ? Math.max(0.08, cordRad * 0.5) : 0.04);

    const leftOpening = addOpening(leftEyeX, eyeY, centerZ, 'left');
    const rightOpening = addOpening(rightEyeX, eyeY, centerZ, 'right');
    group.add(leftOpening.group, rightOpening.group);

    const halfSpan = Math.max(
      totalSpan * 0.5,
      Math.max(Math.abs(leftEyeX - centerX), Math.abs(rightEyeX - centerX)) + 0.85
    );
    const minX = centerX - halfSpan;
    const maxX = centerX + halfSpan;

    const leftSegLen = Math.max(0.2, leftEyeX - minX);
    const rightSegLen = Math.max(0.2, maxX - rightEyeX);
    const backSpanLen = Math.max(0.2, rightEyeX - leftEyeX + 0.1);
    const backCordZ = backZ - bandThick * 0.56;

    if (isWideStrap) {
      // Left taut flat leather band segment
      const lGeo = createWideStrapSegmentGeometry(leftSegLen, strapW, strapT, true);
      const lMesh = new THREE.Mesh(lGeo, cordMat);
      lMesh.name = 'BookCordLeftStrap';
      lMesh.position.set(minX + leftSegLen * 0.5, eyeY, centerZ);
      lMesh.castShadow = true;
      lMesh.receiveShadow = true;
      group.add(lMesh);

      // Right taut flat leather band segment
      const rGeo = createWideStrapSegmentGeometry(rightSegLen, strapW, strapT, true);
      const rMesh = new THREE.Mesh(rGeo, cordMat);
      rMesh.name = 'BookCordRightStrap';
      rMesh.position.set(rightEyeX + rightSegLen * 0.5, eyeY, centerZ);
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      group.add(rMesh);

      // Continuous rear pass-through leather band behind the charm (visible when orbiting to back)
      const bGeo = createWideStrapSegmentGeometry(backSpanLen, strapW, strapT, true);
      const bMesh = new THREE.Mesh(bGeo, cordMat);
      bMesh.name = 'BookCordBackPassStrap';
      bMesh.position.set((leftEyeX + rightEyeX) * 0.5, eyeY, backCordZ);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      group.add(bMesh);

      // Subtle curved side wraps linking front openings smoothly into rear pass-through band
      [leftEyeX, rightEyeX].forEach((ex, i) => {
        const lipGeo = new THREE.CylinderGeometry(strapT * 0.72, strapT * 0.72, strapW * 0.96, radialSegs);
        const lip = new THREE.Mesh(lipGeo, cordMat);
        lip.name = i === 0 ? 'BookCordLeftLip' : 'BookCordRightLip';
        lip.position.set(ex + (i === 0 ? 0.04 : -0.04), eyeY, (centerZ + backCordZ) * 0.5);
        lip.rotation.x = Math.PI * 0.5;
        lip.scale.set(1, 1, Math.max(1, Math.abs(centerZ - backCordZ) / (strapT * 1.4)));
        group.add(lip);
      });

      // Outer ferrule caps on both ends of the stretched strap
      const capGeo = new THREE.BoxGeometry(Math.max(0.14, strapT * 1.2), strapW * 1.06, strapT * 1.45);
      const capL = new THREE.Mesh(capGeo, endCapMat);
      capL.position.set(minX, eyeY, centerZ);
      const capR = new THREE.Mesh(capGeo, endCapMat);
      capR.position.set(maxX, eyeY, centerZ);
      group.add(capL, capR);
    } else {
      // Left taut round cord segment
      const lGeo = new THREE.CylinderGeometry(cordRad, cordRad, leftSegLen, radialSegs);
      lGeo.rotateZ(Math.PI * 0.5);
      const lMesh = new THREE.Mesh(lGeo, cordMat);
      lMesh.name = 'BookCordLeftSegment';
      lMesh.position.set(minX + leftSegLen * 0.5, eyeY, centerZ);
      lMesh.castShadow = true;
      lMesh.receiveShadow = true;
      group.add(lMesh);

      // Right taut round cord segment
      const rGeo = new THREE.CylinderGeometry(cordRad, cordRad, rightSegLen, radialSegs);
      rGeo.rotateZ(Math.PI * 0.5);
      const rMesh = new THREE.Mesh(rGeo, cordMat);
      rMesh.name = 'BookCordRightSegment';
      rMesh.position.set(rightEyeX + rightSegLen * 0.5, eyeY, centerZ);
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      group.add(rMesh);

      // Continuous rear pass-through round cord behind the charm (clean 360° orbit inspection)
      const bGeo = new THREE.CylinderGeometry(cordRad, cordRad, backSpanLen, radialSegs);
      bGeo.rotateZ(Math.PI * 0.5);
      const bMesh = new THREE.Mesh(bGeo, cordMat);
      bMesh.name = 'BookCordBackPassSegment';
      bMesh.position.set((leftEyeX + rightEyeX) * 0.5, eyeY, backCordZ);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      group.add(bMesh);

      // Short front-lip wrap beads at left & right eyelets indicating the cord threaded through
      [leftEyeX, rightEyeX].forEach((ex, i) => {
        const dir = i === 0 ? 1 : -1;
        const wrapCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(ex - dir * 0.04, eyeY, centerZ),
          new THREE.Vector3(ex + dir * 0.06, eyeY, Math.min(frontZ + cordRad * 0.55, centerZ + 0.14)),
          new THREE.Vector3(ex + dir * 0.16, eyeY, backCordZ),
        ]);
        const wrapGeo = new THREE.TubeGeometry(wrapCurve, lowPoly ? 14 : 32, cordRad * 0.96, radialSegs, false);
        const wrap = new THREE.Mesh(wrapGeo, cordMat);
        wrap.name = i === 0 ? 'BookCordThreadWrapLeft' : 'BookCordThreadWrapRight';
        wrap.castShadow = true;
        group.add(wrap);
      });

      // Outer ferrule caps sealing the stretched cord ends cleanly
      const capGeo = new THREE.CylinderGeometry(
        cordRad * 1.35,
        cordRad * 1.35,
        Math.max(0.12, cordRad * 1.9),
        radialSegs
      );
      capGeo.rotateZ(Math.PI * 0.5);
      const capL = new THREE.Mesh(capGeo, endCapMat);
      capL.position.set(minX, eyeY, centerZ);
      const capR = new THREE.Mesh(capGeo, endCapMat);
      capR.position.set(maxX, eyeY, centerZ);
      group.add(capL, capR);
    }
  }
}
