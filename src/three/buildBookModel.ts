import * as THREE from 'three';
import { layerFxTexture, layerFxImage, applyLayerRotation } from './layerFx';
import { patchLightResponse } from './lightResponse';
import {
  BUMP_MAP_LIBRARY,
  HARDWARE_FINISH_PRESETS,
  type BookConfig,
  type BookHardwareFinish,
  type BookPartId,
  type BookStarterCharmKind,
  type MountedCharmItem,
} from '../data/bookPresets';
import type { LeatherReliefMaps } from './leatherTextures';
import {
  composePartLeatherCanvas,
  getPartUnfoldedSlice,
  DEFAULT_OVERLAY_LAYER_URL,
  hasCustomPartTransforms,
  loadHtmlImageCached,
} from './partTextureComposer';

/** World units per millimeter for the book studio (A6 118x164x26 mm ≈ 4.72 x 6.56 x 1.04 units) */
export const BOOK_UNITS_PER_MM = 0.04;

// Shared lightweight texture loader cache so reshaping/recoloring never re-fetches assets
const textureCache = new Map<string, THREE.Texture>();
const textureListeners = new Map<string, Array<(tex: THREE.Texture) => void>>();
const textureLoader = new THREE.TextureLoader();

function loadCachedTexture(
  url: string,
  isSrgb: boolean,
  maxAniso: number,
  onReady?: (tex: THREE.Texture) => void
): THREE.Texture {
  const key = `${url}|${isSrgb ? 'srgb' : 'lin'}`;
  const existing = textureCache.get(key);
  if (existing) {
    existing.anisotropy = Math.min(8, maxAniso);
    if (existing.image) {
      onReady?.(existing);
    } else if (onReady) {
      const list = textureListeners.get(key) ?? [];
      list.push(onReady);
      textureListeners.set(key, list);
    }
    return existing;
  }
  if (onReady) {
    textureListeners.set(key, [onReady]);
  }
  const tex = textureLoader.load(url, (loaded) => {
    loaded.needsUpdate = true;
    const listeners = textureListeners.get(key);
    textureListeners.delete(key);
    listeners?.forEach((cb) => cb(loaded));
  });
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

// Create striated page-edge texture for crisp realistic book blocks
function createPageEdgeTexture(baseHex: string, deckle: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  const baseColor = new THREE.Color(baseHex);
  const dark = baseColor.clone().multiplyScalar(deckle ? 0.72 : 0.84);
  const mid = baseColor.clone().multiplyScalar(0.93);
  const light = baseColor.clone().lerp(new THREE.Color('#FFFFFF'), 0.25);

  const lines = deckle ? 72 : 120;
  for (let i = 0; i < lines; i++) {
    const x = (i / lines) * 256;
    const n = Math.sin(i * 12.9898) * 43758.5453;
    const frac = n - Math.floor(n);
    const col = frac < 0.25 ? dark : frac < 0.72 ? mid : light;
    ctx.fillStyle = `#${col.getHexString()}`;
    ctx.globalAlpha = deckle ? 0.35 + frac * 0.4 : 0.2 + frac * 0.28;
    ctx.fillRect(x, 0, deckle ? 2.4 : 1.4, 512);
  }
  ctx.globalAlpha = 1;

  // Soft edge shadow near top & bottom edges
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(30,20,14,0.16)');
  grad.addColorStop(0.06, 'rgba(30,20,14,0)');
  grad.addColorStop(0.94, 'rgba(30,20,14,0)');
  grad.addColorStop(1, 'rgba(30,20,14,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// Create subtle engraved brass plate texture
function createBrassPlateTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 192);
  grad.addColorStop(0, '#EED082');
  grad.addColorStop(0.45, '#D2A64F');
  grad.addColorStop(1, '#AE8232');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 192);

  // Subtle brushed metal lines
  ctx.strokeStyle = 'rgba(255,255,255,0.11)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 192; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Engraved thin border
  ctx.strokeStyle = 'rgba(72,48,18,0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 476, 156);

  // Subtle corner pin rivets
  const pins = [
    [38, 96],
    [474, 96],
  ];
  for (const [px, py] of pins) {
    ctx.fillStyle = 'rgba(70,45,16,0.75)';
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,190,0.65)';
    ctx.beginPath();
    ctx.arc(px - 2, py - 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(62,40,14,0.88)';
  ctx.font = 'italic 500 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 99);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Create delicate dusty blush heart plaque texture matching PDF page 14
function createHeartPlaqueTexture(baseHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Soft glossy sheen gradient
  const grad = ctx.createRadialGradient(190, 175, 25, 256, 256, 310);
  grad.addColorStop(0, 'rgba(255,255,255,0.34)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(40,20,24,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = 'rgba(54,28,34,0.78)';
  ctx.font = 'italic 600 68px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('with love', 256, 270);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Create rounded rectangle shape centered around X in [0..w] or [-w/2..w/2] */
function createRoundedPanelShape(
  w: number,
  h: number,
  cornerLeft: number,
  cornerRight: number
): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const rL = Math.max(0.01, Math.min(cornerLeft, hw * 0.45, hh * 0.45));
  const rR = Math.max(0.01, Math.min(cornerRight, hw * 0.45, hh * 0.45));
  s.moveTo(-hw + rL, -hh);
  s.lineTo(hw - rR, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rR);
  s.lineTo(hw, hh - rR);
  s.quadraticCurveTo(hw, hh, hw - rR, hh);
  s.lineTo(-hw + rL, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rL);
  s.lineTo(-hw, -hh + rL);
  s.quadraticCurveTo(-hw, -hh, -hw + rL, -hh);
  s.closePath();
  return s;
}

/** Create rounded leather tab clasp shape for `tab_buckle` style */
function createTabClaspShape(length: number, width: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = width * 0.48;
  s.moveTo(0, -width * 0.5);
  s.lineTo(length - r, -width * 0.5);
  s.quadraticCurveTo(length, -width * 0.5, length, 0);
  s.quadraticCurveTo(length, width * 0.5, length - r, width * 0.5);
  s.lineTo(0, width * 0.5);
  s.closePath();
  return s;
}

function getHardwarePreset(finish: BookHardwareFinish) {
  return HARDWARE_FINISH_PRESETS.find((p) => p.id === finish) ?? HARDWARE_FINISH_PRESETS[0];
}

function makeHardwareMaterial(finish: BookHardwareFinish): THREE.MeshStandardMaterial {
  const preset = getHardwarePreset(finish);
  return new THREE.MeshStandardMaterial({
    color: preset.colorHex,
    metalness: preset.metalness,
    roughness: preset.roughness,
    envMapIntensity: 1.25,
  });
}

/**
 * Generates a realistic box-projected planar UV on extruded cover panels so
 * photographic leather, croc, python & cowhide textures map seamlessly without stretching!
 */
function applyPlanarPanelUVs(geo: THREE.BufferGeometry, w: number, h: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  if (!pos || !uv) return;
  const invW = 1 / Math.max(0.01, w);
  const invH = 1 / Math.max(0.01, h);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, x * invW + 0.5, y * invH + 0.5);
  }
  uv.needsUpdate = true;
}

/**
 * Builds a high-density subdivided rounded-rectangle solid leather panel facing +Z.
 * Group 0: Displaced front leather skin (with smooth radial corners & linear planar UVs).
 * Group 1: Watertight perimeter burnished-edge skirt + flat back cap anchored at -skirtDepth.
 * Stores vertex link metadata on geo.userData so cord-tension sculpting bends the front
 * skirt edge seamlessly in lockstep with the leather surface with ZERO edge gaps.
 */
function createDisplacedPanelSkinGeometry(
  w: number,
  h: number,
  cornerL: number,
  cornerR: number,
  segX = 112,
  segY = 148,
  skirtDepth = 0
): THREE.BufferGeometry {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const rL = Math.max(0.01, Math.min(cornerL, hw * 0.45, hh * 0.45));
  const rR = Math.max(0.01, Math.min(cornerR, hw * 0.45, hh * 0.45));

  const cols = segX + 1;
  const rows = segY + 1;
  const frontVertCount = cols * rows;

  const frontPositions = new Float32Array(frontVertCount * 3);
  const frontUvs = new Float32Array(frontVertCount * 2);
  const frontIndices: number[] = [];

  const invW = 1 / Math.max(0.01, w);
  const invH = 1 / Math.max(0.01, h);

  let vi = 0;
  let ui = 0;
  for (let iy = 0; iy < rows; iy++) {
    const ty = (iy / segY) * 2 - 1;
    const rawY = ty * hh;
    const ay = Math.abs(rawY);
    for (let ix = 0; ix < cols; ix++) {
      const tx = (ix / segX) * 2 - 1;
      const rawX = tx * hw;
      const ax = Math.abs(rawX);

      const r = rawX < 0 ? rL : rR;
      const innerX = hw - r;
      const innerY = hh - r;

      let fx = rawX;
      let fy = rawY;
      if (ax > innerX && ay > innerY) {
        const dx = ax - innerX;
        const dy = ay - innerY;
        const maxD = Math.max(dx, dy);
        const eucD = Math.hypot(dx, dy);
        if (eucD > 1e-6) {
          const s = maxD / eucD;
          fx = Math.sign(rawX) * (innerX + dx * s);
          fy = Math.sign(rawY) * (innerY + dy * s);
        }
      }

      frontPositions[vi++] = fx;
      frontPositions[vi++] = fy;
      frontPositions[vi++] = 0;

      frontUvs[ui++] = fx * invW + 0.5;
      frontUvs[ui++] = fy * invH + 0.5;
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      frontIndices.push(a, b, d, a, d, c);
    }
  }

  // If no skirt requested, return single-group displaced front skin
  if (skirtDepth <= 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(frontPositions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(frontUvs, 2));
    geo.setIndex(frontIndices);
    geo.userData.frontVertCount = frontVertCount;
    geo.userData.skirtLinks = [];
    geo.computeVertexNormals();
    return geo;
  }

  // Trace closed CCW perimeter loop (viewed from +Z) using exact front face indices
  const perimFrontIdx: number[] = [];
  for (let ix = 0; ix < segX; ix++) perimFrontIdx.push(ix); // Bottom edge (+X)
  for (let iy = 0; iy < segY; iy++) perimFrontIdx.push(iy * cols + segX); // Right edge (+Y)
  for (let ix = segX; ix > 0; ix--) perimFrontIdx.push(segY * cols + ix); // Top edge (-X)
  for (let iy = segY; iy > 0; iy--) perimFrontIdx.push(iy * cols); // Left edge (-Y)

  const ringCount = perimFrontIdx.length;
  // Duplicate ring vertices (front + back) with clean sharp normals for the edge skirt
  const skirtVertCount = ringCount * 2;
  // Back cap center vertex + ring vertices (separate for sharp -Z normal)
  const backCapCenterIdx = frontVertCount + skirtVertCount;
  const backCapRingStart = backCapCenterIdx + 1;
  const totalVerts = frontVertCount + skirtVertCount + 1 + ringCount;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  positions.set(frontPositions, 0);
  uvs.set(frontUvs, 0);

  const skirtLinks: Array<[number, number]> = [];
  const edgeIndices: number[] = [];

  let arcLen = 0;
  for (let k = 0; k < ringCount; k++) {
    const srcIdx = perimFrontIdx[k];
    const px = frontPositions[srcIdx * 3];
    const py = frontPositions[srcIdx * 3 + 1];

    if (k > 0) {
      const prevIdx = perimFrontIdx[k - 1];
      arcLen += Math.hypot(
        px - frontPositions[prevIdx * 3],
        py - frontPositions[prevIdx * 3 + 1]
      );
    }

    const sfIdx = frontVertCount + k * 2; // skirt front vertex
    const sbIdx = sfIdx + 1; // skirt back vertex
    positions[sfIdx * 3] = px;
    positions[sfIdx * 3 + 1] = py;
    positions[sfIdx * 3 + 2] = 0;
    uvs[sfIdx * 2] = arcLen * 0.25;
    uvs[sfIdx * 2 + 1] = 1;

    positions[sbIdx * 3] = px;
    positions[sbIdx * 3 + 1] = py;
    positions[sbIdx * 3 + 2] = -skirtDepth;
    uvs[sbIdx * 2] = arcLen * 0.25;
    uvs[sbIdx * 2 + 1] = 0;

    skirtLinks.push([sfIdx, srcIdx]);

    const bcIdx = backCapRingStart + k;
    positions[bcIdx * 3] = px;
    positions[bcIdx * 3 + 1] = py;
    positions[bcIdx * 3 + 2] = -skirtDepth;
    uvs[bcIdx * 2] = px * invW + 0.5;
    uvs[bcIdx * 2 + 1] = py * invH + 0.5;
  }

  // Back cap center
  positions[backCapCenterIdx * 3] = 0;
  positions[backCapCenterIdx * 3 + 1] = 0;
  positions[backCapCenterIdx * 3 + 2] = -skirtDepth;
  uvs[backCapCenterIdx * 2] = 0.5;
  uvs[backCapCenterIdx * 2 + 1] = 0.5;

  // Skirt quads + back cap fan triangles
  for (let k = 0; k < ringCount; k++) {
    const next = (k + 1) % ringCount;
    const p0 = frontVertCount + k * 2;
    const b0 = p0 + 1;
    const p1 = frontVertCount + next * 2;
    const b1 = p1 + 1;
    // Outward winding from CCW perimeter
    edgeIndices.push(p0, b0, b1, p0, b1, p1);

    // Back cap facing -Z (CW when viewed from +Z)
    const c0 = backCapRingStart + k;
    const c1 = backCapRingStart + next;
    edgeIndices.push(backCapCenterIdx, c1, c0);
  }

  const allIndices = new Uint32Array(frontIndices.length + edgeIndices.length);
  allIndices.set(frontIndices, 0);
  allIndices.set(edgeIndices, frontIndices.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  geo.addGroup(0, frontIndices.length, 0);
  geo.addGroup(frontIndices.length, edgeIndices.length, 1);
  geo.userData.frontVertCount = frontVertCount;
  geo.userData.skirtLinks = skirtLinks;
  geo.computeVertexNormals();
  return geo;
}

interface CordTensionParams {
  active: boolean;
  bandYs: number[];
  bandHalfH: number;
  isWide: boolean;
  tensionNorm: number;
  flexNorm: number;
  maxIndentUnits: number;
  /** «ليونة القماش الثقيل»: the cover hangs like heavy cloth — soft rolling folds toward the open edge and curling corners */
  heavyFabric?: boolean;
}

/**
 * Sculpts authentic elastic-cord tying tension directly into a high-density leather panel mesh:
 *  - Smooth indentation groove directly beneath each cord/strap
 *  - Subtle puffy displaced leather lips above and below the groove
 *  - Hourglass waist cinching strongest near fore-edge & spine bend
 *  - Subtle radiating micro tension ripples at high flexibility
 *  - Warm darkened ambient-occlusion crease vertex colors inside the groove
 */
function applyCordTensionToPanelSkin(
  geo: THREE.BufferGeometry,
  panelW: number,
  panelH: number,
  tension: CordTensionParams,
  spineSideSign: -1 | 1 = -1
): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const count = posAttr.count;
  const frontVertCount =
    typeof geo.userData.frontVertCount === 'number' ? geo.userData.frontVertCount : count;
  const skirtLinks = (geo.userData.skirtLinks as Array<[number, number]>) || [];

  const colors = new Float32Array(count * 3);
  colors.fill(1);
  const hw = Math.max(0.1, panelW * 0.5);
  const hh = Math.max(0.1, panelH * 0.5);
  const sigmaBase = Math.max(0.065, tension.bandHalfH * (tension.isWide ? 1.05 : 1.4));
  const lipSigma = sigmaBase * 1.18;
  const waistSigma = Math.max(0.28, hh * 0.34);

  // Supple cloth-like wrap drape: locked flush at spine seam (uFromSpine = 0),
  // gently cradling the paper block near center height and softly relaxing outward at top/bottom openings.
  const drapeStrength = 0.032 + 0.075 * tension.flexNorm;
  // the part of the displacement that comes from the cord's pull alone (for the springy settle animation)
  const tensionDz = new Float32Array(count);

  for (let i = 0; i < frontVertCount; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const ny = Math.max(-1, Math.min(1, y / hh));
    const uFromSpine =
      spineSideSign < 0
        ? Math.max(0, Math.min(1, (x + hw) / Math.max(0.1, panelW)))
        : Math.max(0, Math.min(1, (hw - x) / Math.max(0.1, panelW)));

    const spineLock = Math.sin(Math.min(1, uFromSpine / 0.22) * Math.PI * 0.5);
    const softBelly = Math.sin(uFromSpine * Math.PI) * drapeStrength * 0.42;
    const edgeOpenFlare = (ny * ny) * Math.pow(uFromSpine, 1.35) * drapeStrength * 0.72;
    const waistHug = tension.active
      ? -(1 - ny * ny) * Math.pow(uFromSpine, 1.2) * drapeStrength * 0.38 * tension.tensionNorm
      : 0;
    let totalDz = (softBelly + edgeOpenFlare + waistHug) * spineLock;
    if (tension.heavyFabric) {
      // heavy cloth: weight pulls the free edge into two slow rolling folds and lifts the loose corners,
      // all growing from nothing at the spine to their fullest at the opening edge
      const reach = Math.pow(uFromSpine, 1.6) * spineLock;
      const amp = 0.035 + 0.06 * tension.flexNorm;
      const folds = Math.sin(ny * Math.PI * 1.25 + 0.6) * 0.55 + Math.sin(ny * Math.PI * 2.6 - 0.9) * 0.25;
      const cornerCurl = Math.pow(Math.abs(ny), 5) * Math.pow(uFromSpine, 3) * 1.4;
      totalDz += amp * reach * (folds + cornerCurl);
    }

    let maxGroove = 0;
    let maxLip = 0;

    if (tension.active && tension.maxIndentUnits > 0.0005) {
      const edgeFrac = Math.pow(uFromSpine, 1.35);
      for (let b = 0; b < tension.bandYs.length; b++) {
        const d = Math.abs(y - tension.bandYs[b]);
        const groove = Math.exp(-(d * d) / (2 * sigmaBase * sigmaBase));
        const lipDist = d - sigmaBase * 2.1;
        const lip = 0.28 * Math.exp(-(lipDist * lipDist) / (2 * lipSigma * lipSigma));
        const waist = Math.exp(-(d * d) / (2 * waistSigma * waistSigma)) * edgeFrac * 0.42;
        const ripple =
          tension.flexNorm > 0.2
            ? Math.sin(d * 17.0) * Math.exp(-d / (sigmaBase * 6.5)) * edgeFrac * 0.09 * tension.flexNorm
            : 0;

        const tdz = tension.maxIndentUnits * (-groove * (0.68 + 0.52 * edgeFrac) + lip - waist + ripple);
        totalDz += tdz;
        tensionDz[i] += tdz;
        if (groove * (0.65 + 0.35 * edgeFrac) > maxGroove) {
          maxGroove = groove * (0.65 + 0.35 * edgeFrac);
        }
        if (lip > maxLip) maxLip = lip;
      }

      // Subtle darkened shadow inside the squeezed groove + faint highlight on pinched leather lip
      const shadeStrength = Math.min(1, tension.tensionNorm * (0.5 + 0.65 * tension.flexNorm));
      const ao = Math.max(0.55, Math.min(1.04, 1.0 - maxGroove * shadeStrength * 0.44 + maxLip * shadeStrength * 0.06));
      colors[i * 3] = ao;
      colors[i * 3 + 1] = ao * (1 - maxGroove * shadeStrength * 0.045);
      colors[i * 3 + 2] = ao * (1 - maxGroove * shadeStrength * 0.055);
    }

    posAttr.setZ(i, posAttr.getZ(i) + totalDz);
  }

  // Keep watertight perimeter skirt front edge locked identically to the draped & indented skin edge
  for (let k = 0; k < skirtLinks.length; k++) {
    const [skirtFrontIdx, srcIdx] = skirtLinks[k];
    posAttr.setZ(skirtFrontIdx, posAttr.getZ(srcIdx));
    tensionDz[skirtFrontIdx] = tensionDz[srcIdx];
  }

  posAttr.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.userData.tensionAxis = 2;
  geo.userData.tensionDelta = tensionDz;
}

/**
 * Sculpts radial inward cord tension groove + puffy lips + AO crease shading around the curved spine shell.
 */
function applyCordTensionToSpine(
  geo: THREE.BufferGeometry,
  outerR: number,
  spineH: number,
  tension: CordTensionParams
): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);
  const sigmaBase = Math.max(0.065, tension.bandHalfH * (tension.isWide ? 1.05 : 1.4));
  const lipSigma = sigmaBase * 1.18;
  const waistSigma = Math.max(0.28, spineH * 0.16);

  for (let i = 0; i < count; i++) {
    if (!tension.active || tension.maxIndentUnits <= 0.0005) {
      colors[i * 3] = 1;
      colors[i * 3 + 1] = 1;
      colors[i * 3 + 2] = 1;
      continue;
    }

    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const r = Math.hypot(x, z);
    const nx = r > 1e-5 ? x / r : -1;
    const nz = r > 1e-5 ? z / r : 0;
    // Slightly stronger indentation near the front/back hinge edges & full wrap around spine apex
    const apexBias = 0.85 + 0.15 * Math.abs(nx);

    let totalDr = 0;
    let maxGroove = 0;
    for (let b = 0; b < tension.bandYs.length; b++) {
      const d = Math.abs(y - tension.bandYs[b]);
      const groove = Math.exp(-(d * d) / (2 * sigmaBase * sigmaBase));
      const lipDist = d - sigmaBase * 2.1;
      const lip = 0.25 * Math.exp(-(lipDist * lipDist) / (2 * lipSigma * lipSigma));
      const waist = Math.exp(-(d * d) / (2 * waistSigma * waistSigma)) * 0.28;
      totalDr += tension.maxIndentUnits * apexBias * (-groove * 1.05 + lip - waist);
      if (groove * apexBias > maxGroove) maxGroove = groove * apexBias;
    }

    const clampedR = Math.max(outerR * 0.6, r + totalDr);
    const scaleR = r > 1e-5 ? clampedR / r : 1;
    posAttr.setXYZ(i, x * scaleR, y, z * scaleR);

    const shadeStrength = Math.min(1, tension.tensionNorm * (0.5 + 0.65 * tension.flexNorm));
    const ao = Math.max(0.55, 1.0 - maxGroove * shadeStrength * 0.44);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * (1 - maxGroove * shadeStrength * 0.045);
    colors[i * 3 + 2] = ao * (1 - maxGroove * shadeStrength * 0.055);
  }

  posAttr.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
}

