import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  BookOpen,
  Camera,
  Code2,
  Download,
  Eye,
  EyeOff,
  Gem,
  Grid3X3,
  ImagePlus,
  Layers,
  Link2,
  Magnet,
  Mountain,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Ribbon,
  SquareDashedBottom,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  DEFAULT_STRAP_DIMS,
  LEATHER_PALETTES,
  METAL_BODY_PALETTES,
  METAL_PRESETS,
  ORIGINAL_REFERENCE_SRC,
  PROCEDURAL_LAYERS,
  SCULPT_LAYERS,
  STRAP_STYLES,
  type CameraPresetId,
  type LeatherPalette,
  type MaterialEdition,
  type MetalBodyPalette,
  type MetalId,
  type ProceduralLayerId,
  type SculptLayerId,
  type StrapDimensions,
  type StrapStyleId,
} from '../data/keychainConfig';
import { buildKeychain, type KeychainAssembly } from '../three/buildKeychain';
import {
  buildSculptedKeychainFromImage,
  loadImageElement,
  MAX_SCULPT_POLYGONS,
  MIN_SCULPT_POLYGONS,
  type SculptColorMode,
  type SculptedKeychain,
} from '../three/imageSculptBuilder';
import {
  createContactShadowTexture,
  createLeatherReliefMaps,
  createTravertineTexture,
  DEFAULT_CALLIGRAPHY_OPTIONS,
  DEFAULT_RELIEF_CONFIG,
  downloadReliefCanvasAsPng,
  KEYCHAIN_UNITS_PER_MM,
  type CalligraphyCutDepth,
  type HeartCalligraphyOptions,
  type LeatherReliefMaps,
  type ReliefMapConfig,
  type ReliefMapMode,
} from '../three/leatherTextures';
import {
  DEFAULT_BACK_PIN_OPTIONS,
  type BackPinOptions,
  type BackPinStyle,
} from '../three/backPin';
import {
  DEFAULT_BOOK_CORD_OPTIONS,
  type BookCordAttachMode,
  type BookCordOpeningType,
  type BookCordOptions,
  type BookCordType,
} from '../three/bookCord';
import {
  computeChainLinkLayout,
  DEFAULT_CHAIN_DIMS,
  type ChainDimensions,
} from '../three/roundChain';
import {
  computeObjectMeshStats,
  exportObjectToCodeFile,
  exportObjectToGLB,
  exportObjectToOBJ,
  type MeshStats,
} from '../three/meshStats';
import { BUMP_MAP_LIBRARY, type BookConfig, type MountedCharmItem } from '../data/bookPresets';
import { buildBookModel, BOOK_UNITS_PER_MM, type BuiltBookAssembly } from '../three/buildBookModel';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { saveMedal, listMedals, deleteMedal, MEDAL_LIBRARY_EVENT, type MedalLibraryItem } from '../medalLibrary';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { findLayerGaps } from '../three/layerGaps';
import { applySmartShade } from '../three/smartShade';
import { auditScene } from '../three/sceneAudit';

export interface MountedMedallionPayload {
  nameAr: string;
  object3D: THREE.Group;
  previewDataUrl?: string;
  recommendedAttach: 'cord-dual' | 'cord-top' | 'cover-pin';
  openingType: 'hole' | 'slit';
  /** mounting options chosen in the designer («خيارات التركيب») */
  offsetXRatio?: number;
  offsetYMm?: number;
  scalePercent?: number;
  /** «شريط الميدالية بدل شريط الكتاب»: the book's own strap/cord is taken off */
  replaceBookStrap?: boolean;
}

type MountAttach = 'cord-dual' | 'cord-top' | 'cover-pin';

interface InteractiveViewer3DProps {
  palette: LeatherPalette;
  onSelectPalette: (palette: LeatherPalette) => void;
  metalId: MetalId;
  onSelectMetal: (metalId: MetalId) => void;
  initialMode?: 'procedural' | 'sculpted';
  initialImageUrl?: string | null;
  initialImageName?: string | null;
  activeBookName?: string;
  onMountToBook?: (payload: MountedMedallionPayload) => void;
  /** the active book, for «إظهار الكتاب» */
  bookConfig?: BookConfig;
}

type StudioMode = 'procedural' | 'sculpted';

/**
 * Computes the exact Z offset delta needed to snap a layer magnetically flush against
 * the nearest visible neighbor in front (+Z) or behind (-Z) using real Box3 bounds.
 */
function computeMagneticSnapDeltaZ<T extends string>(
  root: THREE.Object3D,
  layerMap: Record<T, THREE.Object3D>,
  targetId: T,
  deletedMap: Record<T, boolean>,
  direction: 'front' | 'back'
): { deltaZ: number; neighborId: T } | null {
  const targetObj = layerMap[targetId];
  if (!targetObj || deletedMap[targetId]) return null;

  const prevRotX = root.rotation.x;
  const prevRotY = root.rotation.y;
  const prevRotZ = root.rotation.z;
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);

  const box = new THREE.Box3();
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const localBox = new THREE.Box3();

  const measureZ = (obj: THREE.Object3D) => {
    box.setFromObject(obj);
    if (box.isEmpty()) return null;
    localBox.copy(box).applyMatrix4(invRoot);
    return { minZ: localBox.min.z, maxZ: localBox.max.z };
  };

  const myBounds = measureZ(targetObj);
  if (!myBounds) {
    root.rotation.set(prevRotX, prevRotY, prevRotZ);
    root.updateMatrixWorld(true);
    return null;
  }

  let bestDelta: number | null = null;
  let bestNeighbor: T | null = null;

  const ids = Object.keys(layerMap) as T[];
  const others: Array<{ id: T; minZ: number; maxZ: number }> = [];
  for (const id of ids) {
    if (id === targetId || deletedMap[id]) continue;
    const obj = layerMap[id];
    if (!obj || !obj.visible) continue;
    const b = measureZ(obj);
    if (b) others.push({ id, minZ: b.minZ, maxZ: b.maxZ });
  }

  root.rotation.set(prevRotX, prevRotY, prevRotZ);
  root.updateMatrixWorld(true);

  if (direction === 'front') {
    // Pass 1: Nearest layer strictly ahead (snap my front flush to neighbor's back)
    let minGap = Infinity;
    for (const o of others) {
      if (o.minZ >= myBounds.maxZ - 0.015) {
        const gap = o.minZ - myBounds.maxZ;
        if (gap < minGap) {
          minGap = gap;
          bestDelta = gap;
          bestNeighbor = o.id;
        }
      }
    }
    // Pass 2: If overlapping, snap my front flush to nearest front surface ahead
    if (bestNeighbor === null) {
      let minAdv = Infinity;
      for (const o of others) {
        if (o.maxZ > myBounds.maxZ + 0.005) {
          const adv = o.maxZ - myBounds.maxZ;
          if (adv < minAdv) {
            minAdv = adv;
            bestDelta = adv;
            bestNeighbor = o.id;
          }
        }
      }
    }
  } else {
    // Pass 1: Nearest layer strictly behind (snap my back flush to neighbor's front)
    let minGap = Infinity;
    for (const o of others) {
      if (o.maxZ <= myBounds.minZ + 0.015) {
        const gap = myBounds.minZ - o.maxZ;
        if (gap < minGap) {
          minGap = gap;
          bestDelta = o.maxZ - myBounds.minZ;
          bestNeighbor = o.id;
        }
      }
    }
    // Pass 2: If overlapping, snap my back flush to nearest back surface behind
    if (bestNeighbor === null) {
      let minRetreat = Infinity;
      for (const o of others) {
        if (o.minZ < myBounds.minZ - 0.005) {
          const retreat = myBounds.minZ - o.minZ;
          if (retreat < minRetreat) {
            minRetreat = retreat;
            bestDelta = o.minZ - myBounds.minZ;
            bestNeighbor = o.id;
          }
        }
      }
    }
  }

  if (bestNeighbor === null || bestDelta === null) return null;
  return { deltaZ: bestDelta, neighborId: bestNeighbor };
}

const DEFAULT_PROC_OFFSETS: Record<ProceduralLayerId, number> = {
  backPlate: 0,
  heartScallop: 0,
  heartPuff: 0,
  stitchesAndBeads: 0,
  skylineBack: 0,
  skylineFront: 0,
  strapGroup: 0,
  hardwareGroup: 0,
};

const DEFAULT_SCULPT_OFFSETS: Record<SculptLayerId, number> = {
  front: 0,
  back: 0,
  side: 0,
  strap: 0,
};

const DEFAULT_PROC_THICKNESS: Record<ProceduralLayerId, number> = {
  backPlate: 1,
  heartScallop: 1,
  heartPuff: 1,
  stitchesAndBeads: 1,
  skylineBack: 1,
  skylineFront: 1,
  strapGroup: 1,
  hardwareGroup: 1,
};

const DEFAULT_SCULPT_THICKNESS: Record<SculptLayerId, number> = {
  front: 1,
  back: 1,
  side: 1,
  strap: 1,
};

const DEFAULT_PROC_SCALES: Record<ProceduralLayerId, number> = {
  backPlate: 100,
  heartScallop: 100,
  heartPuff: 100,
  stitchesAndBeads: 100,
  skylineBack: 100,
  skylineFront: 100,
  strapGroup: 100,
  hardwareGroup: 100,
};

const DEFAULT_SCULPT_SCALES: Record<SculptLayerId, number> = {
  front: 100,
  back: 100,
  side: 100,
  strap: 100,
};

const DEFAULT_PROC_BOOL: Record<ProceduralLayerId, boolean> = {
  backPlate: false,
  heartScallop: false,
  heartPuff: false,
  stitchesAndBeads: false,
  skylineBack: false,
  skylineFront: false,
  strapGroup: false,
  hardwareGroup: false,
};

const DEFAULT_SCULPT_BOOL: Record<SculptLayerId, boolean> = {
  front: false,
  back: false,
  side: false,
  strap: false,
};

function buildDefaultProcColors(pal: LeatherPalette, metalHex: string): Record<ProceduralLayerId, string> {
  return {
    backPlate: pal.edgeHex,
    heartScallop: pal.heartDarkHex,
    heartPuff: pal.heartHex,
    stitchesAndBeads: pal.stitchHex,
    skylineBack: pal.skylinePrimaryHex,
    skylineFront: pal.skylineSecondaryHex,
    strapGroup: pal.heartHex,
    hardwareGroup: metalHex,
  };
}

function buildDefaultSculptColors(pal: LeatherPalette, metalHex: string, strapStyle: StrapStyleId): Record<SculptLayerId, string> {
  return {
    front: '#ffffff',
    back: pal.edgeHex,
    side: pal.edgeHex,
    strap: strapStyle === 'clasp' || strapStyle === 'round-chain' ? metalHex : pal.heartHex,
  };
}

function buildDefaultMetalProcColors(mp: MetalBodyPalette, metalHex: string): Record<ProceduralLayerId, string> {
  return {
    backPlate: mp.backPlateHex,
    heartScallop: mp.heartScallopHex,
    heartPuff: mp.heartPuffHex,
    stitchesAndBeads: mp.stitchHex,
    skylineBack: mp.skylinePrimaryHex,
    skylineFront: mp.skylineSecondaryHex,
    strapGroup: mp.heartPuffHex,
    hardwareGroup: metalHex,
  };
}

function buildDefaultMetalSculptColors(mp: MetalBodyPalette, metalHex: string): Record<SculptLayerId, string> {
  return {
    front: mp.heartPuffHex,
    back: mp.backPlateHex,
    side: mp.edgeHex,
    strap: metalHex,
  };
}