/**
 * Exact parametric outer curved spine shell facing outward around -X using a soft
 * supple superellipse U-curve (matching hand-bound leather journals — not a rigid semicircle):
 *  - θ = -π/2 -> x = 0, z = -outerR  (meets back cover outer face seamlessly)
 *  - θ =  0   -> x = -outerR * 1.12, z = 0  (generous plump spine apex toward -X)
 *  - θ = +π/2 -> x = 0, z = +outerR  (meets front cover outer face seamlessly)
 * Also adds a gentle top/bottom organic pillow flare so the spine feels alive in leather.
 */
/**
 * Real relief fades out toward the leather's edges: a per-vertex `reliefKeep` (1 inside → 0 at the edge, smooth ramp over
 * `fade` units) that scales the displacement, so edges stay clean while the grain stands up everywhere else.
 * `axes` = 'xy' for flat panels/flaps (all four sides), 'y' for spine/hinge shells (top and bottom only).
 */
function addReliefEdgeMask(geo: THREE.BufferGeometry, fade: number, axes: 'xy' | 'y') {
  geo.computeBoundingBox();
  const b = geo.boundingBox!, pos = geo.attributes.position as THREE.BufferAttribute;
  const keep = new Float32Array(pos.count);
  const f = Math.max(1e-4, fade);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    let d = Math.min(y - b.min.y, b.max.y - y);
    if (axes === 'xy') d = Math.min(d, x - b.min.x, b.max.x - x);
    const t = Math.min(1, Math.max(0, d / f));
    keep[i] = t * t * (3 - 2 * t);
  }
  geo.setAttribute('reliefKeep', new THREE.BufferAttribute(keep, 1));
}

/** makes a leather material scale its displacement by the mesh's `reliefKeep` (meshes without it stay flat) */
function useReliefEdgeMask(mat: THREE.Material) {
  if ((mat as THREE.MeshStandardMaterial).displacementMap == null) return;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float reliefKeep;')
      .replace(
        '#include <displacementmap_vertex>',
        `#ifdef USE_DISPLACEMENTMAP
  transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias ) * reliefKeep;
#endif`
      );
  };
  mat.customProgramCacheKey = () => 'relief-edge-mask';
  mat.needsUpdate = true;
}

function createCurvedSpineOuterGeometry(
  outerR: number,
  height: number,
  arcSegs = 64,
  heightSegs = 128
): THREE.BufferGeometry {
  const halfPI = Math.PI * 0.5;
  const hh = height * 0.5;
  const spineApexR = outerR * 1.1;
  const cols = arcSegs + 1;
  const rows = heightSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  let vi = 0;
  let ui = 0;
  for (let iy = 0; iy < rows; iy++) {
    const v = iy / heightSegs;
    const y = -hh + v * height;
    const ny = y / Math.max(0.1, hh);
    // Subtle organic softening at very top & bottom edges of leather spine
    const endFlare = 1 + 0.032 * (ny * ny);
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / arcSegs;
      const ang = -halfPI + u * Math.PI;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      // Softly squircle the U-turn so shoulder hinges curve smoothly into flat covers
      const xShape = Math.pow(Math.max(0, ca), 0.88) * spineApexR * endFlare;
      const zShape = Math.sign(sa) * Math.pow(Math.abs(sa), 0.94) * outerR;
      positions[vi++] = -xShape;
      positions[vi++] = y;
      positions[vi++] = zShape;
      uvs[ui++] = u * 0.44;
      uvs[ui++] = v;
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < arcSegs; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight inner core & top/bottom burnished crescent caps for the curved spine
 * aligned identically with the plump U-curve profile.
 * Group 0: Burnished edge caps & seams.
 * Group 1: Inner curved suede lining (clearly visible peeking from the top/bottom opening!).
 */
function createCurvedSpineCoreGeometry(
  outerR: number,
  innerR: number,
  height: number,
  arcSegs = 64
): THREE.BufferGeometry {
  const halfPI = Math.PI * 0.5;
  const hh = height * 0.5;
  const outerApexR = outerR * 1.1;
  const innerApexR = Math.max(0.08, innerR * 1.08);
  const positions: number[] = [];
  const uvs: number[] = [];
  const edgeIndices: number[] = [];
  const suedeIndices: number[] = [];

  const pushTri = (
    target: number[],
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number
  ) => {
    const base = positions.length / 3;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(0, 0, 1, 0, 0, 1);
    target.push(base, base + 1, base + 2);
  };

  const pt = (ang: number, apexR: number, radZ: number, flare = 1) => {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    return [
      -Math.pow(Math.max(0, ca), 0.88) * apexR * flare,
      Math.sign(sa) * Math.pow(Math.abs(sa), 0.94) * radZ,
    ] as const;
  };

  for (let i = 0; i < arcSegs; i++) {
    const a0 = -halfPI + (i / arcSegs) * Math.PI;
    const a1 = -halfPI + ((i + 1) / arcSegs) * Math.PI;
    const [ox0, oz0] = pt(a0, outerApexR, outerR, 1.032);
    const [ox1, oz1] = pt(a1, outerApexR, outerR, 1.032);
    const [ix0, iz0] = pt(a0, innerApexR, innerR, 1.02);
    const [ix1, iz1] = pt(a1, innerApexR, innerR, 1.02);

    // Top crescent cap (y = +hh, normal +Y)
    pushTri(edgeIndices, ox0, hh, oz0, ox1, hh, oz1, ix1, hh, iz1);
    pushTri(edgeIndices, ox0, hh, oz0, ix1, hh, iz1, ix0, hh, iz0);

    // Bottom crescent cap (y = -hh, normal -Y)
    pushTri(edgeIndices, ox0, -hh, oz0, ix1, -hh, iz1, ox1, -hh, oz1);
    pushTri(edgeIndices, ox0, -hh, oz0, ix0, -hh, iz0, ix1, -hh, iz1);

    // Inner curved suede wall (visible inside top/bottom opening just like real journals!)
    pushTri(suedeIndices, ix0, -hh, iz0, ix0, hh, iz0, ix1, hh, iz1);
    pushTri(suedeIndices, ix0, -hh, iz0, ix1, hh, iz1, ix1, -hh, iz1);

    // Subtle backing wall just inside outerR so negative displacement grooves never show empty sky
    const [bx0, bz0] = pt(a0, outerApexR - 0.022, outerR - 0.022, 1.02);
    const [bx1, bz1] = pt(a1, outerApexR - 0.022, outerR - 0.022, 1.02);
    pushTri(edgeIndices, bx0, -hh, bz0, bx1, hh, bz1, bx0, hh, bz0);
    pushTri(edgeIndices, bx0, -hh, bz0, bx1, -hh, bz1, bx1, hh, bz1);
  }

  // Front & back flat vertical edge seals at x = 0 connecting innerR <-> outerR
  pushTri(edgeIndices, 0, -hh, -outerR, 0, hh, -outerR, 0, hh, -innerR);
  pushTri(edgeIndices, 0, -hh, -outerR, 0, hh, -innerR, 0, -hh, -innerR);

  pushTri(edgeIndices, 0, -hh, outerR, 0, hh, innerR, 0, hh, outerR);
  pushTri(edgeIndices, 0, -hh, outerR, 0, -hh, innerR, 0, hh, innerR);

  const allIndices = [...edgeIndices, ...suedeIndices];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(allIndices);
  geo.addGroup(0, edgeIndices.length, 0);
  geo.addGroup(edgeIndices.length, suedeIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight curved U-hinge wrapping around the +X fore-edge (or +Y top edge when rotated)
 * to seamlessly connect the back cover (z = backOuterZ .. backInnerZ) directly into the
 * overlapping wrap/trifold flap (z = flapInnerZ .. flapOuterZ) with zero air gap.
 */
function applyCordTensionToWrapHinge(
  geo: THREE.BufferGeometry,
  centerZ: number,
  halfOuterZ: number,
  hingeH: number,
  tension: CordTensionParams
) {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);
  const sigmaBase = Math.max(0.065, tension.bandHalfH * (tension.isWide ? 1.05 : 1.4));
  const lipSigma = sigmaBase * 1.18;
  const waistSigma = Math.max(0.28, hingeH * 0.16);

  for (let i = 0; i < count; i++) {
    if (!tension.active || tension.maxIndentUnits <= 0.0005) {
      colors[i * 3] = 1;
      colors[i * 3 + 1] = 1;
      colors[i * 3 + 2] = 1;
      continue;
    }

    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const dz = posAttr.getZ(i) - centerZ;
    const r = Math.hypot(x, dz);
    const nx = r > 1e-5 ? x / r : 1;
    const apexBias = 0.85 + 0.15 * Math.abs(nx);

    let totalDr = 0;
    let maxGroove = 0;
    for (let b = 0; b < tension.bandYs.length; b++) {
      const d = Math.abs(y - tension.bandYs[b]);
      const groove = Math.exp(-(d * d) / (2 * sigmaBase * sigmaBase));
      const lipDist = d - sigmaBase * 2.1;
      const lip = 0.25 * Math.exp(-(lipDist * lipDist) / (2 * lipSigma * lipSigma));
      const waist = Math.exp(-(d * d) / (2 * waistSigma * waistSigma)) * 0.28;
      totalDr += tension.maxIndentUnits * apexBias * (-groove * 1.02 + lip - waist);
      if (groove * apexBias > maxGroove) maxGroove = groove * apexBias;
    }

    const clampedR = Math.max(halfOuterZ * 0.65, r + totalDr);
    const scaleR = r > 1e-5 ? clampedR / r : 1;
    posAttr.setXYZ(i, x * scaleR, y, centerZ + dz * scaleR);

    const shadeStrength = Math.min(1, tension.tensionNorm * (0.5 + 0.65 * tension.flexNorm));
    const ao = Math.max(0.55, 1.0 - maxGroove * shadeStrength * 0.42);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * (1 - maxGroove * shadeStrength * 0.045);
    colors[i * 3 + 2] = ao * (1 - maxGroove * shadeStrength * 0.055);
  }

  posAttr.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
}

function createCurvedWrapHingeOuterGeometry(
  centerZ: number,
  halfOuterZ: number,
  apexR: number,
  spanLen: number,
  arcSegs = 48,
  spanSegs = 96
): THREE.BufferGeometry {
  const halfPI = Math.PI * 0.5;
  const hh = spanLen * 0.5;
  const cols = arcSegs + 1;
  const rows = spanSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  let vi = 0;
  let ui = 0;
  for (let iy = 0; iy < rows; iy++) {
    const v = iy / spanSegs;
    const y = -hh + v * spanLen;
    const ny = y / Math.max(0.1, hh);
    const endFlare = 1 + 0.022 * (ny * ny);
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / arcSegs;
      const ang = -halfPI + u * Math.PI;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const xShape = Math.pow(Math.max(0, ca), 0.88) * apexR * endFlare;
      const zShape = centerZ + Math.sign(sa) * Math.pow(Math.abs(sa), 0.94) * halfOuterZ;
      positions[vi++] = xShape;
      positions[vi++] = y;
      positions[vi++] = zShape;
      uvs[ui++] = u * 0.42;
      uvs[ui++] = v;
    }
  }

  for (let iy = 0; iy < spanSegs; iy++) {
    for (let ix = 0; ix < arcSegs; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCurvedWrapHingeCoreGeometry(
  backOuterZ: number,
  backInnerZ: number,
  flapInnerZ: number,
  flapOuterZ: number,
  outerApexR: number,
  innerApexR: number,
  spanLen: number,
  arcSegs = 48
): THREE.BufferGeometry {
  const halfPI = Math.PI * 0.5;
  const hh = spanLen * 0.5;
  const outerCenterZ = (backOuterZ + flapOuterZ) * 0.5;
  const outerHalfZ = (flapOuterZ - backOuterZ) * 0.5;
  const innerCenterZ = (backInnerZ + flapInnerZ) * 0.5;
  const innerHalfZ = Math.max(0.08, (flapInnerZ - backInnerZ) * 0.5);

  const positions: number[] = [];
  const uvs: number[] = [];
  const edgeIndices: number[] = [];
  const suedeIndices: number[] = [];

  const pushTri = (
    target: number[],
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number
  ) => {
    const base = positions.length / 3;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(0, 0, 1, 0, 0, 1);
    target.push(base, base + 1, base + 2);
  };

  const pt = (ang: number, apex: number, cZ: number, hZ: number, flare = 1) => {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    return [
      Math.pow(Math.max(0, ca), 0.88) * apex * flare,
      cZ + Math.sign(sa) * Math.pow(Math.abs(sa), 0.94) * hZ,
    ] as const;
  };

  for (let i = 0; i < arcSegs; i++) {
    const a0 = -halfPI + (i / arcSegs) * Math.PI;
    const a1 = -halfPI + ((i + 1) / arcSegs) * Math.PI;
    const [ox0, oz0] = pt(a0, outerApexR, outerCenterZ, outerHalfZ, 1.022);
    const [ox1, oz1] = pt(a1, outerApexR, outerCenterZ, outerHalfZ, 1.022);
    const [ix0, iz0] = pt(a0, innerApexR, innerCenterZ, innerHalfZ, 1.015);
    const [ix1, iz1] = pt(a1, innerApexR, innerCenterZ, innerHalfZ, 1.015);

    // Top crescent cap (y = +hh, normal +Y)
    pushTri(edgeIndices, ox0, hh, oz0, ix0, hh, iz0, ix1, hh, iz1);
    pushTri(edgeIndices, ox0, hh, oz0, ix1, hh, iz1, ox1, hh, oz1);

    // Bottom crescent cap (y = -hh, normal -Y)
    pushTri(edgeIndices, ox0, -hh, oz0, ix1, -hh, iz1, ix0, -hh, iz0);
    pushTri(edgeIndices, ox0, -hh, oz0, ox1, -hh, oz1, ix1, -hh, iz1);

    // Inner curved suede wall (normal facing -X inward toward paper block)
    pushTri(suedeIndices, ix0, -hh, iz0, ix1, hh, iz1, ix0, hh, iz0);
    pushTri(suedeIndices, ix0, -hh, iz0, ix1, -hh, iz1, ix1, hh, iz1);

    // Subtle backing wall just inside outer shell so negative relief grooves never expose sky
    const [bx0, bz0] = pt(a0, Math.max(innerApexR + 0.01, outerApexR - 0.02), outerCenterZ, Math.max(innerHalfZ + 0.01, outerHalfZ - 0.02), 1.016);
    const [bx1, bz1] = pt(a1, Math.max(innerApexR + 0.01, outerApexR - 0.02), outerCenterZ, Math.max(innerHalfZ + 0.01, outerHalfZ - 0.02), 1.016);
    pushTri(edgeIndices, bx0, -hh, bz0, bx0, hh, bz0, bx1, hh, bz1);
    pushTri(edgeIndices, bx0, -hh, bz0, bx1, hh, bz1, bx1, -hh, bz1);
  }

  // Flat vertical seam caps at x = 0 connecting inner <-> outer edges
  pushTri(edgeIndices, 0, -hh, backOuterZ, 0, hh, backInnerZ, 0, hh, backOuterZ);
  pushTri(edgeIndices, 0, -hh, backOuterZ, 0, -hh, backInnerZ, 0, hh, backInnerZ);

  pushTri(edgeIndices, 0, -hh, flapOuterZ, 0, hh, flapOuterZ, 0, hh, flapInnerZ);
  pushTri(edgeIndices, 0, -hh, flapOuterZ, 0, hh, flapInnerZ, 0, -hh, flapInnerZ);

  const allIndices = [...edgeIndices, ...suedeIndices];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(allIndices);
  geo.addGroup(0, edgeIndices.length, 0);
  geo.addGroup(edgeIndices.length, suedeIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an authentic curved trifold overlapping leather flap (as in the reference studio journal):
 *  - Softly curves around the right fore-edge instead of sitting as a sharp glued slab
 *  - Sweeps across ~65% of the front cover width with gently rounded left corners
 *  - Subtly flares/lifts away at the top & bottom edges while cinching tight at the cord waist!
 *  - Group 0: Outer glossy embossed leather skin
 *  - Group 1: Warm inner suede lining visible from 3/4 side views
 *  - Group 2: Burnished perimeter leather edge wall
 */
function evalCurvedWrapFlapSurface(
  u: number,
  v: number,
  flapW: number,
  flapH: number,
  flapT: number,
  cornerLeftR: number,
  tension: CordTensionParams,
  flareScale = 1.0
) {
  const hh = flapH * 0.5;
  const sigmaBase = Math.max(0.06, tension.bandHalfH * (tension.isWide ? 1.05 : 1.38));
  const lipSigma = sigmaBase * 1.15;

  // u = 0 is left free edge of flap (overlapping front cover); u = 1 is right fold edge
  const ny = v * 2 - 1; // -1 bottom .. +1 top
  let y = ny * hh;
  // Slight inward hourglass cinch on the flap's left free edge right at the elastic cord waist
  let waistPullX = 0;
  let waistIndentZ = 0;
  let lipZ = 0;
  let maxGroove = 0;

  if (tension.active && tension.maxIndentUnits > 0.0005) {
    for (let b = 0; b < tension.bandYs.length; b++) {
      const d = Math.abs(y - tension.bandYs[b]);
      const groove = Math.exp(-(d * d) / (2 * sigmaBase * sigmaBase));
      const lipDist = d - sigmaBase * 2.05;
      const lip = 0.25 * Math.exp(-(lipDist * lipDist) / (2 * lipSigma * lipSigma));
      const broadWaist = Math.exp(-(d * d) / (2 * Math.pow(hh * 0.42, 2)));
      waistPullX += broadWaist * 0.055 * (tension.tensionNorm * (0.4 + 0.6 * tension.flexNorm));
      waistIndentZ += tension.maxIndentUnits * groove * (0.85 + 0.35 * (1 - u));
      lipZ += tension.maxIndentUnits * lip;
      if (groove > maxGroove) maxGroove = groove;
    }
  }

  // Smooth curved left corners (top-left & bottom-left)
  let xLocal = -flapW * (1 - u) + waistPullX * (1 - u);
  const leftEdgeX = -flapW + waistPullX * (1 - u);
  const distFromLeft = xLocal - leftEdgeX;
  const distFromTopBot = hh - Math.abs(y);
  const cr = Math.min(cornerLeftR, flapW * 0.35, hh * 0.35);
  if (distFromLeft < cr && distFromTopBot < cr) {
    const dx = cr - distFromLeft;
    const dy = cr - distFromTopBot;
    const maxD = Math.max(dx, dy);
    const eucD = Math.hypot(dx, dy);
    if (eucD > 1e-6) {
      const s = maxD / eucD;
      xLocal = leftEdgeX + cr - dx * s;
      y = Math.sign(y) * (hh - cr + dy * s);
    }
  }

  // Subtle organic leather curve:
  //  - Right fold edge (u = 1) meets the curved fore-edge wrap hinge flush at zOuter = 0, zInner = -flapT!
  //  - Near the left free edge (u -> 0), lift subtly away at top & bottom (|ny| -> 1) when cinched at the waist!
  const softArch = Math.sin(u * Math.PI) * (0.042 + 0.025 * tension.flexNorm) * (0.35 + 0.65 * flareScale);
  const freeEdgeMask = Math.pow(1 - u, 1.35);
  const topBotFlare = (ny * ny) * freeEdgeMask * (0.08 + 0.095 * tension.flexNorm) * flareScale;
  const flapBowZ = softArch + topBotFlare;

  // Taper thickness subtly at left cut edge for realistic skived leather craftsmanship
  const zOuter = flapBowZ - waistIndentZ + lipZ;
  const zInner = zOuter - flapT * (0.86 + 0.14 * Math.min(1, u * 4));

  return { xLocal, y, zOuter, zInner, maxGroove };
}

/**
 * Contact between the folded flap and the cover under it (XPBD-style position projection on a height field):
 *  1. the cover's top surface (its deformed skin + relief peak + clearance) is rasterised in the cover's own frame;
 *  2. the flap's under-surface is rasterised the same way;
 *  3. where the flap would sink in, it is pushed out by exactly the penetration (non-penetration constraint);
 *     under each cord band the pull presses the flap toward the cover in proportion to the tension, but never through it;
 *  4. the correction field is relaxed over a radius set by the leather's thickness (thicker leather bends wider and
 *     softer), and applied to every flap vertex at that spot — top and bottom move together, so thickness is preserved.
 * Returns the average correction under the bands (≤ 0 when pressed down).
 */
function resolveFlapOnCover(
  flap: THREE.Mesh,
  cover: THREE.Mesh,
  ancestor: THREE.Object3D,
  topAllowance: number,
  tension: CordTensionParams,
  tensionNorm: number,
  leatherT: number
): number {
  ancestor.updateMatrixWorld(true);
  const toCover = new THREE.Matrix4().copy(cover.matrixWorld).invert().multiply(flap.matrixWorld);
  const toFlap = toCover.clone().invert();
  const cg = cover.geometry, fg = flap.geometry;
  cg.computeBoundingBox();
  const cb = cg.boundingBox!;
  const NX = 120, NY = 160;
  const minX = cb.min.x, minY = cb.min.y, sx = (NX - 1) / Math.max(1e-6, cb.max.x - minX), sy = (NY - 1) / Math.max(1e-6, cb.max.y - minY);
  const top = new Float32Array(NX * NY).fill(-Infinity);
  const cp = cg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const x = Math.round((cp.getX(i) - minX) * sx), y = Math.round((cp.getY(i) - minY) * sy), k = y * NX + x;
    const z = cp.getZ(i);
    if (z > top[k]) top[k] = z;
  }
  const fill = (a: Float32Array, empty: number) => {
    for (let pass = 0; pass < 8; pass++) {
      let left = 0;
      for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
        const k = y * NX + x;
        if (a[k] !== empty) continue;
        let s = 0, c = 0;
        if (x > 0 && a[k - 1] !== empty) { s += a[k - 1]; c++; }
        if (x < NX - 1 && a[k + 1] !== empty) { s += a[k + 1]; c++; }
        if (y > 0 && a[k - NX] !== empty) { s += a[k - NX]; c++; }
        if (y < NY - 1 && a[k + NX] !== empty) { s += a[k + NX]; c++; }
        if (c) a[k] = s / c; else left++;
      }
      if (!left) break;
    }
  };
  fill(top, -Infinity);
  const fp = fg.attributes.position as THREE.BufferAttribute;
  const under = new Float32Array(NX * NY).fill(Infinity);
  const v = new THREE.Vector3();
  const cells = new Int32Array(fp.count);
  for (let i = 0; i < fp.count; i++) {
    v.fromBufferAttribute(fp, i).applyMatrix4(toCover);
    const x = Math.round((v.x - minX) * sx), y = Math.round((v.y - minY) * sy);
    if (x < 0 || y < 0 || x >= NX || y >= NY) { cells[i] = -1; continue; }
    const k = y * NX + x;
    cells[i] = k;
    if (v.z < under[k]) under[k] = v.z;
  }
  const delta = new Float32Array(NX * NY);
  const covered = new Uint8Array(NX * NY);
  for (let k = 0; k < delta.length; k++) {
    if (under[k] === Infinity || top[k] === -Infinity) continue;
    covered[k] = 1;
    const floor = top[k] + topAllowance;
    const gap = under[k] - floor;           // > 0 air, < 0 penetration
    let d = gap < 0 ? -gap : 0;             // non-penetration
    if (gap > 0 && tension.active && tension.bandYs.length) {
      const y = minY + Math.floor(k / NX) / sy;
      let g = 0;
      const sig = Math.max(0.06, tension.bandHalfH * 2.4);
      for (const by of tension.bandYs) g = Math.max(g, Math.exp(-((y - by) * (y - by)) / (2 * sig * sig)));
      d = -gap * Math.min(0.92, g * (0.25 + 0.75 * tensionNorm)); // pressed toward the cover, never through it
    }
    delta[k] = d;
  }
  // relax: bending stiffness grows with thickness, so the correction spreads wider for thicker leather
  const r = Math.max(2, Math.round((leatherT / Math.max(1e-6, 1 / sx)) * 2.5));
  let cur = delta;
  for (let pass = 0; pass < 3; pass++) {
    const nxt = new Float32Array(cur.length);
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      let s = 0, c = 0;
      for (let dy = -r; dy <= r; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= NY) continue;
        for (let dx = -r; dx <= r; dx += 2) {
          const xx = x + dx;
          if (xx < 0 || xx >= NX) continue;
          const q = yy * NX + xx;
          if (!covered[q]) continue;
          s += cur[q]; c++;
        }
      }
      nxt[y * NX + x] = c ? s / c : 0;
    }
    // the hard constraint wins over smoothing: never less than the penetration that had to be removed
    for (let k = 0; k < nxt.length; k++) if (delta[k] > 0 && nxt[k] < delta[k]) nxt[k] = delta[k];
    cur = nxt;
  }
  let bandSum = 0, bandN = 0;
  for (let i = 0; i < fp.count; i++) {
    const k = cells[i];
    if (k < 0) continue;
    const d = cur[k];
    if (!d) continue;
    v.fromBufferAttribute(fp, i).applyMatrix4(toCover);
    v.z += d;
    v.applyMatrix4(toFlap);
    fp.setXYZ(i, v.x, v.y, v.z);
    if (d < 0) { bandSum += d; bandN++; }
  }
  fp.needsUpdate = true;
  fg.computeVertexNormals();
  fg.computeBoundingBox();
  fg.computeBoundingSphere();
  return bandN ? bandSum / bandN : 0;
}

/** alpha of the fold's contact shadow: across (u) it peaks at the flap edge (at `edgeU`) and fades out over the cover with a soft ease,
 *  and fades in at both ends (v) over the rounded corners (`endFade` of the length) */
function createFoldShadowAlphaTexture(edgeU: number, endFade: number): THREE.DataTexture {
  const W = 128, H = 64, data = new Uint8Array(W * H * 4);
  const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < H; j++) {
    const v = (j + 0.5) / H, ends = smooth(0, Math.max(0.001, endFade), v) * smooth(0, Math.max(0.001, endFade), 1 - v);
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W;   // 0 = outer reach on the cover, edgeU = the flap's edge, 1 = hidden under the flap
      const out = u <= edgeU ? Math.pow(smooth(0, edgeU, u), 1.6) : 1 - 0.6 * smooth(edgeU, 1, u);
      const a = Math.round(255 * out * ends), q = (j * W + i) * 4;
      data[q] = data[q + 1] = data[q + 2] = a;
      data[q + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function createCurvedWrapFlapGeometry(
  flapW: number,
  flapH: number,
  flapT: number,
  cornerLeftR: number,
  tension: CordTensionParams,
  segX = 76,
  segY = 120,
  flareScale = 1.0
): THREE.BufferGeometry {
  const cols = segX + 1;
  const rows = segY + 1;
  const skinVerts = cols * rows;

  // Front outer (0..skinVerts-1), inner suede (skinVerts..2*skinVerts-1)
  const outerPos = new Float32Array(skinVerts * 3);
  const innerPos = new Float32Array(skinVerts * 3);
  const outerUvs = new Float32Array(skinVerts * 2);
  const innerUvs = new Float32Array(skinVerts * 2);
  const colors = new Float32Array(skinVerts * 2 * 3);
  colors.fill(1);

  let vi = 0;
  let ui = 0;
  for (let iy = 0; iy < rows; iy++) {
    const v = iy / segY;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segX;
      const pt = evalCurvedWrapFlapSurface(
        u,
        v,
        flapW,
        flapH,
        flapT,
        cornerLeftR,
        tension,
        flareScale
      );

      outerPos[vi] = pt.xLocal;
      outerPos[vi + 1] = pt.y;
      outerPos[vi + 2] = pt.zOuter;

      innerPos[vi] = pt.xLocal;
      innerPos[vi + 1] = pt.y;
      innerPos[vi + 2] = pt.zInner;
      vi += 3;

      outerUvs[ui] = u * 0.68;
      outerUvs[ui + 1] = v;
      innerUvs[ui] = u;
      innerUvs[ui + 1] = v;
      ui += 2;

      const idx = iy * cols + ix;
      if (tension.active && pt.maxGroove > 0.001) {
        const shadeStrength = Math.min(1, tension.tensionNorm * (0.5 + 0.65 * tension.flexNorm));
        const ao = Math.max(0.55, 1.0 - pt.maxGroove * shadeStrength * 0.44);
        colors[idx * 3] = ao;
        colors[idx * 3 + 1] = ao * (1 - pt.maxGroove * shadeStrength * 0.045);
        colors[idx * 3 + 2] = ao * (1 - pt.maxGroove * shadeStrength * 0.055);
      }
    }
  }

  const outerIndices: number[] = [];
  const innerIndices: number[] = [];
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      outerIndices.push(a, b, d, a, d, c);
      innerIndices.push(
        skinVerts + a,
        skinVerts + d,
        skinVerts + b,
        skinVerts + a,
        skinVerts + c,
        skinVerts + d
      );
    }
  }

  // Build watertight perimeter burnished leather edge strip between outer & inner faces
  const perimIdx: number[] = [];
  for (let ix = 0; ix < segX; ix++) perimIdx.push(ix); // Bottom
  for (let iy = 0; iy < segY; iy++) perimIdx.push(iy * cols + segX); // Right
  for (let ix = segX; ix > 0; ix--) perimIdx.push(segY * cols + ix); // Top
  for (let iy = segY; iy > 0; iy--) perimIdx.push(iy * cols); // Left

  const edgeStart = skinVerts * 2;
  const ringCount = perimIdx.length;
  const edgePos = new Float32Array(ringCount * 2 * 3);
  const edgeUvs = new Float32Array(ringCount * 2 * 2);
  const edgeIndices: number[] = [];
  const edgeColors = new Float32Array(ringCount * 2 * 3);
  edgeColors.fill(1);

  for (let k = 0; k < ringCount; k++) {
    const src = perimIdx[k];
    const eo = k * 2;
    const ei = eo + 1;
    edgePos[eo * 3] = outerPos[src * 3];
    edgePos[eo * 3 + 1] = outerPos[src * 3 + 1];
    edgePos[eo * 3 + 2] = outerPos[src * 3 + 2];

    edgePos[ei * 3] = innerPos[src * 3];
    edgePos[ei * 3 + 1] = innerPos[src * 3 + 1];
    edgePos[ei * 3 + 2] = innerPos[src * 3 + 2];

    edgeUvs[eo * 2] = k * 0.05;
    edgeUvs[eo * 2 + 1] = 1;
    edgeUvs[ei * 2] = k * 0.05;
    edgeUvs[ei * 2 + 1] = 0;

    const next = (k + 1) % ringCount;
    const p0 = edgeStart + k * 2;
    const b0 = p0 + 1;
    const p1 = edgeStart + next * 2;
    const b1 = p1 + 1;
    edgeIndices.push(p0, b0, b1, p0, b1, p1);
  }

  const totalVerts = skinVerts * 2 + ringCount * 2;
  const positions = new Float32Array(totalVerts * 3);
  positions.set(outerPos, 0);
  positions.set(innerPos, skinVerts * 3);
  positions.set(edgePos, skinVerts * 2 * 3);

  const uvs = new Float32Array(totalVerts * 2);
  uvs.set(outerUvs, 0);
  uvs.set(innerUvs, skinVerts * 2);
  uvs.set(edgeUvs, skinVerts * 2 * 2);

  const allColors = new Float32Array(totalVerts * 3);
  allColors.set(colors, 0);
  allColors.set(edgeColors, skinVerts * 2 * 3);

  const allIndices = new Uint32Array(outerIndices.length + innerIndices.length + edgeIndices.length);
  allIndices.set(outerIndices, 0);
  allIndices.set(innerIndices, outerIndices.length);
  allIndices.set(edgeIndices, outerIndices.length + innerIndices.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(allColors, 3));
  geo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  geo.addGroup(0, outerIndices.length, 0);
  geo.addGroup(outerIndices.length, innerIndices.length, 1);
  geo.addGroup(outerIndices.length + innerIndices.length, edgeIndices.length, 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Makes saddle-stitching read as real thread sitting in the leather: each stitch gets a soft contact shadow cast down-and-away
 * from the key light, a darker needle hole at each end, and the thread itself a satin sheen and real shadow casting.
 * `xf` = each stitch's centre and orientation (local +X along the stitch), all lying on a surface facing +Z.
 */
function addStitchDepth(grp: THREE.Group, xf: { p: THREE.Vector3; q: THREE.Quaternion }[], dashLen: number, r: number) {
  if (!xf.length) return;
  const mk = (alpha: Uint8Array, w: number, h: number) => {
    const t = new THREE.DataTexture(alpha, w, h, THREE.RedFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  };
  // soft rounded-rectangle shadow
  const SW = 64, SH = 32, sa = new Uint8Array(SW * SH);
  for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) {
    const dx = Math.max(0, Math.abs((i + 0.5) / SW - 0.5) * 2 - 0.55) / 0.45, dy = Math.abs((j + 0.5) / SH - 0.5) * 2;
    const d = Math.min(1, Math.hypot(dx, dy));
    sa[j * SW + i] = Math.round(255 * Math.pow(1 - d, 1.6));
  }
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000, transparent: true, opacity: 0.55, alphaMap: mk(sa, SW, SH), depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const shadowGeo = new THREE.PlaneGeometry(dashLen + r * 5, r * 4.2);
  const sh = new THREE.InstancedMesh(shadowGeo, shadowMat, xf.length);
  // needle holes: small dark dots at both ends
  const HW = 32, ha = new Uint8Array(HW * HW);
  for (let j = 0; j < HW; j++) for (let i = 0; i < HW; i++) {
    const d = Math.min(1, Math.hypot((i + 0.5) / HW - 0.5, (j + 0.5) / HW - 0.5) * 2);
    ha[j * HW + i] = Math.round(255 * (d < 0.45 ? 1 : Math.max(0, 1 - (d - 0.45) / 0.55)));
  }
  const holeMat = new THREE.MeshBasicMaterial({
    color: 0x120a08, transparent: true, opacity: 0.8, alphaMap: mk(ha, HW, HW), depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const holeGeo = new THREE.PlaneGeometry(r * 3.2, r * 3.2);
  const holes = new THREE.InstancedMesh(holeGeo, holeMat, xf.length * 2);
  const m = new THREE.Matrix4(), off = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  xf.forEach(({ p, q }, i) => {
    // shadow falls toward -x/-y (key light sits up and to the right) and lies on the leather just under the thread
    m.compose(off.set(p.x - r * 0.45, p.y - r * 0.9, p.z - r * 0.95), q, one);
    sh.setMatrixAt(i, m);
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(q).multiplyScalar(dashLen * 0.5 + r * 0.9);
    m.compose(off.set(p.x + ax.x, p.y + ax.y, p.z - r * 0.9), q, one); holes.setMatrixAt(i * 2, m);
    m.compose(off.set(p.x - ax.x, p.y - ax.y, p.z - r * 0.9), q, one); holes.setMatrixAt(i * 2 + 1, m);
  });
  sh.instanceMatrix.needsUpdate = true;
  holes.instanceMatrix.needsUpdate = true;
  sh.renderOrder = 2; holes.renderOrder = 3;
  sh.name = 'StitchShadow'; holes.name = 'StitchHoles';
  grp.add(sh, holes);
}

function stitchThreadMaterial(colorHex: string) {
  return new THREE.MeshPhysicalMaterial({
    color: colorHex, roughness: 0.5, metalness: 0, sheen: 0.8, sheenRoughness: 0.35,
    sheenColor: new THREE.Color(colorHex).lerp(new THREE.Color('#FFFFFF'), 0.5),
  });
}

/**
 * Adds a sleek perimeter saddle-stitch loop slightly raised above the front cover panel.
 */
function buildPerimeterStitchGroup(
  w: number,
  h: number,
  cornerL: number,
  cornerR: number,
  inset: number,
  z: number,
  colorHex: string
): THREE.Group {
  const grp = new THREE.Group();
  const shape = createRoundedPanelShape(w - inset * 2, h - inset * 2, cornerL, cornerR);
  const pts = shape.getSpacedPoints(180);
  const dashMat = stitchThreadMaterial(colorHex);
  const dashGeo = new THREE.CapsuleGeometry(0.015, 0.055, 8, 16);
  dashGeo.rotateZ(Math.PI * 0.5);
  dashGeo.scale(1, 1, 0.75); // thread pulled flat into the leather

  const count = pts.length - 1;
  const inst = new THREE.InstancedMesh(dashGeo, dashMat, count);
  inst.name = 'BookStitchThread';
  inst.castShadow = true;
  const dummy = new THREE.Object3D();
  const xf: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  for (let i = 0; i < count; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const mx = (p0.x + p1.x) * 0.5;
    const my = (p0.y + p1.y) * 0.5;
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    dummy.position.set(mx, my, z);
    dummy.rotation.set(0, 0, ang);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    xf.push({ p: dummy.position.clone(), q: dummy.quaternion.clone() });
  }
  inst.instanceMatrix.needsUpdate = true;
  grp.add(inst);
  addStitchDepth(grp, xf, 0.055, 0.015);
  return grp;
}

/**
 * Adds surface-conforming perimeter saddle-stitching directly onto the curved trifold wrap flap
 * so every stitch dash follows the bow, waist cinch, top/bottom flare, and right fold curve.
 */
function buildCurvedFlapStitchGroup(
  flapW: number,
  flapH: number,
  flapT: number,
  cornerLeftR: number,
  inset: number,
  tension: CordTensionParams,
  zOffset: number,
  zLift: number,
  colorHex: string,
  flareScale = 1.0
): THREE.Group {
  const grp = new THREE.Group();
  const shape = createRoundedPanelShape(
    flapW - inset * 2,
    flapH - inset * 2,
    Math.max(0.05, cornerLeftR * 0.85),
    0.04
  );
  const pts2d = shape.getSpacedPoints(190);
  const pts3d = pts2d.map((p) => {
    // Map inset local panel point back into flap UV space (0..1)
    const u = THREE.MathUtils.clamp((p.x + flapW * 0.5) / Math.max(1e-4, flapW), 0.01, 0.99);
    const v = THREE.MathUtils.clamp((p.y + flapH * 0.5) / Math.max(1e-4, flapH), 0.01, 0.99);
    const s = evalCurvedWrapFlapSurface(
      u,
      v,
      flapW,
      flapH,
      flapT,
      cornerLeftR,
      tension,
      flareScale
    );
    return new THREE.Vector3(s.xLocal, s.y, zOffset + s.zOuter + zLift);
  });

  const dashMat = stitchThreadMaterial(colorHex);
  const dashGeo = new THREE.CapsuleGeometry(0.014, 0.052, 8, 16);
  dashGeo.rotateZ(Math.PI * 0.5);
  dashGeo.scale(1, 1, 0.75);

  const count = pts3d.length - 1;
  const inst = new THREE.InstancedMesh(dashGeo, dashMat, count);
  inst.name = 'BookStitchThread';
  inst.castShadow = true;
  const xf: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  const dummy = new THREE.Object3D();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const dir = new THREE.Vector3();
  const q = new THREE.Quaternion();

  for (let i = 0; i < count; i++) {
    const p0 = pts3d[i];
    const p1 = pts3d[i + 1];
    dummy.position.set(
      (p0.x + p1.x) * 0.5,
      (p0.y + p1.y) * 0.5,
      (p0.z + p1.z) * 0.5
    );
    dir.subVectors(p1, p0);
    if (dir.lengthSq() > 1e-8) {
      dir.normalize();
      q.setFromUnitVectors(xAxis, dir);
      dummy.quaternion.copy(q);
    }
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    xf.push({ p: dummy.position.clone(), q: dummy.quaternion.clone() });
  }
  inst.instanceMatrix.needsUpdate = true;
  grp.add(inst);
  addStitchDepth(grp, xf, 0.052, 0.014);
  return grp;
}

/** Builds a clean hollow grommet eyelet ring with dark inner bore */
function buildEyeletNode(
  innerR: number,
  tubeR: number,
  metalMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(innerR, tubeR, 28, 64), metalMat);
  torus.castShadow = true;
  g.add(torus);

  const bore = new THREE.Mesh(
    new THREE.CylinderGeometry(innerR * 0.9, innerR * 0.9, tubeR * 1.4, 36),
    darkMat
  );
  bore.rotation.x = Math.PI * 0.5;
  g.add(bore);
  return g;
}

/**
 * Builds built-in luxury starter charms directly inspired by the user's PDF reference pages
 * so users can test cord-mounting, spine-hanging & cover-pinning immediately.
 */
export function buildStarterCharmMesh(
  kind: BookStarterCharmKind,
  metalFinish: BookHardwareFinish,
  openingType: 'hole' | 'slit',
  tintHex?: string
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTexs: THREE.Texture[] = [];

  const metalMat = makeHardwareMaterial(metalFinish);
  ownedMats.push(metalMat);
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1A1415', roughness: 0.95 });
  ownedMats.push(darkMat);

  if (kind === 'heart-dual') {
    const color = tintHex || '#DFB5BC';
    const tex = createHeartPlaqueTexture(color);
    ownedTexs.push(tex);
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, -0.46);
    heartShape.bezierCurveTo(0.08, -0.4, 0.52, -0.06, 0.52, 0.22);
    heartShape.bezierCurveTo(0.52, 0.48, 0.26, 0.62, 0.04, 0.42);
    heartShape.quadraticCurveTo(0, 0.36, -0.04, 0.42);
    heartShape.bezierCurveTo(-0.26, 0.62, -0.52, 0.48, -0.52, 0.22);
    heartShape.bezierCurveTo(-0.52, -0.06, -0.08, -0.4, 0, -0.46);
    heartShape.closePath();

    const geo = new THREE.ExtrudeGeometry(heartShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.04,
      bevelSegments: 8,
      curveSegments: 64,
    });
    geo.center();
    applyPlanarPanelUVs(geo, 1.15, 1.15);
    ownedGeos.push(geo);

    const mat = new THREE.MeshPhysicalMaterial({
      map: tex,
      color: '#FFFFFF',
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
    });
    ownedMats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Twin left/right cord eyelets or slits matching PDF page 2 & 14
    [-0.43, 0.43].forEach((ex) => {
      if (openingType === 'hole') {
        const e = buildEyeletNode(0.055, 0.022, metalMat, darkMat);
        e.position.set(ex, 0.1, 0.065);
        group.add(e);
      } else {
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.19), metalMat);
        slit.position.set(ex, 0.1, 0.01);
        group.add(slit);
        const bore = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.17, 0.21), darkMat);
        bore.position.set(ex, 0.1, 0.01);
        group.add(bore);
      }
    });
  } else if (kind === 'leaf-gold') {
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0.6);
    leaf.bezierCurveTo(0.28, 0.35, 0.34, -0.05, 0.22, -0.35);
    leaf.quadraticCurveTo(0.08, -0.58, 0, -0.64);
    leaf.quadraticCurveTo(-0.08, -0.58, -0.22, -0.35);
    leaf.bezierCurveTo(-0.34, -0.05, -0.28, 0.35, 0, 0.6);
    leaf.closePath();

    // Inner filigree cutouts
    [
      [0.09, 0.18, 0.055],
      [-0.09, 0.18, 0.055],
      [0.11, -0.06, 0.065],
      [-0.11, -0.06, 0.065],
      [0.08, -0.3, 0.05],
      [-0.08, -0.3, 0.05],
    ].forEach(([hx, hy, hr]) => {
      const hole = new THREE.Path();
      hole.absarc(hx, hy, hr, 0, Math.PI * 2, true);
      leaf.holes.push(hole);
    });

    const geo = new THREE.ExtrudeGeometry(leaf, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.018,
      bevelSegments: 6,
      curveSegments: 56,
    });
    geo.center();
    ownedGeos.push(geo);

    const mesh = new THREE.Mesh(geo, metalMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Top hanging bail ring oriented perpendicular to X so the horizontal cord threads right through it
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 24, 56), metalMat);
    bail.position.set(0, 0.65, 0);
    bail.rotation.y = Math.PI * 0.5;
    bail.castShadow = true;
    group.add(bail);
  } else if (kind === 'oval-gem') {
    const stoneColor = tintHex || '#C4536E';
    const bezelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.14, 72);
    bezelGeo.rotateX(Math.PI * 0.5);
    bezelGeo.scale(1.0, 1.38, 1.0);
    ownedGeos.push(bezelGeo);
    const bezel = new THREE.Mesh(bezelGeo, metalMat);
    bezel.castShadow = true;
    group.add(bezel);

    const gemGeo = new THREE.SphereGeometry(0.31, 64, 48);
    gemGeo.scale(1.0, 1.34, 0.42);
    ownedGeos.push(gemGeo);
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: stoneColor,
      roughness: 0.18,
      metalness: 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      sheen: 0.25,
    });
    ownedMats.push(gemMat);
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.position.z = 0.04;
    gem.castShadow = true;
    group.add(gem);

    // Twin left/right connecting loops
    [-0.44, 0.44].forEach((ex) => {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.025, 24, 48), metalMat);
      loop.position.set(ex, 0, 0);
      loop.castShadow = true;
      group.add(loop);
    });
  } else {
    // Scalloped metallic medallion (inspired by PDF silver/gold charms)
    const starShape = new THREE.Shape();
    const lobes = 12;
    for (let i = 0; i <= lobes * 20; i++) {
      const ang = (i / (lobes * 20)) * Math.PI * 2;
      const r = 0.45 + Math.cos(ang * lobes) * 0.05;
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (i === 0) starShape.moveTo(x, y);
      else starShape.lineTo(x, y);
    }
    starShape.closePath();

    const geo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.026,
      bevelSize: 0.02,
      bevelSegments: 6,
    });
    geo.center();
    ownedGeos.push(geo);
    const body = new THREE.Mesh(geo, metalMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.026, 24, 64), metalMat);
    innerRing.position.z = 0.075;
    group.add(innerRing);

    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 24, 56), metalMat);
    bail.position.set(0, 0.54, 0);
    bail.rotation.y = Math.PI * 0.5;
    group.add(bail);
  }

  return {
    group,
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTexs.forEach((t) => t.dispose());
      group.traverse((n) => {
        if (n instanceof THREE.Mesh) {
          if (!ownedGeos.includes(n.geometry)) n.geometry.dispose();
        }
      });
    },
  };
}