// Pre-allocated scratch helpers to keep the render loop GC-free
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function ParametricMmControl({
  label,
  value,
  min,
  sliderMin,
  sliderMaxBase,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  sliderMin: number;
  sliderMaxBase: number;
  step: number;
  onChange: (nextVal: number) => void;
}) {
  const [draft, setDraft] = useState<string>(() => String(Number(value.toFixed(2))));

  useEffect(() => {
    const parsed = parseFloat(draft);
    if (!Number.isFinite(parsed) || Math.abs(parsed - value) > 1e-4) {
      setDraft(String(Number(value.toFixed(2))));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const sliderMax = Math.max(sliderMaxBase, Math.ceil(value));

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#1C1917] whitespace-nowrap">
          {label}
        </span>
        <div className="flex items-center gap-1 rounded-lg border border-[#1C1917]/15 bg-white px-1.5 py-0.5">
          <input
            type="number"
            inputMode="decimal"
            aria-label={`${label} بالمليمتر`}
            min={min}
            step={step}
            value={draft}
            onChange={(e) => {
              const raw = e.target.value;
              setDraft(raw);
              const parsed = parseFloat(raw);
              if (Number.isFinite(parsed) && parsed >= min) {
                onChange(parsed);
              }
            }}
            onBlur={() => {
              const parsed = parseFloat(draft);
              if (!Number.isFinite(parsed) || parsed < min) {
                const clamped = Math.max(min, value);
                setDraft(String(Number(clamped.toFixed(2))));
                onChange(clamped);
              }
            }}
            className="w-16 bg-transparent text-left text-[11px] font-semibold text-[#1C1917] tabular-nums outline-none"
          />
          <span className="text-[10px] text-[#78716C] shrink-0">مم</span>
        </div>
      </div>
      <input
        type="range"
        aria-label={`شريط ${label}`}
        min={sliderMin}
        max={sliderMax}
        step={step}
        value={Math.min(Math.max(value, sliderMin), sliderMax)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider w-full"
      />
    </div>
  );
}

export function InteractiveViewer3D({
  palette,
  onSelectPalette,
  metalId,
  onSelectMetal,
  initialMode = 'procedural',
  initialImageUrl = null,
  initialImageName = null,
  activeBookName,
  onMountToBook,
  bookConfig,
}: InteractiveViewer3DProps) {
  // «إظهار الكتاب وخيارات التركيب»
  // the book comes along into the medal stage, so the medal is designed to fit how it will be mounted
  const [showBook, setShowBook] = useState(true);
  const [mountOpts, setMountOpts] = useState<{
    attach: MountAttach | 'auto'; x: number; y: number; scale: number;
    replaceStrap: boolean; noRings: boolean; hangRing: boolean;
  }>({
    attach: 'auto',
    x: 0,
    y: 0,
    scale: 100,
    replaceStrap: false,
    noRings: false,
    hangRing: false,
  });
  const [strapNone, setStrapNone] = useState(false);
  // «الريزن»: glass-like cast resin with a chosen tint and tint strength
  const [darkStage, setDarkStage] = useState(false);
  // «مقاس الشكل»: she picks the height in cm, the width follows in proportion (thickness unchanged)
  const [sizeCm, setSizeCm] = useState<{ on: boolean; h: number }>({ on: false, h: 6 });
  const [sizeInfo, setSizeInfo] = useState<{ wCm: number; hCm: number } | null>(null);
  // «الظلال الذكية» (same idea as the book generator): hollows darken, ridges brighten, read from the relief
  const [smartShade, setSmartShade] = useState<{ on: boolean; str: number }>({ on: false, str: 100 });
  // «تغميق وحرق الحواف والتفاصيل» — strongest look on brown leathers
  const [burnEdges, setBurnEdges] = useState<{ on: boolean; str: number }>({ on: false, str: 70 });
  const [medalLib, setMedalLib] = useState<MedalLibraryItem[]>([]);
  // «مكتبة القوالب»: a base shape the medal is mounted on (puffed heart / puffed square)
  const [template, setTemplate] = useState<{ id: 'none' | 'puffy-heart' | 'puffy-square'; color: string; pad: number }>({
    id: 'none',
    color: '#C8141E',
    pad: 18,
  });
  useEffect(() => {
    const load = () => listMedals().then(setMedalLib).catch(() => setMedalLib([]));
    load();
    window.addEventListener(MEDAL_LIBRARY_EVENT, load);
    return () => window.removeEventListener(MEDAL_LIBRARY_EVENT, load);
  }, []);
  const [resin, setResin] = useState<{ on: boolean; color: string; opacity: number }>({ on: false, color: '#E9A6B8', opacity: 45 });
  const [gapReport, setGapReport] = useState<string | null>(null);
  // «إخفاء» a layer without deleting it
  const [hiddenLayers, setHiddenLayers] = useState<Record<string, boolean>>({});
  const gapFixRef = useRef(false);
  const bookPreviewRef = useRef<{ group: THREE.Group; M: THREE.Matrix4; built: BuiltBookAssembly } | null>(null);
  const activeRootFnRef = useRef<() => THREE.Object3D | null>(() => null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const viewCamRef = useRef<THREE.PerspectiveCamera | null>(null);
  const viewControlsRef = useRef<OrbitControls | null>(null);
  const preBookViewRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const strapFileInputRef = useRef<HTMLInputElement | null>(null);
  const reliefFileInputRef = useRef<HTMLInputElement | null>(null);

  const [studioMode, setStudioMode] = useState<StudioMode>(initialMode);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [explode, setExplode] = useState(0);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('angle');
  const [autoSwing, setAutoSwing] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  // Material edition: Natural Leather vs Gold & Silver Metals (straps auto-convert to circular chains)
  const [materialEdition, setMaterialEdition] = useState<MaterialEdition>('leather');
  const [metalPaletteId, setMetalPaletteId] = useState<MetalBodyPalette['id']>('gold-21');
  const activeMetalPalette =
    METAL_BODY_PALETTES.find((mp) => mp.id === metalPaletteId) ?? METAL_BODY_PALETTES[0];
  const materialEditionRef = useRef<MaterialEdition>('leather');
  const metalPaletteRef = useRef<MetalBodyPalette>(METAL_BODY_PALETTES[0]);
  const lastLeatherStrapRef = useRef<StrapStyleId>('luggage-loop');

  // Leather strap head type + optional image ONLY for the strap
  const [strapStyle, setStrapStyle] = useState<StrapStyleId>('luggage-loop');
  const [strapImageUrl, setStrapImageUrl] = useState<string | null>(null);
  const [strapImageName, setStrapImageName] = useState<string | null>(null);
  const strapImageObjRef = useRef<HTMLImageElement | null>(null);
  const strapUrlToRevokeRef = useRef<string | null>(null);

  // Unbounded parametric strap dimensions in millimeters (stretchable narrow band only)
  const [strapDims, setStrapDims] = useState<StrapDimensions>(() => ({
    ...DEFAULT_STRAP_DIMS['luggage-loop'],
  }));
  const strapDimsRef = useRef<StrapDimensions>({
    ...DEFAULT_STRAP_DIMS['luggage-loop'],
  });

  // Unbounded parametric interlocking circular chain dimensions (metal edition / round-chain style)
  const [chainDims, setChainDims] = useState<ChainDimensions>(() => ({
    ...DEFAULT_CHAIN_DIMS,
  }));
  const chainDimsRef = useRef<ChainDimensions>({ ...DEFAULT_CHAIN_DIMS });
  const chainLinkCount = computeChainLinkLayout(chainDims).linkCount;

  // Independent per-layer distance (Z offset), color, delete, thickness & cavity controls
  const activeMetal = METAL_PRESETS.find((m) => m.id === metalId) ?? METAL_PRESETS[0];
  const [procOffsets, setProcOffsets] = useState<Record<ProceduralLayerId, number>>(DEFAULT_PROC_OFFSETS);
  const [procColors, setProcColors] = useState<Record<ProceduralLayerId, string>>(() =>
    buildDefaultProcColors(palette, activeMetal.colorHex)
  );
  const [procThickness, setProcThickness] = useState<Record<ProceduralLayerId, number>>(DEFAULT_PROC_THICKNESS);
  const [procScales, setProcScales] = useState<Record<ProceduralLayerId, number>>(DEFAULT_PROC_SCALES);
  const [procDeleted, setProcDeleted] = useState<Record<ProceduralLayerId, boolean>>(DEFAULT_PROC_BOOL);
  const [procCavity, setProcCavity] = useState<Record<ProceduralLayerId, boolean>>(DEFAULT_PROC_BOOL);

  const [sculptOffsets, setSculptOffsets] = useState<Record<SculptLayerId, number>>(DEFAULT_SCULPT_OFFSETS);
  const [sculptColors, setSculptColors] = useState<Record<SculptLayerId, string>>(() =>
    buildDefaultSculptColors(palette, activeMetal.colorHex, 'luggage-loop')
  );
  const [sculptThickness, setSculptThickness] = useState<Record<SculptLayerId, number>>(DEFAULT_SCULPT_THICKNESS);
  const [sculptScales, setSculptScales] = useState<Record<SculptLayerId, number>>(DEFAULT_SCULPT_SCALES);
  const [sculptDeleted, setSculptDeleted] = useState<Record<SculptLayerId, boolean>>(DEFAULT_SCULPT_BOOL);
  const [sculptCavity, setSculptCavity] = useState<Record<SculptLayerId, boolean>>(DEFAULT_SCULPT_BOOL);

  // Free vertical strap position offset in mm (0 = default attachment, - = down, + = up)
  const [strapOffsetYMm, setStrapOffsetYMm] = useState<number>(0);
  const strapOffsetYMmRef = useRef<number>(0);

  // Image-to-3D sculpting parameters (open range up to 1,000,000 polygons)
  const [sourceImageUrl, setSourceImageUrl] = useState<string>(
    initialImageUrl || ORIGINAL_REFERENCE_SRC
  );
  const [sourceImageName, setSourceImageName] = useState<string>(
    initialImageName || 'التصميم الأصلي'
  );
  const [targetPolygons, setTargetPolygons] = useState<number>(6500);
  const [reliefStrength, setReliefStrength] = useState<number>(0.65);
  const [bgThreshold, setBgThreshold] = useState<number>(0.12);
  const [invertRelief, setInvertRelief] = useState<boolean>(false);
  const [sculptColorMode, setSculptColorMode] = useState<SculptColorMode>('photo');
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [isBuildingSculpt, setIsBuildingSculpt] = useState<boolean>(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  // Exact live mesh polygon & vertex stats
  const [proceduralStats, setProceduralStats] = useState<MeshStats>({ triangles: 0, vertices: 0 });
  const [sculptStats, setSculptStats] = useState<MeshStats>({ triangles: 0, vertices: 0 });

  // Physically calibrated 1024×1024 leather relief heightmap state (default: -0.10 mm .. +0.20 mm)
  const [reliefConfig, setReliefConfig] = useState<ReliefMapConfig>(DEFAULT_RELIEF_CONFIG);
  const [applyPhysicalDisplacement, setApplyPhysicalDisplacement] = useState<boolean>(true);
  const [reliefHeightPreview, setReliefHeightPreview] = useState<string | null>(null);
  const [reliefNormalPreview, setReliefNormalPreview] = useState<string | null>(null);
  const [customReliefName, setCustomReliefName] = useState<string | null>(null);
  const reliefMapsRef = useRef<LeatherReliefMaps | null>(null);
  const customReliefImgRef = useRef<HTMLImageElement | null>(null);
  const reliefConfigRef = useRef<ReliefMapConfig>(DEFAULT_RELIEF_CONFIG);
  const applyDispRef = useRef<boolean>(true);

  // Arabic calligraphy with diacritics (harakat) — debossing is strictly opt-in via checkbox
  const [calligraphy, setCalligraphy] = useState<HeartCalligraphyOptions>(() => ({
    ...DEFAULT_CALLIGRAPHY_OPTIONS,
    lines: [...DEFAULT_CALLIGRAPHY_OPTIONS.lines] as [string, string, string],
  }));

  // Back mounting pin/stud for attaching the leather piece to a notebook cover (default: 10 mm = 1 cm from top)
  const [backPin, setBackPin] = useState<BackPinOptions>(() => ({
    ...DEFAULT_BACK_PIN_OPTIONS,
  }));
  const backPinRef = useRef<BackPinOptions>(DEFAULT_BACK_PIN_OPTIONS);

  // Stretched notebook-cover cord / wide leather band & hole/slit charm suspension
  const [bookCord, setBookCord] = useState<BookCordOptions>(() => ({
    ...DEFAULT_BOOK_CORD_OPTIONS,
  }));
  const bookCordRef = useRef<BookCordOptions>(DEFAULT_BOOK_CORD_OPTIONS);

  // Refs bridging React state into the single WebGL lifecycle without remounting
  const sceneRef = useRef<THREE.Scene | null>(null);
  const maxAnisoRef = useRef<number>(1);
  const assemblyRef = useRef<KeychainAssembly | null>(null);
  const sculptedRef = useRef<SculptedKeychain | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const activeObjectRef = useRef<THREE.Group | null>(null);
  const objectUrlToRevokeRef = useRef<string | null>(null);

  const studioModeRef = useRef<StudioMode>(initialMode);
  const paletteRef = useRef<LeatherPalette>(palette);
  const metalIdRef = useRef<MetalId>(metalId);
  const strapStyleRef = useRef<StrapStyleId>('luggage-loop');
  const explodeTargetRef = useRef(0);
  const autoSwingRef = useRef(true);
  const camTransitionRef = useRef<{
    active: boolean;
    pos: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    pos: CAMERA_PRESETS[1].position,
    target: CAMERA_PRESETS[1].target,
  });
  const requestRenderRef = useRef<(() => void) | null>(null);
  const captureRef = useRef<(() => void) | null>(null);

  // Keyboard shortcut 'H' to hide/show the bottom dock for unobstructed inspection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Revoke any uploaded object URLs on unmount
  useEffect(() => {
    return () => {
      if (objectUrlToRevokeRef.current) {
        URL.revokeObjectURL(objectUrlToRevokeRef.current);
      }
      if (strapUrlToRevokeRef.current) {
        URL.revokeObjectURL(strapUrlToRevokeRef.current);
      }
    };
  }, []);

  // Helper to rebuild the sculpted mesh when image or sliders change
  const rebuildSculptedMesh = () => {
    const scene = sceneRef.current;
    const img = loadedImageRef.current;
    if (!scene || !img) return;

    const metal = METAL_PRESETS.find((m) => m.id === metalIdRef.current) ?? METAL_PRESETS[0];
    const next = buildSculptedKeychainFromImage(
      img,
      {
        targetPolygons,
        reliefStrength,
        bgThreshold,
        invertRelief,
        colorMode: sculptColorMode,
        wireframe,
        strapStyle: strapStyleRef.current,
        strapDimensions: strapDimsRef.current,
        strapImage: strapImageObjRef.current,
        reliefMaps: reliefMapsRef.current ?? undefined,
        applyPhysicalDisplacement: applyDispRef.current,
        backPin: backPinRef.current,
        bookCord: bookCordRef.current,
        materialEdition: materialEditionRef.current,
        metalPalette: metalPaletteRef.current,
        chainDimensions: chainDimsRef.current,
      },
      paletteRef.current,
      metal,
      maxAnisoRef.current
    );

    // Re-apply current sculpted layer offsets, thickness, scale %, cavity, deletion, colors & strap position/dimensions
    (Object.keys(sculptOffsets) as SculptLayerId[]).forEach((lid) => {
      if (sculptOffsets[lid] !== 0) next.setLayerOffset(lid, sculptOffsets[lid]);
      if (sculptThickness[lid] !== 1) next.setLayerThickness(lid, sculptThickness[lid]);
      if (sculptScales[lid] !== 100) next.setLayerScale(lid, sculptScales[lid]);
      if (sculptCavity[lid]) next.setLayerCavity(lid, true);
      if (sculptDeleted[lid]) next.setLayerDeleted(lid, true);
    });
    if (strapOffsetYMmRef.current !== 0) {
      next.setStrapOffsetY(strapOffsetYMmRef.current * KEYCHAIN_UNITS_PER_MM);
    }
    next.setStrapDimensions(strapDimsRef.current);
    if (sculptColors.front !== '#ffffff') next.setLayerColor('front', sculptColors.front);
    next.setLayerColor('back', sculptColors.back);
    next.setLayerColor('side', sculptColors.side);
    if (!strapImageObjRef.current) {
      next.setLayerColor('strap', sculptColors.strap);
    }

    if (sculptedRef.current) {
      scene.remove(sculptedRef.current.root);
      sculptedRef.current.dispose();
    }
    sculptedRef.current = next;
    next.root.visible = studioModeRef.current === 'sculpted';
    scene.add(next.root);
    setSculptStats(next.stats);

    if (studioModeRef.current === 'sculpted') {
      activeObjectRef.current = next.root;
    }
    requestRenderRef.current?.();
  };

  // Load image whenever sourceImageUrl changes
  useEffect(() => {
    if (studioMode !== 'sculpted' && loadedImageRef.current) return;
    let cancelled = false;
    setIsBuildingSculpt(true);
    loadImageElement(sourceImageUrl)
      .then((img) => {
        if (cancelled) return;
        loadedImageRef.current = img;
        rebuildSculptedMesh();
        setIsBuildingSculpt(false);
      })
      .catch(() => {
        if (!cancelled) setIsBuildingSculpt(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceImageUrl, studioMode]);

  // Rebuild sculpted mesh live when sliders/toggles/strap/edition/displacement change (only while in sculpted mode)
  useEffect(() => {
    applyDispRef.current = applyPhysicalDisplacement;
    if (studioMode !== 'sculpted' || !loadedImageRef.current) return;
    rebuildSculptedMesh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetPolygons, reliefStrength, bgThreshold, invertRelief, sculptColorMode, wireframe, palette, metalId, strapStyle, applyPhysicalDisplacement, materialEdition, metalPaletteId, bookCord.enabled, bookCord.hideKeychainStrap]);

  // Regenerate 1024×1024 leather relief maps & push live to both procedural and sculpted meshes
  const syncReliefPreviews = (maps: LeatherReliefMaps) => {
    const thumb = document.createElement('canvas');
    thumb.width = 160;
    thumb.height = 160;
    const tCtx = thumb.getContext('2d')!;
    tCtx.drawImage(maps.heightCanvas, 0, 0, 160, 160);
    setReliefHeightPreview(thumb.toDataURL('image/png'));
    tCtx.drawImage(maps.normalCanvas, 0, 0, 160, 160);
    setReliefNormalPreview(thumb.toDataURL('image/png'));
  };

  useEffect(() => {
    reliefConfigRef.current = reliefConfig;
    if (!sceneRef.current) return; // Initial maps are created on WebGL mount

    const nextMaps = createLeatherReliefMaps(
      reliefConfig,
      maxAnisoRef.current,
      customReliefImgRef.current
    );
    const oldMaps = reliefMapsRef.current;
    reliefMapsRef.current = nextMaps;

    assemblyRef.current?.updateReliefMaps(nextMaps);
    if (studioModeRef.current === 'sculpted' && loadedImageRef.current && applyDispRef.current) {
      rebuildSculptedMesh();
    } else {
      sculptedRef.current?.updateReliefMaps(nextMaps);
    }
    syncReliefPreviews(nextMaps);
    if (oldMaps) {
      oldMaps.dispose();
    }
    requestRenderRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reliefConfig]);

  // Push Arabic calligraphy & optional debossing settings live to the heart face
  useEffect(() => {
    assemblyRef.current?.updateCalligraphy(calligraphy);
    requestRenderRef.current?.();
  }, [calligraphy]);

  // Push rear notebook-cover mounting pin settings live to both procedural and sculpted 3D models
  useEffect(() => {
    backPinRef.current = backPin;
    assemblyRef.current?.setBackPin(backPin);
    if (assemblyRef.current) {
      setProceduralStats(computeObjectMeshStats(assemblyRef.current.root));
    }
    if (sculptedRef.current) {
      sculptedRef.current.setBackPin(backPin);
      setSculptStats(computeObjectMeshStats(sculptedRef.current.root));
    }
    requestRenderRef.current?.();
  }, [backPin]);

  // Push stretched book-cover cord / wide leather strap & hole/slit options live to both 3D models
  useEffect(() => {
    bookCordRef.current = bookCord;
    assemblyRef.current?.setBookCord(bookCord);
    if (assemblyRef.current) {
      setProceduralStats(computeObjectMeshStats(assemblyRef.current.root));
    }
    if (sculptedRef.current) {
      sculptedRef.current.setBookCord(bookCord);
      setSculptStats(computeObjectMeshStats(sculptedRef.current.root));
    }
    requestRenderRef.current?.();
  }, [bookCord]);

  // Toggle visibility cleanly between procedural and sculpted groups
  useEffect(() => {
    studioModeRef.current = studioMode;
    if (assemblyRef.current) {
      assemblyRef.current.root.visible = studioMode === 'procedural';
    }
    if (sculptedRef.current) {
      sculptedRef.current.root.visible = studioMode === 'sculpted';
    }
    activeObjectRef.current =
      studioMode === 'sculpted'
        ? sculptedRef.current?.root ?? null
        : assemblyRef.current?.root ?? null;
    requestRenderRef.current?.();
  }, [studioMode]);

  // Push palette changes into procedural assembly & reset per-layer swatch state
  useEffect(() => {
    paletteRef.current = palette;
    if (materialEditionRef.current === 'metal') return;
    const presetMetal = METAL_PRESETS.find((m) => m.id === metalIdRef.current) ?? METAL_PRESETS[0];
    assemblyRef.current?.applyPalette(palette);
    setProcColors(buildDefaultProcColors(palette, presetMetal.colorHex));
    setSculptColors(buildDefaultSculptColors(palette, presetMetal.colorHex, strapStyleRef.current));
    requestRenderRef.current?.();
  }, [palette]);

  // Push metal hardware changes into procedural assembly
  useEffect(() => {
    metalIdRef.current = metalId;
    const preset = METAL_PRESETS.find((m) => m.id === metalId) ?? METAL_PRESETS[0];
    assemblyRef.current?.applyMetal(preset);
    setProcColors((prev) => ({ ...prev, hardwareGroup: preset.colorHex }));
    if (strapStyleRef.current === 'clasp' || strapStyleRef.current === 'round-chain') {
      setSculptColors((prev) => ({ ...prev, strap: preset.colorHex }));
    }
    requestRenderRef.current?.();
  }, [metalId]);

  // Push strap head style changes live, restore natural dimensions per style & update exact polygon count
  useEffect(() => {
    strapStyleRef.current = strapStyle;
    if (strapStyle !== 'round-chain') {
      lastLeatherStrapRef.current = strapStyle;
    }
    const nextDims = { ...DEFAULT_STRAP_DIMS[strapStyle] };
    strapDimsRef.current = nextDims;
    setStrapDims(nextDims);
    if (assemblyRef.current) {
      assemblyRef.current.applyStrapStyle(strapStyle);
      if (strapStyle === 'round-chain') {
        assemblyRef.current.setChainDimensions(chainDimsRef.current);
      } else {
        assemblyRef.current.setStrapDimensions(nextDims);
      }
      setProceduralStats(computeObjectMeshStats(assemblyRef.current.root));
    }
    requestRenderRef.current?.();
  }, [strapStyle]);

  // Push exploded view target
  useEffect(() => {
    explodeTargetRef.current = explode;
    requestRenderRef.current?.();
  }, [explode]);

  // Sync gentle swing toggle
  useEffect(() => {
    autoSwingRef.current = autoSwing;
    requestRenderRef.current?.();
  }, [autoSwing]);

  // Main WebGL mount — runs exactly once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight - 64;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EFECE6');
    scene.fog = new THREE.Fog('#EFECE6', 18, 38);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 80);
    const startPreset = CAMERA_PRESETS.find((p) => p.id === 'angle')!;
    camera.position.set(...startPreset.position);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    // Handle WebGL context loss gracefully
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    // Studio Environment Map (RoomEnvironment PMREM) for metallic & clearcoat realism
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Balanced warm/cool studio lighting rig
    const hemiLight = new THREE.HemisphereLight('#F7FAFF', '#C9B9A6', 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF3E0', 2.05);
    keyLightRef.current = keyLight;
    // read-only census for the memory audit: window.__medalAudit()
    (window as unknown as { __medalAudit?: () => unknown }).__medalAudit = () => {
      renderer.render(scene, camera);
      return auditScene(scene, renderer);
    };
    keyLight.position.set(5.5, 7.5, 6.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    const d = 6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#DCE8F7', 1.1);
    rimLight.position.set(-5.0, 4.0, -5.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#F2E5D9', 0.55);
    fillLight.position.set(-4.5, 1.5, 4.0);
    scene.add(fillLight);

    // Soft elongated specular studio softboxes (skipped on software WebGL)
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softboxLeft = new THREE.RectAreaLight('#FFFFFF', 2.2, 6, 8);
      softboxLeft.position.set(-6, 4, 5);
      softboxLeft.lookAt(0, 0.2, 0);
      scene.add(softboxLeft);

      const softboxTop = new THREE.RectAreaLight('#FFF6EA', 1.6, 8, 4);
      softboxTop.position.set(2, 7.5, 3);
      softboxTop.lookAt(0, 0.5, 0);
      scene.add(softboxTop);
    }

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    maxAnisoRef.current = maxAnisotropy;

    // Subtle honed travertine plinth + radial contact shadow grounding the charm
    const travertineTex = createTravertineTexture(maxAnisotropy);
    const plinthGeo = new THREE.CylinderGeometry(4.2, 4.35, 0.36, 64);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#F0ECE5',
      map: travertineTex,
      roughness: 0.88,
      metalness: 0.0,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.set(0, -3.55, 0);
    plinthMesh.receiveShadow = true;
    plinthMesh.name = 'StagePlinth';
    plinthMesh.visible = false; // «شيل الطاولة»: no table under the medal
    scene.add(plinthMesh);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(6.8, 3.2);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.set(0, -3.35, 0);
    shadowPlane.name = 'StageContactShadow';
    scene.add(shadowPlane);

    // Subtle seamless backdrop floor beneath plinth
    const floorGeo = new THREE.CircleGeometry(30, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#ECE8E1',
      roughness: 0.96,
      metalness: 0.0,
    });
    // no visible tabletop: the floor only catches the shadow
    const floorMesh = new THREE.Mesh(floorGeo, new THREE.ShadowMaterial({ opacity: 0.22 }));
    floorMat.dispose();
    floorMesh.position.y = -3.73;
    floorMesh.receiveShadow = true;
    floorMesh.name = 'StageFloor';
    scene.add(floorMesh);

    // Build initial ultra-sharp 1024×1024 calibrated leather relief maps (-0.10 mm .. +0.20 mm)
    const initialRelief = createLeatherReliefMaps(
      reliefConfigRef.current,
      maxAnisotropy,
      customReliefImgRef.current
    );
    reliefMapsRef.current = initialRelief;
    syncReliefPreviews(initialRelief);

    // Build composite procedural 3D leather keychain
    const initialMetal =
      METAL_PRESETS.find((m) => m.id === metalIdRef.current) ?? METAL_PRESETS[0];
    const assembly = buildKeychain(
      paletteRef.current,
      initialMetal,
      maxAnisotropy,
      initialRelief
    );
    assemblyRef.current = assembly;
    assembly.root.visible = studioModeRef.current === 'procedural';
    activeObjectRef.current =
      studioModeRef.current === 'procedural' ? assembly.root : null;
    scene.add(assembly.root);

    // Record exact live polygon count of the procedural keychain
    setProceduralStats(computeObjectMeshStats(assembly.root));

    // Re-stamp the embossed Arabic calligraphy once Google Fonts finishes loading
    let disposed = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!disposed && assemblyRef.current) {
          if (materialEditionRef.current === 'metal') {
            const mp = metalPaletteRef.current;
            const mPreset = METAL_PRESETS.find((m) => m.id === metalIdRef.current) ?? METAL_PRESETS[0];
            assemblyRef.current.applyMaterialEdition('metal', mPreset, mp);
          } else {
            assemblyRef.current.applyPalette(paletteRef.current);
          }
          requestRender();
        }
      });
    }

    // OrbitControls: horizontal drag rotates left/right; vertical drag pans UP/DOWN (no vertical tilt)
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(...startPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.minDistance = 2.8;
    controls.maxDistance = 42;
    controls.update();
    viewCamRef.current = camera;
    viewControlsRef.current = controls;

    let lockedPolarAngle = controls.getPolarAngle();
    controls.minPolarAngle = lockedPolarAngle;
    controls.maxPolarAngle = lockedPolarAngle;

    // Track single-pointer vertical drag to slide product toward TOP/BOTTOM smoothly
    const activePointers = new Set<number>();
    let dragPointerId: number | null = null;
    let lastClientY = 0;

    const onPointerDown = (e: PointerEvent) => {
      activePointers.add(e.pointerId);
      if (e.isPrimary && e.button === 0 && activePointers.size === 1) {
        dragPointerId = e.pointerId;
        lastClientY = e.clientY;
      } else {
        dragPointerId = null;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragPointerId !== e.pointerId || activePointers.size !== 1) return;
      const dy = e.clientY - lastClientY;
      lastClientY = e.clientY;
      if (Math.abs(dy) < 0.01) return;

      const dist = camera.position.distanceTo(controls.target);
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const viewHeight = 2 * Math.tan(fovRad * 0.5) * dist;
      const canvasHeight = Math.max(1, canvas.clientHeight);
      // Dragging UP (dy < 0) lowers camera target so the product slides UP toward the top edge
      // Dragging DOWN (dy > 0) raises camera target so the product slides DOWN toward the bottom edge
      const rawDeltaY = (dy / canvasHeight) * viewHeight;
      const nextTargetY = THREE.MathUtils.clamp(controls.target.y + rawDeltaY, -35, 65);
      const applied = nextTargetY - controls.target.y;
      if (Math.abs(applied) > 0.0001) {
        controls.target.y = nextTargetY;
        camera.position.y += applied;
        camTransitionRef.current.active = false;
        requestRender();
      }
    };

    const onPointerEnd = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (dragPointerId === e.pointerId) {
        dragPointerId = null;
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);

    const onControlStart = () => {
      camTransitionRef.current.active = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let currentExplode = 0;
    let lastTime = performance.now();
    let swingPhase = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let needsAnotherFrame = false;

        // Smooth damped exploded view on procedural assembly
        if (Math.abs(currentExplode - explodeTargetRef.current) > 0.002) {
          currentExplode = THREE.MathUtils.damp(
            currentExplode,
            explodeTargetRef.current,
            7.5,
            dt
          );
          assembly.setExplode(currentExplode);
          needsAnotherFrame = true;
        } else if (currentExplode !== explodeTargetRef.current) {
          currentExplode = explodeTargetRef.current;
          assembly.setExplode(currentExplode);
        }

        // Gentle studio pendulum swing on the currently active 3D model
        const targetObj = activeObjectRef.current;
        if (targetObj) {
          if (autoSwingRef.current && !isSoftwareGl) {
            swingPhase += dt * 0.85;
            targetObj.rotation.y = Math.sin(swingPhase) * 0.24;
            targetObj.rotation.x = Math.cos(swingPhase * 0.7) * 0.03;
            needsAnotherFrame = true;
          } else if (Math.abs(targetObj.rotation.y) > 0.002) {
            targetObj.rotation.y = THREE.MathUtils.damp(
              targetObj.rotation.y,
              0,
              6.0,
              dt
            );
            targetObj.rotation.x = THREE.MathUtils.damp(
              targetObj.rotation.x,
              0,
              6.0,
              dt
            );
            needsAnotherFrame = true;
          }
        }

        // Smooth damped camera preset glide (unlocks polar angle during transition, then re-locks)
        const camT = camTransitionRef.current;
        if (camT.active) {
          controls.minPolarAngle = 0.05;
          controls.maxPolarAngle = Math.PI - 0.05;
          _targetPos.set(...camT.pos);
          _targetLook.set(...camT.target);
          camera.position.lerp(_targetPos, 1 - Math.exp(-6.5 * dt));
          controls.target.lerp(_targetLook, 1 - Math.exp(-6.5 * dt));
          if (
            camera.position.distanceTo(_targetPos) < 0.02 &&
            controls.target.distanceTo(_targetLook) < 0.02
          ) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            camT.active = false;
            controls.update();
            lockedPolarAngle = controls.getPolarAngle();
            controls.minPolarAngle = lockedPolarAngle;
            controls.maxPolarAngle = lockedPolarAngle;
          } else {
            needsAnotherFrame = true;
          }
        }

        controls.update();
        // keep the book preview glued to the medal (the medal may turn/move)
        const bp = bookPreviewRef.current;
        const bRoot = bp ? activeRootFnRef.current() : null;
        if (bp && bRoot) {
          bRoot.updateMatrixWorld(true);
          bp.group.matrix.multiplyMatrices(bRoot.matrixWorld, bp.M);
          bp.group.matrixWorldNeedsUpdate = true;
        }
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || needsAnotherFrame)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;

    // Export snapshot directly from the active drawing buffer
    captureRef.current = () => {
      renderer.render(scene, camera);
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `keychain-3d-${studioModeRef.current}-${paletteRef.current.id}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    requestRender();

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 360;
      if (w < 10 || h < 10) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      assembly.dispose();
      if (sculptedRef.current) {
        sculptedRef.current.dispose();
        sculptedRef.current = null;
      }
      if (reliefMapsRef.current) {
        reliefMapsRef.current.dispose();
        reliefMapsRef.current = null;
      }
      travertineTex.dispose();
      plinthGeo.dispose();
      plinthMat.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
      assemblyRef.current = null;
      sceneRef.current = null;
      requestRenderRef.current = null;
      captureRef.current = null;
    };
  }, []);

  const flashExportStatus = (msg: string) => {
    setExportStatus(msg);
    window.setTimeout(() => setExportStatus(null), 2200);
  };

  const applyUploadedImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      flashExportStatus('يرجى اختيار ملف صورة (PNG / JPG / WebP)');
      return;
    }
    if (objectUrlToRevokeRef.current) {
      URL.revokeObjectURL(objectUrlToRevokeRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    objectUrlToRevokeRef.current = nextUrl;
    setSourceImageUrl(nextUrl);
    setSourceImageName(file.name);
    setStudioMode('sculpted');
    flashExportStatus(`تمت إضافة الصورة: ${file.name}`);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    applyUploadedImageFile(file);
    e.target.value = '';
  };

  const handleViewportDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDraggingImage) setIsDraggingImage(true);
  };

  const handleViewportDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingImage(false);
  };

  const handleViewportDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      applyUploadedImageFile(file);
    }
  };

  const handleUseOriginalImage = () => {
    if (objectUrlToRevokeRef.current) {
      URL.revokeObjectURL(objectUrlToRevokeRef.current);
      objectUrlToRevokeRef.current = null;
    }
    setSourceImageUrl(ORIGINAL_REFERENCE_SRC);
    setSourceImageName('التصميم الأصلي');
    setStudioMode('sculpted');
  };

  // Strap-only image upload (never modifies the main heart charm or sculpted medallion)
  const handleStrapImageSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (strapUrlToRevokeRef.current) {
      URL.revokeObjectURL(strapUrlToRevokeRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    strapUrlToRevokeRef.current = nextUrl;
    setStrapImageUrl(nextUrl);
    setStrapImageName(file.name);
    loadImageElement(nextUrl)
      .then((img) => {
        strapImageObjRef.current = img;
        // If user currently selected the metallic clasp, switch cleanly to the slip-through leather strap so they immediately see the texture
        if (strapStyleRef.current === 'clasp') {
          setStrapStyle('luggage-loop');
          strapStyleRef.current = 'luggage-loop';
          assemblyRef.current?.applyStrapStyle('luggage-loop');
        }
        assemblyRef.current?.applyStrapImage(img);
        sculptedRef.current?.applyStrapImage(img);
        requestRenderRef.current?.();
        flashExportStatus('تم تطبيق الصورة على خيط الجلد فقط');
      })
      .catch(() => {
        flashExportStatus('تعذّر تحميل صورة الخيط');
      });
    e.target.value = '';
  };

  const handleClearStrapImage = () => {
    if (strapUrlToRevokeRef.current) {
      URL.revokeObjectURL(strapUrlToRevokeRef.current);
      strapUrlToRevokeRef.current = null;
    }
    strapImageObjRef.current = null;
    setStrapImageUrl(null);
    setStrapImageName(null);
    assemblyRef.current?.applyStrapImage(null);
    sculptedRef.current?.applyStrapImage(null);
    requestRenderRef.current?.();
    flashExportStatus('تمت إزالة صورة الخيط');
  };

  // Upload custom grayscale heightmap / relief image (calibrated to exact minMm..maxMm)
  const handleReliefImageSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    loadImageElement(url)
      .then((img) => {
        customReliefImgRef.current = img;
        setCustomReliefName(file.name);
        setReliefConfig((prev) => ({ ...prev, mode: 'custom' }));
        flashExportStatus('تم تطبيق خريطة التضاريس المخصّصة بدقة 1024px');
      })
      .catch(() => {
        flashExportStatus('تعذّر قراءة خريطة التضاريس');
      })
      .finally(() => {
        URL.revokeObjectURL(url);
      });
    e.target.value = '';
  };

  const handleSelectAlphaPreset = (url: string, label: string) => {
    loadImageElement(url)
      .then((img) => {
        customReliefImgRef.current = img;
        setCustomReliefName(label);
        setReliefConfig((prev) => ({ ...prev, mode: 'custom' }));
        flashExportStatus(`تم تفعيل ألفا «${label}»`);
      })
      .catch(() => {
        flashExportStatus('تعذّر تحميل خريطة الألفا');
      });
  };

  const handleSetReliefMode = (mode: ReliefMapMode) => {
    if (mode === 'custom' && !customReliefImgRef.current) {
      reliefFileInputRef.current?.click();
      return;
    }
    setReliefConfig((prev) => ({ ...prev, mode }));
  };

  const handleResetRelief = () => {
    setReliefConfig(DEFAULT_RELIEF_CONFIG);
    setCustomReliefName(null);
    customReliefImgRef.current = null;
    flashExportStatus('تمت إعادة التضاريس إلى +0.20 / -0.10 مم');
  };

  const handleProcLayerOffset = (id: ProceduralLayerId, val: number) => {
    setProcOffsets((prev) => ({ ...prev, [id]: val }));
    assemblyRef.current?.setLayerOffset(id, val);
    requestRenderRef.current?.();
  };

  const handleProcLayerColor = (id: ProceduralLayerId, hex: string) => {
    setProcColors((prev) => ({ ...prev, [id]: hex }));
    assemblyRef.current?.setLayerColor(id, hex);
    requestRenderRef.current?.();
  };

  const handleSculptLayerOffset = (id: SculptLayerId, val: number) => {
    setSculptOffsets((prev) => ({ ...prev, [id]: val }));
    sculptedRef.current?.setLayerOffset(id, val);
    requestRenderRef.current?.();
  };

  const handleSculptLayerColor = (id: SculptLayerId, hex: string) => {
    setSculptColors((prev) => ({ ...prev, [id]: hex }));
    sculptedRef.current?.setLayerColor(id, hex);
    requestRenderRef.current?.();
  };

  const handleProcLayerThickness = (id: ProceduralLayerId, val: number) => {
    setProcThickness((prev) => ({ ...prev, [id]: val }));
    assemblyRef.current?.setLayerThickness(id, val);
    requestRenderRef.current?.();
  };

  const handleSculptLayerThickness = (id: SculptLayerId, val: number) => {
    setSculptThickness((prev) => ({ ...prev, [id]: val }));
    sculptedRef.current?.setLayerThickness(id, val);
    requestRenderRef.current?.();
  };

  const handleProcLayerScale = (id: ProceduralLayerId, pct: number) => {
    const clamped = Math.max(20, Math.min(250, Math.round(pct)));
    setProcScales((prev) => ({ ...prev, [id]: clamped }));
    assemblyRef.current?.setLayerScale(id, clamped);
    requestRenderRef.current?.();
  };

  const handleSculptLayerScale = (id: SculptLayerId, pct: number) => {
    const clamped = Math.max(20, Math.min(250, Math.round(pct)));
    setSculptScales((prev) => ({ ...prev, [id]: clamped }));
    sculptedRef.current?.setLayerScale(id, clamped);
    requestRenderRef.current?.();
  };

  const handleStrapOffsetYMm = (mm: number) => {
    strapOffsetYMmRef.current = mm;
    setStrapOffsetYMm(mm);
    const units = mm * KEYCHAIN_UNITS_PER_MM;
    assemblyRef.current?.setStrapOffsetY(units);
    sculptedRef.current?.setStrapOffsetY(units);
    requestRenderRef.current?.();
  };

  const handleProcLayerDelete = (id: ProceduralLayerId, deleted: boolean) => {
    setProcDeleted((prev) => ({ ...prev, [id]: deleted }));
    if (assemblyRef.current) {
      assemblyRef.current.setLayerDeleted(id, deleted);
      setProceduralStats(computeObjectMeshStats(assemblyRef.current.root));
    }
    requestRenderRef.current?.();
  };

  const handleSculptLayerDelete = (id: SculptLayerId, deleted: boolean) => {
    setSculptDeleted((prev) => ({ ...prev, [id]: deleted }));
    if (sculptedRef.current) {
      sculptedRef.current.setLayerDeleted(id, deleted);
      setSculptStats(computeObjectMeshStats(sculptedRef.current.root));
    }
    requestRenderRef.current?.();
  };

  const handleProcLayerCavity = (id: ProceduralLayerId) => {
    const next = !procCavity[id];
    setProcCavity((prev) => ({ ...prev, [id]: next }));
    assemblyRef.current?.setLayerCavity(id, next);
    requestRenderRef.current?.();
  };

  const handleSculptLayerCavity = (id: SculptLayerId) => {
    const next = !sculptCavity[id];
    setSculptCavity((prev) => ({ ...prev, [id]: next }));
    sculptedRef.current?.setLayerCavity(id, next);
    requestRenderRef.current?.();
  };

  const handleProcLayerSnap = (id: ProceduralLayerId, direction: 'front' | 'back') => {
    const asm = assemblyRef.current;
    if (!asm) return;
    const hit = computeMagneticSnapDeltaZ(asm.root, asm.layers, id, procDeleted, direction);
    if (!hit) {
      flashExportStatus(
        direction === 'front'
          ? 'هذه الطبقة هي الأقرب للأمام بالفعل'
          : 'هذه الطبقة هي الأقرب للخلف بالفعل'
      );
      return;
    }
    const nextOffset = Number(
      THREE.MathUtils.clamp((procOffsets[id] ?? 0) + hit.deltaZ, -6, 6).toFixed(2)
    );
    handleProcLayerOffset(id, nextOffset);
    const neighborLabel =
      PROCEDURAL_LAYERS.find((l) => l.id === hit.neighborId)?.labelAr ?? hit.neighborId;
    flashExportStatus(
      direction === 'front'
        ? `التصاق أمامي بـ «${neighborLabel}»`
        : `التصاق خلفي بـ «${neighborLabel}»`
    );
  };

  const handleSculptLayerSnap = (id: SculptLayerId, direction: 'front' | 'back') => {
    const sc = sculptedRef.current;
    if (!sc) return;
    const hit = computeMagneticSnapDeltaZ(sc.root, sc.layers, id, sculptDeleted, direction);
    if (!hit) {
      flashExportStatus(
        direction === 'front'
          ? 'هذه الطبقة هي الأقرب للأمام بالفعل'
          : 'هذه الطبقة هي الأقرب للخلف بالفعل'
      );
      return;
    }
    const nextOffset = Number(
      THREE.MathUtils.clamp((sculptOffsets[id] ?? 0) + hit.deltaZ, -6, 6).toFixed(2)
    );
    handleSculptLayerOffset(id, nextOffset);
    const neighborLabel =
      SCULPT_LAYERS.find((l) => l.id === hit.neighborId)?.labelAr ?? hit.neighborId;
    flashExportStatus(
      direction === 'front'
        ? `التصاق أمامي بـ «${neighborLabel}»`
        : `التصاق خلفي بـ «${neighborLabel}»`
    );
  };

  const handleSwitchMaterialEdition = (next: MaterialEdition) => {
    materialEditionRef.current = next;
    setMaterialEdition(next);

    if (next === 'metal') {
      if (strapStyleRef.current !== 'round-chain') {
        lastLeatherStrapRef.current = strapStyleRef.current;
      }
      const mp = metalPaletteRef.current;
      const nextMetal =
        METAL_PRESETS.find((m) => m.id === mp.defaultMetal) ?? METAL_PRESETS[0];
      metalIdRef.current = nextMetal.id;
      onSelectMetal(nextMetal.id);
      setStrapStyle('round-chain');
      strapStyleRef.current = 'round-chain';
      assemblyRef.current?.applyMaterialEdition('metal', nextMetal, mp);
      assemblyRef.current?.applyStrapStyle('round-chain');
      assemblyRef.current?.setChainDimensions(chainDimsRef.current);
      if (assemblyRef.current) {
        setProceduralStats(computeObjectMeshStats(assemblyRef.current.root));
      }
      setProcColors(buildDefaultMetalProcColors(mp, nextMetal.colorHex));
      setSculptColors(buildDefaultMetalSculptColors(mp, nextMetal.colorHex));
      flashExportStatus('تم التبديل لقسم المعادن وتحويل الشريط لسلسلة دائرية');
    } else {
      const restoreStrap = lastLeatherStrapRef.current || 'luggage-loop';
      const curMetal =
        METAL_PRESETS.find((m) => m.id === metalIdRef.current) ?? METAL_PRESETS[0];
      setStrapStyle(restoreStrap);
      strapStyleRef.current = restoreStrap;
      assemblyRef.current?.applyMaterialEdition('leather', curMetal);
      assemblyRef.current?.applyPalette(paletteRef.current);
      assemblyRef.current?.applyStrapStyle(restoreStrap);
      if (assemblyRef.current) {
        setProceduralStats(computeObjectMeshStats(assemblyRef.current.root));
      }
      setProcColors(buildDefaultProcColors(paletteRef.current, curMetal.colorHex));
      setSculptColors(
        buildDefaultSculptColors(paletteRef.current, curMetal.colorHex, restoreStrap)
      );
      flashExportStatus('تمت العودة لقسم الجلد الطبيعي');
    }
    requestRenderRef.current?.();
  };

  const handleSelectMetalPalette = (mp: MetalBodyPalette) => {
    metalPaletteRef.current = mp;
    setMetalPaletteId(mp.id);
    const nextMetal = METAL_PRESETS.find((m) => m.id === mp.defaultMetal) ?? METAL_PRESETS[0];
    metalIdRef.current = nextMetal.id;
    onSelectMetal(nextMetal.id);
    assemblyRef.current?.applyMaterialEdition('metal', nextMetal, mp);
    setProcColors(buildDefaultMetalProcColors(mp, nextMetal.colorHex));
    setSculptColors(buildDefaultMetalSculptColors(mp, nextMetal.colorHex));
    requestRenderRef.current?.();
  };

  const handleChainDimChange = (patch: Partial<ChainDimensions>) => {
    const next: ChainDimensions = { ...chainDimsRef.current, ...patch };
    chainDimsRef.current = next;
    setChainDims(next);
    if (assemblyRef.current) {
      assemblyRef.current.setChainDimensions(next);
      setProceduralStats(computeObjectMeshStats(assemblyRef.current.root));
    }
    if (sculptedRef.current) {
      sculptedRef.current.setChainDimensions(next);
      setSculptStats(computeObjectMeshStats(sculptedRef.current.root));
    }
    requestRenderRef.current?.();
  };

  const handleResetChainDims = () => {
    handleChainDimChange({ ...DEFAULT_CHAIN_DIMS });
    flashExportStatus('تمت إعادة أبعاد السلسلة الدائرية الافتراضية');
  };

  const handleStrapDimChange = (patch: Partial<StrapDimensions>) => {
    const next: StrapDimensions = { ...strapDimsRef.current, ...patch };
    strapDimsRef.current = next;
    setStrapDims(next);
    if (assemblyRef.current) {
      assemblyRef.current.setStrapDimensions(next);
      setProceduralStats(computeObjectMeshStats(assemblyRef.current.root));
    }
    if (sculptedRef.current) {
      sculptedRef.current.setStrapDimensions(next);
      setSculptStats(computeObjectMeshStats(sculptedRef.current.root));
    }
    requestRenderRef.current?.();
  };

  // «تقوّس الميدالية»: a light dome, or (leather) the right-hand edges lifting a little as real leather does
  const [curve, setCurve] = useState<{ mode: 'none' | 'dome' | 'leather-right'; strength: number }>({ mode: 'none', strength: 40 });
  useEffect(() => {
    const root = getActiveExportTarget();
    if (!root) return;
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const meshes: THREE.Mesh[] = [];
    root.traverse((n) => { if ((n as THREE.Mesh).isMesh) meshes.push(n as THREE.Mesh); });
    // restore originals first
    meshes.forEach((m) => {
      const o = m.userData.__curveOrig as Float32Array | undefined;
      if (o) {
        (m.geometry.attributes.position.array as Float32Array).set(o);
        m.geometry.attributes.position.needsUpdate = true;
        m.geometry.computeVertexNormals();
      }
    });
    if (curve.mode === 'none' || curve.strength <= 0) { requestRenderRef.current?.(); return; }
    const box = new THREE.Box3().setFromObject(root);
    const lb = box.clone().applyMatrix4(inv);
    const cx = (lb.min.x + lb.max.x) / 2, cy = (lb.min.y + lb.max.y) / 2;
    const hw = Math.max(1e-3, (lb.max.x - lb.min.x) / 2), hh = Math.max(1e-3, (lb.max.y - lb.min.y) / 2);
    const amp = (curve.mode === 'dome' ? 3.5 : 3) * KEYCHAIN_UNITS_PER_MM * (curve.strength / 100);
    const v = new THREE.Vector3();
    meshes.forEach((m) => {
      if (!m.userData.__curveOrig) {
        m.geometry = m.geometry.clone(); // never bend a geometry shared with another mesh
        m.userData.__curveOrig = Float32Array.from(m.geometry.attributes.position.array as Float32Array);
      }
      const pos = m.geometry.attributes.position as THREE.BufferAttribute;
      const toRoot = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const fromRoot = toRoot.clone().invert();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
        const nx = (v.x - cx) / hw, ny = (v.y - cy) / hh;
        let dz = 0;
        if (curve.mode === 'dome') {
          dz = amp * (1 - Math.min(1, nx * nx * 0.5 + ny * ny * 0.5)) - amp * 0.5; // gentle dome, centre up, rim down
        } else {
          const t = Math.max(0, (nx - 0.15) / 0.85); // right-hand side only, rising toward its edge
          dz = amp * t * t * (0.75 + 0.25 * Math.abs(ny));
        }
        v.z += dz;
        v.applyMatrix4(fromRoot);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
      m.geometry.computeVertexNormals();
      m.geometry.computeBoundingBox();
      m.geometry.computeBoundingSphere();
    });
    requestRenderRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curve, studioMode, proceduralStats, sculptStats]);

  // «حلقة معلّقة»: a steel jump ring standing on top of the medal, for the book's cord to run through
  useEffect(() => {
    const root = getActiveExportTarget();
    if (!root) return;
    const old = root.getObjectByName('HangRing');
    if (old) { old.parent?.remove(old); old.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
    if (!mountOpts.hangRing) { requestRenderRef.current?.(); return; }
    const rot = root.rotation.clone();
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const box = new THREE.Box3();
    root.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh || !m.geometry?.attributes?.position) return;
      let q: THREE.Object3D | null = m, shown = true;
      while (q) { if (!q.visible) shown = false; q = q.parent; }
      if (shown) box.union(new THREE.Box3().setFromObject(m));
    });
    root.rotation.copy(rot);
    root.updateMatrixWorld(true);
    if (box.isEmpty()) return;
    const lb = box.applyMatrix4(inv);
    const R = 4 * KEYCHAIN_UNITS_PER_MM, tube = 0.75 * KEYCHAIN_UNITS_PER_MM;
    const metal = new THREE.MeshPhysicalMaterial({
      color: materialEdition === 'metal' ? activeMetalPalette.swatchHex : '#C9CDD2',
      metalness: 1, roughness: 0.2, clearcoat: 0.4,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 18, 64), metal);
    ring.name = 'HangRing';
    ring.rotation.y = Math.PI / 2; // stands edge-on to the face, so the cord threads it side to side
    ring.position.set((lb.min.x + lb.max.x) / 2, lb.max.y + R - tube * 0.6, (lb.min.z + lb.max.z) / 2);
    ring.castShadow = true;
    root.add(ring);
    requestRenderRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mountOpts.hangRing, strapNone, studioMode, proceduralStats, sculptStats, materialEdition, metalId]);

  useEffect(() => {
    const root = getActiveExportTarget();
    if (!root) return;
    const sc = root.scale.clone(), rot = root.rotation.clone();
    root.scale.set(1, 1, 1);
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    root.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh || !m.geometry?.attributes?.position || m.name === 'HangRing') return;
      let q: THREE.Object3D | null = m, shown = true;
      while (q) { if (!q.visible) shown = false; q = q.parent; }
      if (shown) box.union(new THREE.Box3().setFromObject(m));
    });
    root.rotation.copy(rot);
    if (box.isEmpty()) { root.scale.copy(sc); return; }
    const hU = box.max.y - box.min.y, wU = box.max.x - box.min.x;
    const k = sizeCm.on ? (sizeCm.h * 10 * KEYCHAIN_UNITS_PER_MM) / Math.max(1e-6, hU) : 1;
    root.scale.set(k, k, 1);
    root.updateMatrixWorld(true);
    setSizeInfo({ wCm: (wU * k) / KEYCHAIN_UNITS_PER_MM / 10, hCm: (hU * k) / KEYCHAIN_UNITS_PER_MM / 10 });
    requestRenderRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizeCm, studioMode, proceduralStats, sculptStats, strapNone, mountOpts.noRings]);

  // «قالب»: build the chosen puffed base right behind the medal, a little larger than it
  useEffect(() => {
    const root = getActiveExportTarget();
    if (!root) return;
    const old = root.getObjectByName('TemplateBase');
    if (old) {
      old.parent?.remove(old);
      old.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    }
    if (template.id === 'none') { requestRenderRef.current?.(); return; }
    const sc = root.scale.clone(), rot = root.rotation.clone();
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const box = new THREE.Box3();
    root.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh || !m.geometry?.attributes?.position || m.name === 'HangRing') return;
      let q: THREE.Object3D | null = m, shown = true;
      while (q) { if (!q.visible) shown = false; q = q.parent; }
      if (shown) box.union(new THREE.Box3().setFromObject(m));
    });
    root.rotation.copy(rot);
    root.updateMatrixWorld(true);
    if (box.isEmpty()) return;
    const lb = box.applyMatrix4(inv);
    const cx = (lb.min.x + lb.max.x) / 2, cy = (lb.min.y + lb.max.y) / 2;
    const size = Math.max(lb.max.x - lb.min.x, lb.max.y - lb.min.y) * (1 + template.pad / 100);
    // outline on a unit scale (−0.5..0.5)
    const shape = new THREE.Shape();
    if (template.id === 'puffy-heart') {
      shape.moveTo(0, -0.42);
      shape.bezierCurveTo(-0.18, -0.26, -0.5, -0.05, -0.5, 0.17);
      shape.bezierCurveTo(-0.5, 0.36, -0.36, 0.48, -0.22, 0.48);
      shape.bezierCurveTo(-0.1, 0.48, -0.03, 0.42, 0, 0.33);
      shape.bezierCurveTo(0.03, 0.42, 0.1, 0.48, 0.22, 0.48);
      shape.bezierCurveTo(0.36, 0.48, 0.5, 0.36, 0.5, 0.17);
      shape.bezierCurveTo(0.5, -0.05, 0.18, -0.26, 0, -0.42);
    } else {
      const r = 0.14, a = 0.5;
      shape.moveTo(-a + r, -a);
      shape.lineTo(a - r, -a); shape.quadraticCurveTo(a, -a, a, -a + r);
      shape.lineTo(a, a - r); shape.quadraticCurveTo(a, a, a - r, a);
      shape.lineTo(-a + r, a); shape.quadraticCurveTo(-a, a, -a, a - r);
      shape.lineTo(-a, -a + r); shape.quadraticCurveTo(-a, -a, -a + r, -a);
    }
    // a deep, many-step rounded bevel on both faces reads as an inflated, puffy body
    const depth = 0.06, bevel = 0.11;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: 0.075, bevelSegments: 14, curveSegments: 72,
    });
    geo.computeBoundingBox();
    const gb = geo.boundingBox!;
    geo.translate(0, 0, -gb.max.z); // its front face at z = 0
    geo.scale(size, size, size * 0.55);
    geo.computeVertexNormals();
    const mat = new THREE.MeshPhysicalMaterial({
      color: template.color, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.2,
    });
    const base = new THREE.Mesh(geo, mat);
    base.name = 'TemplateBase';
    base.castShadow = true;
    base.receiveShadow = true;
    base.position.set(cx, cy + (template.id === 'puffy-heart' ? -size * 0.03 : 0), lb.min.z + 0.002);
    root.add(base);
    root.scale.copy(sc);
    requestRenderRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, studioMode, proceduralStats, sculptStats, strapNone, sizeCm]);

  // resin stage: dark graded backdrop, a dark ground right under the medal, key light from top-left-front casting its shadow
  useEffect(() => {
    const scene = sceneRef.current, kl = keyLightRef.current;
    if (!scene || !(resin.on || darkStage)) return;
    const plinth = scene.getObjectByName('StagePlinth'), contact = scene.getObjectByName('StageContactShadow');
    const floor = scene.getObjectByName('StageFloor') as THREE.Mesh | undefined;
    const prevBg = scene.background, prevKl = kl?.position.clone();
    const fMat = floor?.material as THREE.MeshStandardMaterial | undefined;
    const prevFloor = floor ? { y: floor.position.y, color: fMat!.color.clone(), rough: fMat!.roughness } : null;
    // ZBrush-style document backdrop: soft charcoal glow high in the middle, falling off to near-black at the edges
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#0B0B0B'; g.fillRect(0, 0, 512, 512);
    const grd = g.createRadialGradient(256, 170, 10, 256, 230, 420);
    grd.addColorStop(0, '#4A4A4A');
    grd.addColorStop(0.45, '#2A2A2A');
    grd.addColorStop(1, '#0A0A0A');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
    const bg = new THREE.CanvasTexture(cv);
    bg.colorSpace = THREE.SRGBColorSpace;
    scene.background = bg;
    if (plinth) plinth.visible = false;
    if (contact) contact.visible = false;
    const root = getActiveExportTarget();
    const shadowOnly = new THREE.ShadowMaterial({ opacity: 0.55 });
    if (floor && fMat) {
      const minY = root ? new THREE.Box3().setFromObject(root).min.y : -3.37;
      floor.position.y = minY - 0.002;
      floor.material = shadowOnly; // only the cast shadow shows; the ground melts into the backdrop
    }
    if (kl) kl.position.set(-5.5, 7.5, 6.5); // upper-left, in front
    requestRenderRef.current?.();
    return () => {
      scene.background = prevBg;
      bg.dispose();
      if (plinth) plinth.visible = false;
      if (contact) contact.visible = true;
      if (floor && fMat && prevFloor) { floor.position.y = prevFloor.y; floor.material = fMat; fMat.color.copy(prevFloor.color); fMat.roughness = prevFloor.rough; }
      shadowOnly.dispose();
      if (kl && prevKl) kl.position.copy(prevKl);
      requestRenderRef.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resin.on, darkStage, studioMode, proceduralStats, sculptStats]);

  useEffect(() => {
    const root = getActiveExportTarget();
    if (!root) return;
    const t = window.setTimeout(() => {
      applySmartShade(root, KEYCHAIN_UNITS_PER_MM, smartShade.on, smartShade.str / 100, burnEdges.on ? burnEdges.str / 100 : 0);
      requestRenderRef.current?.();
    }, 30);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [smartShade, burnEdges, studioMode, proceduralStats, sculptStats, curve, resin, procOffsets, sculptOffsets, palette, metalId, materialEdition]);

  // the resin's reflection image (striped studio softboxes), wrapped round the medal as its environment
  const resinEnvRef = useRef<THREE.Texture | null>(null);
  const [resinEnvReady, setResinEnvReady] = useState(0);
  useEffect(() => {
    if (!resin.on || resinEnvRef.current) return;
    new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}env/resin-reflection.png`, (t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.colorSpace = THREE.SRGBColorSpace;
      resinEnvRef.current = t;
      setResinEnvReady((n) => n + 1);
    });
  }, [resin.on]);

  // «الريزن»: each layer keeps its own colour, but turns into smooth cast resin (glass settings, no grain or relief),
  // tinted toward the chosen colour by «شفافية اللون», reflecting the resin reflection image
  useEffect(() => {
    const root = getActiveExportTarget();
    if (!root) return;
    const made: THREE.Material[] = [];
    root.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      const orig = (m.userData.__resinOrig ?? m.material) as THREE.Material | THREE.Material[];
      if (!resin.on) {
        if (m.userData.__resinOrig) { m.material = m.userData.__resinOrig; delete m.userData.__resinOrig; }
        return;
      }
      const conv = (mat: THREE.Material) => {
        const src = mat as THREE.MeshStandardMaterial;
        if ((src.metalness ?? 0) > 0.5) return mat; // rings, pins, chains stay metal
        const a = resin.opacity / 100;
        const layerColor = (src.color ? src.color.clone() : new THREE.Color('#FFFFFF')).lerp(new THREE.Color(resin.color), a * 0.6);
        const r = new THREE.MeshPhysicalMaterial({
          name: 'ريزن',
          color: layerColor,
          metalness: 0,
          roughness: 0.04,
          transmission: 1 - a * 0.75,
          thickness: 0.6,
          ior: 1.54,
          attenuationColor: layerColor.clone(),
          attenuationDistance: 0.4 + (1 - a) * 4,
          clearcoat: 1,
          clearcoatRoughness: 0.03,
          specularIntensity: 1,
          envMap: resinEnvRef.current,
          envMapIntensity: 1.6,
          side: src.side,
        });
        made.push(r);
        return r;
      };
      m.userData.__resinOrig = orig;
      m.material = Array.isArray(orig) ? orig.map(conv) : conv(orig);
    });
    requestRenderRef.current?.();
    return () => made.forEach((x) => x.dispose());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resin, resinEnvReady, studioMode, proceduralStats, sculptStats, materialEdition, palette, metalId]);

  // «بلا»: no strap head at all
  useEffect(() => {
    assemblyRef.current?.setLayerDeleted('strapGroup', strapNone || Boolean(procDeleted.strapGroup));
    assemblyRef.current?.setLayerDeleted('hardwareGroup', strapNone || mountOpts.noRings || Boolean(procDeleted.hardwareGroup));
    sculptedRef.current?.setLayerDeleted('strap', strapNone || Boolean(sculptDeleted.strap));
    requestRenderRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strapNone, mountOpts.noRings, proceduralStats, sculptStats]);

  const handleResetStrapDims = () => {
    if (strapStyleRef.current === 'round-chain') {
      handleResetChainDims();
      return;
    }
    const defaults = { ...DEFAULT_STRAP_DIMS[strapStyleRef.current] };
    handleStrapDimChange(defaults);
    flashExportStatus('تمت إعادة أبعاد الشريط الافتراضية');
  };

  const handleResetLayers = () => {
    setExplode(0);
    const defaultDims = { ...DEFAULT_STRAP_DIMS[strapStyleRef.current] };
    strapDimsRef.current = defaultDims;
    setStrapDims(defaultDims);
    assemblyRef.current?.setStrapDimensions(defaultDims);
    sculptedRef.current?.setStrapDimensions(defaultDims);

    setProcOffsets(DEFAULT_PROC_OFFSETS);
    setProcThickness(DEFAULT_PROC_THICKNESS);
    setProcScales(DEFAULT_PROC_SCALES);
    setProcDeleted(DEFAULT_PROC_BOOL);
    setProcCavity(DEFAULT_PROC_BOOL);

    setSculptOffsets(DEFAULT_SCULPT_OFFSETS);
    setSculptThickness(DEFAULT_SCULPT_THICKNESS);
    setSculptScales(DEFAULT_SCULPT_SCALES);
    setSculptDeleted(DEFAULT_SCULPT_BOOL);
    setSculptCavity(DEFAULT_SCULPT_BOOL);

    strapOffsetYMmRef.current = 0;
    setStrapOffsetYMm(0);
    assemblyRef.current?.setStrapOffsetY(0);
    sculptedRef.current?.setStrapOffsetY(0);

    (Object.keys(DEFAULT_PROC_OFFSETS) as ProceduralLayerId[]).forEach((lid) => {
      assemblyRef.current?.setLayerOffset(lid, 0);
      assemblyRef.current?.setLayerThickness(lid, 1);
      assemblyRef.current?.setLayerScale(lid, 100);
      assemblyRef.current?.setLayerDeleted(lid, false);
      assemblyRef.current?.setLayerCavity(lid, false);
    });
    (Object.keys(DEFAULT_SCULPT_OFFSETS) as SculptLayerId[]).forEach((lid) => {
      sculptedRef.current?.setLayerOffset(lid, 0);
      sculptedRef.current?.setLayerThickness(lid, 1);
      sculptedRef.current?.setLayerScale(lid, 100);
      sculptedRef.current?.setLayerDeleted(lid, false);
      sculptedRef.current?.setLayerCavity(lid, false);
    });
    if (materialEditionRef.current === 'metal') {
      const mp = metalPaletteRef.current;
      assemblyRef.current?.applyMaterialEdition('metal', activeMetal, mp);
      assemblyRef.current?.setChainDimensions({ ...DEFAULT_CHAIN_DIMS });
      chainDimsRef.current = { ...DEFAULT_CHAIN_DIMS };
      setChainDims({ ...DEFAULT_CHAIN_DIMS });
      setProcColors(buildDefaultMetalProcColors(mp, activeMetal.colorHex));
      const defMetalSculpt = buildDefaultMetalSculptColors(mp, activeMetal.colorHex);
      setSculptColors(defMetalSculpt);
      (Object.keys(defMetalSculpt) as SculptLayerId[]).forEach((lid) => {
        sculptedRef.current?.setLayerColor(lid, defMetalSculpt[lid]);
      });
    } else {
      assemblyRef.current?.applyMaterialEdition('leather', activeMetal);
      assemblyRef.current?.applyPalette(palette);
      setProcColors(buildDefaultProcColors(palette, activeMetal.colorHex));
      const defSculpt = buildDefaultSculptColors(palette, activeMetal.colorHex, strapStyle);
      setSculptColors(defSculpt);
      (Object.keys(defSculpt) as SculptLayerId[]).forEach((lid) => {
        sculptedRef.current?.setLayerColor(lid, defSculpt[lid]);
      });
    }
    if (assemblyRef.current) {
      setProceduralStats(computeObjectMeshStats(assemblyRef.current.root));
    }
    if (sculptedRef.current) {
      setSculptStats(computeObjectMeshStats(sculptedRef.current.root));
    }
    requestRenderRef.current?.();
    flashExportStatus('تمت إعادة ضبط الطبقات والألوان');
  };

  const handlePresetClick = (presetId: CameraPresetId) => {
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePreset(presetId);
    camTransitionRef.current = {
      active: true,
      pos: preset.position,
      target: preset.target,
    };
    requestRenderRef.current?.();
  };

  const handleReset = () => {
    setExplode(0);
    setAutoSwing(true);
    handleResetLayers();
    handlePresetClick('angle');
  };

  const getActiveExportTarget = () =>
    studioMode === 'sculpted'
      ? sculptedRef.current?.root ?? null
      : assemblyRef.current?.root ?? null;

  const activeStats = studioMode === 'sculpted' ? sculptStats : proceduralStats;

  activeRootFnRef.current = getActiveExportTarget;

  /** the designed medal, cleaned of preview-only cords/strap, as it goes onto a book */
  const prepareMountClone = (): THREE.Group | null => {
    const sourceRoot = getActiveExportTarget();
    if (!sourceRoot) return null;

    // Clone the entire designed 3D medallion cleanly
    const clone = sourceRoot.clone(true) as THREE.Group;
    clone.rotation.set(0, 0, 0);
    clone.position.set(0, 0, 0);

    // Strip preview-only stretched horizontal/vertical cord segments & top keychain strap
    // while keeping the charm body, layers, metal/leather finish, calligraphy deboss, back pin,
    // and any eyelet grommets or rectangular pass-through slits attached to the charm!
    const removeList: THREE.Object3D[] = [];
    clone.traverse((node) => {
      if (node.name && node.name.startsWith('BookCord')) {
        const keepOpening =
          node.name.startsWith('BookCordEyelet_') ||
          node.name.startsWith('BookCordHoleAperture_') ||
          node.name.startsWith('BookCordSlit_') ||
          node.name.startsWith('BookCordSlitAperture_');
        if (!keepOpening) {
          removeList.push(node);
        }
      }
      if (
        bookCordRef.current.enabled &&
        bookCordRef.current.hideKeychainStrap &&
        node.name &&
        node.name.toLowerCase().includes('strap')
      ) {
        removeList.push(node);
      }
    });
    // Actually remove standalone cord segments (keep grommet/slit parents intact!)
    removeList.forEach((node) => {
      if (node instanceof THREE.Mesh) {
        node.parent?.remove(node);
      }
    });
    // hidden parts (deleted layers, «بلا» strap) don't travel with the medal
    const hidden: THREE.Object3D[] = [];
    clone.traverse((n) => { if (n !== clone && !n.visible) hidden.push(n); });
    hidden.forEach((n) => n.parent?.remove(n));
    if (gapFixRef.current) findLayerGaps(clone, 0.002, true);
    return clone;
  };

  const capturePreview = (): string | undefined => {
    // Capture a lightweight thumbnail preview from the active WebGL canvas
    let previewDataUrl: string | undefined;
    try {
      const canvas = mountRef.current?.querySelector('canvas');
      if (canvas) {
        const tmp = document.createElement('canvas');
        tmp.width = 160;
        tmp.height = 160;
        const ctx = tmp.getContext('2d');
        if (ctx) {
          const minSide = Math.min(canvas.width, canvas.height);
          const sx = (canvas.width - minSide) * 0.5;
          const sy = (canvas.height - minSide) * 0.5;
          ctx.drawImage(canvas, sx, sy, minSide, minSide, 0, 0, 160, 160);
          previewDataUrl = tmp.toDataURL('image/jpeg', 0.8);
        }
      }
    } catch {
      previewDataUrl = undefined;
    }
    return previewDataUrl;
  };

  /** with a size in cm the medal goes on the book at its true size (the studio otherwise fits it to ~40% of the cover) */
  const mountScalePct = (): number => {
    if (!sizeCm.on || !sizeInfo || !bookConfig) return mountOpts.scale;
    const bw = Math.max(2.4, bookConfig.widthMm * BOOK_UNITS_PER_MM), bh = Math.max(3.2, bookConfig.heightMm * BOOK_UNITS_PER_MM);
    const bookFit = THREE.MathUtils.clamp(Math.min(bw / 4.5, bh / 5.6), 0.58, 1.12);
    const realMax = Math.max(sizeInfo.wCm, sizeInfo.hCm) * 10 * BOOK_UNITS_PER_MM;
    return (realMax / (1.85 * bookFit)) * 100 * (mountOpts.scale / 100);
  };

  const mountAttach = (): MountAttach =>
    mountOpts.attach !== 'auto'
      ? mountOpts.attach
      : mountOpts.hangRing
        ? 'cord-top'
      : backPin.enabled
        ? 'cover-pin'
        : bookCordRef.current.enabled
          ? bookCordRef.current.attachMode === 'single-top'
            ? 'cord-top'
            : 'cord-dual'
          : 'cord-top';

  const medalLabel = () =>
    [
      studioMode === 'sculpted' ? 'ميدالية منحوتة' : 'ميدالية البلد الأمين',
      materialEdition === 'metal' ? activeMetalPalette.nameAr : palette.nameAr,
    ].join(' · ');

  const handleMountToBook = () => {
    if (!onMountToBook) return;
    const clone = prepareMountClone();
    if (!clone) return;
    onMountToBook({
      nameAr: medalLabel(),
      object3D: clone,
      previewDataUrl: capturePreview(),
      recommendedAttach: mountAttach(),
      openingType: bookCordRef.current.openingType,
      offsetXRatio: mountOpts.x / 100,
      offsetYMm: mountOpts.y,
      scalePercent: mountScalePct(),
      replaceBookStrap: mountOpts.replaceStrap,
    });
    flashExportStatus(
      activeBookName
        ? `تم تركيب الميدالية على «${activeBookName}»`
        : 'تم تركيب الميدالية على الكتاب'
    );
  };

  const handleCheckLayerGaps = () => {
    const root = getActiveExportTarget();
    if (!root) return;
    const probe = root.clone(true);
    probe.position.set(0, 0, 0);
    probe.rotation.set(0, 0, 0);
    const gaps = findLayerGaps(probe, 0.002, false);
    if (!gaps.length) {
      gapFixRef.current = false;
      setGapReport('✓ لا توجد فراغات بين الطبقات — كل طبقة ملتصقة بالتي تحتها');
    } else {
      gapFixRef.current = true;
      const worst = Math.max(...gaps.map((g) => g.gap)) / KEYCHAIN_UNITS_PER_MM;
      setGapReport(
        `وُجد ${gaps.length} فراغ (أكبرها ${worst.toFixed(2)} مم) — تُسدّ تلقائياً عند الحفظ في المكتبة وعند التركيب`
      );
    }
  };

  // ── «تراجع»: undo for the designer's look & placement settings and the magnet snap ──
  type DesignSnap = {
    resin: typeof resin; curve: typeof curve; strapNone: boolean; hiddenLayers: Record<string, boolean>;
    mountOpts: typeof mountOpts; positions?: Array<[THREE.Object3D, THREE.Vector3]>;
    offsets?: { proc: boolean; values: Record<string, number> };
  };
  const historyRef = useRef<DesignSnap[]>([]);
  const lastSnapRef = useRef<DesignSnap | null>(null);
  const restoringRef = useRef(false);
  const lastPushRef = useRef(0);
  const [historyLen, setHistoryLen] = useState(0);
  useEffect(() => {
    const cur: DesignSnap = { resin, curve, strapNone, hiddenLayers, mountOpts };
    const prev = lastSnapRef.current;
    lastSnapRef.current = cur;
    if (!prev || restoringRef.current) { restoringRef.current = false; return; }
    const now = performance.now();
    if (now - lastPushRef.current > 450) { // a slider drag counts as one step
      historyRef.current.push(prev);
      if (historyRef.current.length > 60) historyRef.current.shift();
      setHistoryLen(historyRef.current.length);
    }
    lastPushRef.current = now;
  }, [resin, curve, strapNone, hiddenLayers, mountOpts]);
  // hidden layers follow the state (so undo can bring them back)
  useEffect(() => {
    Object.entries(hiddenLayers).forEach(([key, hid]) => {
      const [kind, id] = key.split(':');
      if (kind === 'proc') assemblyRef.current?.setLayerDeleted(id as ProceduralLayerId, hid || Boolean(procDeleted[id as ProceduralLayerId]));
      else sculptedRef.current?.setLayerDeleted(id as SculptLayerId, hid || Boolean(sculptDeleted[id as SculptLayerId]));
    });
    requestRenderRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenLayers, proceduralStats, sculptStats]);
  const handleUndo = () => {
    const snap = historyRef.current.pop();
    setHistoryLen(historyRef.current.length);
    if (!snap) return;
    if (snap.offsets) {
      const { proc, values } = snap.offsets;
      Object.entries(values).forEach(([id, v]) =>
        proc ? handleProcLayerOffset(id as ProceduralLayerId, v) : handleSculptLayerOffset(id as SculptLayerId, v)
      );
      flashExportStatus('تراجع: رجعت الطبقات لمواضعها قبل الضمّ');
      return;
    }
    if (snap.positions) {
      snap.positions.forEach(([o, p]) => o.position.copy(p));
      requestRenderRef.current?.();
      flashExportStatus('تراجع: رجعت الطبقات لمواضعها قبل الضمّ');
      return;
    }
    restoringRef.current = true;
    setResin(snap.resin); setCurve(snap.curve); setStrapNone(snap.strapNone);
    setHiddenLayers(snap.hiddenLayers); setMountOpts(snap.mountOpts);
    flashExportStatus('تراجع خطوة');
  };

  const toggleLayerHidden = (kind: 'proc' | 'sculpt', id: string) => {
    const key = `${kind}:${id}`;
    const next = !hiddenLayers[key];
    setHiddenLayers((h) => ({ ...h, [key]: next }));
    if (kind === 'proc') assemblyRef.current?.setLayerDeleted(id as ProceduralLayerId, next);
    else sculptedRef.current?.setLayerDeleted(id as SculptLayerId, next);
    requestRenderRef.current?.();
  };

  // «ضمّ مغناطيسي»: close every gap between whole layers, back to front, keeping their order (each layer slides
  // straight back until it rests on the nearest layer beneath it) — done through the layers' own depth offsets
  const handleMagnetAllLayers = () => {
    setExplode(0);
    const proc = studioMode === 'procedural';
    const asm = proc ? assemblyRef.current : sculptedRef.current;
    if (!asm) return;
    const layers = asm.layers as Record<string, THREE.Object3D>;
    const offsets = { ...(proc ? procOffsets : sculptOffsets) } as Record<string, number>;
    const deleted = (proc ? procDeleted : sculptDeleted) as Record<string, boolean>;
    const setOff = (id: string, v: number) =>
      proc ? handleProcLayerOffset(id as ProceduralLayerId, v) : handleSculptLayerOffset(id as SculptLayerId, v);
    historyRef.current.push({ resin, curve, strapNone, hiddenLayers, mountOpts, offsets: { proc, values: { ...offsets } } });
    setHistoryLen(historyRef.current.length);

    const root = asm.root;
    const rot = root.rotation.clone();
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const measure = (o: THREE.Object3D) => {
      const b = new THREE.Box3().setFromObject(o);
      return b.isEmpty() ? null : b.applyMatrix4(inv);
    };
    const ids = Object.keys(layers).filter((id) => layers[id] && layers[id].visible && !deleted[id]);
    const boxes = new Map<string, THREE.Box3>();
    ids.forEach((id) => { const b = measure(layers[id]); if (b) boxes.set(id, b); });
    const order = [...boxes.keys()].sort((a, b) => boxes.get(a)!.min.z - boxes.get(b)!.min.z);
    const overlapXY = (a: THREE.Box3, b: THREE.Box3) =>
      Math.min(a.max.x, b.max.x) > Math.max(a.min.x, b.min.x) && Math.min(a.max.y, b.max.y) > Math.max(a.min.y, b.min.y);
    // measured on the original stack: each layer's own air gap to what it rests on, plus whatever its support moves,
    // so layers that were sunk into another (beads in the heart) travel with it instead of being lifted out
    let closed = 0;
    const shift = new Map<string, number>();
    order.forEach((id, k) => {
      const bb = boxes.get(id)!;
      let below = -Infinity, support: string | null = null;
      for (let j = 0; j < k; j++) {
        const q = boxes.get(order[j])!;
        if (overlapXY(bb, q) && q.max.z > below) { below = q.max.z; support = order[j]; }
      }
      const own = support !== null && bb.min.z - below > 0.002 ? bb.min.z - below : 0;
      if (own > 0) closed++;
      shift.set(id, own + (support !== null ? shift.get(support) ?? 0 : 0));
    });
    shift.forEach((d, id) => {
      if (d <= 0) return;
      const next = Number(THREE.MathUtils.clamp((offsets[id] ?? 0) - d, -6, 6).toFixed(3));
      offsets[id] = next;
      setOff(id, next);
    });
    root.rotation.copy(rot);
    root.updateMatrixWorld(true);
    requestRenderRef.current?.();
    gapFixRef.current = false;
    setGapReport(closed ? `ضُمّت الطبقات: سُدّ ${closed} فراغ مع الحفاظ على ترتيبها` : '✓ الطبقات متلاصقة أصلاً — لا فراغات');
  };

  const handleSaveToMedalLibrary = async () => {
    const clone = prepareMountClone();
    if (!clone) return;
    try {
      const glb = (await new GLTFExporter().parseAsync(clone, { binary: true })) as ArrayBuffer;
      await saveMedal({
        id: `medal-${Date.now()}`,
        nameAr: medalLabel(),
        thumb: capturePreview(),
        glb,
        attachMode: mountAttach(),
        openingType: bookCordRef.current.openingType,
        created: Date.now(),
      });
      flashExportStatus('حُفظت الميدالية في «مكتبة الميداليات» — تلقينها في استديو الكتب › الميداليات');
    } catch (e) {
      flashExportStatus('تعذّر حفظ الميدالية في المكتبة');
      console.error(e);
    }
  };

  // ── «إظهار الكتاب»: the active book placed around the medal exactly where «تركيب» would put it ──
  const disposeBookPreview = () => {
    const bp = bookPreviewRef.current;
    if (!bp) return;
    bp.group.parent?.remove(bp.group);
    (bp.built as unknown as { dispose?: () => void }).dispose?.();
    bookPreviewRef.current = null;
  };
  useEffect(() => {
    disposeBookPreview();
    const scene = sceneRef.current;
    const kl = keyLightRef.current;
    const setShadowReach = (d: number) => {
      if (!kl) return;
      const c = kl.shadow.camera;
      c.left = -d; c.right = d; c.top = d; c.bottom = -d; c.far = Math.max(26, d * 4);
      c.updateProjectionMatrix();
    };
    if (!showBook || !bookConfig || !scene) {
      const cam = viewCamRef.current, ctl = viewControlsRef.current, pv = preBookViewRef.current;
      if (cam && ctl && pv) { cam.position.copy(pv.pos); ctl.target.copy(pv.target); ctl.update(); preBookViewRef.current = null; }
      if (scene?.fog instanceof THREE.Fog) { scene.fog.near = 18; scene.fog.far = 38; }
      setShadowReach(6);
      requestRenderRef.current?.();
      return;
    }
    const clone = prepareMountClone();
    if (!clone) return;
    const built = buildBookModel(
      { ...bookConfig, openAmount: 0, ...(mountOpts.replaceStrap ? { cordEnabled: false } : {}) },
      maxAnisoRef.current, () => requestRenderRef.current?.());
    const item = {
      id: 'preview', nameAr: '', source: 'custom', attachMode: mountAttach(),
      offsetXRatio: mountOpts.x / 100, offsetYMm: mountOpts.y, offsetZMm: 0,
      scalePercent: mountScalePct(), rotationDeg: 0, metalFinish: bookConfig.hardwareFinish,
      openingType: bookCordRef.current.openingType, spineEyeletIndex: 0,
    } as MountedCharmItem;
    built.root.updateMatrixWorld(true);
    const anchor = built.getMountedCharmWorldAnchor(item);
    anchor.parent.updateMatrixWorld(true);
    const A = new THREE.Matrix4().multiplyMatrices(
      anchor.parent.matrixWorld,
      new THREE.Matrix4().compose(anchor.position, new THREE.Quaternion().setFromEuler(anchor.rotation), new THREE.Vector3(1, 1, 1))
    );
    // same normalisation the book studio applies to a mounted medal
    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    const bookFit = THREE.MathUtils.clamp(Math.min(built.bookWidth / 4.5, built.bookHeight / 5.6), 0.58, 1.12);
    const sN = ((1.85 * bookFit) / Math.max(0.05, size.x, size.y)) * (mountScalePct() / 100);
    const M = new THREE.Matrix4()
      .makeTranslation(center.x, center.y, box.min.z)
      .multiply(new THREE.Matrix4().makeScale(1 / sN, 1 / sN, 1 / sN))
      .multiply(A.clone().invert());
    const group = new THREE.Group();
    group.name = 'BookPreviewForMount';
    group.matrixAutoUpdate = false;
    group.add(built.root);
    built.root.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) { n.castShadow = true; n.receiveShadow = true; }
    });
    scene.add(group);
    bookPreviewRef.current = { group, M, built };

    // frame the whole book: pull the camera back along its current line of sight until the book fits
    const cam = viewCamRef.current, ctl = viewControlsRef.current, mroot = getActiveExportTarget();
    if (cam && ctl && mroot && !preBookViewRef.current) {   // only when the book first appears, not on every slider move
      mroot.updateMatrixWorld(true);
      group.matrix.multiplyMatrices(mroot.matrixWorld, M);
      group.updateMatrixWorld(true);
      // the book's own size (not its bounding box: the model carries large helper planes)
      const sph = new THREE.Sphere(
        new THREE.Vector3().setFromMatrixPosition(built.root.matrixWorld),
        (0.5 * Math.hypot(built.bookWidth * 2, built.bookHeight, built.bookThickness)) / sN
      );
      preBookViewRef.current = { pos: cam.position.clone(), target: ctl.target.clone() };
      const fov = THREE.MathUtils.degToRad(cam.fov) / 2;
      const dist = (sph.radius / Math.sin(Math.min(fov, Math.atan(Math.tan(fov) * cam.aspect)))) * 1.08;
      const dir = cam.position.clone().sub(ctl.target).normalize();
      if (!Number.isFinite(dist) || !Number.isFinite(sph.center.x) || dir.lengthSq() < 0.5) { preBookViewRef.current = null; }
      else {
      ctl.maxDistance = Math.max(42, dist * 1.6);
      cam.far = Math.max(80, dist * 4);
      cam.updateProjectionMatrix();
      ctl.target.copy(sph.center);
      cam.position.copy(sph.center).addScaledVector(dir, dist);
      ctl.update();
      // the studio haze is tuned for the medal alone: push it back so the whole book stays clear
      if (scene.fog instanceof THREE.Fog) { scene.fog.near = dist * 0.9; scene.fog.far = dist * 3; }
      }
    }
    setShadowReach(Math.max(8, (Math.max(built.bookWidth, built.bookHeight) / sN) * 0.8));
    // the book stands on the floor: drop the floor to the book's foot and put the medal plinth away
    const floor = scene.getObjectByName('StageFloor'), plinth = scene.getObjectByName('StagePlinth'), contact = scene.getObjectByName('StageContactShadow');
    const prevFloorY = floor?.position.y;
    const mr = getActiveExportTarget();
    if (floor && mr) {
      mr.updateMatrixWorld(true);
      group.matrix.multiplyMatrices(mr.matrixWorld, M);
      group.updateMatrixWorld(true);
      const footY = new THREE.Vector3().setFromMatrixPosition(built.root.matrixWorld).y - (built.bookHeight * 0.5) / sN;
      floor.position.y = footY - 0.01;
    }
    if (plinth) plinth.visible = false;
    if (contact) contact.visible = false;
    requestRenderRef.current?.();
    return () => {
      disposeBookPreview();
      if (floor && prevFloorY !== undefined) floor.position.y = prevFloorY;
      if (plinth) plinth.visible = false;
      if (contact) contact.visible = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showBook, bookConfig, mountOpts, studioMode, proceduralStats, sculptStats, sizeCm, sizeInfo]);

  const handleExportGLB = async () => {
    const target = getActiveExportTarget();
    if (!target) return;
    try {
      setExportStatus('جارٍ تصدير GLB...');
      await exportObjectToGLB(
        target,
        `keychain-5mm-${studioMode}-${palette.id}.glb`
      );
      flashExportStatus('تم تصدير نموذج GLB');
    } catch {
      flashExportStatus('تعذّر تصدير GLB');
    }
  };

  const handleExportOBJ = () => {
    const target = getActiveExportTarget();
    if (!target) return;
    exportObjectToOBJ(target, `keychain-5mm-${studioMode}-${strapStyle}.obj`);
    flashExportStatus('تم تصدير OBJ + ملف الخامات MTL');
  };

  const buildExportMeta = () => {
    const deletedList =
      studioMode === 'sculpted'
        ? (Object.keys(sculptDeleted) as SculptLayerId[]).filter((k) => sculptDeleted[k])
        : (Object.keys(procDeleted) as ProceduralLayerId[]).filter((k) => procDeleted[k]);
    return {
      mode: studioMode,
      materialEdition,
      metalPalette: materialEdition === 'metal' ? activeMetalPalette : undefined,
      thicknessMm: 5,
      palette,
      metal: activeMetal,
      stats: activeStats,
      colorMode: studioMode === 'sculpted' ? sculptColorMode : undefined,
      strapStyle,
      hasStrapImage: Boolean(strapImageObjRef.current),
      layerOffsets: studioMode === 'sculpted' ? sculptOffsets : procOffsets,
      layerColors: studioMode === 'sculpted' ? sculptColors : procColors,
      layerThickness: studioMode === 'sculpted' ? sculptThickness : procThickness,
      layerCavity: studioMode === 'sculpted' ? sculptCavity : procCavity,
      deletedLayers: deletedList,
      strapDimensionsMm: { ...strapDimsRef.current },
      chainDimensionsMm: strapStyle === 'round-chain' ? { ...chainDimsRef.current } : undefined,
      bookCord: bookCord.enabled ? { ...bookCord } : undefined,
      reliefMap: {
        mode: reliefConfig.mode,
        maxMm: reliefConfig.maxMm,
        minMm: reliefConfig.minMm,
        spanMm: Number((reliefConfig.maxMm - reliefConfig.minMm).toFixed(3)),
        unitsPerMm: KEYCHAIN_UNITS_PER_MM,
        tileSizeMm: reliefConfig.tileSizeMm,
        strength: reliefConfig.strength,
        resolution: 1024,
      },
    };
  };

  const handleExportCode = () => {
    const target = getActiveExportTarget();
    if (!target) return;
    exportObjectToCodeFile(
      target,
      buildExportMeta(),
      `keychain-5mm-${studioMode}-${strapStyle}-code.js`
    );
    flashExportStatus('تم تصدير ملف الكود والخامات والألوان');
  };

  const handleExportAllWithMaterials = async () => {
    const target = getActiveExportTarget();
    if (!target) return;
    try {
      setExportStatus('جارٍ استخراج 3D + الخامات + الكود...');
      await exportObjectToGLB(
        target,
        `keychain-5mm-${studioMode}-${strapStyle}.glb`
      );
      window.setTimeout(() => {
        exportObjectToCodeFile(
          target,
          buildExportMeta(),
          `keychain-5mm-${studioMode}-${strapStyle}-code.js`
        );
      }, 260);
      flashExportStatus('تم استخراج GLB + الكود والخامات');
    } catch {
      flashExportStatus('تعذّر الاستخراج');
    }
  };

  return (
    <div className="flex flex-col lg:flex-row w-full h-[calc(100vh-4rem)] min-h-[680px] overflow-hidden bg-[#EFECE6]">
      {/* Hidden main charm image uploader */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Hidden strap-only image uploader */}
      <input
        ref={strapFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleStrapImageSelected}
        className="hidden"
      />

      {/* Hidden custom grayscale relief / heightmap uploader */}
      <input
        ref={reliefFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleReliefImageSelected}
        className="hidden"
      />

      {/* ── RIGHT SIDE (in RTL, first flex child = RIGHT): Dedicated 3D Preview Viewport ── */}
      <section
        onDragOver={handleViewportDragOver}
        onDragLeave={handleViewportDragLeave}
        onDrop={handleViewportDrop}
        className="relative flex-1 min-h-[340px] lg:min-h-0 overflow-hidden bg-[#EFECE6]"
      >
        {/* Isolated WebGL canvas container (zero sibling HUD nodes inside) */}
        <div ref={mountRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />

        {/* Drag-and-drop overlay for instant image sculpting */}
        {isDraggingImage && (
          <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-[#9E5A68] bg-[#FAF9F6]/90 p-6 text-center">
            <div className="space-y-2">
              <ImagePlus className="mx-auto h-10 w-10 text-[#9E5A68]" />
              <p className="font-display text-xl font-bold text-[#1C1917]">
                أفلت الصورة الجديدة هنا
              </p>
              <p className="text-xs text-[#57534E]">
                سيتم تحويلها مباشرة إلى مجسم ثلاثي الأبعاد بسماكة 5 مم
              </p>
            </div>
          </div>
        )}

        {/* WebGL context-lost fallback */}
        {contextLost && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#EFECE6] p-6 text-center">
            <div className="max-w-sm space-y-3">
              <h2 className="font-display text-2xl font-bold text-[#1C1917]">
                تم إيقاف العرض ثلاثي الأبعاد مؤقتاً
              </h2>
              <p className="text-sm text-[#57534E]">
                جارٍ استعادة سياق الرسومات لعرض الميدالية من جديد.
              </p>
            </div>
          </div>
        )}

        {/* Top-right corner actions: undo + save to the medal library */}
        <div className="absolute top-[4.6rem] right-5 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSmartShade((s) => ({ ...s, on: !s.on }))}
            title="الظلال الذكية: تغميق التجاويف وإضاءة البروزات من التضاريس نفسها (مثل مولّد الكتب)"
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold shadow-sm cursor-pointer ${
              smartShade.on ? 'bg-[#7D3F4B] text-white' : 'bg-white/90 text-[#1C1917] hover:bg-white'
            }`}
          >
            الظلال الذكية
          </button>
          {smartShade.on && (
            <input
              type="range"
              min={0}
              max={150}
              value={smartShade.str}
              title={`قوة الظلال الذكية ${smartShade.str}%`}
              onChange={(e) => setSmartShade((s) => ({ ...s, str: Number(e.target.value) }))}
              className="w-20 accent-[#7D3F4B] cursor-pointer"
            />
          )}
          <button
            type="button"
            onClick={() => setBurnEdges((b) => ({ ...b, on: !b.on }))}
            title="تغميق وحرق الحواف والتفاصيل — أجمل ما يكون على الجلود البنية"
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold shadow-sm cursor-pointer ${
              burnEdges.on ? 'bg-[#5A3220] text-white' : 'bg-white/90 text-[#1C1917] hover:bg-white'
            }`}
          >
            حرق الحواف
          </button>
          {burnEdges.on && (
            <input
              type="range"
              min={0}
              max={150}
              value={burnEdges.str}
              title={`قوة التغميق والحرق ${burnEdges.str}%`}
              onChange={(e) => setBurnEdges((b) => ({ ...b, str: Number(e.target.value) }))}
              className="w-20 accent-[#5A3220] cursor-pointer"
            />
          )}
          <button
            type="button"
            onClick={() => setDarkStage((v) => !v)}
            title="خلفية غامقة متدرجة مع أرضية وظل من أعلى يسار أمامي"
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold shadow-sm cursor-pointer ${
              darkStage || resin.on ? 'bg-[#2A2A2E] text-white' : 'bg-white/90 text-[#1C1917] hover:bg-white'
            }`}
          >
            خلفية غامقة
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyLen === 0}
            title="تراجع خطوة"
            className="flex items-center gap-1 rounded-lg bg-white/90 px-2.5 py-1.5 text-[11px] font-semibold text-[#1C1917] shadow-sm hover:bg-white disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>تراجع</span>
          </button>
          <button
            type="button"
            onClick={handleSaveToMedalLibrary}
            title="حفظ إلى مكتبة الميداليات"
            className="flex items-center gap-1 rounded-lg bg-[#1C1917] px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm hover:bg-[#312D2A] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>حفظ إلى مكتبة الميداليات</span>
          </button>
        </div>

        {/* Top-right minimal title & live millimeter + polygon readout */}
        <div className={`pointer-events-none absolute top-4 right-5 z-10 text-right ${darkStage || resin.on ? '[&_p]:!text-[#E7E5E4]' : ''}`}>
          <p className="font-display text-lg font-bold text-[#1C1917]">
            {studioMode === 'sculpted'
              ? 'التشكيل المباشر من الصورة'
              : 'المجسم ثلاثي الأبعاد التفاعلي'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#57534E] tabular-nums">
            سماكة 5 مم · تضاريس{' '}
            <span dir="ltr" className="inline-block">
              {reliefConfig.maxMm >= 0 ? `+${reliefConfig.maxMm.toFixed(2)}` : reliefConfig.maxMm.toFixed(2)} /{' '}
              {reliefConfig.minMm >= 0 ? `+${reliefConfig.minMm.toFixed(2)}` : reliefConfig.minMm.toFixed(2)} mm
            </span>{' '}
            · 1024px · {activeStats.triangles.toLocaleString('en-US')}
            {studioMode === 'sculpted'
              ? ` / ${MAX_SCULPT_POLYGONS.toLocaleString('en-US')}`
              : ''}{' '}
            بوليقون
          </p>
          {isBuildingSculpt && (
            <p className="mt-1 text-xs text-[#9E5A68]">
              جارٍ تشكيل الشبكة ثلاثية الأبعاد...
            </p>
          )}
          {exportStatus && (
            <p className="mt-1 text-xs font-medium text-[#184F3F]">
              {exportStatus}
            </p>
          )}
        </div>

        {/* Top-left quick actions: Always-accessible Add New Image + Sidebar toggle */}
        <div className="absolute top-4 left-4 z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="إضافة صورة جديدة وتحويلها لمجسم ثلاثي الأبعاد"
            className="flex items-center gap-1.5 rounded-lg bg-[#9E5A68] px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#894A57] cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>إضافة صورة جديدة</span>
          </button>
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            title={dockOpen ? 'إخفاء الإعدادات (H)' : 'إظهار الإعدادات (H)'}
            className="flex items-center gap-1.5 rounded-lg border border-[#1C1917]/15 bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] shadow-sm transition-colors hover:bg-white cursor-pointer"
          >
            {dockOpen ? (
              <>
                <PanelLeftClose className="h-3.5 w-3.5" />
                <span>إخفاء الإعدادات</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="h-3.5 w-3.5" />
                <span>إظهار الإعدادات</span>
              </>
            )}
          </button>
        </div>

        {/* Bottom-center camera preset bar + vertical pan hint (opaque surface, zero blur over WebGL) */}
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1.5 max-w-[95%]">
          <div className="flex flex-wrap items-center justify-center gap-1 rounded-xl border border-[#1C1917]/12 bg-[#FAF9F6] px-2 py-1.5 shadow-sm">
            {CAMERA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePresetClick(preset.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePreset === preset.id
                    ? 'bg-[#1C1917] text-[#F5F3EF]'
                    : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#E2DDD3]'
                }`}
              >
                {preset.labelAr}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setAutoSwing((prev) => !prev)}
              title={autoSwing ? 'إيقاف التأرجح' : 'تشغيل التأرجح'}
              aria-label={autoSwing ? 'إيقاف التأرجح' : 'تشغيل التأرجح'}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ECE8E0] text-[#1C1917] transition-colors hover:bg-[#E2DDD3] cursor-pointer"
            >
              {autoSwing ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleReset}
              title="إعادة ضبط العرض والتوسيط"
              aria-label="إعادة ضبط العرض والتوسيط"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ECE8E0] text-[#1C1917] transition-colors hover:bg-[#E2DDD3] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="pointer-events-none rounded-md bg-[#FAF9F6] px-2.5 py-0.5 text-[10px] text-[#57534E] border border-[#1C1917]/8">
            اسحب أفقيًا للدوران · اسحب رأسيًا للتحريك أعلى/أسفل · التمرير للتكبير
          </p>
        </div>
      </section>

      {/* ── LEFT SIDE (in RTL, second flex child = LEFT): Vertically Structured Settings Sidebar ── */}
      {dockOpen && (
        <aside className="relative z-20 flex w-full lg:w-[390px] xl:w-[420px] shrink-0 flex-col border-t lg:border-t-0 lg:border-r border-[#1C1917]/12 bg-[#F5F3EF] overflow-y-auto">
          <div className="flex flex-col gap-3 p-3.5">
            {/* «مكتبة القوالب»: base shapes the medal is mounted on */}
            <section className="rounded-2xl bg-white p-3.5 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#1C1917]">مكتبة القوالب</h2>
                {template.id !== 'none' && (
                  <input
                    type="color"
                    value={template.color}
                    title="لون القالب"
                    onChange={(e) => setTemplate((t) => ({ ...t, color: e.target.value }))}
                    className="h-5 w-6 cursor-pointer rounded"
                  />
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['none', 'بدون قالب', null],
                    ['puffy-heart', 'قلب منفوخ', 'M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z'],
                    ['puffy-square', 'مربع منفوخ', 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z'],
                  ] as Array<['none' | 'puffy-heart' | 'puffy-square', string, string | null]>
                ).map(([id, label, d]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTemplate((t) => ({ ...t, id }))}
                    className={`flex flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-semibold cursor-pointer ${
                      template.id === id ? 'bg-[#1C1917] text-white' : 'bg-[#F3F0EA] text-[#44403C]'
                    }`}
                  >
                    {d ? (
                      <svg viewBox="0 0 24 24" className="h-6 w-6"><path d={d} fill={template.id === id ? '#F5F3EF' : template.color} /></svg>
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center text-base">∅</span>
                    )}
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              {template.id !== 'none' && (
                <label className="block text-[10px] text-[#57534E]">
                  <span className="flex justify-between">
                    <span>هامش القالب حول الميدالية</span>
                    <span className="tabular-nums font-semibold text-[#1C1917]">{template.pad}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={template.pad}
                    onChange={(e) => setTemplate((t) => ({ ...t, pad: Number(e.target.value) }))}
                    className="w-full accent-[#7D3F4B] cursor-pointer"
                  />
                </label>
              )}
            </section>

            {/* 0. «مكتبة الميداليات»: earlier saved medals, first thing in the panel */}
            <section className="rounded-2xl bg-white p-3.5 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#1C1917]">مكتبة الميداليات السابقة</h2>
                <span className="text-[10px] text-[#78716C]">{medalLib.length}</span>
              </div>
              {medalLib.length === 0 ? (
                <p className="text-[10px] text-[#78716C]">احفظي ميدالية من «حفظ إلى مكتبة الميداليات» وتظهر هنا.</p>
              ) : (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {medalLib.map((m) => (
                    <div key={m.id} className="group relative w-16 shrink-0">
                      <button
                        type="button"
                        title={`تركيب «${m.nameAr}» على الكتاب`}
                        onClick={() => {
                          if (!onMountToBook) return;
                          new GLTFLoader().parse(m.glb.slice(0), '', (gltf) => {
                            onMountToBook({
                              nameAr: m.nameAr,
                              object3D: gltf.scene,
                              previewDataUrl: m.thumb,
                              recommendedAttach: m.attachMode,
                              openingType: m.openingType,
                            });
                            flashExportStatus(`رُكّبت «${m.nameAr}» على الكتاب`);
                          });
                        }}
                        className="block w-full overflow-hidden rounded-lg bg-[#F3F0EA] cursor-pointer hover:ring-2 hover:ring-[#7D3F4B]/40"
                      >
                        {m.thumb ? <img src={m.thumb} alt={m.nameAr} className="aspect-square w-full object-cover" /> : <div className="aspect-square" />}
                        <span className="block truncate px-0.5 text-[9px] text-[#44403C]">{m.nameAr}</span>
                      </button>
                      <button
                        type="button"
                        title="حذف من المكتبة"
                        onClick={() => deleteMedal(m.id)}
                        className="absolute left-0.5 top-0.5 rounded bg-black/60 p-0.5 text-white opacity-0 group-hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* «مقاس الشكل» — chosen first: height in cm, width follows */}
            <section className="rounded-2xl bg-white p-3.5 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#1C1917]">مقاس الشكل</h2>
                {sizeInfo && (
                  <span className="text-[10px] tabular-nums text-[#57534E]">
                    {sizeInfo.wCm.toFixed(1)} × {sizeInfo.hCm.toFixed(1)} سم (عرض × ارتفاع)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-[#44403C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sizeCm.on}
                    onChange={(e) => setSizeCm((v) => ({ ...v, on: e.target.checked }))}
                    className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                  />
                  <span>الارتفاع</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  step={0.5}
                  value={sizeCm.h}
                  onChange={(e) => setSizeCm({ on: true, h: Math.min(30, Math.max(1, Number(e.target.value) || 1)) })}
                  className="w-16 rounded-md bg-[#F3F0EA] px-2 py-1 text-[11px] font-semibold tabular-nums outline-none"
                />
                <span className="text-[11px] text-[#57534E]">سم — والعرض يتناسب تلقائياً</span>
              </div>
            </section>

            {/* 1. Mode & Source Card */}
            <section className="rounded-2xl border border-[#1C1917]/10 bg-white p-3.5 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-[#1C1917]/8 pb-2">
                <h2 className="text-xs font-bold text-[#1C1917]">وضع التصميم والمصدر</h2>
                <span className="text-[10px] text-[#78716C]">سماكة 5 مم</span>
              </div>

              {/* Dedicated Material Edition Switcher: Leather vs Gold/Silver Metals */}
              <div className="rounded-xl border border-[#1C1917]/10 bg-[#FAF9F6] p-1.5 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-semibold text-[#57534E]">قسم الخامة الرئيسي</span>
                  <span className="text-[10px] font-medium text-[#9A7426]">
                    {materialEdition === 'metal' ? 'سلاسل دائرية تلقائياً' : 'أشرطة جلدية'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSwitchMaterialEdition('leather')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                      materialEdition === 'leather'
                        ? 'border-[#1C1917] bg-[#1C1917] text-[#F5F3EF]'
                        : 'border-[#1C1917]/10 bg-white text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    <Ribbon className="h-3.5 w-3.5 shrink-0" />
                    <span>قسم الجلد الطبيعي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchMaterialEdition('metal')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                      materialEdition === 'metal'
                        ? 'border-[#9A7426] bg-[#9A7426] text-white'
                        : 'border-[#D4B475]/50 bg-[#FDF9EE] text-[#7A5414] hover:bg-[#F7EED3]'
                    }`}
                  >
                    <Gem className="h-3.5 w-3.5 shrink-0" />
                    <span>ذهب وفضة</span>
                  </button>
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => setResin((r) => ({ ...r, on: !r.on }))}
                    title="ريزن: إعدادات زجاج مع لون وشفافية لون"
                    className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      resin.on ? 'bg-[#B4577A] text-white' : 'bg-[#FBEFF3] text-[#8A3A5A]'
                    }`}
                  >
                    الريزن
                  </button>
                  <input
                    type="color"
                    value={resin.color}
                    onChange={(e) => setResin((r) => ({ ...r, color: e.target.value, on: true }))}
                    title="لون الريزن"
                    className="h-6 w-7 shrink-0 cursor-pointer rounded"
                  />
                  <label className="flex min-w-0 flex-1 items-center gap-1 text-[10px] text-[#57534E]" title="شفافية اللون: 0 شفاف كالزجاج، 100 لون كثيف">
                    <span className="shrink-0">شفافية اللون</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={resin.opacity}
                      onChange={(e) => setResin((r) => ({ ...r, opacity: Number(e.target.value), on: true }))}
                      className="min-w-0 flex-1 accent-[#B4577A] cursor-pointer"
                    />
                    <span className="w-7 shrink-0 tabular-nums">{resin.opacity}%</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStudioMode('procedural')}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    studioMode === 'procedural'
                      ? 'border-[#1C1917] bg-[#1C1917] text-[#F5F3EF]'
                      : 'border-[#1C1917]/12 bg-[#FAF9F6] text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  الموديل المصمّم
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('sculpted')}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    studioMode === 'sculpted'
                      ? 'border-[#1C1917] bg-[#1C1917] text-[#F5F3EF]'
                      : 'border-[#1C1917]/12 bg-[#FAF9F6] text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  تشكيل من صورة
                </button>
              </div>

              {/* Always-visible Add New Image bar in BOTH procedural and sculpted modes */}
              <div className="rounded-xl border border-[#1C1917]/10 bg-[#FAF9F6] p-2.5 space-y-2">
                <div className="flex items-center gap-2">
                  <img
                    src={sourceImageUrl}
                    alt={sourceImageName}
                    className="h-9 w-9 rounded-lg border border-[#1C1917]/15 bg-white object-cover shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#9E5A68] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#894A57] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                    <span>إضافة صورة جديدة</span>
                  </button>
                  {sourceImageUrl !== ORIGINAL_REFERENCE_SRC && (
                    <button
                      type="button"
                      onClick={handleUseOriginalImage}
                      className="rounded-lg bg-[#ECE8E0] px-2.5 py-2 text-[11px] font-medium text-[#44403C] transition-colors hover:bg-[#E2DDD3] cursor-pointer shrink-0"
                    >
                      الأصلية
                    </button>
                  )}
                </div>
                <p className="truncate text-[10px] text-[#78716C]">
                  الصورة الحالية: {sourceImageName} · يمكنك أيضًا سحب الصورة وإفلاتها على المعاينة
                </p>
              </div>

              {studioMode === 'sculpted' && (
                <div className="space-y-2.5 pt-1">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <label htmlFor="poly-slider" className="w-20 text-[11px] font-medium text-[#1C1917] shrink-0">
                        دقة التشكيل
                      </label>
                      <input
                        id="poly-slider"
                        type="range"
                        min={MIN_SCULPT_POLYGONS}
                        max={MAX_SCULPT_POLYGONS}
                        step={200}
                        value={targetPolygons}
                        onChange={(e) => setTargetPolygons(Number(e.target.value))}
                        className="studio-slider flex-1"
                      />
                      <span className="w-16 text-left text-[11px] font-semibold text-[#1C1917] tabular-nums">
                        {targetPolygons.toLocaleString('en-US')}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label htmlFor="relief-slider" className="w-20 text-[11px] text-[#57534E] shrink-0">
                        البروز
                      </label>
                      <input
                        id="relief-slider"
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={reliefStrength}
                        onChange={(e) => setReliefStrength(Number(e.target.value))}
                        className="studio-slider flex-1"
                      />
                      <span className="w-12 text-left text-[11px] text-[#57534E] tabular-nums">
                        {Math.round(reliefStrength * 100)}%
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label htmlFor="bg-slider" className="w-20 text-[11px] text-[#57534E] shrink-0">
                        عزل الخلفية
                      </label>
                      <input
                        id="bg-slider"
                        type="range"
                        min={0}
                        max={0.4}
                        step={0.02}
                        value={bgThreshold}
                        onChange={(e) => setBgThreshold(Number(e.target.value))}
                        className="studio-slider flex-1"
                      />
                      <span className="w-12 text-left text-[11px] text-[#57534E] tabular-nums">
                        {Math.round((bgThreshold / 0.4) * 100)}%
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setSculptColorMode((prev) =>
                          prev === 'photo' ? 'leather' : 'photo'
                        )
                      }
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        sculptColorMode === 'photo'
                          ? 'bg-[#1C1917] text-[#F5F3EF]'
                          : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#E2DDD3]'
                      }`}
                    >
                      {sculptColorMode === 'photo' ? 'ألوان الصورة' : 'جلد موحّد'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvertRelief((prev) => !prev)}
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        invertRelief
                          ? 'bg-[#1C1917] text-[#F5F3EF]'
                          : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#E2DDD3]'
                      }`}
                    >
                      عكس البروز
                    </button>
                    <button
                      type="button"
                      onClick={() => setWireframe((prev) => !prev)}
                      title="إظهار شبكة المضلعات"
                      className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        wireframe
                          ? 'bg-[#9E5A68] text-white'
                          : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#E2DDD3]'
                      }`}
                    >
                      <Grid3X3 className="h-3 w-3" />
                      <span>الشبكة</span>
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* 2. Strap Head / Circular Metal Chain Type & Unbounded Parametric Dimensions Card */}
            <section className="rounded-2xl border border-[#1C1917]/10 bg-white p-3.5 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-[#1C1917]/8 pb-2">
                <div className="flex items-center gap-1.5">
                  {strapStyle === 'round-chain' ? (
                    <Link2 className="h-3.5 w-3.5 text-[#9A7426]" />
                  ) : (
                    <Ribbon className="h-3.5 w-3.5 text-[#9E5A68]" />
                  )}
                  <h2 className="text-xs font-bold text-[#1C1917]">
                    {strapStyle === 'round-chain'
                      ? 'السلسلة الدائرية المعدنية وأبعادها'
                      : 'رأس خيط الجلد وأبعاده'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleResetStrapDims}
                  className="rounded-md bg-[#ECE8E0] px-2 py-0.5 text-[10px] font-medium text-[#44403C] hover:bg-[#E2DDD3] cursor-pointer"
                >
                  المقاس الافتراضي
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStrapNone(true)}
                  title="بدون رأس ولا شريط ولا مشبك"
                  className={`col-span-2 rounded-xl border p-2 text-center text-[11px] font-medium transition-colors cursor-pointer ${
                    strapNone ? 'border-[#1C1917] bg-[#1C1917] text-[#F5F3EF]' : 'border-[#1C1917]/10 bg-[#FAF9F6] text-[#1C1917] hover:bg-[#F3F0EA]'
                  }`}
                >
                  بلا
                </button>
                {STRAP_STYLES.map((st) => {
                  const selected = !strapNone && st.id === strapStyle;
                  const isChain = st.id === 'round-chain';
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setStrapNone(false);
                        setStrapStyle(st.id);
                      }}
                      title={st.descriptionAr}
                      className={`${isChain ? 'col-span-2' : ''} flex items-center gap-2 rounded-xl border p-2 text-right transition-colors cursor-pointer ${
                        selected
                          ? isChain
                            ? 'border-[#9A7426] bg-[#9A7426] text-white'
                            : 'border-[#1C1917] bg-[#1C1917] text-[#F5F3EF]'
                          : isChain
                            ? 'border-[#D4B475]/55 bg-[#FDF9EE] text-[#7A5414] hover:bg-[#F7EED3]'
                            : 'border-[#1C1917]/10 bg-[#FAF9F6] text-[#1C1917] hover:bg-[#F3F0EA]'
                      }`}
                    >
                      {st.previewSrc && (
                        <img
                          src={st.previewSrc}
                          alt={st.shortAr}
                          className="h-8 w-8 rounded-md border border-black/10 bg-white object-contain shrink-0"
                        />
                      )}
                      {isChain && (
                        <Link2
                          className={`h-4 w-4 shrink-0 ${
                            selected ? 'text-white' : 'text-[#9A7426]'
                          }`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-medium truncate">{st.shortAr}</p>
                        <p
                          className={`text-[9px] truncate ${
                            selected
                              ? isChain
                                ? 'text-[#FDECC4]'
                                : 'text-[#D6D3D1]'
                              : 'text-[#78716C]'
                          }`}
                        >
                          {st.nameAr}
                        </p>
                      </div>
                      {isChain && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[9px] font-semibold tabular-nums shrink-0 ${
                            selected
                              ? 'bg-white/20 text-white'
                              : 'bg-[#9A7426]/12 text-[#7A5414]'
                          }`}
                        >
                          {chainLinkCount} حلقة
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-[#1C1917]/10 bg-[#FAF9F6] p-3 space-y-2.5">
                {strapStyle === 'round-chain' ? (
                  <>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[#78716C]">
                        حلقات دائرية متداخلة بتناوب 90° ومفصلية حقيقية
                      </span>
                      <span className="font-semibold text-[#7A5414] tabular-nums shrink-0">
                        {chainLinkCount} حلقة
                      </span>
                    </div>
                    <ParametricMmControl
                      label="طول السلسلة"
                      value={chainDims.lengthMm}
                      min={8}
                      sliderMin={10}
                      sliderMaxBase={140}
                      step={1}
                      onChange={(v) => handleChainDimChange({ lengthMm: v })}
                    />
                    <ParametricMmControl
                      label="قطر الحلقة الدائرية"
                      value={chainDims.linkDiameterMm}
                      min={4}
                      sliderMin={5}
                      sliderMaxBase={26}
                      step={0.5}
                      onChange={(v) => handleChainDimChange({ linkDiameterMm: v })}
                    />
                    <ParametricMmControl
                      label="سماكة سلك الحلقة"
                      value={chainDims.wireThicknessMm}
                      min={0.6}
                      sliderMin={0.8}
                      sliderMaxBase={6}
                      step={0.1}
                      onChange={(v) => handleChainDimChange({ wireThicknessMm: v })}
                    />
                    <ParametricMmControl
                      label="نصف قطر حلقة المفاتيح"
                      value={chainDims.ringRadiusMm}
                      min={5}
                      sliderMin={6}
                      sliderMaxBase={35}
                      step={0.5}
                      onChange={(v) => handleChainDimChange({ ringRadiusMm: v })}
                    />
                  </>
                ) : (
                  <>
                    <p className="text-[10px] text-[#78716C]">
                      أبعاد الجزء النحيف القابل للاستطالة (بلا حد أعلى) — يبقى الرأس والقفل دون تشويه
                    </p>
                    <ParametricMmControl
                      label="طول الشريط"
                      value={strapDims.lengthMm}
                      min={2}
                      sliderMin={5}
                      sliderMaxBase={150}
                      step={1}
                      onChange={(v) => handleStrapDimChange({ lengthMm: v })}
                    />
                    <ParametricMmControl
                      label="عرض الشريط"
                      value={strapDims.widthMm}
                      min={0.5}
                      sliderMin={1}
                      sliderMaxBase={40}
                      step={0.5}
                      onChange={(v) => handleStrapDimChange({ widthMm: v })}
                    />
                    <ParametricMmControl
                      label="سماكة الشريط"
                      value={strapDims.thicknessMm}
                      min={0.2}
                      sliderMin={0.3}
                      sliderMaxBase={10}
                      step={0.1}
                      onChange={(v) => handleStrapDimChange({ thicknessMm: v })}
                    />
                    {strapStyle === 'clasp' && (
                      <ParametricMmControl
                        label="نصف قطر المعدن"
                        value={strapDims.metalRadiusMm}
                        min={3}
                        sliderMin={5}
                        sliderMaxBase={80}
                        step={1}
                        onChange={(v) => handleStrapDimChange({ metalRadiusMm: v })}
                      />
                    )}
                  </>
                )}

                {/* Strap front/back Z position centered at 0: negative = back, positive = front */}
                {(() => {
                  const rawOffsetUnits =
                    studioMode === 'procedural' ? procOffsets.strapGroup : sculptOffsets.strap;
                  const posMm = Number((rawOffsetUnits / KEYCHAIN_UNITS_PER_MM).toFixed(2));
                  const applyPosMm = (nextMm: number) => {
                    const nextUnits = Number((nextMm * KEYCHAIN_UNITS_PER_MM).toFixed(3));
                    if (studioMode === 'procedural') {
                      handleProcLayerOffset('strapGroup', nextUnits);
                    } else {
                      handleSculptLayerOffset('strap', nextUnits);
                    }
                  };
                  const absLimit = Math.max(15, Math.ceil(Math.abs(posMm)));
                  return (
                    <div className="border-t border-[#1C1917]/10 pt-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#1C1917]">
                          موضع الشريط (أمام / خلف)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => applyPosMm(0)}
                            title="توسيط الشريط عند الصفر"
                            className="rounded-md bg-[#ECE8E0] px-1.5 py-0.5 text-[10px] font-medium text-[#44403C] hover:bg-[#DDD7CC] cursor-pointer"
                          >
                            0 وسط
                          </button>
                          <div className="flex items-center gap-1 rounded-lg border border-[#1C1917]/15 bg-white px-1.5 py-0.5">
                            <input
                              type="number"
                              dir="ltr"
                              aria-label="موضع الشريط بالمليمتر (سالب للخلف وموجب للأمام)"
                              step={0.5}
                              value={posMm}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                if (Number.isFinite(parsed)) applyPosMm(parsed);
                              }}
                              className="w-14 bg-transparent text-left text-[11px] font-semibold text-[#1C1917] tabular-nums outline-none"
                            />
                            <span className="text-[10px] text-[#78716C] shrink-0">مم</span>
                          </div>
                        </div>
                      </div>
                      <input
                        type="range"
                        aria-label="شريط موضع الشريط أمام وخلف"
                        min={-absLimit}
                        max={absLimit}
                        step={0.5}
                        value={posMm}
                        onChange={(e) => applyPosMm(Number(e.target.value))}
                        className="studio-slider w-full"
                      />
                      <div className="flex items-center justify-between text-[9px] text-[#78716C]">
                        <span>سالب (−) = للخلف</span>
                        <span className="font-medium text-[#1C1917]">
                          {Math.abs(posMm) < 0.05
                            ? 'الوسط (0)'
                            : posMm > 0
                              ? `أمام (+${posMm.toFixed(1)} مم)`
                              : `خلف (${posMm.toFixed(1)} مم)`}
                        </span>
                        <span>موجب (+) = للأمام</span>
                      </div>

                      {/* Free Vertical Strap Position Control (أعلى / أسفل) */}
                      <div className="border-t border-[#1C1917]/10 pt-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#1C1917]">
                            موضع الشريط (أعلى / أسفل)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStrapOffsetYMm(0)}
                              title="إرجاع الشريط لموضعه الافتراضي"
                              className="rounded-md bg-[#ECE8E0] px-1.5 py-0.5 text-[10px] font-medium text-[#44403C] hover:bg-[#DDD7CC] cursor-pointer"
                            >
                              0 افتراضي
                            </button>
                            <div className="flex items-center gap-1 rounded-lg border border-[#1C1917]/15 bg-white px-1.5 py-0.5">
                              <input
                                type="number"
                                dir="ltr"
                                aria-label="تحريك الشريط للأعلى وللأسفل بالمليمتر"
                                step={0.5}
                                value={strapOffsetYMm}
                                onChange={(e) => {
                                  const parsed = parseFloat(e.target.value);
                                  if (Number.isFinite(parsed)) handleStrapOffsetYMm(parsed);
                                }}
                                className="w-14 bg-transparent text-left text-[11px] font-semibold text-[#1C1917] tabular-nums outline-none"
                              />
                              <span className="text-[10px] text-[#78716C] shrink-0">مم</span>
                            </div>
                          </div>
                        </div>
                        <input
                          type="range"
                          aria-label="شريط موضع الشريط أعلى وأسفل"
                          min={-Math.max(30, Math.ceil(Math.abs(strapOffsetYMm)))}
                          max={Math.max(30, Math.ceil(Math.abs(strapOffsetYMm)))}
                          step={0.5}
                          value={strapOffsetYMm}
                          onChange={(e) => handleStrapOffsetYMm(Number(e.target.value))}
                          className="studio-slider w-full"
                        />
                        <div className="flex items-center justify-between text-[9px] text-[#78716C]">
                          <span>سالب (−) = لأسفل</span>
                          <span className="font-medium text-[#1C1917]">
                            {Math.abs(strapOffsetYMm) < 0.05
                              ? 'الموضع الافتراضي (0)'
                              : strapOffsetYMm > 0
                                ? `أعلى (+${strapOffsetYMm.toFixed(1)} مم)`
                                : `أسفل (${strapOffsetYMm.toFixed(1)} مم)`}
                          </span>
                          <span>موجب (+) = لأعلى</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {strapStyle !== 'round-chain' && (
                <div className="flex items-center gap-2">
                  {strapImageUrl && (
                    <img
                      src={strapImageUrl}
                      alt={strapImageName || 'صورة الخيط'}
                      className="h-8 w-8 rounded-lg border border-[#1C1917]/15 object-cover shrink-0"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => strapFileInputRef.current?.click()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#9E5A68] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#894A57] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>إدراج صورة للخيط فقط</span>
                  </button>
                  {strapImageUrl && (
                    <button
                      type="button"
                      onClick={handleClearStrapImage}
                      title="إزالة صورة الخيط"
                      aria-label="إزالة صورة الخيط"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECE8E0] text-[#1C1917] hover:bg-[#E2DDD3] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* 2.0 Book-Cover Stretched Cord / Wide Leather Strap & Hole/Slit Mounting Card */}
            <section className="rounded-2xl border border-[#1C1917]/10 bg-white p-3.5 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-[#1C1917]/8 pb-2">
                <div className="flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-[#7D3F4B]" />
                  <h2 className="text-xs font-bold text-[#1C1917]">خيط الكتب والخرم / الشق</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setBookCord({ ...DEFAULT_BOOK_CORD_OPTIONS, enabled: bookCord.enabled })}
                  className="rounded-md bg-[#ECE8E0] px-2 py-0.5 text-[10px] font-medium text-[#44403C] hover:bg-[#E2DDD3] cursor-pointer"
                >
                  إعداد افتراضي
                </button>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-[#1C1917]/10 bg-[#FAF9F6] px-3 py-2 cursor-pointer hover:bg-[#F3EFE8] transition-colors">
                <input
                  type="checkbox"
                  checked={bookCord.enabled}
                  onChange={(e) =>
                    setBookCord((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-[#1C1917]/30 accent-[#7D3F4B] cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <span className="block text-[11px] font-bold text-[#1C1917]">
                    تفعيل خيط الكتب الممدود وتثبيت الشكل
                  </span>
                  <span className="block text-[10px] text-[#78716C] leading-snug">
                    {bookCord.enabled
                      ? `${bookCord.attachMode === 'single-top' ? 'خرمة من الأعلى' : 'خرمتين يمين ويسار'} · ${bookCord.openingType === 'hole' ? 'حلقة دائرية' : 'شق مستطيل'} · ${bookCord.cordType === 'cord' ? 'خيط ممدود' : 'شريط جلدي عريض'}`
                      : 'مخفي حالياً — فعّله لتجهيز الشكل للتركيب على خيط أو حزام غلاف الكتاب.'}
                  </span>
                </div>
              </label>

              {bookCord.enabled && (
                <div className="space-y-3">
                  {/* Attachment mode: 1 top vs 2 sides */}
                  <div className="space-y-1">
                    <span className="block text-[10px] font-bold text-[#57534E]">
                      طريقة تمرير الخيط في الشكل
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([
                        { id: 'single-top', label: 'خرمة واحدة من الأعلى' },
                        { id: 'dual-sides', label: 'خرمتين يمين ويسار' },
                      ] as Array<{ id: BookCordAttachMode; label: string }>).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBookCord((prev) => ({ ...prev, attachMode: opt.id }))}
                          className={`rounded-xl px-2 py-2 text-[10.5px] font-semibold transition-all cursor-pointer ${
                            bookCord.attachMode === opt.id
                              ? 'bg-[#7D3F4B] text-white shadow-sm'
                              : 'bg-[#F5F2EC] text-[#44403C] hover:bg-[#EAE5DC]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Opening type: round eyelet hole vs rectangular slit */}
                  <div className="space-y-1">
                    <span className="block text-[10px] font-bold text-[#57534E]">
                      شكل الفتحة
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([
                        { id: 'hole', label: 'خرمة / حلقة دائرية' },
                        { id: 'slit', label: 'شق مستطيل' },
                      ] as Array<{ id: BookCordOpeningType; label: string }>).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBookCord((prev) => ({ ...prev, openingType: opt.id }))}
                          className={`rounded-xl px-2 py-2 text-[10.5px] font-semibold transition-all cursor-pointer ${
                            bookCord.openingType === opt.id
                              ? 'bg-[#1C1917] text-white shadow-sm'
                              : 'bg-[#F5F2EC] text-[#44403C] hover:bg-[#EAE5DC]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Cord type: round taut cord vs wide flat leather strap */}
                  <div className="space-y-1">
                    <span className="block text-[10px] font-bold text-[#57534E]">
                      نوع الخيط الممدود
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([
                        { id: 'cord', label: 'خيط ممدود' },
                        { id: 'wide-strap', label: 'شريط جلدي عريض' },
                      ] as Array<{ id: BookCordType; label: string }>).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setBookCord((prev) => ({
                              ...prev,
                              cordType: opt.id,
                              openingType: opt.id === 'wide-strap' ? 'slit' : prev.openingType,
                            }))
                          }
                          className={`rounded-xl px-2 py-2 text-[10.5px] font-semibold transition-all cursor-pointer ${
                            bookCord.cordType === opt.id
                              ? 'bg-[#7D3F4B] text-white shadow-sm'
                              : 'bg-[#F5F2EC] text-[#44403C] hover:bg-[#EAE5DC]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Whole-charm scale relative to the fixed cord */}
                  <div className="rounded-xl border border-[#7D3F4B]/20 bg-[#FAF6F6] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#7D3F4B]">حجم الشكل كامل بالنسبة للخيط</span>
                      <span className="font-mono font-bold text-[#1C1917]" dir="ltr">
                        {Math.round(bookCord.charmScalePercent)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={200}
                      step={1}
                      value={bookCord.charmScalePercent}
                      onChange={(e) =>
                        setBookCord((prev) => ({
                          ...prev,
                          charmScalePercent: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#7D3F4B] cursor-pointer"
                    />
                    <div className="flex items-center justify-between text-[9px] text-[#78716C]">
                      <span>25% (أصغر)</span>
                      <span>100% (طبيعي)</span>
                      <span>200% (أكبر)</span>
                    </div>
                  </div>

                  {/* Cord length */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-semibold text-[#44403C]">طول الخيط الممدود</span>
                      <span className="font-mono font-semibold text-[#1C1917]" dir="ltr">
                        {bookCord.cordLengthMm.toFixed(0)} مم
                      </span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={260}
                      step={1}
                      value={bookCord.cordLengthMm}
                      onChange={(e) =>
                        setBookCord((prev) => ({
                          ...prev,
                          cordLengthMm: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#7D3F4B] cursor-pointer"
                    />
                  </div>

                  {/* Conditional dimensions: cord diameter OR wide strap width + thickness */}
                  {bookCord.cordType === 'cord' ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-[#44403C]">سماكة الخيط</span>
                        <span className="font-mono font-semibold text-[#1C1917]" dir="ltr">
                          {bookCord.cordDiameterMm.toFixed(1)} مم
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={8}
                        step={0.1}
                        value={bookCord.cordDiameterMm}
                        onChange={(e) =>
                          setBookCord((prev) => ({
                            ...prev,
                            cordDiameterMm: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#7D3F4B] cursor-pointer"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-semibold text-[#44403C]">عرض الشريط</span>
                          <span className="font-mono font-semibold text-[#1C1917]" dir="ltr">
                            {bookCord.strapWidthMm.toFixed(0)} مم
                          </span>
                        </div>
                        <input
                          type="range"
                          min={6}
                          max={36}
                          step={0.5}
                          value={bookCord.strapWidthMm}
                          onChange={(e) =>
                            setBookCord((prev) => ({
                              ...prev,
                              strapWidthMm: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#7D3F4B] cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-semibold text-[#44403C]">سماكة الشريط</span>
                          <span className="font-mono font-semibold text-[#1C1917]" dir="ltr">
                            {bookCord.strapThicknessMm.toFixed(1)} مم
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.8}
                          max={4.5}
                          step={0.1}
                          value={bookCord.strapThicknessMm}
                          onChange={(e) =>
                            setBookCord((prev) => ({
                              ...prev,
                              strapThicknessMm: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#7D3F4B] cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {/* Vertical offset when dual-sides */}
                  {bookCord.attachMode === 'dual-sides' && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-[#44403C]">ارتفاع الخرمتين / الخيط</span>
                        <span className="font-mono font-semibold text-[#1C1917]" dir="ltr">
                          {bookCord.openingOffsetYMm >= 0 ? '+' : ''}
                          {bookCord.openingOffsetYMm.toFixed(1)} مم
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-25}
                        max={25}
                        step={0.5}
                        value={bookCord.openingOffsetYMm}
                        onChange={(e) =>
                          setBookCord((prev) => ({
                            ...prev,
                            openingOffsetYMm: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#7D3F4B] cursor-pointer"
                      />
                    </div>
                  )}

                  {/* Z depth offset */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-semibold text-[#44403C]">موضع الخيط أمام / خلف</span>
                      <span className="font-mono font-semibold text-[#1C1917]" dir="ltr">
                        {bookCord.cordOffsetZMm >= 0 ? '+' : ''}
                        {bookCord.cordOffsetZMm.toFixed(1)} مم
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-10}
                      max={10}
                      step={0.2}
                      value={bookCord.cordOffsetZMm}
                      onChange={(e) =>
                        setBookCord((prev) => ({
                          ...prev,
                          cordOffsetZMm: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#7D3F4B] cursor-pointer"
                    />
                  </div>

                  {/* Cord / wide strap color picker + swatches */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10.5px] font-semibold text-[#44403C]">لون الخيط / الشريط</span>
                    <div className="flex items-center gap-1.5">
                      {['#7D3F4B', '#1C1917', '#8B5A2B', '#D8C7B2', '#184F3F'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setBookCord((prev) => ({ ...prev, cordColorHex: hex }))}
                          title={hex}
                          aria-label={`لون الخيط ${hex}`}
                          className={`h-5 w-5 rounded-full border cursor-pointer transition-transform ${
                            bookCord.cordColorHex.toLowerCase() === hex.toLowerCase()
                              ? 'scale-110 border-[#1C1917] ring-2 ring-[#7D3F4B]/40'
                              : 'border-[#1C1917]/20 hover:scale-105'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        value={bookCord.cordColorHex}
                        onChange={(e) =>
                          setBookCord((prev) => ({ ...prev, cordColorHex: e.target.value }))
                        }
                        title="اختيار لون مخصص"
                        aria-label="اختيار لون مخصص للخيط"
                        className="h-6 w-6 cursor-pointer rounded border border-[#1C1917]/20 bg-transparent p-0"
                      />
                    </div>
                  </div>

                  {/* Hide keychain strap toggle */}
                  <label className="flex items-center gap-2 rounded-lg bg-[#FAF9F6] px-2.5 py-1.5 text-[10.5px] text-[#44403C] cursor-pointer hover:bg-[#F3EFE8]">
                    <input
                      type="checkbox"
                      checked={bookCord.hideKeychainStrap}
                      onChange={(e) =>
                        setBookCord((prev) => ({
                          ...prev,
                          hideKeychainStrap: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 rounded accent-[#7D3F4B] cursor-pointer shrink-0"
                    />
                    <span>إخفاء ميدالية المفتاح العلوية تلقائياً</span>
                  </label>
                </div>
              )}
            </section>

            {/* 2a. Rear Notebook-Cover Mounting Pin/Stud Card (default: 10 mm / 1 cm from top edge) */}
            <section className="rounded-2xl border border-[#1C1917]/10 bg-white p-3.5 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-[#1C1917]/8 pb-2">
                <div className="flex items-center gap-1.5">
                  <Pin className="h-3.5 w-3.5 text-[#9E5A68]" />
                  <h2 className="text-xs font-bold text-[#1C1917]">دبوس التثبيت الخلفي (لغلاف الدفتر)</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setBackPin({ ...DEFAULT_BACK_PIN_OPTIONS })}
                  className="rounded-md bg-[#ECE8E0] px-2 py-0.5 text-[10px] font-medium text-[#44403C] hover:bg-[#E2DDD3] cursor-pointer"
                >
                  1 سم من الأعلى
                </button>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-[#1C1917]/10 bg-[#FAF9F6] px-3 py-2 cursor-pointer hover:bg-[#F3EFE8] transition-colors">
                <input
                  type="checkbox"
                  checked={backPin.enabled}
                  onChange={(e) =>
                    setBackPin((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-[#1C1917]/30 accent-[#9E5A68] cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <span className="block text-[11px] font-bold text-[#1C1917]">
                    إضافة دبوس في ظهر الشكل
                  </span>
                  <span className="block text-[10px] text-[#78716C] leading-snug">
                    {backPin.enabled
                      ? `مثبّت في الخلف على بعد ${backPin.distanceFromTopMm.toFixed(1)} مم (${(
                          backPin.distanceFromTopMm / 10
                        ).toFixed(2)} سم) من الأعلى.`
                      : 'مخفي حالياً — فعّله لتثبيت الشكل على غلاف دفتر جلدي.'}
                  </span>
                </div>
              </label>

              {backPin.enabled && (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'pin', label: 'دبوس تثبيت' },
                      { id: 'stud', label: 'رأس كبس مسطح' },
                    ] as Array<{ id: BackPinStyle; label: string }>).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBackPin((prev) => ({ ...prev, style: opt.id }))}
                        className={`rounded-lg py-1.5 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                          backPin.style === opt.id
                            ? 'bg-[#1C1917] text-white'
                            : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#E2DDD3]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] text-[#44403C]">
                      <span>المسافة من الأعلى</span>
                      <span className="font-mono font-semibold text-[#1C1917]">
                        {backPin.distanceFromTopMm.toFixed(1)} مم ({(backPin.distanceFromTopMm / 10).toFixed(1)} سم)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={35}
                      step={0.5}
                      value={backPin.distanceFromTopMm}
                      onChange={(e) =>
                        setBackPin((prev) => ({
                          ...prev,
                          distanceFromTopMm: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#9E5A68] cursor-pointer"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-[#44403C]">
                        <span>الطول</span>
                        <span className="font-mono font-semibold text-[#1C1917]">
                          {backPin.lengthMm.toFixed(1)} مم
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={15}
                        step={0.5}
                        value={backPin.lengthMm}
                        onChange={(e) =>
                          setBackPin((prev) => ({
                            ...prev,
                            lengthMm: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#9E5A68] cursor-pointer"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-[#44403C]">
                        <span>القطر</span>
                        <span className="font-mono font-semibold text-[#1C1917]">
                          {backPin.diameterMm.toFixed(1)} مم
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        step={0.1}
                        value={backPin.diameterMm}
                        onChange={(e) =>
                          setBackPin((prev) => ({
                            ...prev,
                            diameterMm: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#9E5A68] cursor-pointer"
                      />
                    </label>
                  </div>
                </>
              )}
            </section>

            {/* 2b. Optional Arabic Calligraphy Debossing (with full harakat/diacritics & stop-at-layer control) */}
            {studioMode === 'procedural' && (
              <section className="rounded-2xl border border-[#1C1917]/10 bg-white p-3.5 shadow-sm space-y-3">
                <div className="flex items-center justify-between border-b border-[#1C1917]/8 pb-2">
                  <div className="flex items-center gap-1.5">
                    <Type className="h-3.5 w-3.5 text-[#9E5A68]" />
                    <h2 className="text-xs font-bold text-[#1C1917]">النص العربي والحركات</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCalligraphy({
                        ...DEFAULT_CALLIGRAPHY_OPTIONS,
                        lines: [...DEFAULT_CALLIGRAPHY_OPTIONS.lines] as [string, string, string],
                      })
                    }
                    className="rounded-md bg-[#ECE8E0] px-2 py-0.5 text-[10px] font-medium text-[#44403C] hover:bg-[#E2DDD3] cursor-pointer"
                  >
                    الآية الأصلية
                  </button>
                </div>

                {/* Optional Checkbox for Text Debossing (تجويف النص اختياري وليس إجبارياً) */}
                <label className="flex items-start gap-2.5 rounded-xl border border-[#1C1917]/10 bg-[#FAF9F6] px-3 py-2.5 cursor-pointer hover:bg-[#F3EFE8] transition-colors">
                  <input
                    type="checkbox"
                    checked={calligraphy.debossed}
                    onChange={(e) =>
                      setCalligraphy((prev) => ({
                        ...prev,
                        debossed: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[#1C1917]/30 accent-[#9E5A68] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="block text-[11px] font-bold text-[#1C1917]">
                      تفعيل تجويف النص بالحركات
                    </span>
                    <span className="block text-[10px] text-[#78716C] leading-snug">
                      {calligraphy.debossed
                        ? 'مفعّل: اختر أدناه عند أي طبقة يتوقف التجويف أو يمر عبر جميع الطبقات.'
                        : 'غير مفعّل (اختياري): النص بارز على سطح الجلد.'}
                    </span>
                  </div>
                </label>

                {/* Multi-layer cavity stop selector: lets user stop at a specific layer or pierce ALL layers */}
                {calligraphy.debossed && (
                  <div className="space-y-1.5 rounded-xl border border-[#9E5A68]/20 bg-[#9E5A68]/5 p-2.5">
                    <span className="block text-[10.5px] font-bold text-[#1C1917]">
                      إيقاف التجويف عند الطبقة:
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([
                        { id: 'heartPuff', label: 'الوجه الأمامي فقط' },
                        { id: 'heartScallop', label: 'حتى القلب المشرشر' },
                        { id: 'backPlate', label: 'حتى اللوحة الخلفية' },
                        { id: 'all', label: 'ثقب نافذ عبر الكل' },
                      ] as Array<{ id: CalligraphyCutDepth; label: string }>).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setCalligraphy((prev) => ({ ...prev, stopAtLayer: opt.id }))
                          }
                          className={`rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                            calligraphy.stopAtLayer === opt.id
                              ? 'bg-[#9E5A68] text-white'
                              : 'bg-white text-[#44403C] border border-[#1C1917]/10 hover:bg-[#ECE8E0]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Finish & Color mode */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCalligraphy((prev) => ({ ...prev, blindDeboss: true }))
                    }
                    className={`rounded-lg py-1.5 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      calligraphy.blindDeboss
                        ? 'bg-[#1C1917] text-white'
                        : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#E2DDD3]'
                    }`}
                  >
                    {calligraphy.debossed ? 'حفر جلد طبيعي' : 'لون التصميم الافتراضي'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCalligraphy((prev) => ({
                        ...prev,
                        blindDeboss: false,
                        textColorHex: prev.textColorHex || palette.edgeHex,
                      }))
                    }
                    className={`rounded-lg py-1.5 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      !calligraphy.blindDeboss
                        ? 'bg-[#1C1917] text-white'
                        : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#E2DDD3]'
                    }`}
                  >
                    لون مخصّص
                  </button>
                </div>

                {!calligraphy.blindDeboss && (
                  <label className="flex items-center justify-between rounded-lg bg-[#FAF9F6] px-2.5 py-1.5 text-[10.5px] text-[#44403C]">
                    <span>{calligraphy.debossed ? 'لون بطن التجويف' : 'لون النص'}</span>
                    <input
                      type="color"
                      value={calligraphy.textColorHex || palette.edgeHex}
                      onChange={(e) =>
                        setCalligraphy((prev) => ({
                          ...prev,
                          textColorHex: e.target.value,
                        }))
                      }
                      className="h-6 w-10 cursor-pointer rounded border border-[#1C1917]/15 bg-transparent"
                    />
                  </label>
                )}

                {/* Depth / height control in mm */}
                <label className="block space-y-1">
                  <div className="flex items-center justify-between text-[10.5px] text-[#44403C]">
                    <span>{calligraphy.debossed ? 'عمق التجويف (مم)' : 'ارتفاع البروز (مم)'}</span>
                    <span className="font-mono font-semibold text-[#1C1917]">
                      {calligraphy.depthMm.toFixed(2)} مم
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1.3}
                    step={0.05}
                    value={calligraphy.depthMm}
                    onChange={(e) =>
                      setCalligraphy((prev) => ({
                        ...prev,
                        depthMm: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-[#9E5A68] cursor-pointer"
                  />
                </label>

                {/* 3 Editable RTL Arabic lines preserving harakat verbatim */}
                <div className="space-y-1.5">
                  <span className="block text-[10px] font-medium text-[#78716C]">
                    عدّل الأسطر الثلاثة مع الحركات والتشكيل:
                  </span>
                  {([0, 1, 2] as const).map((idx) => (
                    <input
                      key={idx}
                      type="text"
                      dir="rtl"
                      value={calligraphy.lines[idx]}
                      placeholder={`السطر ${idx + 1}`}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCalligraphy((prev) => {
                          const nextLines = [...prev.lines] as [string, string, string];
                          nextLines[idx] = val;
                          return { ...prev, lines: nextLines };
                        });
                      }}
                      className="w-full rounded-lg border border-[#1C1917]/12 bg-[#FAF9F6] px-2.5 py-1.5 text-right text-xs font-medium text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#9E5A68] focus:outline-none"
                    />
                  ))}
                </div>
              </section>
            )}

            {/* 3. Precision 1024×1024 Leather Relief Map Card (Applies to body AND strap) */}
            <section className="rounded-2xl border border-[#1C1917]/10 bg-white p-3.5 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-[#1C1917]/8 pb-2">
                <div className="flex items-center gap-1.5">
                  <Mountain className="h-3.5 w-3.5 text-[#9E5A68]" />
                  <h2 className="text-xs font-bold text-[#1C1917]">
                    {materialEdition === 'metal'
                      ? 'خريطة النقش والتضاريس المعدنية (1024px)'
                      : 'خريطة تضاريس الجلد (1024px)'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleResetRelief}
                  className="rounded-md bg-[#ECE8E0] px-2 py-0.5 text-[10px] font-medium text-[#44403C] hover:bg-[#E2DDD3] cursor-pointer"
                >
                  +0.20 / -0.10 مم
                </button>
              </div>

              <div className="flex items-center gap-3">
                {reliefHeightPreview && (
                  <div className="text-center shrink-0">
                    <img
                      src={reliefHeightPreview}
                      alt="خريطة التضاريس"
                      className="h-14 w-14 rounded-lg border border-[#1C1917]/15 object-cover"
                    />
                    <span className="mt-0.5 block text-[9px] text-[#78716C]">التضاريس</span>
                  </div>
                )}
                {reliefNormalPreview && (
                  <div className="text-center shrink-0">
                    <img
                      src={reliefNormalPreview}
                      alt="خريطة النورمال"
                      className="h-14 w-14 rounded-lg border border-[#1C1917]/15 object-cover"
                    />
                    <span className="mt-0.5 block text-[9px] text-[#78716C]">النورمال</span>
                  </div>
                )}
                <div className="flex flex-1 flex-col gap-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSetReliefMode('creased')}
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        reliefConfig.mode === 'creased'
                          ? 'bg-[#1C1917] text-[#F5F3EF]'
                          : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#DDD7CC]'
                      }`}
                    >
                      جلد مجعّد
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetReliefMode('pebbled')}
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        reliefConfig.mode === 'pebbled'
                          ? 'bg-[#1C1917] text-[#F5F3EF]'
                          : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#DDD7CC]'
                      }`}
                    >
                      جلد محبّب
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => reliefFileInputRef.current?.click()}
                    className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      reliefConfig.mode === 'custom'
                        ? 'bg-[#9E5A68] text-white'
                        : 'bg-[#ECE8E0] text-[#1C1917] hover:bg-[#DDD7CC]'
                    }`}
                  >
                    <ImagePlus className="h-3 w-3" />
                    <span>{customReliefName ? 'تغيير الخريطة' : 'رفع خريطة خاصة'}</span>
                  </button>
                </div>
              </div>

              {/* Uploaded Alpha Relief Presets Library */}
              <div className="space-y-1.5">
                <span className="block text-[10px] font-bold text-[#57534E]">
                  مكتبة خرائط الألفا الجاهزة ({BUMP_MAP_LIBRARY.filter((b) => b.mapType === 'bump').length})
                </span>
                <div className="grid grid-cols-4 gap-1 max-h-28 overflow-y-auto">
                  {BUMP_MAP_LIBRARY.filter((b) => b.mapType === 'bump').map((b) => {
                    const isSelected = reliefConfig.mode === 'custom' && customReliefName === b.nameAr;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        title={b.nameAr}
                        onClick={() => handleSelectAlphaPreset(b.url, b.nameAr)}
                        className={`overflow-hidden rounded-md border cursor-pointer ${
                          isSelected
                            ? 'border-[#7D3F4B] ring-1 ring-[#7D3F4B]'
                            : 'border-[#1C1917]/12 hover:border-[#1C1917]/35'
                        }`}
                      >
                        <img
                          src={b.url}
                          alt={b.nameAr}
                          className="h-9 w-full object-cover"
                          loading="lazy"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-20 text-[11px] text-[#57534E] shrink-0">أعلى تضاريس</span>
                  <input
                    type="range"
                    aria-label="أعلى تضاريس بالمليمتر"
                    min={-0.3}
                    max={1.0}
                    step={0.01}
                    value={reliefConfig.maxMm}
                    onChange={(e) =>
                      setReliefConfig((prev) => ({
                        ...prev,
                        maxMm: Math.max(prev.minMm + 0.01, Number(e.target.value)),
                      }))
                    }
                    className="studio-slider flex-1"
                  />
                  <span dir="ltr" className="w-14 text-left text-[11px] font-semibold text-[#1C1917] tabular-nums">
                    {reliefConfig.maxMm >= 0 ? `+${reliefConfig.maxMm.toFixed(2)}` : reliefConfig.maxMm.toFixed(2)} mm
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-20 text-[11px] text-[#57534E] shrink-0">أقل تضاريس</span>
                  <input
                    type="range"
                    aria-label="أقل تضاريس بالمليمتر"
                    min={-1.0}
                    max={0.3}
                    step={0.01}
                    value={reliefConfig.minMm}
                    onChange={(e) =>
                      setReliefConfig((prev) => ({
                        ...prev,
                        minMm: Math.min(prev.maxMm - 0.01, Number(e.target.value)),
                      }))
                    }
                    className="studio-slider flex-1"
                  />
                  <span dir="ltr" className="w-14 text-left text-[11px] font-semibold text-[#1C1917] tabular-nums">
                    {reliefConfig.minMm >= 0 ? `+${reliefConfig.minMm.toFixed(2)}` : reliefConfig.minMm.toFixed(2)} mm
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-20 text-[11px] text-[#57534E] shrink-0">مقياس النقشة</span>
                  <input
                    type="range"
                    aria-label="مقياس النقشة بالمليمتر"
                    min={6}
                    max={45}
                    step={1}
                    value={reliefConfig.tileSizeMm}
                    onChange={(e) =>
                      setReliefConfig((prev) => ({ ...prev, tileSizeMm: Number(e.target.value) }))
                    }
                    className="studio-slider flex-1"
                  />
                  <span dir="ltr" className="w-14 text-left text-[11px] text-[#57534E] tabular-nums">
                    {reliefConfig.tileSizeMm.toFixed(0)} mm
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-20 text-[11px] text-[#57534E] shrink-0">حدة النورمال</span>
                  <input
                    type="range"
                    aria-label="حدة التفاصيل"
                    min={0.4}
                    max={2.5}
                    step={0.05}
                    value={reliefConfig.strength}
                    onChange={(e) =>
                      setReliefConfig((prev) => ({ ...prev, strength: Number(e.target.value) }))
                    }
                    className="studio-slider flex-1"
                  />
                  <span dir="ltr" className="w-14 text-left text-[11px] text-[#57534E] tabular-nums">
                    {reliefConfig.strength.toFixed(2)}×
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setApplyPhysicalDisplacement((prev) => !prev)}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                    applyPhysicalDisplacement
                      ? 'bg-[#184F3F] text-white'
                      : 'bg-[#ECE8E0] text-[#44403C]'
                  }`}
                >
                  إزاحة فعلية: {applyPhysicalDisplacement ? 'مفعّلة' : 'موقوفة'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (reliefMapsRef.current) {
                      downloadReliefCanvasAsPng(
                        reliefMapsRef.current.heightCanvas,
                        'leather-heightmap-1024.png'
                      );
                      flashExportStatus('تم تحميل خريطة التضاريس 1024px');
                    }
                  }}
                  className="flex items-center gap-1 rounded-lg bg-[#ECE8E0] px-2 py-1.5 text-[10px] font-medium text-[#1C1917] hover:bg-[#DDD7CC] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  <span>تضاريس</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (reliefMapsRef.current) {
                      downloadReliefCanvasAsPng(
                        reliefMapsRef.current.normalCanvas,
                        'leather-normalmap-1024.png'
                      );
                      flashExportStatus('تم تحميل خريطة النورمال 1024px');
                    }
                  }}
                  className="flex items-center gap-1 rounded-lg bg-[#ECE8E0] px-2 py-1.5 text-[10px] font-medium text-[#1C1917] hover:bg-[#DDD7CC] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  <span>نورمال</span>
                </button>
              </div>
            </section>

            {/* 4. Vertical Layers Card (Offset, Thickness, Color, Cavity, Delete + Front/Back MAGNET SNAP) */}
            <section className="rounded-2xl border border-[#1C1917]/10 bg-white p-3.5 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between border-b border-[#1C1917]/8 pb-2">
                <div className="flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-[#1C1917]" />
                  <h2 className="text-xs font-bold text-[#1C1917]">الطبقات والمغناطيس</h2>
                </div>
                <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleMagnetAllLayers}
                  title="مغناطيس: يتأكد من تلاصق كل الطبقات ويقرّبها من بعض فوراً مع الحفاظ على ترتيبها"
                  aria-label="ضمّ كل الطبقات مغناطيسياً"
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1C1917] text-white hover:bg-[#312D2A] cursor-pointer"
                >
                  <Magnet className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetLayers}
                  className="rounded-md bg-[#ECE8E0] px-2 py-0.5 text-[10px] font-medium text-[#44403C] hover:bg-[#E2DDD3] cursor-pointer"
                >
                  إعادة الضبط
                </button>
                </div>
              </div>

              {studioMode === 'procedural' && (
                <div className="flex items-center gap-2 rounded-lg bg-[#FAF9F6] px-2.5 py-1.5">
                  <label htmlFor="explode-slider" className="text-[11px] font-medium text-[#57534E] shrink-0">
                    تفكيك الطبقات
                  </label>
                  <input
                    id="explode-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={explode}
                    onChange={(e) => setExplode(Number(e.target.value))}
                    className="studio-slider flex-1"
                  />
                  <span className="w-8 text-left text-[10px] text-[#57534E] tabular-nums">
                    {Math.round(explode * 100)}%
                  </span>
                </div>
              )}

              {gapReport && <p className="text-[10px] text-[#57534E]">{gapReport}</p>}
              <div className="flex flex-col gap-2">
                {studioMode === 'procedural'
                  ? PROCEDURAL_LAYERS.filter((l) => !procDeleted[l.id]).map((layer) => (
                      <div
                        key={layer.id}
                        className={`flex flex-col gap-2 rounded-xl border p-2.5 transition-colors ${
                          procCavity[layer.id]
                            ? 'border-[#1C1917] bg-[#EFECE6]'
                            : 'border-[#1C1917]/10 bg-[#FAF9F6]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-[#1C1917] truncate">
                            {layer.labelAr}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="color"
                              aria-label={`لون ${layer.labelAr}`}
                              title="لون الطبقة"
                              value={procColors[layer.id]}
                              onChange={(e) => handleProcLayerColor(layer.id, e.target.value)}
                              className="h-5 w-6 cursor-pointer rounded border border-[#1C1917]/15 bg-transparent p-0"
                            />
                            <button
                              type="button"
                              onClick={() => handleProcLayerCavity(layer.id)}
                              title="تحويل إلى طبقة تجويف"
                              aria-label={`تجويف ${layer.labelAr}`}
                              className={`flex h-5 items-center gap-0.5 rounded px-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                                procCavity[layer.id]
                                  ? 'bg-[#1C1917] text-[#F5F3EF]'
                                  : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#DDD7CC]'
                              }`}
                            >
                              <SquareDashedBottom className="h-3 w-3" />
                              <span>تجويف</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleLayerHidden('proc', layer.id)}
                              title={hiddenLayers[`proc:${layer.id}`] ? 'إظهار الطبقة' : 'إخفاء الطبقة'}
                              className="flex h-5 w-5 items-center justify-center rounded bg-[#ECE8E0] text-[#44403C] hover:bg-[#DDD7CC] cursor-pointer"
                            >
                              {hiddenLayers[`proc:${layer.id}`] ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleProcLayerDelete(layer.id, true)}
                              title="حذف الطبقة"
                              aria-label={`حذف ${layer.labelAr}`}
                              className="flex h-5 w-5 items-center justify-center rounded bg-[#F5E8E9] text-[#8E3B46] hover:bg-[#EBD5D7] cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        {/* Front & Back Magnetic Snap Buttons */}
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleProcLayerSnap(layer.id, 'front')}
                            title="مغناطيس الالتصاق بأقرب طبقة أمام هذه الطبقة"
                            className="flex items-center justify-center gap-1 rounded-lg border border-[#9E5A68]/30 bg-white px-2 py-1 text-[10px] font-medium text-[#7D3F4B] transition-colors hover:bg-[#9E5A68] hover:text-white cursor-pointer"
                          >
                            <Magnet className="h-3 w-3" />
                            <ArrowUpToLine className="h-3 w-3" />
                            <span>أقرب أمام</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProcLayerSnap(layer.id, 'back')}
                            title="مغناطيس الالتصاق بأقرب طبقة خلف هذه الطبقة"
                            className="flex items-center justify-center gap-1 rounded-lg border border-[#1C1917]/15 bg-white px-2 py-1 text-[10px] font-medium text-[#44403C] transition-colors hover:bg-[#1C1917] hover:text-[#F5F3EF] cursor-pointer"
                          >
                            <Magnet className="h-3 w-3" />
                            <ArrowDownToLine className="h-3 w-3" />
                            <span>أقرب خلف</span>
                          </button>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-[#78716C] w-8 shrink-0">البُعد</span>
                            <input
                              type="range"
                              aria-label={`بُعد ${layer.labelAr}`}
                              min={Math.min(layer.minOffset, procOffsets[layer.id])}
                              max={Math.max(layer.maxOffset, procOffsets[layer.id])}
                              step={0.05}
                              value={procOffsets[layer.id]}
                              onChange={(e) => handleProcLayerOffset(layer.id, Number(e.target.value))}
                              className="studio-slider flex-1"
                            />
                            <span dir="ltr" className="w-9 text-left text-[10px] text-[#57534E] tabular-nums">
                              {procOffsets[layer.id].toFixed(2)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-[#78716C] w-8 shrink-0">السمك</span>
                            <input
                              type="range"
                              aria-label={`سمك ${layer.labelAr}`}
                              min={0.2}
                              max={3.0}
                              step={0.1}
                              value={procThickness[layer.id]}
                              onChange={(e) => handleProcLayerThickness(layer.id, Number(e.target.value))}
                              className="studio-slider flex-1"
                            />
                            <span dir="ltr" className="w-9 text-left text-[10px] text-[#57534E] tabular-nums">
                              {procThickness[layer.id].toFixed(1)}×
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleProcLayerScale(layer.id, 100)}
                              title="إرجاع الحجم إلى 100%"
                              className="text-[10px] text-[#78716C] hover:text-[#1C1917] w-8 shrink-0 text-right cursor-pointer"
                            >
                              الحجم
                            </button>
                            <input
                              type="range"
                              aria-label={`نسبة حجم ${layer.labelAr}`}
                              min={20}
                              max={250}
                              step={1}
                              value={procScales[layer.id]}
                              onChange={(e) => handleProcLayerScale(layer.id, Number(e.target.value))}
                              className="studio-slider flex-1"
                            />
                            <span dir="ltr" className="w-9 text-left text-[10px] font-medium text-[#1C1917] tabular-nums">
                              {procScales[layer.id]}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ))
                  : SCULPT_LAYERS.filter((l) => !sculptDeleted[l.id]).map((layer) => (
                      <div
                        key={layer.id}
                        className={`flex flex-col gap-2 rounded-xl border p-2.5 transition-colors ${
                          sculptCavity[layer.id]
                            ? 'border-[#1C1917] bg-[#EFECE6]'
                            : 'border-[#1C1917]/10 bg-[#FAF9F6]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-[#1C1917] truncate">
                            {layer.labelAr}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="color"
                              aria-label={`لون ${layer.labelAr}`}
                              title="لون الطبقة"
                              value={sculptColors[layer.id]}
                              onChange={(e) => handleSculptLayerColor(layer.id, e.target.value)}
                              className="h-5 w-6 cursor-pointer rounded border border-[#1C1917]/15 bg-transparent p-0"
                            />
                            <button
                              type="button"
                              onClick={() => handleSculptLayerCavity(layer.id)}
                              title="تحويل إلى طبقة تجويف"
                              aria-label={`تجويف ${layer.labelAr}`}
                              className={`flex h-5 items-center gap-0.5 rounded px-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                                sculptCavity[layer.id]
                                  ? 'bg-[#1C1917] text-[#F5F3EF]'
                                  : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#DDD7CC]'
                              }`}
                            >
                              <SquareDashedBottom className="h-3 w-3" />
                              <span>تجويف</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleLayerHidden('sculpt', layer.id)}
                              title={hiddenLayers[`sculpt:${layer.id}`] ? 'إظهار الطبقة' : 'إخفاء الطبقة'}
                              className="flex h-5 w-5 items-center justify-center rounded bg-[#ECE8E0] text-[#44403C] hover:bg-[#DDD7CC] cursor-pointer"
                            >
                              {hiddenLayers[`sculpt:${layer.id}`] ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSculptLayerDelete(layer.id, true)}
                              title="حذف الطبقة"
                              aria-label={`حذف ${layer.labelAr}`}
                              className="flex h-5 w-5 items-center justify-center rounded bg-[#F5E8E9] text-[#8E3B46] hover:bg-[#EBD5D7] cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        {/* Front & Back Magnetic Snap Buttons */}
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSculptLayerSnap(layer.id, 'front')}
                            title="مغناطيس الالتصاق بأقرب طبقة أمام هذه الطبقة"
                            className="flex items-center justify-center gap-1 rounded-lg border border-[#9E5A68]/30 bg-white px-2 py-1 text-[10px] font-medium text-[#7D3F4B] transition-colors hover:bg-[#9E5A68] hover:text-white cursor-pointer"
                          >
                            <Magnet className="h-3 w-3" />
                            <ArrowUpToLine className="h-3 w-3" />
                            <span>أقرب أمام</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSculptLayerSnap(layer.id, 'back')}
                            title="مغناطيس الالتصاق بأقرب طبقة خلف هذه الطبقة"
                            className="flex items-center justify-center gap-1 rounded-lg border border-[#1C1917]/15 bg-white px-2 py-1 text-[10px] font-medium text-[#44403C] transition-colors hover:bg-[#1C1917] hover:text-[#F5F3EF] cursor-pointer"
                          >
                            <Magnet className="h-3 w-3" />
                            <ArrowDownToLine className="h-3 w-3" />
                            <span>أقرب خلف</span>
                          </button>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-[#78716C] w-8 shrink-0">البُعد</span>
                            <input
                              type="range"
                              aria-label={`بُعد ${layer.labelAr}`}
                              min={Math.min(layer.minOffset, sculptOffsets[layer.id])}
                              max={Math.max(layer.maxOffset, sculptOffsets[layer.id])}
                              step={0.05}
                              value={sculptOffsets[layer.id]}
                              onChange={(e) => handleSculptLayerOffset(layer.id, Number(e.target.value))}
                              className="studio-slider flex-1"
                            />
                            <span dir="ltr" className="w-9 text-left text-[10px] text-[#57534E] tabular-nums">
                              {sculptOffsets[layer.id].toFixed(2)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-[#78716C] w-8 shrink-0">السمك</span>
                            <input
                              type="range"
                              aria-label={`سمك ${layer.labelAr}`}
                              min={0.2}
                              max={3.0}
                              step={0.1}
                              value={sculptThickness[layer.id]}
                              onChange={(e) => handleSculptLayerThickness(layer.id, Number(e.target.value))}
                              className="studio-slider flex-1"
                            />
                            <span dir="ltr" className="w-9 text-left text-[10px] text-[#57534E] tabular-nums">
                              {sculptThickness[layer.id].toFixed(1)}×
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSculptLayerScale(layer.id, 100)}
                              title="إرجاع الحجم إلى 100%"
                              className="text-[10px] text-[#78716C] hover:text-[#1C1917] w-8 shrink-0 text-right cursor-pointer"
                            >
                              الحجم
                            </button>
                            <input
                              type="range"
                              aria-label={`نسبة حجم ${layer.labelAr}`}
                              min={20}
                              max={250}
                              step={1}
                              value={sculptScales[layer.id]}
                              onChange={(e) => handleSculptLayerScale(layer.id, Number(e.target.value))}
                              className="studio-slider flex-1"
                            />
                            <span dir="ltr" className="w-9 text-left text-[10px] font-medium text-[#1C1917] tabular-nums">
                              {sculptScales[layer.id]}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
              </div>

              {/* Restore deleted layers bar */}
              {studioMode === 'procedural' &&
                PROCEDURAL_LAYERS.some((l) => procDeleted[l.id]) && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[#1C1917]/8 pt-2">
                    <span className="text-[10px] text-[#78716C]">طبقات محذوفة:</span>
                    {PROCEDURAL_LAYERS.filter((l) => procDeleted[l.id]).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => handleProcLayerDelete(l.id, false)}
                        className="flex items-center gap-1 rounded-lg bg-[#ECE8E0] px-2 py-1 text-[10px] font-medium text-[#1C1917] hover:bg-[#DDD7CC] cursor-pointer"
                      >
                        <Undo2 className="h-3 w-3" />
                        <span>{l.labelAr}</span>
                      </button>
                    ))}
                  </div>
                )}
              {studioMode === 'sculpted' &&
                SCULPT_LAYERS.some((l) => sculptDeleted[l.id]) && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[#1C1917]/8 pt-2">
                    <span className="text-[10px] text-[#78716C]">طبقات محذوفة:</span>
                    {SCULPT_LAYERS.filter((l) => sculptDeleted[l.id]).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => handleSculptLayerDelete(l.id, false)}
                        className="flex items-center gap-1 rounded-lg bg-[#ECE8E0] px-2 py-1 text-[10px] font-medium text-[#1C1917] hover:bg-[#DDD7CC] cursor-pointer"
                      >
                        <Undo2 className="h-3 w-3" />
                        <span>{l.labelAr}</span>
                      </button>
                    ))}
                  </div>
                )}
            </section>

            {/* 5. Colors & Metal Finishes Card */}
            <section className="rounded-2xl border border-[#1C1917]/10 bg-white p-3.5 shadow-sm space-y-3">
              <div className="flex items-center gap-1.5 border-b border-[#1C1917]/8 pb-2">
                {materialEdition === 'metal' ? (
                  <Gem className="h-3.5 w-3.5 text-[#9A7426]" />
                ) : (
                  <Palette className="h-3.5 w-3.5 text-[#1C1917]" />
                )}
                <h2 className="text-xs font-bold text-[#1C1917]">
                  {materialEdition === 'metal'
                    ? 'قسم المعادن الذهبية والفضية'
                    : 'الألوان والخامات'}
                </h2>
              </div>

              {materialEdition === 'metal' ? (
                <div className="space-y-2">
                  <span className="block text-[11px] font-medium text-[#57534E]">
                    خامات الميدالية المعدنية
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {METAL_BODY_PALETTES.map((mp) => (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={() => handleSelectMetalPalette(mp)}
                        title={mp.subtitleAr}
                        aria-label={`خامة معدنية: ${mp.nameAr}`}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                          mp.id === metalPaletteId
                            ? 'border-[#9A7426] bg-[#9A7426] text-white'
                            : 'border-[#D4B475]/45 bg-[#FDF9EE] text-[#44403C] hover:bg-[#F7EED3]'
                        }`}
                      >
                        <span className="flex items-center -space-x-1 shrink-0" aria-hidden="true">
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/20"
                            style={{ backgroundColor: mp.swatchHex }}
                          />
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/20"
                            style={{ backgroundColor: mp.swatchSecondaryHex }}
                          />
                        </span>
                        <span className="truncate">{mp.nameAr}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <span className="block text-[11px] font-medium text-[#57534E]">درجات الجلد</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LEATHER_PALETTES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectPalette(p)}
                        title={p.nameAr}
                        aria-label={`لون الجلد: ${p.nameAr}`}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          p.id === palette.id
                            ? 'border-[#1C1917] bg-[#1C1917] text-[#F5F3EF]'
                            : 'border-[#1C1917]/12 bg-[#FAF9F6] text-[#44403C] hover:bg-[#F1EDE6]'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: p.swatchHex }}
                        />
                        <span className="truncate">{p.nameAr}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF9F6] px-2.5 py-1.5">
                <span className="text-[11px] font-medium text-[#57534E]">
                  {materialEdition === 'metal'
                    ? 'درجة حرّة للقلب والسلسلة'
                    : 'لون حر للجلد والشريط'}
                </span>
                <input
                  type="color"
                  aria-label="اختيار لون حر للقلب والخامة"
                  value={studioMode === 'procedural' ? procColors.heartPuff : sculptColors.strap}
                  onChange={(e) => {
                    const hex = e.target.value;
                    if (studioMode === 'procedural') {
                      handleProcLayerColor('heartPuff', hex);
                      if (materialEdition === 'metal') {
                        handleProcLayerColor('hardwareGroup', hex);
                      } else {
                        handleProcLayerColor('strapGroup', hex);
                      }
                    } else {
                      handleSculptLayerColor('strap', hex);
                      handleSculptLayerColor('back', hex);
                    }
                  }}
                  className="h-6 w-10 cursor-pointer rounded border border-[#1C1917]/15 bg-white p-0.5"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[#57534E]">
                  {materialEdition === 'metal'
                    ? 'تشطيب السلسلة والذهب / الفضة'
                    : 'تشطيب المعدن'}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {METAL_PRESETS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectMetal(m.id)}
                      className={`flex items-center justify-start gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                        m.id === metalId
                          ? 'bg-[#1C1917] text-[#F5F3EF]'
                          : 'bg-[#ECE8E0] text-[#44403C] hover:bg-[#E2DDD3]'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: m.swatchHex }}
                      />
                      <span className="truncate">{m.nameAr}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* «تقوّس الميدالية» */}
            <section className="rounded-2xl bg-white p-3.5 shadow-sm space-y-2">
              <h2 className="text-xs font-bold text-[#1C1917]">تقوّس الميدالية</h2>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['none', 'مسطّحة'],
                    ['dome', 'قبّة خفيفة'],
                    ['leather-right', 'جلد: ارتفاع الأطراف اليمنى'],
                  ] as Array<['none' | 'dome' | 'leather-right', string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCurve((c) => ({ ...c, mode: id }))}
                    className={`rounded-md px-1 py-1.5 text-[10px] font-semibold leading-tight cursor-pointer ${
                      curve.mode === id ? 'bg-[#1C1917] text-white' : 'bg-[#F3F0EA] text-[#44403C]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {curve.mode !== 'none' && (
                <label className="block text-[10px] text-[#57534E]">
                  <span className="flex justify-between">
                    <span>مقدار التقوّس</span>
                    <span className="tabular-nums font-semibold text-[#1C1917]">{curve.strength}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={curve.strength}
                    onChange={(e) => setCurve((c) => ({ ...c, strength: Number(e.target.value) }))}
                    className="w-full accent-[#7D3F4B] cursor-pointer"
                  />
                </label>
              )}
            </section>

            {/* Mount directly onto active book in Stage 1/2 — with the book shown around the medal */}
            {onMountToBook && (
              <section className="rounded-2xl bg-[#7D3F4B]/5 p-3.5 shadow-sm space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-[#7D3F4B]" />
                    <h2 className="text-xs font-bold text-[#7D3F4B]">التركيب على الكتاب</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBook((v) => !v)}
                    disabled={!bookConfig}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold cursor-pointer disabled:opacity-40 ${
                      showBook ? 'bg-[#7D3F4B] text-white' : 'bg-white text-[#7D3F4B]'
                    }`}
                  >
                    {showBook ? 'إخفاء الكتاب' : 'إظهار الكتاب'}
                  </button>
                </div>
                {activeBookName && (
                  <p className="text-[11px] text-[#57534E]">
                    الكتاب المختار: <strong className="text-[#1C1917]">{activeBookName}</strong>
                  </p>
                )}
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['auto', 'تلقائي'],
                      ['cord-dual', 'على الخيط'],
                      ['cord-top', 'معلّقة'],
                      ['cover-pin', 'كبسة'],
                    ] as Array<[MountAttach | 'auto', string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMountOpts((o) => ({ ...o, attach: id }))}
                      className={`rounded-md py-1 text-[10px] font-semibold cursor-pointer ${
                        mountOpts.attach === id ? 'bg-[#1C1917] text-white' : 'bg-white text-[#44403C]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {(
                  [
                    ['replaceStrap', 'شريط الميدالية بدل شريط الكتاب'],
                    ['noRings', 'الشريط بدون حلقات معدنية'],
                    ['hangRing', 'حلقة معلّقة فوق الميدالية يمرّ منها الخيط'],
                  ] as Array<['replaceStrap' | 'noRings' | 'hangRing', string]>
                ).map(([k, label]) => (
                  <label key={k} className="flex items-center justify-between gap-2 text-[10px] text-[#44403C] cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={mountOpts[k]}
                      onChange={(e) => setMountOpts((o) => ({ ...o, [k]: e.target.checked }))}
                      className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                    />
                  </label>
                ))}
                {(
                  [
                    ['x', 'الموضع الأفقي', -45, 45, 1, '%'],
                    ['y', 'الموضع الرأسي', -90, 90, 1, 'مم'],
                    ['scale', 'الحجم على الكتاب', 25, 220, 5, '%'],
                  ] as Array<['x' | 'y' | 'scale', string, number, number, number, string]>
                ).map(([k, label, mn, mx, st, unit]) => (
                  <label key={k} className="block text-[10px] text-[#57534E]">
                    <span className="flex justify-between">
                      <span>{label}</span>
                      <span className="tabular-nums font-semibold text-[#1C1917]">
                        {mountOpts[k]} {unit}
                      </span>
                    </span>
                    <input
                      type="range"
                      min={mn}
                      max={mx}
                      step={st}
                      value={mountOpts[k]}
                      onChange={(e) => setMountOpts((o) => ({ ...o, [k]: Number(e.target.value) }))}
                      className="w-full accent-[#7D3F4B] cursor-pointer"
                    />
                  </label>
                ))}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveToMedalLibrary}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1C1917] px-2 py-2.5 text-[11px] font-semibold text-white hover:bg-[#312D2A] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>حفظ إلى مكتبة الميداليات</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleMountToBook}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#7D3F4B] px-2 py-2.5 text-[11px] font-semibold text-white hover:bg-[#66313C] cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>تركيب على الكتاب</span>
                  </button>
                </div>
              </section>
            )}

            {/* 6. Vertical Export Actions Card */}
            <section className="rounded-2xl border border-[#1C1917]/10 bg-white p-3.5 shadow-sm space-y-2">
              <div className="flex items-center gap-1.5 border-b border-[#1C1917]/8 pb-2">
                <Download className="h-3.5 w-3.5 text-[#9E5A68]" />
                <h2 className="text-xs font-bold text-[#1C1917]">تصدير الملفات</h2>
              </div>

              <button
                type="button"
                onClick={handleExportAllWithMaterials}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#9E5A68] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#894A57] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>3D + خامات + كود كامل</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleExportGLB}
                  className="flex items-center justify-center gap-1 rounded-lg bg-[#1C1917] px-2.5 py-2 text-xs font-medium text-[#F5F3EF] transition-colors hover:bg-[#312D2A] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>GLB</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportOBJ}
                  className="flex items-center justify-center gap-1 rounded-lg bg-[#ECE8E0] px-2.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#E2DDD3] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>OBJ+MTL</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCode}
                  className="flex items-center justify-center gap-1 rounded-lg border border-[#1C1917]/15 bg-white px-2.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3F0EA] cursor-pointer"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>كود JS</span>
                </button>
                <button
                  type="button"
                  onClick={() => captureRef.current?.()}
                  aria-label="حفظ لقطة PNG"
                  className="flex items-center justify-center gap-1 rounded-lg bg-[#ECE8E0] px-2.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#E2DDD3] cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>PNG</span>
                </button>
              </div>
            </section>
          </div>
        </aside>
      )}
    </div>
  );
}