export interface SpineEyeletAnchor {
  position: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface BuiltBookAssembly {
  root: THREE.Group;
  frontCoverPivot: THREE.Group;
  mountedCharmsGroup: THREE.Group;
  paintableMeshes: THREE.Mesh[];
  outerLeatherMaterial: THREE.MeshPhysicalMaterial;
  frontCoverSurfaceZ: number;
  cordSurfaceZ: number;
  cordCenterY: number;
  bookWidth: number;
  bookHeight: number;
  bookThickness: number;
  /** width of the front cover panel measured from the hinge (x = 0 in frontCoverPivot) */
  frontCoverWidth?: number;
  /** springy settle of the cord pull: 1 = final; e.g. animate from previous/next ratio back to 1 */
  setTensionScale?: (k: number) => void;
  spineEyeletAnchors: SpineEyeletAnchor[];
  getMountedCharmWorldAnchor: (item: MountedCharmItem) => {
    parent: THREE.Object3D;
    position: THREE.Vector3;
    rotation: THREE.Euler;
  };
  dispose: () => void;
}

export interface BookPrecisionReliefInput {
  maps: LeatherReliefMaps;
  physicalDisplacement: boolean;
}

export interface BookComposerPbrMaps {
  clearcoatMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
}

/**
 * Builds a complete, parametric, watertight 3D leather notebook/journal with real
 * uploaded leather/bump/paper textures, curved spine, openable front cover, cord/wide-strap
 * closure, spine eyelets, rivet studs, brass nameplate, silk bookmark ribbon, and accurate
 * mounting anchors for attaching custom medallions & starter charms.
 */
export function buildBookModel(
  config: BookConfig,
  maxAniso: number,
  onTextureReady?: () => void,
  overrideReliefMap?: THREE.Texture | null,
  precisionRelief?: BookPrecisionReliefInput | null,
  composerPbrMaps?: BookComposerPbrMaps | null
): BuiltBookAssembly {
  // ألفا مفرودة على الغلاف كله: تُستخدم بدقتها الأصلية بدل المُركّب المربع أو خريطة الجلد المتكررة
  const wholeBump =
    config.alphaEnabled !== false && Boolean(config.bumpWholeUrl) && config.bumpWholeUrl === config.bumpUrl;
  if (wholeBump) {
    overrideReliefMap = null;
    precisionRelief = null;
    composerPbrMaps = null;
  }
  const root = new THREE.Group();
  root.name = 'LeatherBookRoot';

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

  // Dimensions in world units
  const w = Math.max(2.4, config.widthMm * BOOK_UNITS_PER_MM);
  const h = Math.max(3.2, config.heightMm * BOOK_UNITS_PER_MM);
  const thick = Math.max(0.55, config.thicknessMm * BOOK_UNITS_PER_MM);
  const coverThickMm = THREE.MathUtils.clamp(config.coverThicknessMm ?? 2.6, 1.0, 6.0);
  const leatherT = Math.max(0.04, coverThickMm * BOOK_UNITS_PER_MM);
  const halfT = thick * 0.5;
  const innerHalfT = Math.max(0.18, halfT - leatherT);

  // Physical flexibility & cord tension parameters
  const flexNorm = THREE.MathUtils.clamp((config.coverFlexibility ?? 35) / 100, 0, 1);
  const tensionNorm = THREE.MathUtils.clamp((config.cordTension ?? 45) / 100, 0, 1);
  const isWideStrap = config.cordStyle === 'wide-strap';
  const cordCenterY = THREE.MathUtils.clamp(config.cordOffsetYRatio, -0.42, 0.42) * h;
  const cordDia = Math.max(0.055, config.cordDiameterMm * BOOK_UNITS_PER_MM);
  const cordRad = cordDia * 0.5;
  const strapW = Math.max(0.28, config.strapWidthMm * BOOK_UNITS_PER_MM);
  const cordBandYs =
    config.cordStyle === 'double-cord'
      ? [cordCenterY + 0.14, cordCenterY - 0.14]
      : [cordCenterY];
  // Thinner & more flexible covers indent deeper under cord tension; stiff thick boards resist bending
  const stiffnessFactor = THREE.MathUtils.clamp(2.8 / Math.max(1.1, coverThickMm), 0.38, 1.45);
  const tensionActive = config.cordEnabled && config.openAmount < 0.18 && tensionNorm > 0.01;
  const maxIndentUnits = tensionActive
    ? Math.min(0.16, 0.095 * tensionNorm * (0.38 + 0.62 * flexNorm) * stiffnessFactor)
    : 0;
  const cordTensionParams: CordTensionParams = {
    active: tensionActive,
    bandYs: cordBandYs,
    bandHalfH: isWideStrap ? strapW * 0.5 : cordRad,
    isWide: isWideStrap,
    tensionNorm,
    flexNorm,
    maxIndentUnits,
    heavyFabric: config.coverDrape === 'heavy-fabric',
  };
  const coreRecessT = tensionActive ? Math.min(leatherT * 0.55, maxIndentUnits * 1.15) : 0;

  const roundNorm = THREE.MathUtils.clamp(config.cornerRoundness / 100, 0.05, 1);
  const outerCornerR = Math.min(w, h) * (0.015 + roundNorm * 0.095);
  // Keep spine corner virtually flush so curved spine flows continuously into both covers with zero notch
  const spineCornerR = 0.004;

  // Materials — respect reversible leather color image layer toggle (`textureEnabled`)
  const useColorImage = config.textureEnabled !== false && Boolean(config.textureUrl);
  const albedoMap = useColorImage && config.textureUrl
    ? loadCachedTexture(config.textureUrl, true, maxAniso, onTextureReady)
    : null;
  const effectiveCoverHex =
    !albedoMap && (!config.coverColorHex || config.coverColorHex.toUpperCase() === '#FFFFFF')
      ? '#622B24'
      : config.coverColorHex || '#FFFFFF';

  const alphaActive = config.alphaEnabled !== false;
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
    const baseRelief = loadCachedTexture(config.bumpUrl, false, maxAniso, (loaded) => {
      if (reliefTex && loaded.image) {
        reliefTex.image = loaded.image;
        reliefTex.needsUpdate = true;
      }
      onTextureReady?.();
    });
    // Clone handle so per-book tiling repeat never mutates the shared texture cache
    reliefTex = trackTex(baseRelief.clone());
    if (baseRelief.image) {
      reliefTex.image = baseRelief.image;
    }
    reliefTex.wrapS = THREE.RepeatWrapping;
    reliefTex.wrapT = THREE.RepeatWrapping;
    reliefTex.repeat.set(bumpRepeat, bumpRepeat);
    reliefTex.needsUpdate = true;
  }

  const useNormal = Boolean(reliefTex && isNormalMap && !overrideReliefMap);
  const effectiveInvertSign = overrideReliefMap ? 1 : bumpInvertSign;
  const normalStrength = Math.max(0, Math.min(2.5, config.bumpScale * 38)) * effectiveInvertSign;

  // Real physical 3D relief extrusion depth (default 0.5 mm = 0.020 world units)
  const reliefDepthMm = THREE.MathUtils.clamp(config.reliefDepthMm ?? 0.5, 0, 2.0);
  const dispPeakUnits = reliefTex && alphaActive && !useNormal ? reliefDepthMm * BOOK_UNITS_PER_MM : 0;
  const dispScale = dispPeakUnits * 2;
  // real relief: when the leather is physically displaced, mesh it densely enough that the grain's highs and lows
  // show in the silhouette when the book is turned edge-on (not just as shading)
  const realRelief = dispPeakUnits > 0 || Boolean(precisionRelief?.physicalDisplacement && alphaActive);
  const relSeg = (n: number) => Math.round(n * (realRelief ? 3 : 1));
  const dispBias = -dispPeakUnits;

  // Flat backing leather material (used inside cover cores so crevices never z-fight)
  const outerLeatherFlatMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      name: 'غلاف جلد (القلب)',
      color: new THREE.Color(effectiveCoverHex),
      map: albedoMap ?? undefined,
      roughness: THREE.MathUtils.clamp(Math.max(0.48, config.roughness), 0.42, 0.98),
      metalness: 0.0,
      specularIntensity: 0.34,
      clearcoat: THREE.MathUtils.clamp(config.clearcoat * 0.42, 0, 0.38),
      clearcoatRoughness: 0.52,
      sheen: 0.28,
      sheenRoughness: 0.85,
      envMapIntensity: 0.46,
    })
  );

  // Apply optional 1024px precision leather relief generator (heightmap + normalmap + physical mm displacement)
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
      precisionDispScale = (pCfg.maxMm - pCfg.minMm) * BOOK_UNITS_PER_MM;
      precisionDispBias = pCfg.minMm * BOOK_UNITS_PER_MM;
    }
  } else if (composerPbrMaps && alphaActive) {
    composerPbrMaps.clearcoatMap.repeat.set(bumpRepeat, bumpRepeat);
    composerPbrMaps.roughnessMap.repeat.set(bumpRepeat, bumpRepeat);
    composerPbrMaps.aoMap.repeat.set(bumpRepeat, bumpRepeat);
    composerPbrMaps.aoMap.channel = 0;
  }

  // Smart PBR gloss + narrow-transition shading maps (calibrated for authentic waxy satin leather)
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

  // Keep clearcoat subtle and waxy so dark leather never turns silvery/plastic along the curved spine
  const baseLeatherClearcoat = THREE.MathUtils.clamp(config.clearcoat, 0, 1);
  const effectiveClearcoat = activeClearcoatMap
    ? THREE.MathUtils.clamp(baseLeatherClearcoat * 0.6, 0.08, 0.44)
    : THREE.MathUtils.clamp(baseLeatherClearcoat * 0.45, 0, 0.36);

  // Outer displaced leather material (natural waxy sheen + crisp relief + narrow-slope AO)
  const outerLeatherMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      name: 'غلاف جلد (Outer)',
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
                bumpScale: Math.max(0.008, config.bumpScale * (overrideReliefMap ? 2.55 : 2.1)) * effectiveInvertSign,
                displacementMap: reliefTex,
                displacementScale: dispScale,
                displacementBias: dispBias,
              }
            : {}),
      ...(activeClearcoatMap ? { clearcoatMap: activeClearcoatMap } : {}),
      ...(activeRoughnessMap ? { roughnessMap: activeRoughnessMap } : {}),
      ...(activeAoMap ? { aoMap: activeAoMap, aoMapIntensity: transitionAoIntensity } : {}),
      roughness: activeRoughnessMap ? 1.0 : THREE.MathUtils.clamp(Math.max(0.5, config.roughness), 0.45, 0.98),
      metalness: 0.0,
      specularIntensity: 0.36,
      clearcoat: effectiveClearcoat,
      clearcoatRoughness: 0.5,
      sheen: config.clearcoat < 0.25 ? 0.35 : 0.16,
      sheenRoughness: 0.85,
      envMapIntensity: 0.48,
      vertexColors: true,
    })
  );

  const useSuedeImage = config.suedeTextureEnabled !== false && Boolean(config.suedeTextureUrl);
  const rawSuedeMap =
    useSuedeImage && config.suedeTextureUrl
      ? loadCachedTexture(config.suedeTextureUrl, true, maxAniso, onTextureReady)
      : null;
  let suedeTexMap: THREE.Texture | null = null;
  if (rawSuedeMap) {
    const st = config.suedeLayerTransform;
    const fxS = layerFxTexture(rawSuedeMap, st)!;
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

  // Apply color layer transform onto cover albedo texture if configured
  let finalAlbedoMap: THREE.Texture | null = albedoMap;
  if (albedoMap && config.colorLayerTransform) {
    const ct = config.colorLayerTransform;
    const fxA = layerFxTexture(albedoMap, ct)!;
    finalAlbedoMap = trackTex(fxA.clone());
    if (fxA.image) finalAlbedoMap.image = fxA.image;
    const repC = THREE.MathUtils.clamp(100 / Math.max(15, ct.scalePct ?? 100), 0.25, 5);
    finalAlbedoMap.wrapS = ct.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    finalAlbedoMap.wrapT = ct.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    finalAlbedoMap.repeat.set(ct.flipX ? -repC : repC, ct.flipY ? -repC : repC);
    finalAlbedoMap.offset.set(
      (ct.flipX ? 1 : 0),
      ct.flipY ? 1 : 0
    );
    applyLayerRotation(finalAlbedoMap, ct);
    finalAlbedoMap.needsUpdate = true;
  }
  if (finalAlbedoMap) {
    outerLeatherMat.map = finalAlbedoMap;
    outerLeatherFlatMat.map = finalAlbedoMap;
    outerLeatherMat.needsUpdate = true;
    outerLeatherFlatMat.needsUpdate = true;
  }

  const suedeDarkMul = THREE.MathUtils.clamp(1 - ((config.suedeDarknessPct ?? 15) / 100) * 0.65, 0.25, 1.0);
  const suedeContrastNorm = THREE.MathUtils.clamp((config.suedeContrastPct ?? 100) / 100, 0.25, 1.5);
  const suedeColor = new THREE.Color(
    suedeTexMap ? (config.suedeColorHex || '#FFFFFF') : (config.suedeColorHex || '#3E2726')
  ).multiplyScalar(suedeDarkMul);

  const innerSuedeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      name: 'بطانة داخلية (شامواه)',
      color: suedeColor,
      map: suedeTexMap ?? undefined,
      roughness: THREE.MathUtils.clamp(0.98 - (suedeContrastNorm - 0.5) * 0.14, 0.72, 0.99),
      metalness: 0.0,
      sheen: THREE.MathUtils.clamp(0.45 * suedeContrastNorm, 0.1, 1.0),
      sheenRoughness: 0.85,
      envMapIntensity: 0.24,
      ...(config.suedeGrainEnabled !== false && reliefTex && !isNormalMap
        ? { bumpMap: reliefTex, bumpScale: config.bumpScale * 0.35 * effectiveInvertSign }
        : {}),
    })
  );

  const burnishedEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(config.edgeColorHex || '#241414'),
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.32,
    })
  );

  const hardwareMat = trackMat(makeHardwareMaterial(config.hardwareFinish));
  const darkBoreMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#181213', roughness: 0.95, metalness: 0.05 })
  );

  // Offset so book is visually centered around X=0 (spine on -X = -w/2, fore-edge on +X = +w/2)
  const bookCenterOffset = new THREE.Group();
  bookCenterOffset.position.set(-w * 0.5, 0, 0);
  root.add(bookCenterOffset);

  const openAngle = THREE.MathUtils.clamp(config.openAmount, 0, 1) * (Math.PI * 0.94);

  const hasExtraFlap = config.flapStyle === 'trifold_wrap' || Boolean(config.extraFlapEnabled);
  const extraFlapMode = config.extraFlapMode ?? 'right';
  const isSideExtraFlap = hasExtraFlap && extraFlapMode !== 'top';
  const isTopExtraFlap = hasExtraFlap && extraFlapMode === 'top';
  const frontFlapExtraW = isSideExtraFlap ? 0.14 : 0.04;
  const wrapCoverW = w + frontFlapExtraW;
  // Back cover extends flush to meet the curved fore-edge wrap hinge on trifold / side-flap books
  const backW = isSideExtraFlap ? wrapCoverW : w;
  const backOuterCornerR = isSideExtraFlap ? outerCornerR * 1.2 : outerCornerR;

  // Per-part composited leather materials (overlay deep/light blend + unfolded flat-book transforms)
  const usePerPartLeather =
    Boolean(config.colorWrapWhole && config.textureEnabled !== false && config.textureUrl) ||
    Boolean(config.overlayLayerEnabled) ||
    wholeBump ||
    hasCustomPartTransforms(config.partTransforms) ||
    hasCustomPartTransforms(config.partOverlayTransforms);

  const partLeatherMats: Record<BookPartId, THREE.MeshPhysicalMaterial> = {
    back: outerLeatherMat,
    spine: outerLeatherMat,
    front: outerLeatherMat,
    flap: outerLeatherMat,
  };

  if (usePerPartLeather) {
    const useAlbedoImg = config.textureEnabled !== false && Boolean(config.textureUrl);
    const overlayUrl = config.overlayLayerUrl ?? DEFAULT_OVERLAY_LAYER_URL;
    const baseHex = useAlbedoImg
      ? config.coverColorHex || '#FFFFFF'
      : config.coverColorHex || '#6B2D29';

    const partEntries: Array<{
      partId: BookPartId;
      canvas: HTMLCanvasElement;
      tex: THREE.CanvasTexture;
    }> = [];

    let repaintAllParts = () => {};
    const handlePartImageReady = () => {
      repaintAllParts();
      onTextureReady?.();
    };

    const getAlbedoImg = () =>
      useAlbedoImg ? layerFxImage(loadHtmlImageCached(config.textureUrl, handlePartImageReady), config.colorLayerTransform) : null;
    const getOverlayImg = () =>
      config.overlayLayerEnabled ? loadHtmlImageCached(overlayUrl, handlePartImageReady) : null;

    repaintAllParts = () => {
      const albedoImg = getAlbedoImg();
      const overlayImg = getOverlayImg();
      for (const entry of partEntries) {
        composePartLeatherCanvas({
          canvas: entry.canvas,
          partId: entry.partId,
          hasExtraFlap,
          albedoImg,
          baseColorHex: baseHex,
          colorTransform: config.colorLayerTransform,
          wrapWhole: Boolean(config.colorWrapWhole),
          wrapZoomPct: config.colorWrapZoomPct ?? 100,
          partTransform: config.partTransforms?.[entry.partId],
          overlayEnabled: Boolean(config.overlayLayerEnabled),
          overlayImg,
          overlayBlendMode: config.overlayBlendMode ?? 'deep',
          overlayOpacityPct: config.overlayLayerOpacity ?? 65,
          partOverlayTransform: config.partOverlayTransforms?.[entry.partId],
        });
        entry.tex.needsUpdate = true;
      }
    };

    (['back', 'spine', 'front', 'flap'] as BookPartId[]).forEach((partId) => {
      const canvas = document.createElement('canvas');
      canvas.width = config.colorWrapWhole ? 1024 : 512;
      canvas.height = canvas.width;
      const tex = trackTex(new THREE.CanvasTexture(canvas));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = Math.min(8, maxAniso);
      if (partId === 'spine') {
        // Match curved spine UV range u ∈ [0..0.44] so the full spine slice maps cleanly 1:1
        tex.repeat.set(1 / 0.44, 1);
      }
      partEntries.push({ partId, canvas, tex });

      const mat = trackMat(outerLeatherMat.clone());
      mat.name = `غلاف جلد (${partId})`;
      mat.color.set('#FFFFFF');
      mat.map = tex;
      if (wholeBump && config.bumpUrl) {
        const slice = getPartUnfoldedSlice(partId, hasExtraFlap);
        const span = slice.uEnd - slice.uStart;
        const relief = trackTex(new THREE.Texture());
        relief.anisotropy = Math.min(8, maxAniso);
        relief.offset.set(slice.uStart, 0);
        // spine UVs only run u ∈ [0..0.44], same as the colour slice above
        relief.repeat.set(partId === 'spine' ? span / 0.44 : span, 1);
        const useImage = (loaded: THREE.Texture) => {
          if (!loaded.image) return;
          relief.image = loaded.image;
          relief.needsUpdate = true;
          onTextureReady?.();
        };
        useImage(loadCachedTexture(config.bumpUrl, false, maxAniso, useImage));
        mat.bumpMap = relief;
        mat.displacementMap = relief;
      }
      mat.needsUpdate = true;
      partLeatherMats[partId] = mat;
    });

    repaintAllParts();
  }

  // ── 1. BACK COVER (resting stably in X ∈ [0..backW], Z ∈ [-innerHalfT-leatherT .. -innerHalfT]) ──
  // Rotated 180° around Y so local -X (outerCornerR) lands at world +X and local +X (spineCornerR) at world -X
  const backSkinGeo = trackGeo(
    createDisplacedPanelSkinGeometry(backW, h, backOuterCornerR, spineCornerR, relSeg(88), relSeg(116), leatherT)
  );
  applyCordTensionToPanelSkin(backSkinGeo, backW, h, cordTensionParams, 1);
  addReliefEdgeMask(backSkinGeo, BOOK_UNITS_PER_MM * 3, 'xy');
  [outerLeatherMat, outerLeatherFlatMat, ...Object.values(partLeatherMats)].forEach(useReliefEdgeMask);
  // «الاستجابة للإضاءة»: every leather surface answers the key light through the drawn curves
  [outerLeatherMat, outerLeatherFlatMat, ...Object.values(partLeatherMats)].forEach((m) => patchLightResponse(m as THREE.Material));
  const backPanelMesh = new THREE.Mesh(backSkinGeo, [partLeatherMats.back, burnishedEdgeMat]);
  backPanelMesh.name = 'BookBackCover';
  backPanelMesh.rotation.y = Math.PI; // Faces straight out -Z
  backPanelMesh.position.set(backW * 0.5, 0, -(innerHalfT + leatherT));
  backPanelMesh.castShadow = true;
  backPanelMesh.receiveShadow = true;
  bookCenterOffset.add(backPanelMesh);

  // Subtle recessed inner backing core (strictly smaller than outer skin so no overhanging rim ever appears)
  const backCoreDepth = Math.max(0.018, leatherT - Math.max(coreRecessT, dispPeakUnits * 1.15) - 0.008);
  const backCoreShape = createRoundedPanelShape(backW - 0.036, h - 0.036, spineCornerR, backOuterCornerR);
  const backCoreGeo = trackGeo(
    new THREE.ExtrudeGeometry(backCoreShape, {
      depth: backCoreDepth,
      bevelEnabled: false,
      curveSegments: 48,
    })
  );
  backCoreGeo.center();
  applyPlanarPanelUVs(backCoreGeo, backW - 0.036, h - 0.036);
  const backPanelCore = new THREE.Mesh(backCoreGeo, [outerLeatherFlatMat, burnishedEdgeMat]);
  backPanelCore.name = 'BookBackCoverCore';
  backPanelCore.position.set(backW * 0.5, 0, -innerHalfT - backCoreDepth * 0.5);
  backPanelCore.castShadow = true;
  backPanelCore.receiveShadow = true;
  bookCenterOffset.add(backPanelCore);

  // Inner suede lining on back cover inside face
  const suedeShape = createRoundedPanelShape(backW - 0.14, h - 0.16, spineCornerR, backOuterCornerR * 0.85);
  const suedeGeo = trackGeo(new THREE.ShapeGeometry(suedeShape, 48));
  applyPlanarPanelUVs(suedeGeo, backW, h);
  const backSuede = new THREE.Mesh(suedeGeo, innerSuedeMat);
  backSuede.name = 'BookInnerSuede';
  backSuede.position.set(backW * 0.5, 0, -innerHalfT + 0.008);
  backSuede.receiveShadow = true;
  bookCenterOffset.add(backSuede);

  // ── 2. EXACT PARAMETRIC CURVED SOFT-WRAP SPINE (seamless flush fit against both covers!) ──
  const spineOuterR = innerHalfT + leatherT;
  const spineInnerR = Math.max(0.12, innerHalfT - 0.004);
  const spineXOffset = 0.004;

  // Match core outer radius exactly to spineOuterR so top/bottom crescent caps align flush with flat covers (zero step!)
  const spineCoreGeo = trackGeo(
    createCurvedSpineCoreGeometry(spineOuterR, spineInnerR, h, 64)
  );
  const spineCoreMesh = new THREE.Mesh(spineCoreGeo, [burnishedEdgeMat, innerSuedeMat]);
  spineCoreMesh.name = 'BookCurvedSpineCore';
  spineCoreMesh.position.set(spineXOffset, 0, 0);
  spineCoreMesh.castShadow = true;
  spineCoreMesh.receiveShadow = true;
  bookCenterOffset.add(spineCoreMesh);

  const spineOuterGeo = trackGeo(createCurvedSpineOuterGeometry(spineOuterR, h, relSeg(64), relSeg(128)));
  applyCordTensionToSpine(spineOuterGeo, spineOuterR, h, cordTensionParams);
  addReliefEdgeMask(spineOuterGeo, BOOK_UNITS_PER_MM * 3, 'y');
  const spineMesh = new THREE.Mesh(spineOuterGeo, partLeatherMats.spine);
  spineMesh.name = 'BookCurvedSpine';
  spineMesh.position.set(spineXOffset, 0, 0);
  spineMesh.castShadow = true;
  spineMesh.receiveShadow = true;
  bookCenterOffset.add(spineMesh);

  // ── 3. SOFT SIGNATURE PAGE BLOCK (breathing naturally inside the curved supple leather pocket!) ──
  // «سستة حلق»: with steel rings the page block hangs away from the spine so the rings show between them
  const ringCount = Math.max(0, Math.round(config.ringBinderCount ?? 0));
  const pageTpre = Math.max(0.28, innerHalfT * 1.56);
  const ringR = pageTpre * 0.5 + 0.05;
  const ringPlateX = 0.05;
  const ringCx = ringPlateX + 0.03 + ringR;
  const pageSpineGap = ringCount > 0
    ? ringCx + ringR * 0.3
    : Math.max(0.24, spineOuterR * 0.28 + 0.1 * flexNorm);
  const pageForeInset = 0.26 + 0.06 * flexNorm;
  const pageInsetY = 0.24;
  const pageW = Math.max(1.2, w - pageSpineGap - pageForeInset);
  const pageH = Math.max(1.8, h - pageInsetY * 2);
  // Real air & flex clearance on both front & back so the paper insert is never glued to the leather!
  const pageT = Math.max(0.28, innerHalfT * 1.56);

  const paperMap = loadCachedTexture(config.paperUrl, true, maxAniso, onTextureReady);
  const pageEdgeTex = trackTex(createPageEdgeTexture(config.paperEdgeHex, config.deckleEdges));

  const paperFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: paperMap,
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  const pageEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: pageEdgeTex,
      roughness: 0.96,
      metalness: 0.0,
    })
  );

  // Subdivided page block with soft rounded sewn spine edge (-X) & subtle organic fore-edge softness (+X)
  const pageBoxGeo = trackGeo(new THREE.BoxGeometry(pageW, pageH, pageT, 28, 72, 10));
  // the cord's pull reaches through both covers and pinches the page block too — most at the free fore-edge, none at the sewn spine
  const pageSqueeze = new Float32Array(pageBoxGeo.getAttribute('position').count);
  {
    const pp = pageBoxGeo.getAttribute('position') as THREE.BufferAttribute;
    const roundZone = Math.min(0.45, pageW * 0.14);
    const halfPW = pageW * 0.5;
    for (let i = 0; i < pp.count; i++) {
      const vx = pp.getX(i);
      const vy = pp.getY(i);
      let vz = pp.getZ(i);
      const distFromSpine = vx + halfPW;
      if (distFromSpine < roundZone) {
        const t = 1 - Math.max(0, distFromSpine / Math.max(1e-4, roundZone));
        vz *= Math.sqrt(Math.max(0.18, 1 - t * t * 0.42));
      }
      const distFromFore = halfPW - vx;
      if (distFromFore < 0.08) {
        const ft = 1 - Math.max(0, distFromFore / 0.08);
        vz *= 1 - ft * ft * 0.06;
      }
      if (cordTensionParams.active && cordTensionParams.maxIndentUnits > 0.0005) {
        const sig = Math.max(0.1, cordTensionParams.bandHalfH * 2.2);
        let g = 0;
        for (const by of cordTensionParams.bandYs) g = Math.max(g, Math.exp(-((vy - by) * (vy - by)) / (2 * sig * sig)));
        const fx = Math.min(1, Math.max(0, (vx + halfPW) / Math.max(1e-4, pageW)));
        const fore = fx * fx * (3 - 2 * fx);
        const pinch = Math.min(Math.abs(vz) * 0.35, cordTensionParams.maxIndentUnits * 1.3 * g * fore * (0.6 + 0.6 * flexNorm));
        const d = -Math.sign(vz) * pinch;
        vz += d;
        pageSqueeze[i] = d;
      }
      // Gentle natural page stack crown wave
      const fanWave = Math.sin((vy / Math.max(0.1, pageH)) * Math.PI * 2.0) * 0.008 * flexNorm;
      pp.setXYZ(i, vx + fanWave * Math.sign(vx || 1) * 0.4, vy, vz);
    }
    pp.needsUpdate = true;
    pageBoxGeo.computeVertexNormals();
    pageBoxGeo.userData.tensionAxis = 2;
    pageBoxGeo.userData.tensionDelta = pageSqueeze;
  }

  const pageMesh = new THREE.Mesh(pageBoxGeo, [
    pageEdgeMat, // +X fore-edge
    pageEdgeMat, // -X spine
    pageEdgeMat, // +Y top
    pageEdgeMat, // -Y bottom
    paperFaceMat, // +Z top visible sheet
    paperFaceMat, // -Z bottom sheet
  ]);
  pageMesh.name = 'BookPageBlock';
  pageMesh.position.set(pageSpineGap + pageW * 0.5, 0, 0);
  pageMesh.castShadow = true;
  pageMesh.receiveShadow = true;
  bookCenterOffset.add(pageMesh);

  // «سستة حلق»: round steel ring-binder mechanism — rings through the pages' spine edge, riveted to a steel plate on the spine
  if (ringCount > 0) {
    const ringGroup = new THREE.Group();
    ringGroup.name = 'BookRingBinder';
    const steel = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#AEB3B9', metalness: 1, roughness: 0.18, clearcoat: 0.5, envMapIntensity: 1.4 })
    );
    const tube = Math.max(0.024, Math.min(0.05, ringR * 0.12));
    const cx = ringCx;
    const plateX = ringPlateX;
    const span = pageH * (ringCount === 1 ? 0 : ringCount === 2 ? 0.5 : 0.72);
    const ringGeo = trackGeo(new THREE.TorusGeometry(ringR, tube, 20, 72));
    ringGeo.rotateX(Math.PI * 0.5);
    const rivetGeo = trackGeo(new THREE.CylinderGeometry(tube * 1.5, tube * 1.5, 0.03, 24));
    // where the ring circle crosses the top/bottom sheet (inside the page block, just in from its spine edge)
    const holeX = cx + Math.sqrt(Math.max(0, ringR * ringR - (pageT * 0.5) * (pageT * 0.5)));
    const holeGeo = trackGeo(new THREE.CircleGeometry(tube * 1.9, 28));
    const holeMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#2A2420', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    rivetGeo.rotateZ(Math.PI * 0.5);
    for (let i = 0; i < ringCount; i++) {
      const y = ringCount === 1 ? 0 : -span * 0.5 + (span * i) / (ringCount - 1);
      const ring = new THREE.Mesh(ringGeo, steel);
      ring.name = `BookRing${i + 1}`;
      ring.position.set(cx, y, 0);
      ring.castShadow = true;
      ring.receiveShadow = true;
      ringGroup.add(ring);
      // punched holes in the paper where the ring dives into the top and bottom sheets
      for (const sz of [1, -1]) {
        const hole = new THREE.Mesh(holeGeo, holeMat);
        hole.name = 'RingPaperHole';
        hole.position.set(holeX, y, sz * (pageT * 0.5 + 0.003));
        if (sz < 0) hole.rotation.y = Math.PI;
        hole.renderOrder = 2;
        ringGroup.add(hole);
      }
      const rivet = new THREE.Mesh(rivetGeo, steel);
      rivet.name = 'RingRivet';
      rivet.position.set(plateX - 0.012, y, 0);
      ringGroup.add(rivet);
    }
    // low-profile mechanism plate riveted flat against the inside of the spine
    const plateH = Math.min(pageH * 0.92, span + ringR * 2.2);
    const plateGeo = trackGeo(new THREE.BoxGeometry(0.02, plateH, ringR * 0.9, 1, 1, 1));
    const plate = new THREE.Mesh(plateGeo, steel);
    plate.name = 'BookRingPlate';
    plate.position.set(plateX, 0, 0);
    plate.castShadow = true;
    plate.receiveShadow = true;
    ringGroup.add(plate);
    bookCenterOffset.add(ringGroup);
  }

  // Optional organic deckle-edge paper layers along the fore-edge (styles #8 & #10)
  // (the ragged deckle look lives in the page-edge texture only; the old box strips stood out as a slab on the fore-edge)

  // Optional silk bookmark ribbon peeking gracefully out of the bottom page block
  if (config.ribbonEnabled) {
    const ribbonMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(config.ribbonColorHex || '#6B2D29'),
        roughness: 0.55,
        sheen: 0.65,
        sheenRoughness: 0.45,
        side: THREE.DoubleSide,
      })
    );
    const ribCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(w * 0.34, -h * 0.46, 0),
      new THREE.Vector3(w * 0.35, -h * 0.535, 0.04),
      new THREE.Vector3(w * 0.38, -h * 0.61, 0.09),
      new THREE.Vector3(w * 0.36, -h * 0.665, 0.06),
    ]);
    const ribPts = ribCurve.getPoints(48);
    const ribW = 0.2;
    const ribPos = new Float32Array((ribPts.length - 1) * 6 * 3);
    for (let i = 0; i < ribPts.length - 1; i++) {
      const a = ribPts[i];
      const b = ribPts[i + 1];
      const base = i * 18;
      // tri 1
      ribPos[base] = a.x - ribW * 0.5; ribPos[base + 1] = a.y; ribPos[base + 2] = a.z;
      ribPos[base + 3] = a.x + ribW * 0.5; ribPos[base + 4] = a.y; ribPos[base + 5] = a.z;
      ribPos[base + 6] = b.x - ribW * 0.5; ribPos[base + 7] = b.y; ribPos[base + 8] = b.z;
      // tri 2
      ribPos[base + 9] = b.x - ribW * 0.5; ribPos[base + 10] = b.y; ribPos[base + 11] = b.z;
      ribPos[base + 12] = a.x + ribW * 0.5; ribPos[base + 13] = a.y; ribPos[base + 14] = a.z;
      ribPos[base + 15] = b.x + ribW * 0.5; ribPos[base + 16] = b.y; ribPos[base + 17] = b.z;
    }
    const ribGeo = trackGeo(new THREE.BufferGeometry());
    ribGeo.setAttribute('position', new THREE.BufferAttribute(ribPos, 3));
    ribGeo.computeVertexNormals();
    const ribMesh = new THREE.Mesh(ribGeo, ribbonMat);
    ribMesh.name = 'BookBookmarkRibbon';
    ribMesh.castShadow = true;
    bookCenterOffset.add(ribMesh);
  }

  // ── 4. OPENABLE FRONT COVER PIVOT (hinged cleanly at X = 0, Z = innerHalfT) ──
  const frontCoverPivot = new THREE.Group();
  frontCoverPivot.name = 'BookFrontCoverPivot';
  frontCoverPivot.position.set(0, 0, innerHalfT);
  frontCoverPivot.rotation.y = -openAngle;
  bookCenterOffset.add(frontCoverPivot);

  // Inner front cover rests neatly tucked inside the curved fore-edge wrap hinge on side-flap/trifold styles
  const frontW = wrapCoverW;
  const innerFrontPanelW = isSideExtraFlap ? w + 0.02 : frontW;
  const frontOuterCornerR = isSideExtraFlap ? outerCornerR * 1.25 : outerCornerR;
  // Local Z coordinate of the front cover's outer leather plane inside frontCoverPivot
  const frontSurfaceLocalZ = leatherT;

  // Watertight displaced front cover panel (flush back cap at z=0, outer face at z=leatherT)
  const frontSkinGeo = trackGeo(
    createDisplacedPanelSkinGeometry(innerFrontPanelW, h, spineCornerR, frontOuterCornerR, relSeg(116), relSeg(152), leatherT)
  );
  applyCordTensionToPanelSkin(frontSkinGeo, innerFrontPanelW, h, cordTensionParams, -1);
  addReliefEdgeMask(frontSkinGeo, BOOK_UNITS_PER_MM * 3, 'xy');
  const frontPanelMesh = new THREE.Mesh(frontSkinGeo, [partLeatherMats.front, burnishedEdgeMat]);
  frontPanelMesh.name = 'BookFrontCover';
  frontPanelMesh.position.set(innerFrontPanelW * 0.5, 0, frontSurfaceLocalZ);
  frontPanelMesh.castShadow = true;
  frontPanelMesh.receiveShadow = true;
  frontCoverPivot.add(frontPanelMesh);

  // Subtle recessed inner backing core (strictly inside outer skin so no floating rim or gap appears)
  const frontCoreDepth = Math.max(0.018, leatherT - Math.max(coreRecessT, dispPeakUnits * 1.15) - 0.008);
  const frontCoreShape = createRoundedPanelShape(
    innerFrontPanelW - 0.036,
    h - 0.036,
    spineCornerR,
    frontOuterCornerR
  );
  const frontCoreGeo = trackGeo(
    new THREE.ExtrudeGeometry(frontCoreShape, {
      depth: frontCoreDepth,
      bevelEnabled: false,
      curveSegments: 48,
    })
  );
  frontCoreGeo.center();
  applyPlanarPanelUVs(frontCoreGeo, innerFrontPanelW - 0.036, h - 0.036);
  const frontPanelCore = new THREE.Mesh(frontCoreGeo, [outerLeatherFlatMat, burnishedEdgeMat]);
  frontPanelCore.name = 'BookFrontCoverCore';
  frontPanelCore.position.set(innerFrontPanelW * 0.5, 0, frontCoreDepth * 0.5);
  frontPanelCore.castShadow = true;
  frontPanelCore.receiveShadow = true;
  frontCoverPivot.add(frontPanelCore);

  // Subtle outward clearance lift so hardware/cord/stitches rest cleanly above raised 0.5mm relief ridges
  const dispLift = dispPeakUnits * 0.65;

  // Inner suede lining on front cover inside face
  const frontSuedeShape = createRoundedPanelShape(innerFrontPanelW - 0.14, h - 0.16, spineCornerR, frontOuterCornerR * 0.85);
  const frontSuedeGeo = trackGeo(new THREE.ShapeGeometry(frontSuedeShape, 48));
  applyPlanarPanelUVs(frontSuedeGeo, innerFrontPanelW, h);
  const frontSuede = new THREE.Mesh(frontSuedeGeo, innerSuedeMat);
  frontSuede.name = 'BookInnerSuede';
  frontSuede.rotation.y = Math.PI;
  frontSuede.position.set(innerFrontPanelW * 0.5, 0, -0.008);
  frontSuede.receiveShadow = true;
  frontCoverPivot.add(frontSuede);

  // Authentic curved extra / trifold overlapping wrap flap (with continuous curved wrap-around hinge!)
  const mmToUnit = h / Math.max(40, config.heightMm || 180);
  const rawWidthPct =
    config.extraFlapWidthPct ?? (extraFlapMode === 'wrap_over' ? 85 : extraFlapMode === 'top' ? 45 : 68);
  const extraFlapRatio = THREE.MathUtils.clamp(rawWidthPct / 100, 0.35, 0.95);
  const flapW = isSideExtraFlap ? frontW * extraFlapRatio : 0;
  const topFlapLen = isTopExtraFlap ? h * THREE.MathUtils.clamp(extraFlapRatio, 0.25, 0.72) : 0;
  const flapT = hasExtraFlap ? Math.max(0.055, leatherT * 0.9) : 0;
  const extraFlapCornerR = Math.max(
    0.04,
    config.extraFlapCornerMm !== undefined
      ? config.extraFlapCornerMm * mmToUnit
      : frontOuterCornerR * 1.15
  );
  const extraFlapFlareScale = THREE.MathUtils.clamp((config.extraFlapFlarePct ?? 50) / 50, 0, 2.0);
  const extraFlapInnerMat =
    config.extraFlapSuedeVisible === false ? outerLeatherFlatMat : innerSuedeMat;

  // World-Z (bookCenterOffset space) metrics for the seamless curved wrap hinge
  const wrapHingeX = frontW - 0.015;
  const wrapBackOuterZ = -(innerHalfT + leatherT);
  const wrapBackInnerZ = -innerHalfT;
  const wrapFlapInnerZ = innerHalfT + frontSurfaceLocalZ + 0.015;
  const wrapFlapOuterZ = wrapFlapInnerZ + flapT;
  const wrapCenterZ = (wrapBackOuterZ + wrapFlapOuterZ) * 0.5;
  const wrapHalfOuterZ = (wrapFlapOuterZ - wrapBackOuterZ) * 0.5;
  const wrapOuterApexR = Math.max(0.24, wrapHalfOuterZ * 0.58);
  // how far the cord's pull pressed the flap toward the cover under the band (≤ 0), so the cord rides on it
  let flapContactDz = 0;
  const wrapInnerApexR = Math.max(0.12, wrapOuterApexR - leatherT * 0.94);

  if (hasExtraFlap) {
    const flapGroup = new THREE.Group();
    flapGroup.name = 'BookExtraFlapGroup';

    const dimAcross = isTopExtraFlap ? topFlapLen : flapW;
    const dimSpan = isTopExtraFlap ? frontW : h;
    const flapTension: CordTensionParams = isTopExtraFlap
      ? { ...cordTensionParams, active: false, maxIndentUnits: 0 }
      : cordTensionParams;

    const flapGeo = trackGeo(
      createCurvedWrapFlapGeometry(
        dimAcross,
        dimSpan,
        flapT,
        extraFlapCornerR,
        flapTension,
        relSeg(76),
        relSeg(120),
        extraFlapFlareScale
      )
    );
    addReliefEdgeMask(flapGeo, BOOK_UNITS_PER_MM * 3, 'xy');
    const flapMesh = new THREE.Mesh(flapGeo, [partLeatherMats.flap, extraFlapInnerMat, burnishedEdgeMat]);
    flapMesh.name = 'BookTrifoldOverlapFlap';
    flapMesh.castShadow = true;
    flapMesh.receiveShadow = true;
    flapGroup.add(flapMesh);

    // Contact shadow under the fold: a soft dark band lying on the cover, over its material, right along the flap's free edge
    // (darkest just under the edge, fading out across the cover); it follows the flap and hides once the book opens.
    {
      const shadowW = Math.max(6 * mmToUnit, flapT * 5);
      const under = shadowW * 0.45;
      const geo = trackGeo(new THREE.PlaneGeometry(shadowW + under, dimSpan));
      geo.translate(-dimAcross - (shadowW - under) * 0.5, 0, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        alphaMap: createFoldShadowAlphaTexture(shadowW / (shadowW + under), Math.min(0.45, (extraFlapCornerR * 1.4) / dimSpan)),
        opacity: THREE.MathUtils.clamp(config.foldShadowStrength ?? 0.7, 0, 1),
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const shadow = new THREE.Mesh(geo, mat);
      shadow.name = 'BookFoldContactShadow';
      shadow.position.z = -flapT - 0.015 + dispLift + 0.004;
      shadow.renderOrder = 3;
      shadow.visible = openAngle < 0.04 && (config.foldShadowStrength ?? 0.7) > 0;
      flapGroup.add(shadow);
    }

    // Surface-conforming perimeter saddle-stitching hugging the curved extra flap
    if (config.stitchEnabled) {
      const flapStitch = buildCurvedFlapStitchGroup(
        dimAcross,
        dimSpan,
        flapT,
        extraFlapCornerR,
        0.13,
        flapTension,
        0,
        dispLift + 0.014,
        config.stitchColorHex || '#EFE2CB',
        extraFlapFlareScale
      );
      flapGroup.add(flapStitch);
    }

    if (isTopExtraFlap) {
      // Mount top flap seamlessly on bookCenterOffset connected via curved top-edge wrap hinge
      const topHingeGroup = new THREE.Group();
      topHingeGroup.name = 'BookTopWrapHingeGroup';
      const topHingeY = h * 0.5 - 0.015;

      const topHingeOuterGeo = trackGeo(
        createCurvedWrapHingeOuterGeometry(
          wrapCenterZ,
          wrapHalfOuterZ,
          wrapOuterApexR,
          frontW,
          48,
          96
        )
      );
      addReliefEdgeMask(topHingeOuterGeo, BOOK_UNITS_PER_MM * 3, 'y');
      const topHingeOuterMesh = new THREE.Mesh(topHingeOuterGeo, partLeatherMats.flap);
      topHingeOuterMesh.name = 'BookTopWrapHinge';
      topHingeOuterMesh.castShadow = true;
      topHingeOuterMesh.receiveShadow = true;
      topHingeGroup.add(topHingeOuterMesh);

      const topHingeCoreGeo = trackGeo(
        createCurvedWrapHingeCoreGeometry(
          wrapBackOuterZ,
          wrapBackInnerZ,
          wrapFlapInnerZ,
          wrapFlapOuterZ,
          Math.max(wrapInnerApexR + 0.015, wrapOuterApexR - coreRecessT * 0.65 - 0.004),
          wrapInnerApexR,
          frontW,
          48
        )
      );
      const topHingeCoreMesh = new THREE.Mesh(topHingeCoreGeo, [burnishedEdgeMat, extraFlapInnerMat]);
      topHingeCoreMesh.name = 'BookTopWrapHingeCore';
      topHingeCoreMesh.castShadow = true;
      topHingeCoreMesh.receiveShadow = true;
      topHingeGroup.add(topHingeCoreMesh);

      topHingeGroup.rotation.z = Math.PI * 0.5;
      topHingeGroup.position.set(frontW * 0.5, topHingeY, 0);
      bookCenterOffset.add(topHingeGroup);

      // Attach top flap seamlessly right onto the front lip of the top wrap hinge
      flapGroup.rotation.z = Math.PI * 0.5;
      flapGroup.position.set(frontW * 0.5, topHingeY, wrapFlapOuterZ);
      bookCenterOffset.add(flapGroup);
    } else {
      // Side wrap / trifold flap seamlessly joined to back cover via curved fore-edge leather U-hinge
      const wrapPivot = new THREE.Group();
      wrapPivot.name = 'BookForeEdgeWrapGroup';
      wrapPivot.position.set(wrapHingeX, 0, 0);
      // When book opens, swing the right wrap hinge outward so it never clips pages or front cover
      wrapPivot.rotation.y = openAngle * 0.85;
      bookCenterOffset.add(wrapPivot);

      const foreHingeOuterGeo = trackGeo(
        createCurvedWrapHingeOuterGeometry(
          wrapCenterZ,
          wrapHalfOuterZ,
          wrapOuterApexR,
          h,
          48,
          96
        )
      );
      applyCordTensionToWrapHinge(
        foreHingeOuterGeo,
        wrapCenterZ,
        wrapHalfOuterZ,
        h,
        flapTension
      );
      addReliefEdgeMask(foreHingeOuterGeo, BOOK_UNITS_PER_MM * 3, 'y');
      const foreHingeOuterMesh = new THREE.Mesh(foreHingeOuterGeo, partLeatherMats.flap);
      foreHingeOuterMesh.name = 'BookForeEdgeWrapHinge';
      foreHingeOuterMesh.castShadow = true;
      foreHingeOuterMesh.receiveShadow = true;
      wrapPivot.add(foreHingeOuterMesh);

      const foreHingeCoreGeo = trackGeo(
        createCurvedWrapHingeCoreGeometry(
          wrapBackOuterZ,
          wrapBackInnerZ,
          wrapFlapInnerZ,
          wrapFlapOuterZ,
          Math.max(wrapInnerApexR + 0.015, wrapOuterApexR - coreRecessT * 0.65 - 0.004),
          wrapInnerApexR,
          h,
          48
        )
      );
      const foreHingeCoreMesh = new THREE.Mesh(foreHingeCoreGeo, [burnishedEdgeMat, extraFlapInnerMat]);
      foreHingeCoreMesh.name = 'BookForeEdgeWrapHingeCore';
      foreHingeCoreMesh.castShadow = true;
      foreHingeCoreMesh.receiveShadow = true;
      wrapPivot.add(foreHingeCoreMesh);

      // Weld extra flap directly to xLocal = 0, z = wrapFlapOuterZ on the curved hinge!
      flapGroup.position.set(0, 0, wrapFlapOuterZ);
      wrapPivot.add(flapGroup);

      // ── contact: the folded flap never sinks into the cover beneath it, and the cord's pull presses it down onto it ──
      if (openAngle < 0.02) {
        flapContactDz = resolveFlapOnCover(
          flapMesh,
          frontPanelMesh,
          bookCenterOffset,
          dispPeakUnits + BOOK_UNITS_PER_MM * 0.25,
          cordTensionParams,
          tensionNorm,
          leatherT
        );
      }
    }
  }

  let closureTabMesh: THREE.Mesh | null = null;
  // Optional side tab clasp + snap stud for `tab_buckle` style (styles #8 & #10)
  // a wide strap that wraps the whole book is the closure itself — no half-round tab sticking past the fore-edge
  if (config.flapStyle === 'tab_buckle' && !(config.cordEnabled && config.cordStyle === 'wide-strap')) {
    const tabLen = 1.45;
    const tabW = 0.78;
    const tabShape = createTabClaspShape(tabLen, tabW);
    const tabGeo = trackGeo(
      new THREE.ExtrudeGeometry(tabShape, {
        depth: leatherT * 0.85,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 6,
        curveSegments: 48,
      })
    );
    applyPlanarPanelUVs(tabGeo, tabLen, tabW);
    // flat leather (the vertex-colour shaded cover material turns black on a mesh without vertex colours);
    // re-dressed below with the closure («الغالق») material once that is built
    const tabMesh = new THREE.Mesh(tabGeo, [outerLeatherFlatMat, burnishedEdgeMat]);
    closureTabMesh = tabMesh;
    tabMesh.name = 'BookTabBuckle';
    tabMesh.position.set(frontW - tabLen * 0.56, 0, frontSurfaceLocalZ - 0.005);
    tabMesh.castShadow = true;
    tabMesh.receiveShadow = true;
    frontCoverPivot.add(tabMesh);

    const stud = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 56)),
      hardwareMat
    );
    stud.rotation.x = Math.PI * 0.5;
    stud.position.set(frontW - tabLen * 0.25, 0, frontSurfaceLocalZ + leatherT + 0.02);
    stud.castShadow = true;
    frontCoverPivot.add(stud);
  }

  // Optional perimeter saddle-stitching on front cover
  if (config.stitchEnabled) {
    const stitchGrp = buildPerimeterStitchGroup(
      innerFrontPanelW - 0.04,
      h - 0.04,
      spineCornerR,
      frontOuterCornerR,
      0.18,
      frontSurfaceLocalZ + dispLift + 0.012,
      config.stitchColorHex || '#EFE2CB'
    );
    // the stitch loop is built around its own centre: sit it on the panel's centre (the panel spans x 0..innerFrontPanelW from the hinge),
    // otherwise one of its long sides runs down the middle of the cover and the other floats past the hinge
    stitchGrp.position.x = innerFrontPanelW * 0.5;
    frontCoverPivot.add(stitchGrp);
  }

  // Optional subtle brass nameplate near lower front cover (style #2 & #10)
  if (config.brassPlateEnabled) {
    const plateTex = trackTex(createBrassPlateTexture('with love'));
    const plateMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: plateTex,
        metalness: 0.9,
        roughness: 0.26,
        envMapIntensity: 1.3,
      })
    );
    const plateGeo = trackGeo(new THREE.BoxGeometry(1.48, 0.52, 0.055));
    const plate = new THREE.Mesh(plateGeo, [
      hardwareMat,
      hardwareMat,
      hardwareMat,
      hardwareMat,
      plateMat,
      hardwareMat,
    ]);
    plate.name = 'BookBrassPlate';
    plate.position.set(frontW * 0.52, -h * 0.3, frontSurfaceLocalZ + dispLift + 0.03);
    plate.castShadow = true;
    frontCoverPivot.add(plate);
  }

  // Optional metallic rivet studs scattered tastefully (PDF page 5 & 11)
  if (config.rivetsEnabled) {
    const rivetPositions: Array<[number, number]> = [
      // Upper-right cluster
      [frontW * 0.86, h * 0.38],
      [frontW * 0.78, h * 0.34],
      [frontW * 0.88, h * 0.28],
      [frontW * 0.72, h * 0.26],
      [frontW * 0.82, h * 0.22],
      // Lower-right cluster
      [frontW * 0.86, -h * 0.36],
      [frontW * 0.77, -h * 0.31],
      [frontW * 0.89, -h * 0.25],
      [frontW * 0.71, -h * 0.24],
      [frontW * 0.83, -h * 0.19],
    ];
    const rivetGeo = trackGeo(new THREE.SphereGeometry(0.082, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.55));
    rivetGeo.rotateX(Math.PI * 0.5);
    rivetPositions.forEach(([rx, ry], idx) => {
      const rMesh = new THREE.Mesh(rivetGeo, hardwareMat);
      rMesh.scale.setScalar(idx % 3 === 0 ? 1.18 : idx % 2 === 0 ? 0.92 : 0.76);
      rMesh.position.set(
        rx,
        ry,
        frontSurfaceLocalZ + dispLift + (hasExtraFlap ? leatherT * 0.82 : 0)
      );
      rMesh.castShadow = true;
      frontCoverPivot.add(rMesh);
    });
  }

  // ── 5. SPINE EYELETS / GROMMETS (flush on exact curved spine outer shell!) ──
  const spineEyeletAnchors: SpineEyeletAnchor[] = [];
  if (config.spineEyeletPairs > 0) {
    const pairYs: number[] = [];
    if (config.spineEyeletPairs === 2) {
      pairYs.push(h * 0.37, -h * 0.37);
    } else if (config.spineEyeletPairs === 4) {
      pairYs.push(h * 0.39, h * 0.29, -h * 0.29, -h * 0.39);
    } else {
      pairYs.push(h * 0.4, h * 0.31, h * 0.22, -h * 0.22, -h * 0.31, -h * 0.4);
    }
    const eyeRadius = spineOuterR * 1.04 + dispLift * 0.55 + 0.008;
    const frontAng = 0.68; // ~39° around from spine apex matching authentic journal placement
    const lacingMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(config.cordColorHex || '#2A1617'),
        roughness: 0.72,
        sheen: 0.3,
      })
    );
    pairYs.forEach((ey, i) => {
      const nx = -Math.pow(Math.cos(frontAng), 0.88);
      const nz = Math.sin(frontAng);
      const ex = spineXOffset + nx * eyeRadius;
      const ez = nz * eyeRadius;
      const eyelet = buildEyeletNode(0.11, 0.038, hardwareMat, darkBoreMat);
      eyelet.position.set(ex, ey, ez);
      eyelet.lookAt(ex + nx, ey, ez + nz);
      eyelet.name = `BookSpineEyelet_${i}`;
      bookCenterOffset.add(eyelet);

      // Vertical connecting cord lacing between top pair (0-1) and bottom pair (2-3)
      if (config.spineEyeletPairs >= 4 && (i === 0 || i === pairYs.length - 2)) {
        const eyNext = pairYs[i + 1];
        if (typeof eyNext === 'number' && Math.abs(ey - eyNext) < h * 0.2) {
          const cordPts = [
            new THREE.Vector3(ex + nx * 0.025, ey, ez + nz * 0.025),
            new THREE.Vector3(ex + nx * 0.055, (ey + eyNext) * 0.5, ez + nz * 0.055),
            new THREE.Vector3(ex + nx * 0.025, eyNext, ez + nz * 0.025),
          ];
          const laceGeo = trackGeo(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cordPts), 16, 0.022, 10, false)
          );
          const laceMesh = new THREE.Mesh(laceGeo, lacingMat);
          laceMesh.castShadow = true;
          bookCenterOffset.add(laceMesh);
        }
      }

      // Anchor coordinate converted into `root` space
      spineEyeletAnchors.push({
        position: new THREE.Vector3(ex - w * 0.5, ey, ez + 0.06),
        normal: new THREE.Vector3(nx, 0, nz).normalize(),
      });
    });

    // Rear matching spine eyelets (mirror flush onto back half of curved spine)
    const backAng = -0.68;
    pairYs.slice(0, 2).forEach((ey) => {
      const nx = -Math.pow(Math.cos(backAng), 0.88);
      const nz = Math.sin(backAng);
      const ex = spineXOffset + nx * eyeRadius;
      const ez = nz * eyeRadius;
      const eyeletBack = buildEyeletNode(0.105, 0.036, hardwareMat, darkBoreMat);
      eyeletBack.position.set(ex, ey, ez);
      eyeletBack.lookAt(ex + nx, ey, ez + nz);
      bookCenterOffset.add(eyeletBack);
    });
  }

  // ── 5B. THREE INNER SPINE ELASTIC CORDS (السستة) WITH MATCHED OUTER & INNER PUNCHED EYELETS (الخروم) ──
  if (config.spineElasticBandsEnabled !== false && !((config.ringBinderCount ?? 0) > 0)) {
    const elasticGroup = new THREE.Group();
    elasticGroup.name = 'BookInnerSpineElastics';
    const hhSpine = h * 0.5;
    const holeInsetY = Math.min(0.42, h * 0.068);
    const topHoleY = hhSpine - holeInsetY;
    const botHoleY = -hhSpine + holeInsetY;
    const outerApexR = spineOuterR * 1.1;
    const innerApexR = Math.max(0.08, spineInnerR * 1.08);
    const bandAngles = [-0.36, 0, 0.36];
    const elasticR = Math.max(0.026, Math.min(0.044, cordRad * 0.62));
    const eyeInnerR = elasticR * 1.72;
    const eyeTubeR = Math.max(0.014, elasticR * 0.52);

    const elasticMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        name: 'أربطة السستة الداخلية',
        color: new THREE.Color(config.cordColorHex || '#2A1617'),
        roughness: 0.78,
        metalness: 0.0,
        sheen: 0.45,
        sheenRoughness: 0.7,
      })
    );

    const calcSpinePoint = (ang: number, apexR: number, radZ: number, y: number) => {
      const ny = y / Math.max(0.1, hhSpine);
      const flare = 1 + 0.032 * (ny * ny);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      return new THREE.Vector3(
        spineXOffset - Math.pow(Math.max(0, ca), 0.88) * apexR * flare,
        y,
        Math.sign(sa) * Math.pow(Math.abs(sa), 0.94) * radZ
      );
    };

    const knotGeo = trackGeo(new THREE.SphereGeometry(elasticR * 1.28, 16, 12));

    bandAngles.forEach((ang, idx) => {
      const normal = new THREE.Vector3(
        -Math.pow(Math.max(0, Math.cos(ang)), 0.88),
        0,
        Math.sin(ang)
      ).normalize();

      const topOuterPt = calcSpinePoint(ang, outerApexR, spineOuterR, topHoleY);
      const botOuterPt = calcSpinePoint(ang, outerApexR, spineOuterR, botHoleY);
      const topInnerPt = calcSpinePoint(ang, innerApexR, spineInnerR, topHoleY);
      const botInnerPt = calcSpinePoint(ang, innerApexR, spineInnerR, botHoleY);

      // Matched OUTER punched eyelets (flush on exterior curved leather spine)
      const topOuterEye = buildEyeletNode(eyeInnerR, eyeTubeR, hardwareMat, darkBoreMat);
      topOuterEye.name = `BookSpineElasticEyeOuterTop_${idx}`;
      topOuterEye.position.copy(topOuterPt).addScaledVector(normal, dispLift * 0.4 + 0.012);
      topOuterEye.lookAt(topOuterEye.position.clone().add(normal));
      elasticGroup.add(topOuterEye);

      const botOuterEye = buildEyeletNode(eyeInnerR, eyeTubeR, hardwareMat, darkBoreMat);
      botOuterEye.name = `BookSpineElasticEyeOuterBot_${idx}`;
      botOuterEye.position.copy(botOuterPt).addScaledVector(normal, dispLift * 0.4 + 0.012);
      botOuterEye.lookAt(botOuterEye.position.clone().add(normal));
      elasticGroup.add(botOuterEye);

      // Matched INNER punched eyelets (visible clearly inside the curved suede pocket from top & bottom)
      const topInnerEye = buildEyeletNode(eyeInnerR * 0.96, eyeTubeR * 0.9, hardwareMat, darkBoreMat);
      topInnerEye.name = `BookSpineElasticEyeInnerTop_${idx}`;
      topInnerEye.position.copy(topInnerPt).addScaledVector(normal, -0.008);
      topInnerEye.lookAt(topInnerEye.position.clone().sub(normal));
      elasticGroup.add(topInnerEye);

      const botInnerEye = buildEyeletNode(eyeInnerR * 0.96, eyeTubeR * 0.9, hardwareMat, darkBoreMat);
      botInnerEye.name = `BookSpineElasticEyeInnerBot_${idx}`;
      botInnerEye.position.copy(botInnerPt).addScaledVector(normal, -0.008);
      botInnerEye.lookAt(botInnerEye.position.clone().sub(normal));
      elasticGroup.add(botInnerEye);

      // Taut elastic cord passing straight through the top hole, down inside the spine pocket, and out bottom hole
      const inwardClearance = elasticR * 1.15;
      const midTop = calcSpinePoint(ang, innerApexR, spineInnerR, topHoleY * 0.72).addScaledVector(
        normal,
        -inwardClearance
      );
      const midCenter = calcSpinePoint(ang, innerApexR, spineInnerR, 0).addScaledVector(
        normal,
        -(inwardClearance * 1.35)
      );
      const midBot = calcSpinePoint(ang, innerApexR, spineInnerR, botHoleY * 0.72).addScaledVector(
        normal,
        -inwardClearance
      );

      const cordPath = new THREE.CatmullRomCurve3([
        topOuterPt.clone().addScaledVector(normal, dispLift * 0.4 + 0.022),
        topInnerPt.clone().addScaledVector(normal, -inwardClearance * 0.65),
        midTop,
        midCenter,
        midBot,
        botInnerPt.clone().addScaledVector(normal, -inwardClearance * 0.65),
        botOuterPt.clone().addScaledVector(normal, dispLift * 0.4 + 0.022),
      ]);
      const cordGeo = trackGeo(new THREE.TubeGeometry(cordPath, 44, elasticR, 12, false));
      const cordMesh = new THREE.Mesh(cordGeo, elasticMat);
      cordMesh.name = `BookInnerSpineElasticBand_${idx}`;
      cordMesh.castShadow = true;
      cordMesh.receiveShadow = true;
      elasticGroup.add(cordMesh);

      // Subtle anchor bead/knot seated neatly inside each outer punched eyelet
      const topKnot = new THREE.Mesh(knotGeo, elasticMat);
      topKnot.position.copy(topOuterPt).addScaledVector(normal, dispLift * 0.4 + 0.022);
      elasticGroup.add(topKnot);

      const botKnot = new THREE.Mesh(knotGeo, elasticMat);
      botKnot.position.copy(botOuterPt).addScaledVector(normal, dispLift * 0.4 + 0.022);
      elasticGroup.add(botKnot);
    });

    bookCenterOffset.add(elasticGroup);
  }

  // ── 6. CLOSURE CORD / DOUBLE CORD / WIDE FLAT LEATHER WRAP STRAP ──
  // All coordinates inside `frontCoverPivot` space where local Z=0 sits at bookCenterOffset Z=+innerHalfT
  const flapExtraZ = flapT;
  const grooveSink = maxIndentUnits * 0.72;
  const cordHeightLift = THREE.MathUtils.clamp(config.cordHeightOffsetMm ?? 0, -2, 6) * BOOK_UNITS_PER_MM;
  const backOuterLocalZ = -(innerHalfT * 2 + leatherT);
  const spineLocalZ = -innerHalfT;
  const cordFrontZ = frontSurfaceLocalZ + flapExtraZ + dispLift - grooveSink + cordHeightLift + cordRad * 1.02;

  const cordGroup = new THREE.Group();
  cordGroup.name = 'BookClosureCord';
  // Hide front-spanning elastic only when book is swung widely open so it never cuts across open pages
  const cordVisibleOnClosed = config.cordEnabled && config.openAmount < 0.18;
  cordGroup.visible = cordVisibleOnClosed;

  if (config.cordEnabled) {
    const isWide = config.cordStyle === 'wide-strap';
    const useCordImg = config.cordTextureEnabled !== false && Boolean(config.cordTextureUrl);
    const rawCordMap =
      useCordImg && config.cordTextureUrl
        ? loadCachedTexture(config.cordTextureUrl, true, maxAniso, onTextureReady)
        : null;
    let cordTexMap: THREE.Texture | null = null;
    if (rawCordMap) {
      const cl = config.cordLayerTransform;
      const fxC = layerFxTexture(rawCordMap, cl)!;
      cordTexMap = trackTex(fxC.clone());
      if (fxC.image) cordTexMap.image = fxC.image;
      const rep = THREE.MathUtils.clamp(100 / Math.max(15, cl?.scalePct ?? 100), 0.25, 10);
      cordTexMap.wrapS = cl?.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      cordTexMap.wrapT = cl?.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      cordTexMap.repeat.set(cl?.flipX ? -rep * (isWide ? 1 : 4) : rep * (isWide ? 1 : 4), cl?.flipY ? -rep : rep);
      cordTexMap.offset.set((cl?.flipX ? 1 : 0), cl?.flipY ? 1 : 0);
      applyLayerRotation(cordTexMap, cl);
    cordTexMap.needsUpdate = true;
    }

    const useCordBump = config.cordBumpEnabled !== false && Boolean(config.cordBumpUrl);
    const rawCordBump =
      useCordBump && config.cordBumpUrl
        ? loadCachedTexture(config.cordBumpUrl, false, maxAniso, onTextureReady)
        : null;
    let cordBumpMap: THREE.Texture | null = null;
    if (rawCordBump) {
      cordBumpMap = trackTex(rawCordBump.clone());
      if (rawCordBump.image) cordBumpMap.image = rawCordBump.image;
      const cb = config.cordBumpTransform;
      const repB = THREE.MathUtils.clamp(100 / Math.max(15, cb?.scalePct ?? 100), 0.25, 12);
      cordBumpMap.wrapS = cb?.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      cordBumpMap.wrapT = cb?.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      cordBumpMap.repeat.set(cb?.flipX ? -repB * (isWide ? 1 : 6) : repB * (isWide ? 1 : 6), cb?.flipY ? -repB : repB);
      cordBumpMap.offset.set((cb?.flipX ? 1 : 0), cb?.flipY ? 1 : 0);
      cordBumpMap.needsUpdate = true;
    }

    const cordBumpSign = config.cordBumpInvert ? -1 : 1;
    const cordBumpStrength = THREE.MathUtils.clamp(config.cordBumpScale ?? 0.7, 0, 2.5);

    const cordMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        name: 'خامة الخيط / الشريط',
        color: new THREE.Color(
          cordTexMap ? config.cordColorHex || '#FFFFFF' : config.cordColorHex || '#3B181B'
        ),
        map: cordTexMap ?? undefined,
        roughness: isWide ? 0.82 : 0.62,
        metalness: 0.0,
        sheen: isWide ? 0.25 : 0.42,
        sheenRoughness: 0.6,
        ...(cordBumpMap && cordBumpStrength > 0.001
          ? { bumpMap: cordBumpMap, bumpScale: 0.06 * cordBumpStrength * cordBumpSign }
          : isWide && reliefTex
            ? isNormalMap
              ? {
                  normalMap: reliefTex,
                  normalScale: new THREE.Vector2(normalStrength * 0.7, normalStrength * 0.7),
                }
              : { bumpMap: reliefTex, bumpScale: config.bumpScale * 0.85 * bumpInvertSign }
            : {}),
      })
    );

    // «الحزام بنفس جلد الغلاف»: a wide strap is cut from the cover leather — same colour image, colour and relief type
    let strapMat: THREE.Material = cordMat;
    if (isWide && config.strapMatchCover !== false) {
      const m = trackMat((partLeatherMats.front as THREE.MeshPhysicalMaterial).clone());
      m.name = 'حزام (جلد الغلاف)';
      m.vertexColors = false;
      // the closure panel still governs the strap: its own image and its relief layer override the cover's
      if (cordTexMap) {
        m.map = cordTexMap;
        m.color.set(config.cordColorHex || '#FFFFFF');
      }
      if (cordBumpMap && cordBumpStrength > 0.001) {
        m.normalMap = null;
        m.bumpMap = cordBumpMap;
        m.bumpScale = 0.06 * cordBumpStrength * cordBumpSign;
      }
      m.needsUpdate = true;
      strapMat = m;
    }

    // the clasp tab belongs to the closure: same material as the strap/cord, managed from «خامة وتضاريس الغالق»
    if (closureTabMesh) closureTabMesh.material = [strapMat, burnishedEdgeMat];

    const buildBandAtY = (yPos: number) => {
      const halfThick = isWide ? cordDia * 0.52 : cordRad * 0.96;
      const cordOnTopFlap = isTopExtraFlap && yPos > h * 0.5 - topFlapLen;
      const cordFlapZ = isSideExtraFlap ? flapExtraZ + flapContactDz : cordOnTopFlap ? flapExtraZ : 0;
      const zF = frontSurfaceLocalZ + cordFlapZ + dispLift - grooveSink + cordHeightLift + halfThick + (isSideExtraFlap ? 0.025 : 0);
      const zFSpineSide = frontSurfaceLocalZ + dispLift - grooveSink + cordHeightLift + halfThick;
      const zB = backOuterLocalZ - dispLift + grooveSink - cordHeightLift - halfThick;
      const rightEdgeX = isSideExtraFlap ? wrapHingeX : frontW + cordHeightLift + halfThick * 0.18;
      const spineWrapR = Math.max(0.12, spineOuterR * 1.1 + dispLift * 0.55 - grooveSink * 0.78 + cordHeightLift + halfThick);

      if (isWide) {
        // Front flat wide leather strap
        const fGeo = trackGeo(new THREE.BoxGeometry(rightEdgeX, strapW, cordDia));
        const fMesh = new THREE.Mesh(fGeo, strapMat);
        fMesh.position.set(rightEdgeX * 0.5, yPos, zF);
        fMesh.castShadow = true;
        fMesh.receiveShadow = true;
        cordGroup.add(fMesh);

        // Back flat wide leather strap (anchored to true back cover face in pivot space)
        const bGeo = trackGeo(new THREE.BoxGeometry(rightEdgeX, strapW, cordDia));
        const bMesh = new THREE.Mesh(bGeo, strapMat);
        bMesh.position.set(rightEdgeX * 0.5, yPos, zB);
        bMesh.castShadow = true;
        cordGroup.add(bMesh);

        // Right fore-edge curved bend hugging the exact wrap hinge outer curve
        const bendR = Math.max(0.1, (zF - zB) * 0.5);
        const sideBendGeo = trackGeo(
          new THREE.CylinderGeometry(bendR, bendR, strapW, 48, 1, false, 0, Math.PI)
        );
        if (isSideExtraFlap) {
          sideBendGeo.scale((wrapOuterApexR + halfThick) / Math.max(0.1, bendR), 1, 1);
        }
        const sideBend = new THREE.Mesh(sideBendGeo, strapMat);
        sideBend.position.set(rightEdgeX, yPos, (zF + zB) * 0.5);
        sideBend.castShadow = true;
        cordGroup.add(sideBend);

        // Left spine wrap curved bend centered at exact spineLocalZ
        const spBendGeo = trackGeo(
          new THREE.CylinderGeometry(spineWrapR, spineWrapR, strapW, 48, 1, false, 0, Math.PI)
        );
        spBendGeo.rotateY(Math.PI);
        const spBend = new THREE.Mesh(spBendGeo, strapMat);
        spBend.position.set(spineXOffset, yPos, spineLocalZ);
        spBend.castShadow = true;
        cordGroup.add(spBend);

        // Artisan keeper loop tucked near right third of the front cover
        const keeperGeo = trackGeo(
          new THREE.BoxGeometry(strapW * 0.42, strapW * 1.18, cordDia * 1.85)
        );
        const keeper = new THREE.Mesh(keeperGeo, strapMat);
        keeper.position.set(frontW * 0.72, yPos, zF + cordDia * 0.25);
        keeper.castShadow = true;
        cordGroup.add(keeper);
      } else {
        // Exact tight geometric closed loop hugging front cover/flap, curved right fore-edge wrap hinge, back cover & curved spine
        const pts: THREE.Vector3[] = [];
        const hasFlap = isSideExtraFlap && flapW > 0.1;
        const flapRightX = isSideExtraFlap ? wrapHingeX : frontW;
        const flapLeftX = flapRightX - flapW;

        // 1. Front face segment from spine tangent across cover (and smoothly stepping onto trifold flap)
        const frontSegs = 24;
        for (let i = 0; i <= frontSegs; i++) {
          const x = spineXOffset + (flapRightX - spineXOffset) * (i / frontSegs);
          let z = zF;
          if (hasFlap && x < flapLeftX) {
            const t = THREE.MathUtils.clamp((x - spineXOffset) / Math.max(0.2, flapLeftX - spineXOffset), 0, 1);
            z = THREE.MathUtils.lerp(zFSpineSide, zF, Math.pow(t, 0.85));
          }
          pts.push(new THREE.Vector3(x, yPos, z));
        }

        // 2. Tight right fore-edge curve hugging the exact outer squircle profile of the wrap hinge
        const rightMidZ = (zF + zB) * 0.5;
        const rightHalfZ = Math.max(0.1, (zF - zB) * 0.5);
        const rightArcX = isSideExtraFlap
          ? wrapOuterApexR + dispLift * 0.4 - grooveSink * 0.65 + cordHeightLift + halfThick
          : Math.min(0.28, Math.max(0.08, cordHeightLift + halfThick * 1.15));
        const rightArcSegs = 20;
        for (let i = 1; i < rightArcSegs; i++) {
          const ang = Math.PI * 0.5 - (i / rightArcSegs) * Math.PI; // +π/2 → -π/2
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const px = flapRightX + (isSideExtraFlap ? Math.pow(Math.max(0, ca), 0.88) : ca) * rightArcX;
          const pz = rightMidZ + (isSideExtraFlap ? Math.sign(sa) * Math.pow(Math.abs(sa), 0.94) : sa) * rightHalfZ;
          pts.push(new THREE.Vector3(px, yPos, pz));
        }

        // 3. Back cover face segment (flush across back cover to spine tangent)
        const backRightX = isSideExtraFlap ? wrapHingeX : Math.min(frontW, w);
        const backSegs = 20;
        for (let i = 0; i <= backSegs; i++) {
          const t = i / backSegs;
          const x = backRightX + (spineXOffset - backRightX) * t;
          pts.push(new THREE.Vector3(x, yPos, zB));
        }

        // 4. Curved spine wrap semicircle centered at (spineXOffset, spineLocalZ)
        const spineArcSegs = 16;
        const spRadZ = Math.max(spineWrapR, (zFSpineSide - zB) * 0.5);
        const spCenterZ = (zFSpineSide + zB) * 0.5;
        for (let i = 1; i < spineArcSegs; i++) {
          const ang = -Math.PI * 0.5 + (i / spineArcSegs) * Math.PI; // -π/2 → +π/2
          const px = spineXOffset - Math.cos(ang) * spineWrapR;
          const pz = spCenterZ + Math.sin(ang) * spRadZ;
          pts.push(new THREE.Vector3(px, yPos, pz));
        }

        const loopCurve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.25);
        // «كرّر التضاريس بمقدار طوله»: the rope image keeps its own proportions along the cord (its height = the cord's
        // diameter), repeated as many times as the cord is long — and the cord is meshed finely enough that the twists
        // are real highs and lows in its surface, not just shading
        const byLen = Boolean(cordBumpMap && config.cordBumpRepeatByLength);
        const cordLen = loopCurve.getLength();
        let reps = 1;
        if (byLen && cordBumpMap) {
          const im = cordBumpMap.image as { width?: number; height?: number } | undefined;
          // the image holds the strands' middle band (≈64% of the rope's height), stretched 30% along the cord
          const aspect = im?.width && im?.height ? im.width / im.height : 17;
          reps = Math.max(1, Math.round(cordLen / Math.max(1e-4, aspect * cordRad * 2 * 0.64 * 1.3)));
          // mirrored round the cord: the two edges of the band meet themselves, so the surface closes with no seam
          cordBumpMap.wrapT = THREE.MirroredRepeatWrapping;
          cordBumpMap.repeat.set(reps, 2);
          cordBumpMap.offset.set(0, 0);
          cordBumpMap.needsUpdate = true;
        }
        const tubularSegs = byLen ? Math.min(18000, Math.max(440, Math.round(cordLen / (cordRad * 0.175)))) : 220;
        const tubeGeo = trackGeo(new THREE.TubeGeometry(loopCurve, tubularSegs, cordRad, byLen ? 48 : 28, true));
        let tubeMat: THREE.Material = cordMat;
        if (byLen && cordBumpMap) {
          const dm = trackMat((cordMat as THREE.MeshPhysicalMaterial).clone()); // displaced copy for the rope only
          tubeMat = dm;
          dm.displacementMap = cordBumpMap;
          dm.displacementScale = cordRad * 0.6 * Math.max(0.3, cordBumpStrength);
          dm.displacementBias = -cordRad * 0.3 * Math.max(0.3, cordBumpStrength);
          dm.bumpScale = 0.2 * cordBumpStrength * cordBumpSign;
          // the grooves between the strands sit in shadow: the same image darkens them, so the twist reads clearly
          dm.aoMap = cordBumpMap;
          dm.aoMapIntensity = 0.8;
          dm.needsUpdate = true;
        }
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        tubeMesh.name = 'BookCordLoop';
        tubeMesh.castShadow = true;
        tubeMesh.receiveShadow = true;
        cordGroup.add(tubeMesh);

        // Spine center grommet seated flush directly on the curved spine apex at exact spineLocalZ
        const centerEye = buildEyeletNode(cordRad * 1.75, cordRad * 0.62, hardwareMat, darkBoreMat);
        const gx = spineXOffset - (spineOuterR + dispLift * 0.55 + 0.006);
        centerEye.position.set(gx, yPos, spineLocalZ);
        centerEye.lookAt(gx - 1, yPos, spineLocalZ);
        cordGroup.add(centerEye);
      }
    };

    if (config.cordStyle === 'double-cord') {
      buildBandAtY(cordCenterY + 0.14);
      buildBandAtY(cordCenterY - 0.14);
    } else {
      buildBandAtY(cordCenterY);
    }
  }
  frontCoverPivot.add(cordGroup);

  // ── 7. MOUNTED CHARMS GROUP (attached to frontCoverPivot OR root for spine eyelets) ──
  const mountedCharmsGroup = new THREE.Group();
  mountedCharmsGroup.name = 'BookMountedCharms';
  root.add(mountedCharmsGroup);

  const frontCoverSurfaceZ = innerHalfT + frontSurfaceLocalZ + flapExtraZ;
  const cordSurfaceZ = innerHalfT + cordFrontZ;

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
          anchor.position.x + xRatio * 0.6,
          anchor.position.y - 0.68 + yMm,
          anchor.position.z + zMm + 0.06
        ),
        rotation: new THREE.Euler(0, -0.18, THREE.MathUtils.degToRad(item.rotationDeg)),
      };
    }

    const localX = frontW * (0.5 + xRatio);
    let localY = cordCenterY + yMm;
    let localZ = frontSurfaceLocalZ + flapExtraZ + zMm;

    if (item.attachMode === 'cord-dual') {
      // Straddles the horizontal cord right along its center axis
      localY = cordCenterY + yMm;
      localZ = cordFrontZ + 0.095 + zMm;
    } else if (item.attachMode === 'cord-top') {
      // Aligns the top jump-ring hole right onto the stretched horizontal cord so the charm hangs naturally below it
      const userScale = THREE.MathUtils.clamp(item.scalePercent, 25, 220) / 100;
      const bailDrop =
        item.starterKind === 'leaf-gold'
          ? 0.65 * 1.38 * userScale
          : item.starterKind === 'medallion-silver'
            ? 0.54 * 1.38 * userScale
            : 0.72 * userScale;
      localY = cordCenterY - bailDrop + yMm;
      localZ = cordFrontZ + 0.008 + zMm;
    } else {
      // cover-pin: mounted flush anywhere on the front leather cover above raised relief
      localY = yMm;
      localZ = frontSurfaceLocalZ + flapExtraZ + dispLift + 0.068 + zMm;
    }

    return {
      parent: frontCoverPivot,
      position: new THREE.Vector3(localX, localY, localZ),
      rotation: new THREE.Euler(0, 0, THREE.MathUtils.degToRad(item.rotationDeg)),
    };
  };

  // springy settle: scale only the cord-pull part of every deformed surface (1 = the built, final state)
  const tensionGeos: THREE.BufferGeometry[] = [];
  root.traverse((n) => {
    const g = (n as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (g && g.userData && g.userData.tensionDelta && !tensionGeos.includes(g)) tensionGeos.push(g);
  });
  const tensionFinal = tensionGeos.map((g) => Float32Array.from(g.getAttribute('position').array as Float32Array));
  const setTensionScale = (k: number) => {
    tensionGeos.forEach((g, gi) => {
      const pos = g.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array, fin = tensionFinal[gi], dz = g.userData.tensionDelta as Float32Array;
      const ax = g.userData.tensionAxis as number;
      for (let i = 0; i < pos.count; i++) arr[i * 3 + ax] = fin[i * 3 + ax] + dz[i] * (k - 1);
      pos.needsUpdate = true;
      g.computeVertexNormals();
    });
  };

  // persistent part IDs: the same logical part gets the same id on every rebuild (name + its order among namesakes),
  // so selections, edits and undo refer to parts by id — never by the mesh object, which is replaced each build
  {
    const seen = new Map<string, number>();
    root.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const base = o.name || 'part';
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      o.userData.partId = n > 1 ? `${base}#${n}` : base;
    });
  }
  (globalThis as unknown as { __bookBuilds?: number }).__bookBuilds = ((globalThis as unknown as { __bookBuilds?: number }).__bookBuilds ?? 0) + 1;

  const paintableMeshes: THREE.Mesh[] = [frontPanelMesh, backPanelMesh, spineMesh];
  frontCoverPivot.traverse((n) => {
    if (n instanceof THREE.Mesh && n.name === 'BookTrifoldOverlapFlap') {
      paintableMeshes.push(n);
    }
  });

  return {
    root,
    frontCoverPivot,
    mountedCharmsGroup,
    paintableMeshes,
    outerLeatherMaterial: outerLeatherMat,
    frontCoverSurfaceZ,
    cordSurfaceZ,
    cordCenterY,
    bookWidth: w,
    bookHeight: h,
    bookThickness: thick,
    frontCoverWidth: frontW,
    setTensionScale,
    spineEyeletAnchors,
    getMountedCharmWorldAnchor,
    dispose: () => {
      // everything this build created — tracked, or made inside helpers (stitch shadows, needle holes, alpha maps…)
      // and only reachable through the scene graph. Shared things are left alone: the loader's texture cache
      // (reused by the next build) and medals mounted on the book (their meshes belong to the medal library).
      const geos = new Set<THREE.BufferGeometry>(ownedGeos);
      const mats = new Set<THREE.Material>(ownedMats);
      const texs = new Set<THREE.Texture>(ownedTexs);
      const cached = new Set<THREE.Texture>(textureCache.values());
      // precision-relief maps are owned by the studio and reused by the next build
      [precisionNormalMap, precisionHeightMap, precisionRoughMap, precisionAoMap].forEach((t) => { if (t) cached.add(t); });
      const walk = (o: THREE.Object3D) => {
        if (o.userData?.__isMountedCharmSlot) return;
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          if (m.geometry) geos.add(m.geometry);
          (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => {
            if (!mt) return;
            mats.add(mt);
            const rec = mt as unknown as Record<string, unknown>;
            for (const k in rec) {
              const t = rec[k] as THREE.Texture | undefined;
              if (t && (t as THREE.Texture).isTexture) texs.add(t);
            }
          });
        }
        o.children.forEach(walk);
      };
      walk(root);
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => { if (!cached.has(t)) t.dispose(); });
    },
  };
}
