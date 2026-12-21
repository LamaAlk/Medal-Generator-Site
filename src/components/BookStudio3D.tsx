import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { auditScene } from '../three/sceneAudit';
import { LightResponsePanel } from './LightResponsePanel';
import { setLightResponse, setLightChannels, traceLightChannels } from '../three/lightResponse';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { listMedals, deleteMedal, MEDAL_LIBRARY_EVENT, type MedalLibraryItem } from '../medalLibrary';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  BookOpen,
  Brush,
  Camera,
  Check,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Gem,
  Hand,
  ImagePlus,
  Layers,
  Loader2,
  Mountain,
  PenTool,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
  Sun,
} from 'lucide-react';
import {
  applyStructurePreset,
  BOOK_PRESETS,
  BOOK_SIZE_PRESETS,
  BUMP_MAP_LIBRARY,
  COLLECTION_PALETTE,
  createConfigFromPreset,
  HARDWARE_FINISH_PRESETS,
  LEATHER_TEXTURE_LIBRARY,
  PAPER_TEXTURE_LIBRARY,
  type BookCharmAttachMode,
  type BookConfig,
  type BookCordStyle,
  type BookFlapStyle,
  type BookExtraFlapMode,
  type BookHardwareFinish,
  type BookStarterCharmKind,
  type BookStylePreset,
  type BumpLibraryItem,
  type ExtraReliefLayer,
  type MountedCharmItem,
  type TextureLibraryItem,
} from '../data/bookPresets';
import {
  DEFAULT_LAYER_TRANSFORM,
  LayerTransformPanel,
} from './LayerTransformIcons';
import {
  BookStructureDiagram,
  type BookStructureKind,
} from './BookStructureDiagram';
import { UnfoldedBookEditor } from './UnfoldedBookEditor';
import { CollapsibleCard } from './CollapsibleCard';
import { DEFAULT_OVERLAY_LAYER_URL } from '../three/partTextureComposer';
import {
  BOOK_UNITS_PER_MM,
  buildBookModel,
  buildStarterCharmMesh,
  type BookPrecisionReliefInput,
  type BuiltBookAssembly,
} from '../three/buildBookModel';
import {
  buildLoadedBookAssembly,
  loadBookTemplate,
  unregisterImportedBookTemplate,
} from '../three/loadBookModel';
import { importSmartAssetFiles } from '../three/smartAssetImporter';
import {
  AlphaReliefComposer,
  DEFAULT_ALPHA_BRUSH,
  type AlphaBrushMode,
  type AlphaBrushSettings,
} from '../three/alphaReliefBrush';
import {
  createContactShadowTexture,
  createLeatherReliefMaps,
  DEFAULT_RELIEF_CONFIG,
  downloadReliefCanvasAsPng,
  type LeatherReliefMaps,
  type ReliefMapConfig,
  type ReliefMapMode,
} from '../three/leatherTextures';
import { exportObjectToGLB } from '../three/meshStats';
import {
  applyMaterialPatch,
  applyPartsExplode,
  applyPartTransform,
  clearMaterialTexture,
  inspectBookAssembly,
  replaceMaterialTextureFromFile,
  resetAllParts,
  toggleMaterialColorMap,
  type InspectedMaterialInfo,
  type InspectedPartInfo,
  type MaterialPatch,
  type MaterialTextureSlot,
  type ModelInspectionResult,
} from '../three/modelInspector';

type BookStudioTab = 'styles' | 'shape' | 'charms';
type BookLeftTab = 'color' | 'inspector' | 'light';
type BookCameraPreset = 'hero' | 'front' | 'spine' | 'back' | 'top';

const CAMERA_VIEWS: Array<{ id: BookCameraPreset; label: string; pos: [number, number, number]; target: [number, number, number] }> = [
  { id: 'hero', label: 'منظور 3/4', pos: [4.8, 2.2, 10.2], target: [0, 0, 0] },
  { id: 'front', label: 'أمامي', pos: [0, 0.2, 11.4], target: [0, 0, 0] },
  { id: 'spine', label: 'الكعب', pos: [-9.8, 0.5, 4.4], target: [-1.2, 0, 0] },
  { id: 'back', label: 'خلفي', pos: [-2.4, 0.8, -11.0], target: [0, 0, 0] },
  { id: 'top', label: 'علوي', pos: [0.4, 10.2, 4.8], target: [0, 0, 0] },
];

const STARTER_CHARMS: Array<{
  kind: BookStarterCharmKind;
  nameAr: string;
  defaultAttach: BookCharmAttachMode;
  defaultMetal: BookHardwareFinish;
  defaultTint?: string;
}> = [
  {
    kind: 'heart-dual',
    nameAr: 'قلب وردي بفتحتين',
    defaultAttach: 'cord-dual',
    defaultMetal: 'gold',
    defaultTint: '#DFB5BC',
  },
  {
    kind: 'leaf-gold',
    nameAr: 'ورقة ذهبية مخرّمة',
    defaultAttach: 'cord-top',
    defaultMetal: 'gold',
  },
  {
    kind: 'medallion-silver',
    nameAr: 'ميدالية فضية منقوشة',
    defaultAttach: 'spine-eyelet',
    defaultMetal: 'silver',
  },
  {
    kind: 'oval-gem',
    nameAr: 'فص بيضاوي بحلقتين',
    defaultAttach: 'cord-dual',
    defaultMetal: 'rose-gold',
    defaultTint: '#C4536E',
  },
];

interface BookStudio3DProps {
  bookConfig: BookConfig;
  onChangeBookConfig: (next: BookConfig) => void;
  mountedCharms: MountedCharmItem[];
  onChangeMountedCharms: (next: MountedCharmItem[]) => void;
  customCharmGroupsRef: React.MutableRefObject<Record<string, THREE.Group>>;
  onOpenMedallionDesigner: (recommendedMode?: 'procedural' | 'sculpted') => void;
}

export function BookStudio3D({
  bookConfig,
  onChangeBookConfig,
  mountedCharms,
  onChangeMountedCharms,
  customCharmGroupsRef,
  onOpenMedallionDesigner,
}: BookStudio3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const bookHolderRef = useRef<THREE.Group | null>(null);
  const builtBookRef = useRef<BuiltBookAssembly | null>(null);
  const shadowMeshRef = useRef<THREE.Mesh | null>(null);
  const maxAnisoRef = useRef<number>(4);
  const requestRenderRef = useRef<() => void>(() => {});
  const starterDisposersRef = useRef<Array<() => void>>([]);
  const activeBookConfigRef = useRef<BookConfig>(bookConfig);
  activeBookConfigRef.current = bookConfig;
  const activeCharmsRef = useRef<MountedCharmItem[]>(mountedCharms);
  const lastTensionRef = useRef<number | null>(null);
  // hide / delete by material name — names survive rebuilds, so the choice holds when the book is rebuilt
  const [matVis, setMatVis] = useState<{ hidden: string[]; deleted: string[] }>({ hidden: [], deleted: [] });
  const matVisRef = useRef(matVis);
  matVisRef.current = matVis;
  // click a material's swatch → pick an image from the computer and put it on that material
  const matReplaceInputRef = useRef<HTMLInputElement | null>(null);
  const matReplaceTargetRef = useRef<string | null>(null);
  const handleMatReplaceFile = (file: File) => {
    const name = matReplaceTargetRef.current;
    if (!name) return;
    const url = URL.createObjectURL(file);
    // the book's own materials are driven by its settings, so the choice also survives rebuilds
    if (name.startsWith('غلاف جلد')) { updateConfig({ textureUrl: url, textureId: `custom-color-${Date.now()}`, textureEnabled: true, coverColorHex: '#FFFFFF' }); return; }
    if (name.startsWith('بطانة داخلية')) { updateConfig({ suedeTextureUrl: url, suedeTextureEnabled: true }); return; }
    if (name.startsWith('خامة الخيط')) { updateConfig({ cordTextureUrl: url, cordTextureEnabled: true }); return; }
    // anything else: swap the map on that material in place (keeps its tiling)
    new THREE.TextureLoader().load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      builtBookRef.current?.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((mt) => {
          const sm = mt as THREE.MeshStandardMaterial;
          if (!mt || mt.name !== name || !('map' in sm)) return;
          if (sm.map) { tex.repeat.copy(sm.map.repeat); tex.offset.copy(sm.map.offset); }
          sm.map = tex;
          sm.color.set('#FFFFFF');
          sm.needsUpdate = true;
        });
      });
      refreshInspection();
      requestRenderRef.current();
      notify(`استُبدلت خامة «${name}»`);
    });
  };

  const applyMatVis = () => {
    const root = builtBookRef.current?.root;
    if (!root) return;
    const off = new Set([...matVisRef.current.hidden, ...matVisRef.current.deleted]);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || o.userData.__isMountedCharmSlot) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const hit = mats.some((mt) => mt && off.has(mt.name));
      if (hit) { if (m.userData.__visBefore === undefined) m.userData.__visBefore = m.visible; m.visible = false; }
      else if (m.userData.__visBefore !== undefined) { m.visible = m.userData.__visBefore; delete m.userData.__visBefore; }
    });
    requestRenderRef.current();
  };
  useEffect(() => {
    applyMatVis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matVis]);
  // «قنوات استقبال الضوء والظل»: traced from the chosen image, sent to the shader as a line map (no rebuild)
  const [channelsPreview, setChannelsPreview] = useState<string | null>(null);
  useEffect(() => {
    const c = bookConfig.lightChannels;
    if (!c?.on) { setLightChannels(null); setChannelsPreview(null); requestRenderRef.current(); return; }
    const url = c.source === 'color' ? bookConfig.textureUrl : bookConfig.bumpUrl || bookConfig.textureUrl;
    if (!url) return;
    let alive = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!alive) return;
      const cv = traceLightChannels(img, { contrast: c.contrast, levels: c.levels, lineWidth: c.lineWidth });
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.NoColorSpace;
      setLightChannels(t, c.strength);
      setChannelsPreview(cv.toDataURL('image/png'));
      requestRenderRef.current();
    };
    img.src = url;
    return () => { alive = false; };
  }, [bookConfig.lightChannels, bookConfig.textureUrl, bookConfig.bumpUrl]);

  // «الاستجابة للإضاءة» goes straight to the shared shader uniforms — no rebuild
  useEffect(() => {
    setLightResponse(bookConfig.lightResponse);
    requestRenderRef.current();
  }, [bookConfig.lightResponse]);
  activeCharmsRef.current = mountedCharms;

  const composerRef = useRef<AlphaReliefComposer | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const isPaintingRef = useRef(false);
  const lastPaintTimeRef = useRef(0);
  const rebuildSeqRef = useRef(0);

  const [activeTab, setActiveTab] = useState<BookStudioTab>('styles');
  const [panelOpen, setPanelOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<BookLeftTab>('color');
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<BookCameraPreset>('hero');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [modelLoading, setModelLoading] = useState(false);
  const [textureFilter, setTextureFilter] = useState<'all' | 'croc' | 'smooth' | 'suede' | 'snake' | 'fur'>('all');

  const [brushSettings, setBrushSettings] = useState<AlphaBrushSettings>(DEFAULT_ALPHA_BRUSH);
  const brushSettingsRef = useRef<AlphaBrushSettings>(brushSettings);
  brushSettingsRef.current = brushSettings;
  const [maskPreviewUrl, setMaskPreviewUrl] = useState<string | null>(null);
  const [brushCursor, setBrushCursor] = useState<{ x: number; y: number; visible: boolean } | null>(null);

  // Smart all-file style importer state
  const smartFileInputRef = useRef<HTMLInputElement | null>(null);
  const [customPresets, setCustomPresets] = useState<BookStylePreset[]>([]);
  // «مولّد الكتب بالمسارات» opened inside the studio: which saved project it edits (null = the generator's current work)
  const [generatorOpen, setGeneratorOpen] = useState<{ projectId: string | null } | null>(null);
  const [generatorReady, setGeneratorReady] = useState(false);
  const [customTextures, setCustomTextures] = useState<TextureLibraryItem[]>([]);
  const [customBumpMaps, setCustomBumpMaps] = useState<BumpLibraryItem[]>([]);
  const customBumpMapsRef = useRef<BumpLibraryItem[]>([]);
  customBumpMapsRef.current = customBumpMaps;
  const [isImporting, setIsImporting] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [importSummary, setImportSummary] = useState<string | null>(null);

  // 1024px precision leather relief map generator state
  const reliefFileInputRef = useRef<HTMLInputElement | null>(null);
  const customReliefImgRef = useRef<HTMLImageElement | null>(null);
  const reliefMapsRef = useRef<LeatherReliefMaps | null>(null);
  const [reliefConfig, setReliefConfig] = useState<ReliefMapConfig>(DEFAULT_RELIEF_CONFIG);
  const [precisionReliefActive, setPrecisionReliefActive] = useState<boolean>(false);
  const precisionReliefActiveRef = useRef<boolean>(false);
  precisionReliefActiveRef.current = precisionReliefActive;
  const [applyPhysicalDisplacement, setApplyPhysicalDisplacement] = useState<boolean>(true);
  const applyPhysicalDispRef = useRef<boolean>(true);
  applyPhysicalDispRef.current = applyPhysicalDisplacement;
  const [customReliefName, setCustomReliefName] = useState<string | null>(null);
  const [reliefHeightPreview, setReliefHeightPreview] = useState<string | null>(null);
  const [reliefNormalPreview, setReliefNormalPreview] = useState<string | null>(null);

  // Live Model & Materials Inspector/Editor state
  const [inspectorData, setInspectorData] = useState<ModelInspectionResult>({
    materials: [],
    parts: [],
    totalTriangles: 0,
    totalVertices: 0,
  });
  const [inspectorSubTab, setInspectorSubTab] = useState<'materials' | 'parts'>('materials');
  const [selectedMatId, setSelectedMatId] = useState<string | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [explodeAmount, setExplodeAmount] = useState<number>(0);
  const [partTransforms, setPartTransforms] = useState<
    Record<string, { ox: number; oy: number; oz: number; scale: number }>
  >({});
  const matTexInputRef = useRef<HTMLInputElement | null>(null);
  const suedeTexInputRef = useRef<HTMLInputElement | null>(null);
  const colorTexInputRef = useRef<HTMLInputElement | null>(null);
  const overlayTexInputRef = useRef<HTMLInputElement | null>(null);
  const cordTexInputRef = useRef<HTMLInputElement | null>(null);
  const cordBumpInputRef = useRef<HTMLInputElement | null>(null);
  const extraReliefInputRef = useRef<HTMLInputElement | null>(null);
  const bumpTexInputRef = useRef<HTMLInputElement | null>(null);
  const [unfoldedEditorOpen, setUnfoldedEditorOpen] = useState(false);
  const matTexTargetRef = useRef<{ mat: THREE.Material; slot: MaterialTextureSlot; id: string } | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastFramedPresetRef = useRef<string | null>(null);
  const leftTabRef = useRef<BookLeftTab>(leftTab);
  leftTabRef.current = leftTab;
  const leftPanelOpenRef = useRef<boolean>(leftPanelOpen);
  leftPanelOpenRef.current = leftPanelOpen;

  const refreshInspection = (rootObj?: THREE.Object3D | null) => {
    const target = rootObj ?? builtBookRef.current?.root;
    if (!target) {
      setInspectorData({ materials: [], parts: [], totalTriangles: 0, totalVertices: 0 });
      return;
    }
    const result = inspectBookAssembly(target);
    setInspectorData(result);
    setSelectedMatId((prev) =>
      prev && result.materials.some((m) => m.id === prev)
        ? prev
        : result.materials[0]?.id ?? null
    );
    setSelectedPartId((prev) =>
      prev && result.parts.some((p) => p.id === prev)
        ? prev
        : result.parts[0]?.id ?? null
    );
  };

  // «خرّامة»: id of the medal waiting for a click on the cover
  const [punchFor, setPunchFor] = useState<string | null>(null);
  const punchForRef = useRef<string | null>(null);
  // «مكتبة الميداليات»
  const [medalLib, setMedalLib] = useState<MedalLibraryItem[]>([]);
  useEffect(() => {
    const load = () => listMedals().then(setMedalLib).catch(() => setMedalLib([]));
    load();
    window.addEventListener(MEDAL_LIBRARY_EVENT, load);
    return () => window.removeEventListener(MEDAL_LIBRARY_EVENT, load);
  }, []);
  const addFromMedalLibrary = (m: MedalLibraryItem) => {
    new GLTFLoader().parse(
      m.glb.slice(0),
      '',
      (gltf) => {
        const id = `custom-${Date.now()}`;
        customCharmGroupsRef.current[id] = gltf.scene;
        onChangeMountedCharms([
          ...activeCharmsRef.current,
          {
            id,
            nameAr: m.nameAr,
            source: 'custom',
            previewDataUrl: m.thumb,
            attachMode: m.attachMode,
            offsetXRatio: 0,
            offsetYMm: 0,
            offsetZMm: 0,
            scalePercent: 100,
            rotationDeg: 0,
            metalFinish: activeBookConfigRef.current.hardwareFinish,
            openingType: m.openingType,
            spineEyeletIndex: activeCharmsRef.current.length,
          },
        ]);
        notify(`أُضيفت «${m.nameAr}» من مكتبة الميداليات`);
      },
      () => notify('تعذّر فتح الميدالية من المكتبة')
    );
  };

  const notify = (msg: string) => {
    setExportNotice(msg);
    window.setTimeout(() => {
      setExportNotice((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  // Rebuild mounted charms attached directly onto the active book's anchors
  const syncMountedCharmsOntoBook = () => {
    const built = builtBookRef.current;
    if (!built) return;

    // Clear previous starter charms & detach custom charm clones safely
    starterDisposersRef.current.forEach((d) => d());
    starterDisposersRef.current = [];

    const clearContainer = (parent: THREE.Object3D) => {
      const toRemove: THREE.Object3D[] = [];
      parent.children.forEach((c) => {
        if (c.userData.__isMountedCharmSlot) toRemove.push(c);
      });
      toRemove.forEach((c) => parent.remove(c));
    };
    clearContainer(built.frontCoverPivot);
    clearContainer(built.mountedCharmsGroup);

    const isOpen = activeBookConfigRef.current.openAmount >= 0.18;

    activeCharmsRef.current.forEach((item) => {
      // Hide cord-suspended charms gently while book is swung wide open so they don't float off pages
      if (isOpen && (item.attachMode === 'cord-dual' || item.attachMode === 'cord-top')) {
        return;
      }

      const anchor = built.getMountedCharmWorldAnchor(item);
      const slot = new THREE.Group();
      slot.name = `MountedCharm_${item.id}`;
      slot.userData.__isMountedCharmSlot = true;
      slot.position.copy(anchor.position);
      slot.rotation.copy(anchor.rotation);

      const userScale = THREE.MathUtils.clamp(item.scalePercent, 25, 220) / 100;
      const bookFit = THREE.MathUtils.clamp(
        Math.min(built.bookWidth / 4.5, built.bookHeight / 5.6),
        0.58,
        1.12
      );

      if (item.source === 'custom') {
        const stored = customCharmGroupsRef.current[item.id];
        if (!stored) return;
        const clone = stored.clone(true);
        // Normalize custom medallion bounding size to comfortable physical notebook charm scale
        const box = new THREE.Box3().setFromObject(clone);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(0.05, size.x, size.y);
        const normScale = ((1.85 * bookFit) / maxDim) * userScale;

        clone.position.set(-center.x * normScale, -center.y * normScale, -box.min.z * normScale);
        clone.scale.setScalar(normScale);
        slot.add(clone);
      } else {
        const builtStarter = buildStarterCharmMesh(
          item.starterKind ?? 'heart-dual',
          item.metalFinish,
          item.openingType,
          item.tintHex
        );
        starterDisposersRef.current.push(builtStarter.dispose);
        builtStarter.group.scale.setScalar(1.38 * bookFit * userScale);
        slot.add(builtStarter.group);
      }

      // «خرّامة»: a punched, steel-rimmed snap socket in the leather under a pressed-on (back-pin) medal
      if (item.attachMode === 'cover-pin') {
        const sock = new THREE.Group();
        sock.name = 'SnapSocket';
        const ringMat = new THREE.MeshStandardMaterial({ color: '#C7C9CC', metalness: 1, roughness: 0.25 });
        const holeMat = new THREE.MeshStandardMaterial({ color: '#0E0B0B', roughness: 0.95 });
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 14, 48), ringMat);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(0.07, 40), holeMat);
        hole.position.z = 0.001;
        sock.add(rim, hole);
        sock.position.z = -0.066 - item.offsetZMm * BOOK_UNITS_PER_MM;
        sock.userData.__dispose = () => {
          rim.geometry.dispose(); hole.geometry.dispose(); ringMat.dispose(); holeMat.dispose();
        };
        starterDisposersRef.current.push(sock.userData.__dispose);
        slot.add(sock);
      }

      anchor.parent.add(slot);
    });
  };

  // Helper to swap an active BuiltBookAssembly cleanly onto the stage
  const mountBuiltBook = (built: BuiltBookAssembly) => {
    const holder = bookHolderRef.current;
    if (!holder) {
      built.dispose();
      return;
    }

    if (builtBookRef.current) {
      starterDisposersRef.current.forEach((d) => d());
      starterDisposersRef.current = [];
      holder.remove(builtBookRef.current.root);
      builtBookRef.current.dispose();
      builtBookRef.current = null;
    }

    holder.add(built.root);
    builtBookRef.current = built;
    applyMatVis();

    // springy, realistic settle when the cord's pull changes: the leather and pages overshoot a little and settle
    {
      const t = activeBookConfigRef.current.cordTension ?? 45;
      const prev = lastTensionRef.current;
      lastTensionRef.current = t;
      if (prev !== null && prev !== t && t > 0 && built.setTensionScale) {
        const k0 = prev / t;
        const t0 = performance.now();
        const step = () => {
          if (builtBookRef.current !== built) return;
          const el = (performance.now() - t0) / 1000;
          const k = 1 + (k0 - 1) * Math.exp(-5.5 * el) * Math.cos(15 * el);
          built.setTensionScale!(el > 1.1 ? 1 : k);
          requestRenderRef.current();
          if (el <= 1.1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }
    }

    // Update contact shadow footprint smoothly below book bottom edge
    if (shadowMeshRef.current) {
      shadowMeshRef.current.position.y = -built.bookHeight * 0.5 - 0.16;
      shadowMeshRef.current.scale.set(
        Math.max(0.85, built.bookWidth / 4.2),
        Math.max(0.75, built.bookThickness / 1.05),
        1
      );
    }

    // Auto-frame default 3/4 camera whenever switching to a different notebook model/preset
    // so every model (including wide landscape spreads & large A5/A4 OBJs) fits cleanly inside the viewport
    const frameKey = `${activeBookConfigRef.current.presetId}|${activeBookConfigRef.current.objModelKey ?? ''}`;
    if (lastFramedPresetRef.current !== frameKey) {
      lastFramedPresetRef.current = frameKey;
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (cam && ctrl) {
        const vFov = THREE.MathUtils.degToRad(cam.fov);
        const tanHalfV = Math.tan(vFov * 0.5);
        const tanHalfH = tanHalfV * Math.max(0.6, cam.aspect);
        const distV = (built.bookHeight * 0.5 + built.bookThickness * 0.35) / Math.max(0.1, tanHalfV);
        const distH = (built.bookWidth * 0.5 + built.bookThickness * 0.35) / Math.max(0.1, tanHalfH);
        const fitDist = THREE.MathUtils.clamp(Math.max(distV, distH) * 1.38, 8.8, 22);
        const dir = new THREE.Vector3(4.8, 2.2, 10.2).normalize();
        cam.position.copy(dir.multiplyScalar(fitDist));
        ctrl.target.set(0, 0, 0);
        ctrl.update();
        setCameraPreset('hero');
      }
    }

    setExplodeAmount(0);
    setPartTransforms({});
    syncMountedCharmsOntoBook();
    refreshInspection(built.root);
    requestRenderRef.current();
  };

  // Full book rebuild whenever bookConfig changes (supports procedural & lazy OBJ/MTL models)
  const rebuildBook = () => {
    const holder = bookHolderRef.current;
    if (!holder) return;

    const seq = ++rebuildSeqRef.current;
    const cfg = activeBookConfigRef.current;
    const composer = composerRef.current;
    const useComposerTex = Boolean(cfg.alphaEnabled !== false && cfg.bumpUrl && composer);
    const overrideTex = useComposerTex ? composer!.texture : null;
    const composerPbr = useComposerTex && composer
      ? {
          clearcoatMap: composer.clearcoatTexture,
          roughnessMap: composer.roughnessTexture,
          aoMap: composer.aoTexture,
        }
      : null;

    const activePrecisionInput: BookPrecisionReliefInput | null =
      precisionReliefActiveRef.current && reliefMapsRef.current && cfg.alphaEnabled !== false
        ? { maps: reliefMapsRef.current, physicalDisplacement: applyPhysicalDispRef.current }
        : null;

    if (cfg.objModelKey) {
      setModelLoading(true);
      loadBookTemplate(cfg.objModelKey)
        .then((template) => {
          if (seq !== rebuildSeqRef.current) return;
          const latestCfg = activeBookConfigRef.current;
          const latestComposer = composerRef.current;
          const latestUseComposer = Boolean(latestCfg.alphaEnabled !== false && latestCfg.bumpUrl && latestComposer);
          const latestOverride = latestUseComposer ? latestComposer!.texture : null;
          const latestComposerPbr = latestUseComposer && latestComposer
            ? {
                clearcoatMap: latestComposer.clearcoatTexture,
                roughnessMap: latestComposer.roughnessTexture,
                aoMap: latestComposer.aoTexture,
              }
            : null;
          const latestPrecision: BookPrecisionReliefInput | null =
            precisionReliefActiveRef.current && reliefMapsRef.current && latestCfg.alphaEnabled !== false
              ? { maps: reliefMapsRef.current, physicalDisplacement: applyPhysicalDispRef.current }
              : null;
          const built = buildLoadedBookAssembly(
            template,
            latestCfg,
            maxAnisoRef.current,
            () => {
              requestRenderRef.current();
            },
            latestOverride,
            latestPrecision,
            latestComposerPbr
          );
          mountBuiltBook(built);
          setModelLoading(false);
        })
        .catch(() => {
          if (seq !== rebuildSeqRef.current) return;
          setModelLoading(false);
          notify('تعذر تحميل ملف الدفتر ثلاثي الأبعاد');
        });
      return;
    }

    setModelLoading(false);
    const built = buildBookModel(
      cfg,
      maxAnisoRef.current,
      () => {
        requestRenderRef.current();
      },
      overrideTex,
      activePrecisionInput,
      composerPbr
    );
    mountBuiltBook(built);
  };

  // Initialize Three.js studio scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const composer = new AlphaReliefComposer(512);
    composerRef.current = composer;
    setMaskPreviewUrl(composer.getMaskPreviewDataUrl());

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy();

    const gl = renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL))
      : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EFEBE4');
    scene.fog = new THREE.Fog('#EFEBE4', 24, 52);
    sceneRef.current = scene;
    // read-only census for the memory audit: window.__studioAudit()
    (window as unknown as { __studioAudit?: () => unknown }).__studioAudit = () => {
      renderer.render(scene, cameraRef.current ?? new THREE.PerspectiveCamera());
      return {
        book: builtBookRef.current ? auditScene(builtBookRef.current.root) : null,
        scene: auditScene(scene, renderer),
      };
    };

    // Studio IBL environment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600),
      0.1,
      100
    );
    camera.position.set(4.8, 2.2, 10.2);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4.2;
    controls.maxDistance = 30;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Studio lighting rig
    const hemi = new THREE.HemisphereLight('#FFFBF5', '#CFC6BA', 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF5E6', 2.1);
    keyLight.position.set(6.5, 9.5, 8.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 34;
    const d = 10.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#E8EEF8', 0.85);
    rimLight.position.set(-7.5, 5.5, -7.0);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const fillStrip = new THREE.RectAreaLight('#FFF2E2', 1.5, 10, 14);
      fillStrip.position.set(-9, 3, 7);
      fillStrip.lookAt(0, 0, 0);
      scene.add(fillStrip);
    }

    // Soft studio contact shadow disc beneath upright standing book
    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const shadowGeo = new THREE.PlaneGeometry(8.5, 4.2);
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI * 0.5;
    shadowMesh.position.y = -3.45;
    scene.add(shadowMesh);
    shadowMeshRef.current = shadowMesh;

    const bookHolder = new THREE.Group();
    bookHolder.name = 'BookStageHolder';
    scene.add(bookHolder);
    bookHolderRef.current = bookHolder;

    let rafId: number | null = null;
    let alive = true;
    const renderFrame = () => {
      rafId = null;
      if (!alive) return;
      const needsMore = controls.update();
      renderer.render(scene, camera);
      if (needsMore) requestRender();
    };
    const requestRender = () => {
      if (rafId !== null || !alive) return;
      rafId = window.requestAnimationFrame(renderFrame);
    };
    requestRenderRef.current = requestRender;

    controls.addEventListener('change', requestRender);

    const handleResize = () => {
      if (!container || !alive) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    rebuildBook();
    requestRender();

    return () => {
      alive = false;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      starterDisposersRef.current.forEach((fn) => fn());
      starterDisposersRef.current = [];
      if (builtBookRef.current) {
        builtBookRef.current.dispose();
        builtBookRef.current = null;
      }
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      composer.dispose();
      composerRef.current = null;
      envTarget.dispose();
      reliefMapsRef.current?.dispose();
      reliefMapsRef.current = null;
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Generate 1024px precision leather relief maps (height + tangent-space normal) whenever reliefConfig changes
  useEffect(() => {
    const prevMaps = reliefMapsRef.current;
    const nextMaps = createLeatherReliefMaps(
      reliefConfig,
      maxAnisoRef.current,
      customReliefImgRef.current
    );
    reliefMapsRef.current = nextMaps;
    setReliefHeightPreview(nextMaps.heightCanvas.toDataURL('image/png'));
    setReliefNormalPreview(nextMaps.normalCanvas.toDataURL('image/png'));
    if (prevMaps) prevMaps.dispose();
    if (precisionReliefActiveRef.current) {
      rebuildBook();
    }
  }, [reliefConfig, applyPhysicalDisplacement]);

  // Load selected alpha/normal source image into AlphaReliefComposer and recompose
  useEffect(() => {
    const composer = composerRef.current;
    if (!composer || !bookConfig.bumpUrl) return;
    const bumpMeta = [...BUMP_MAP_LIBRARY, ...customBumpMapsRef.current].find(
      (b) => b.id === bookConfig.bumpId || b.url === bookConfig.bumpUrl
    );
    const isNormal = bumpMeta?.mapType === 'normal';
    const upper = bookConfig.reliefUpper ?? 1.0;
    const lower = bookConfig.reliefLower ?? -1.0;
    const invert = Boolean(bookConfig.bumpInvert);
    const repeat = bookConfig.bumpRepeat ?? 1.0;
    const width = bookConfig.transitionWidth ?? 6.8;
    const domeCurve = bookConfig.reliefDomeCurve ?? 0.55;
    const edgeFlex = bookConfig.reliefEdgeFlexibility ?? 0.35;

    const buildAdvOpts = (cfg: BookConfig) => {
      const rt = cfg.reliefLayerTransform ?? DEFAULT_LAYER_TRANSFORM;
      return {
        glossIntensity: (cfg.reliefGlossIntensityPct ?? 55) / 100,
        rimLightIntensity: (cfg.reliefRimLightPct ?? 60) / 100,
        edgeFadePct: rt.edgeFadePct,
        overlapPct: rt.overlapPct,
        flipX: rt.flipX,
        flipY: rt.flipY,
        mirrorMode: rt.mirrorMode,
        extraLayers: (cfg.extraReliefLayers ?? []).map((l) => ({
          url: l.url,
          enabled: l.enabled,
          upper: l.upper,
          lower: l.lower,
          opacity: l.opacity,
        })),
      };
    };

    const recomposeNow = () => {
      const cfg = activeBookConfigRef.current;
      composer.compose(
        cfg.reliefUpper ?? 1.0,
        cfg.reliefLower ?? -1.0,
        Boolean(cfg.bumpInvert),
        cfg.bumpRepeat ?? 1.0,
        cfg.transitionWidth ?? 6.8,
        cfg.reliefDomeCurve ?? 0.55,
        cfg.reliefEdgeFlexibility ?? 0.35,
        buildAdvOpts(cfg)
      );
      requestRenderRef.current();
    };

    composer.loadSource(bookConfig.bumpUrl, isNormal, recomposeNow);
    (bookConfig.extraReliefLayers ?? []).forEach((layer) => {
      if (layer.enabled && layer.url) {
        composer.loadExtraSource(layer.url, recomposeNow);
      }
    });
    composer.compose(upper, lower, invert, repeat, width, domeCurve, edgeFlex, buildAdvOpts(bookConfig));
    requestRenderRef.current();
  }, [
    bookConfig.bumpUrl,
    bookConfig.bumpId,
    bookConfig.reliefUpper,
    bookConfig.reliefLower,
    bookConfig.bumpInvert,
    bookConfig.bumpRepeat,
    bookConfig.transitionWidth,
    bookConfig.reliefDomeCurve,
    bookConfig.reliefEdgeFlexibility,
    bookConfig.reliefGlossIntensityPct,
    bookConfig.reliefRimLightPct,
    bookConfig.reliefLayerTransform,
    bookConfig.extraReliefLayers,
  ]);

  // Keep OrbitControls disabled while user is painting/erasing on the 3D cover
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.enabled = brushSettings.mode === 'orbit';
    }
    if (brushSettings.mode === 'orbit') {
      isPaintingRef.current = false;
      setBrushCursor(null);
    }
  }, [brushSettings.mode]);

  // Safely fall back to orbit if alpha is switched off
  useEffect(() => {
    if (bookConfig.alphaEnabled === false && brushSettings.mode !== 'orbit') {
      setBrushSettings((prev) => ({ ...prev, mode: 'orbit' }));
    }
  }, [bookConfig.alphaEnabled, brushSettings.mode]);

  // Live 60fps physical 3D displacement update (default 0.5 mm extrusion!)
  useEffect(() => {
    const built = builtBookRef.current;
    if (!built) return;
    const mat = built.outerLeatherMaterial;
    if (!mat.displacementMap) return;
    const depthMm = bookConfig.alphaEnabled === false ? 0 : Math.max(0, Math.min(2.0, bookConfig.reliefDepthMm ?? 0.5));
    const peak = depthMm * BOOK_UNITS_PER_MM;
    mat.displacementScale = peak * 2;
    mat.displacementBias = -peak;
    mat.needsUpdate = false;
    requestRenderRef.current();
  }, [bookConfig.reliefDepthMm, bookConfig.alphaEnabled]);

  // Rebuild book when structural/material config changes (skip full rebuild on pure upper/lower tweaks)
  const bookRebuildKey = JSON.stringify({
    presetId: bookConfig.presetId,
    objModelKey: bookConfig.objModelKey,
    preserveOriginalMaterials: bookConfig.preserveOriginalMaterials !== false,
    sizePresetId: bookConfig.sizePresetId,
    widthMm: bookConfig.widthMm,
    heightMm: bookConfig.heightMm,
    thicknessMm: bookConfig.thicknessMm,
    cornerRoundness: bookConfig.cornerRoundness,
    openAmount: bookConfig.openAmount,
    flapStyle: bookConfig.flapStyle,
    extraFlapEnabled: Boolean(bookConfig.extraFlapEnabled),
    extraFlapMode: bookConfig.extraFlapMode ?? 'right',
    extraFlapWidthPct: bookConfig.extraFlapWidthPct ?? 68,
    extraFlapCornerMm: bookConfig.extraFlapCornerMm ?? 10,
    extraFlapFlarePct: bookConfig.extraFlapFlarePct ?? 50,
    foldShadowStrength: bookConfig.foldShadowStrength ?? 0.7,
    ringBinderCount: bookConfig.ringBinderCount ?? 0,
    colorWrapWhole: Boolean(bookConfig.colorWrapWhole),
    colorWrapZoomPct: bookConfig.colorWrapZoomPct ?? 100,
    extraFlapSuedeVisible: bookConfig.extraFlapSuedeVisible !== false,
    coverThicknessMm: bookConfig.coverThicknessMm ?? 2.6,
    coverFlexibility: bookConfig.coverFlexibility ?? 35,
    coverDrape: bookConfig.coverDrape ?? 'leather',
    thickLeather: JSON.stringify(bookConfig.thickLeather ?? null),
    cordTension: bookConfig.cordTension ?? 45,
    coverColorHex: bookConfig.coverColorHex,
    suedeColorHex: bookConfig.suedeColorHex,
    suedeTextureUrl: bookConfig.suedeTextureUrl ?? null,
    suedeTextureEnabled: bookConfig.suedeTextureEnabled !== false,
    suedeGrainEnabled: bookConfig.suedeGrainEnabled !== false,
    suedeDarknessPct: bookConfig.suedeDarknessPct ?? 15,
    suedeContrastPct: bookConfig.suedeContrastPct ?? 100,
    suedeLayerTransform: bookConfig.suedeLayerTransform ?? null,
    colorLayerTransform: bookConfig.colorLayerTransform ?? null,
    edgeColorHex: bookConfig.edgeColorHex,
    textureId: bookConfig.textureId,
    textureUrl: bookConfig.textureUrl,
    textureEnabled: bookConfig.textureEnabled !== false,
    alphaEnabled: bookConfig.alphaEnabled,
    reliefGlossEnabled: bookConfig.reliefGlossEnabled !== false,
    smartTransitionShading: bookConfig.smartTransitionShading !== false,
    transitionShadowStrength: bookConfig.transitionShadowStrength ?? 0.65,
    reliefLayerTransform: bookConfig.reliefLayerTransform ?? null,
    bumpId: bookConfig.bumpId,
    bumpUrl: bookConfig.bumpUrl,
    bumpScale: bookConfig.bumpScale,
    bumpRepeat: bookConfig.bumpRepeat,
    roughness: bookConfig.roughness,
    clearcoat: bookConfig.clearcoat,
    paperId: bookConfig.paperId,
    paperUrl: bookConfig.paperUrl,
    paperEdgeHex: bookConfig.paperEdgeHex,
    hardwareFinish: bookConfig.hardwareFinish,
    cordEnabled: bookConfig.cordEnabled,
    cordStyle: bookConfig.cordStyle,
    cordColorHex: bookConfig.cordColorHex,
    cordDiameterMm: bookConfig.cordDiameterMm,
    cordHeightOffsetMm: bookConfig.cordHeightOffsetMm ?? 0,
    cordTextureUrl: bookConfig.cordTextureUrl ?? null,
    cordTextureEnabled: bookConfig.cordTextureEnabled !== false,
    cordLayerTransform: bookConfig.cordLayerTransform ?? null,
    cordBumpUrl: bookConfig.cordBumpUrl ?? null,
    cordBumpEnabled: bookConfig.cordBumpEnabled !== false,
    cordBumpScale: bookConfig.cordBumpScale ?? 0.7,
    cordBumpRepeatByLength: Boolean(bookConfig.cordBumpRepeatByLength),
    cordBumpInvert: Boolean(bookConfig.cordBumpInvert),
    cordBumpTransform: bookConfig.cordBumpTransform ?? null,
    strapWidthMm: bookConfig.strapWidthMm,
    strapMatchCover: bookConfig.strapMatchCover !== false,
    cordOffsetYRatio: bookConfig.cordOffsetYRatio,
    spineEyeletPairs: bookConfig.spineEyeletPairs,
    spineElasticBandsEnabled: bookConfig.spineElasticBandsEnabled !== false,
    rivetsEnabled: bookConfig.rivetsEnabled,
    brassPlateEnabled: bookConfig.brassPlateEnabled,
    stitchEnabled: bookConfig.stitchEnabled,
    deckleEdges: bookConfig.deckleEdges,
    ribbonEnabled: bookConfig.ribbonEnabled,
    overlayLayerEnabled: Boolean(bookConfig.overlayLayerEnabled),
    overlayLayerUrl: bookConfig.overlayLayerUrl ?? DEFAULT_OVERLAY_LAYER_URL,
    overlayBlendMode: bookConfig.overlayBlendMode ?? 'deep',
    overlayLayerOpacity: bookConfig.overlayLayerOpacity ?? 65,
    partTransforms: bookConfig.partTransforms ?? null,
    partOverlayTransforms: bookConfig.partOverlayTransforms ?? null,
    precisionReliefActive,
  });

  useEffect(() => {
    rebuildBook();
  }, [bookRebuildKey]);

  // Fast sync mounted charms without rebuilding the whole leather cover
  useEffect(() => {
    syncMountedCharmsOntoBook();
    requestRenderRef.current();
  }, [mountedCharms]);

  const applyCameraPreset = (presetId: BookCameraPreset) => {
    setCameraPreset(presetId);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const preset = CAMERA_VIEWS.find((v) => v.id === presetId);
    if (!cam || !ctrl || !preset) return;
    cam.position.set(...preset.pos);
    ctrl.target.set(...preset.target);
    ctrl.update();
    requestRenderRef.current();
  };

  const updateConfig = (patch: Partial<BookConfig>) => {
    onChangeBookConfig({ ...bookConfig, ...patch });
  };

  const applyBrushAtClientPoint = (clientX: number, clientY: number) => {
    const mode = brushSettingsRef.current.mode;
    if (mode === 'orbit') return false;
    const container = containerRef.current;
    const camera = cameraRef.current;
    const built = builtBookRef.current;
    const composer = composerRef.current;
    const cfg = activeBookConfigRef.current;
    if (!container || !camera || !built || !composer || cfg.alphaEnabled === false || !cfg.bumpUrl) {
      return false;
    }

    const now = performance.now();
    if (now - lastPaintTimeRef.current < 18) return false;
    lastPaintTimeRef.current = now;

    const rect = container.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

    raycasterRef.current.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const hits = raycasterRef.current.intersectObjects(built.paintableMeshes, false);
    if (hits.length === 0 || !hits[0].uv) return false;

    const uv = hits[0].uv;
    composer.dabAtUV(
      uv.x,
      uv.y,
      mode,
      brushSettingsRef.current,
      cfg.bumpRepeat ?? 1.0
    );
    composer.compose(
      cfg.reliefUpper ?? 1.0,
      cfg.reliefLower ?? -1.0,
      Boolean(cfg.bumpInvert),
      cfg.bumpRepeat ?? 1.0,
      cfg.transitionWidth ?? 6.8,
      cfg.reliefDomeCurve ?? 0.55,
      cfg.reliefEdgeFlexibility ?? 0.35
    );
    requestRenderRef.current();
    return true;
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    if (brushSettingsRef.current.mode === 'orbit') return;
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    isPaintingRef.current = true;
    lastPaintTimeRef.current = 0;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture
    }
    applyBrushAtClientPoint(e.clientX, e.clientY);
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const mode = brushSettingsRef.current.mode;
    if (mode === 'orbit') return;
    if ((e.target as HTMLElement).closest('button') && !isPaintingRef.current) {
      setBrushCursor(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setBrushCursor({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      visible: true,
    });
    if (isPaintingRef.current) {
      applyBrushAtClientPoint(e.clientX, e.clientY);
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const downPos = pointerDownPosRef.current;
    pointerDownPosRef.current = null;

    // «خرّامة»: a click on the book punches the snap hole there and presses the chosen medal onto it
    const punchId = punchForRef.current;
    if (punchId && downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 6) {
      const built = builtBookRef.current, cam = cameraRef.current, rend = rendererRef.current;
      if (built && cam && rend) {
        const r = rend.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        const rc = raycasterRef.current;
        rc.setFromCamera(ndc, cam);
        const hit = rc
          .intersectObject(built.root, true)
          .find((h) => {
            let o: THREE.Object3D | null = h.object;
            while (o) { if (o.userData.__isMountedCharmSlot) return false; o = o.parent; }
            return (h.object as THREE.Mesh).isMesh;
          });
        if (hit) {
          const local = built.frontCoverPivot.worldToLocal(hit.point.clone());
          const fw = built.frontCoverWidth ?? built.bookWidth;
          onChangeMountedCharms(
            activeCharmsRef.current.map((c) =>
              c.id === punchId
                ? {
                    ...c,
                    attachMode: 'cover-pin',
                    offsetXRatio: THREE.MathUtils.clamp(local.x / fw - 0.5, -0.45, 0.45),
                    offsetYMm: Math.round((local.y / BOOK_UNITS_PER_MM) * 10) / 10,
                  }
                : c
            )
          );
          notify('ثُقبت الكبسة وانكبست الميدالية عليها');
        }
      }
      punchForRef.current = null;
      setPunchFor(null);
      return;
    }

    // Click-to-select a 3D mesh part & its material directly in the viewport when in Inspector tab
    if (
      leftPanelOpenRef.current &&
      leftTabRef.current === 'inspector' &&
      brushSettingsRef.current.mode === 'orbit' &&
      downPos &&
      Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 5 &&
      !(e.target as HTMLElement).closest('button')
    ) {
      const container = containerRef.current;
      const camera = cameraRef.current;
      const built = builtBookRef.current;
      if (container && camera && built) {
        const rect = container.getBoundingClientRect();
        const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const ndcY = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
        raycasterRef.current.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
        const hits = raycasterRef.current.intersectObject(built.root, true);
        const meshHit = hits.find((h) => h.object instanceof THREE.Mesh && h.object.visible);
        if (meshHit && meshHit.object instanceof THREE.Mesh) {
          const hitMesh = meshHit.object;
          const partMatch = inspectorData.parts.find((p) => p.mesh.uuid === hitMesh.uuid);
          if (partMatch) {
            setSelectedPartId(partMatch.id);
            if (partMatch.materialUuid) setSelectedMatId(partMatch.materialUuid);
            notify(`تم تحديد «${partMatch.name}»`);
          }
        }
      }
    }

    if (!isPaintingRef.current) return;
    isPaintingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (composerRef.current) {
      setMaskPreviewUrl(composerRef.current.getMaskPreviewDataUrl());
    }
  };

  const handleFillMask = (active: boolean) => {
    const composer = composerRef.current;
    if (!composer) return;
    composer.fillMask(active);
    composer.compose(
      bookConfig.reliefUpper ?? 1.0,
      bookConfig.reliefLower ?? -1.0,
      Boolean(bookConfig.bumpInvert),
      bookConfig.bumpRepeat ?? 1.0,
      bookConfig.transitionWidth ?? 6.8,
      bookConfig.reliefDomeCurve ?? 0.55,
      bookConfig.reliefEdgeFlexibility ?? 0.35
    );
    setMaskPreviewUrl(composer.getMaskPreviewDataUrl());
    requestRenderRef.current();
    notify(active ? 'تم تفعيل الألفا على كامل الكتاب' : 'تم مسح الألفا موضعيًا (سطح أملس)');
  };

  const addStarterCharm = (kind: BookStarterCharmKind) => {
    const def = STARTER_CHARMS.find((s) => s.kind === kind) ?? STARTER_CHARMS[0];
    const id = `starter-${kind}-${Date.now()}`;
    const existingCount = mountedCharms.length;
    const offsetSpread = existingCount === 0 ? 0 : (existingCount % 2 === 1 ? 0.16 : -0.16) * Math.ceil(existingCount / 2);
    const item: MountedCharmItem = {
      id,
      nameAr: def.nameAr,
      source: 'starter',
      starterKind: kind,
      attachMode: def.defaultAttach,
      offsetXRatio: THREE.MathUtils.clamp(offsetSpread, -0.36, 0.36),
      offsetYMm: 0,
      offsetZMm: 0,
      scalePercent: 100,
      rotationDeg: 0,
      tintHex: def.defaultTint,
      metalFinish: def.defaultMetal,
      openingType: 'hole',
      spineEyeletIndex: existingCount,
    };
    onChangeMountedCharms([...mountedCharms, item]);
    notify(`تم تركيب «${def.nameAr}» على الكتاب`);
  };

  const updateCharm = (id: string, patch: Partial<MountedCharmItem>) => {
    onChangeMountedCharms(
      mountedCharms.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const duplicateCharm = (item: MountedCharmItem) => {
    const newId = `${item.source}-dup-${Date.now()}`;
    if (item.source === 'custom' && customCharmGroupsRef.current[item.id]) {
      customCharmGroupsRef.current[newId] = customCharmGroupsRef.current[item.id].clone(true);
    }
    const copy: MountedCharmItem = {
      ...item,
      id: newId,
      offsetXRatio: THREE.MathUtils.clamp(item.offsetXRatio + 0.14, -0.4, 0.4),
    };
    onChangeMountedCharms([...mountedCharms, copy]);
  };

  const removeCharm = (id: string) => {
    delete customCharmGroupsRef.current[id];
    onChangeMountedCharms(mountedCharms.filter((c) => c.id !== id));
  };

  const handleExportPNG = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `book-${bookConfig.presetId}.png`;
    a.click();
    notify('تم حفظ صورة الكتاب بصيغة PNG');
  };

  const handleExportGLB = async () => {
    const built = builtBookRef.current;
    if (!built) return;
    try {
      await exportObjectToGLB(built.root, `book-${bookConfig.presetId}`);
      notify('تم تصدير المجسم ثلاثي الأبعاد GLB');
    } catch {
      notify('تعذر تصدير ملف GLB');
    }
  };

  const handleSmartImportFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setIsImporting(true);
    setImportSummary(null);
    try {
      const result = await importSmartAssetFiles(files, activeBookConfigRef.current);
      if (result.addedPresets.length > 0) {
        setCustomPresets((prev) => [...result.addedPresets, ...prev]);
      }
      if (result.addedTextures.length > 0) {
        setCustomTextures((prev) => [...result.addedTextures, ...prev]);
      }
      if (result.addedBumpMaps.length > 0) {
        setCustomBumpMaps((prev) => [...result.addedBumpMaps, ...prev]);
      }
      const msg = result.warnings.length > 0
        ? `${result.summaryAr} · ${result.warnings[0]}`
        : result.summaryAr;
      setImportSummary(msg);
      notify(result.summaryAr);

      if (result.addedPresets.length > 0) {
        const first = result.addedPresets[0];
        setPrecisionReliefActive(false);
        onChangeBookConfig(createConfigFromPreset(first));
      } else if (result.addedBumpMaps.length > 0) {
        const firstBump = result.addedBumpMaps[0];
        updateConfig({ alphaEnabled: true, bumpId: firstBump.id, bumpUrl: firstBump.url });
      }
    } catch {
      setImportSummary('تعذر قراءة الملفات المختارة. تحقق من سلامة الملف.');
      notify('تعذر استيراد الملفات');
    } finally {
      setIsImporting(false);
      if (smartFileInputRef.current) smartFileInputRef.current.value = '';
    }
  };

  // a book sent back from the generator: added as a pattern like any imported GLB, with its picture and its project kept for «تعديل»
  const handleSmartImportRef = useRef(handleSmartImportFiles);
  handleSmartImportRef.current = handleSmartImportFiles;
  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'kitab-ready') setGeneratorReady(true);
      if (e.data.type !== 'kitab-to-studio' || !(e.data.glb instanceof ArrayBuffer)) return;
      const { name, projectId, thumb, glb } = e.data as { name: string; projectId: string | null; thumb: string | null; glb: ArrayBuffer };
      const safe = (name || 'كتاب').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'كتاب';
      setGeneratorOpen(null);
      const before = new Set(customPresetsRef.current.map((p) => p.id));
      await handleSmartImportRef.current([new File([glb], `${safe}.glb`, { type: 'model/gltf-binary' })]);
      setCustomPresets((prev) =>
        prev.map((p) =>
          before.has(p.id)
            ? p
            : { ...p, nameAr: name || p.nameAr, subtitleAr: 'من مولّد الكتب', thumbnailUrl: thumb || p.thumbnailUrl, sourceProjectId: projectId ?? undefined }
        )
      );
      notify(`انضاف «${name}» من مولّد الكتب`);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const customPresetsRef = useRef(customPresets);
  customPresetsRef.current = customPresets;
  const generatorUrl = (projectId: string | null) => {
    const onSite = /github\.io$/.test(window.location.hostname);
    const base = onSite ? '/RAQIM/sahifa/mas6or/masarat.html' : 'https://lamaalk.github.io/RAQIM/sahifa/mas6or/masarat.html';
    return `${base}?embed=1${projectId ? `&project=${encodeURIComponent(projectId)}` : ''}`;
  };

  const handleRemoveCustomPreset = (preset: BookStylePreset) => {
    if (preset.config.objModelKey) {
      unregisterImportedBookTemplate(preset.config.objModelKey);
    }
    setCustomPresets((prev) => prev.filter((p) => p.id !== preset.id));
    if (bookConfig.presetId === preset.id) {
      onChangeBookConfig(createConfigFromPreset(BOOK_PRESETS[0]));
    }
    notify(`تم حذف «${preset.nameAr}»`);
  };

  const loadImageEl = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const handleSelectPrecisionAlphaPreset = (url: string, label: string) => {
    loadImageEl(url)
      .then((img) => {
        customReliefImgRef.current = img;
        setCustomReliefName(label);
        setPrecisionReliefActive(true);
        precisionReliefActiveRef.current = true;
        updateConfig({ alphaEnabled: true });
        setReliefConfig((prev) => ({ ...prev, mode: 'custom' }));
        notify(`تم تفعيل ألفا «${label}» (1024px)`);
      })
      .catch(() => {
        notify('تعذر تحميل خريطة الألفا');
      });
  };

  const handleUploadCustomReliefFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      loadImageEl(dataUrl)
        .then((img) => {
          customReliefImgRef.current = img;
          setCustomReliefName(file.name);
          setPrecisionReliefActive(true);
          precisionReliefActiveRef.current = true;
          updateConfig({ alphaEnabled: true });
          setReliefConfig((prev) => ({ ...prev, mode: 'custom' }));
          notify(`تم رفع خريطة «${file.name}»`);
        })
        .catch(() => notify('تعذر قراءة صورة الخريطة'));
    };
    reader.readAsDataURL(file);
    if (reliefFileInputRef.current) reliefFileInputRef.current.value = '';
  };

  const handleSetPrecisionReliefMode = (mode: ReliefMapMode) => {
    if (mode === 'custom' && !customReliefImgRef.current) {
      reliefFileInputRef.current?.click();
      return;
    }
    setPrecisionReliefActive(true);
    precisionReliefActiveRef.current = true;
    updateConfig({ alphaEnabled: true });
    setReliefConfig((prev) => ({ ...prev, mode }));
  };

  const handleResetPrecisionRelief = () => {
    customReliefImgRef.current = null;
    setCustomReliefName(null);
    setPrecisionReliefActive(true);
    precisionReliefActiveRef.current = true;
    setApplyPhysicalDisplacement(true);
    applyPhysicalDispRef.current = true;
    updateConfig({ alphaEnabled: true });
    setReliefConfig(DEFAULT_RELIEF_CONFIG);
    notify('تمت إعادة التضاريس إلى +0.20 / -0.10 مم');
  };

  const allLeatherTextures = [...customTextures, ...LEATHER_TEXTURE_LIBRARY];
  const allBumpMaps = [...customBumpMaps, ...BUMP_MAP_LIBRARY];
  const filteredTextures =
    textureFilter === 'all'
      ? allLeatherTextures
      : allLeatherTextures.filter((t) => t.category === textureFilter);

  return (
    <div className="relative flex h-[calc(100vh-4rem)] w-full flex-row overflow-hidden bg-[#EFEBE4]" dir="rtl">
      {/* «مولّد الكتب بالمسارات» in a window over the studio (same site: its projects and pictures are shared) */}
      {generatorOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#1e1e1e]" role="dialog" aria-label="مولّد الكتب بالمسارات">
          <div className="flex h-10 shrink-0 items-center gap-3 bg-[#252525] px-4 text-xs text-[#e8e8e8]">
            <PenTool className="h-4 w-4 text-[#d59aa5]" />
            <b className="text-sm">مولّد الكتب بالمسارات</b>
            <span className="text-[#9a9a9a]">
              {generatorReady ? 'صمّمي، ثم «إرسال لاستديو الكتب» تحت يسار' : 'يحمّل المولّد…'}
            </span>
            <span className="flex-1" />
            <button
              type="button"
              onClick={() => setGeneratorOpen(null)}
              className="flex items-center gap-1 rounded-md bg-[#3a3a3a] px-3 py-1 text-[#e8e8e8] hover:bg-[#4a4a4a] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>رجوع للاستديو</span>
            </button>
          </div>
          <iframe
            title="مولّد الكتب بالمسارات"
            src={generatorUrl(generatorOpen.projectId)}
            className="min-h-0 w-full flex-1 border-0"
            allow="clipboard-write; fullscreen"
          />
        </div>
      )}
      {/* Side Control Panel (Right in RTL) */}
      <aside
        className={`relative z-20 flex h-full shrink-0 flex-col border-l border-[#1C1917]/10 bg-[#F7F4EF] transition-all duration-300 ${
          panelOpen ? 'w-[300px] lg:w-[320px] xl:w-[348px]' : 'w-0 overflow-hidden border-l-0'
        }`}
      >
        {/* Top Stage Header inside panel */}
        <div className="border-b border-[#1C1917]/10 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold text-[#7D3F4B]">المرحلة الأولى · استوديو الكتب</p>
              <h2 className="font-display text-base font-bold text-[#1C1917]">{bookConfig.nameAr}</h2>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              title="إخفاء اللوحة"
              className="rounded-md p-1.5 text-[#57534E] hover:bg-[#1C1917]/5 hover:text-[#1C1917] cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>

          {/* 3 Focused Tabs (Coloring & Materials live in the left sidebar) */}
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-[#EAE4DA] p-1 text-[11px] font-medium">
            {(
              [
                { id: 'styles', label: 'الأنماط', icon: BookOpen },
                { id: 'shape', label: 'التشكيل', icon: SlidersHorizontal },
                { id: 'charms', label: `الميداليات`, icon: Gem },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                  }}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-md py-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs font-semibold'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* ── TAB 1: PROCEDURAL + IMPORTED OBJ READY-MADE BOOK STYLES ── */}
          {activeTab === 'styles' && (
            <div className="space-y-4">
              {/* «مولّد الكتب بالمسارات»: the full generator, opened here; its «إرسال لاستديو الكتب» brings the book back as a pattern */}
              <button
                type="button"
                onClick={() => {
                  setGeneratorReady(false);
                  setGeneratorOpen({ projectId: null });
                }}
                className="flex w-full items-center gap-3 rounded-xl bg-[#1C1917] p-3 text-right text-white transition-colors hover:bg-[#332E2B] cursor-pointer"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#7D3F4B]">
                  <PenTool className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold">مولّد الكتب بالمسارات</span>
                  <span className="block text-[10px] leading-snug text-white/70">بنية بالمسارات · تضاريس وتطريز · طيّات · ثنائي الأبعاد — يرجع الكتاب هنا نمطاً جديداً</span>
                </span>
              </button>

              {/* Smart Multi-Format Style Importer (Accepts ALL files, up to 1M polygons!) */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  if (e.dataTransfer.files?.length) {
                    void handleSmartImportFiles(e.dataTransfer.files);
                  }
                }}
                className={`rounded-xl border border-dashed p-3 transition-colors ${
                  isDragOver
                    ? 'border-[#7D3F4B] bg-[#7D3F4B]/10'
                    : 'border-[#7D3F4B]/35 bg-[#FFFFFF]'
                }`}
              >
                <input
                  ref={smartFileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      void handleSmartImportFiles(e.target.files);
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => smartFileInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1C1917] px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#332E2B] disabled:opacity-60 cursor-pointer"
                >
                  {isImporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  <span>{isImporting ? 'جاري التحليل والاستيراد الذكي...' : '+ إضافة أنماط (جميع الملفات)'}</span>
                </button>
                <p className="mt-1.5 text-center text-[10px] leading-snug text-[#78716C]">
                  اسحب أو اختر ZIP · OBJ/MTL · GLB/GLTF · STL · PLY · FBX · DAE · صور Alpha/Normal · JSON — حتى مليون مضلع
                </p>
                {importSummary && (
                  <div className="mt-2 flex items-start justify-between gap-2 rounded-lg bg-[#F1ECE4] px-2.5 py-1.5 text-[10px] font-medium text-[#1C1917]">
                    <span className="leading-snug">{importSummary}</span>
                    <button
                      type="button"
                      onClick={() => setImportSummary(null)}
                      className="shrink-0 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* User Custom Imported Styles */}
              {customPresets.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[#7D3F4B]">الأنماط المضافة ({customPresets.length})</h3>
                    <span className="text-[10px] text-[#78716C]">مستوردة ذكياً</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {customPresets.map((preset) => {
                      const selected = bookConfig.presetId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className={`group relative overflow-hidden rounded-lg border transition-all ${
                            selected
                              ? 'border-[#7D3F4B] bg-[#FFFFFF] ring-2 ring-[#7D3F4B]/30'
                              : 'border-[#1C1917]/12 bg-[#FFFFFF]/85 hover:border-[#1C1917]/30'
                          }`}
                        >
                          <button
                            type="button"
                            title={preset.nameAr}
                            onClick={() => {
                              setPrecisionReliefActive(false);
                              onChangeBookConfig(createConfigFromPreset(preset));
                              notify(`تم تحميل «${preset.nameAr}»`);
                            }}
                            className="block w-full text-center cursor-pointer"
                          >
                            <div className="relative aspect-square w-full overflow-hidden bg-[#DDD5C9]">
                              <img
                                src={preset.thumbnailUrl}
                                alt={preset.nameAr}
                                className="h-full w-full object-cover"
                              />
                              {selected && (
                                <span className="absolute right-1 top-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#7D3F4B] text-white shadow-sm ring-1 ring-white">
                                  <Check className="h-3 w-3 stroke-[3]" />
                                </span>
                              )}
                            </div>
                            <p className="truncate px-1 py-1 text-[9px] font-bold leading-tight text-[#1C1917]">
                              {preset.nameAr}
                            </p>
                          </button>
                          {preset.sourceProjectId && (
                            <button
                              type="button"
                              title="تعديل في مولّد الكتب"
                              onClick={() => {
                                setGeneratorReady(false);
                                setGeneratorOpen({ projectId: preset.sourceProjectId ?? null });
                              }}
                              className="absolute right-1 bottom-6 rounded bg-black/60 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[#7D3F4B] cursor-pointer"
                            >
                              <PenTool className="h-2.5 w-2.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="حذف النمط"
                            onClick={() => handleRemoveCustomPreset(preset)}
                            className="absolute left-1 top-1 rounded bg-black/60 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[#991B1B] cursor-pointer"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 8 Distinct Procedural Book Structures & Ornamentation */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#1C1917]">أنماط الهيكل والزينة (8)</h3>
                  <span className="text-[10px] text-[#78716C]">تُغيّر الشكل دون اللون</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {BOOK_PRESETS.filter((p) => !p.modelCategory || p.modelCategory === 'procedural').map((preset) => {
                    const selected = bookConfig.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={`${preset.nameAr} — ${preset.subtitleAr}`}
                        onClick={() => {
                          onChangeBookConfig(applyStructurePreset(bookConfig, preset));
                          notify(`تم تطبيق هيكل «${preset.nameAr}» مع الاحتفاظ بالخامة واللون`);
                        }}
                        className={`group overflow-hidden rounded-lg border text-center transition-all cursor-pointer ${
                          selected
                            ? 'border-[#7D3F4B] bg-[#52393F] text-white ring-2 ring-[#7D3F4B]/30'
                            : 'border-[#1C1917]/15 bg-[#3A3836] text-[#F5F0EA] hover:border-[#7D3F4B]/60 hover:bg-[#44413E]'
                        }`}
                      >
                        <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden p-1">
                          <BookStructureDiagram
                            kind={(preset.structureKind as BookStructureKind) || 'traveler-cord'}
                            selected={selected}
                          />
                          {selected && (
                            <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#7D3F4B] text-white shadow-sm ring-1 ring-white">
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <div className="px-1 pb-1.5 pt-0.5">
                          <p className="truncate text-[9px] font-bold leading-tight">
                            {preset.nameAr}
                          </p>
                          <p className={`text-[8px] leading-tight ${selected ? 'text-[#F9CBD0]' : 'text-[#C8C2BA]'}`}>
                            {preset.materialLabelAr || 'جلد'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4 Distinct Imported 3D OBJ Structures (1 shelf-book + 3 HD unique meshes) */}
              <div className="space-y-2 border-t border-[#1C1917]/10 pt-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#1C1917]">نماذج مجسّمة جاهزة (4)</h3>
                  <span className="text-[10px] text-[#7D3F4B] font-semibold">هياكل فريدة فقط</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {BOOK_PRESETS.filter((p) => p.modelCategory === 'obj' || p.modelCategory === 'obj-large').map((preset) => {
                    const selected = bookConfig.presetId === preset.id;
                    const isLarge = preset.modelCategory === 'obj-large';
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={`${preset.nameAr} — ${preset.subtitleAr}`}
                        onClick={() => {
                          setPrecisionReliefActive(false);
                          onChangeBookConfig(applyStructurePreset(bookConfig, preset));
                          notify(`تم اختيار هيكل «${preset.nameAr}»`);
                        }}
                        className={`group overflow-hidden rounded-lg border text-center transition-all cursor-pointer ${
                          selected
                            ? 'border-[#7D3F4B] bg-[#52393F] text-white ring-2 ring-[#7D3F4B]/30'
                            : 'border-[#1C1917]/15 bg-[#3A3836] text-[#F5F0EA] hover:border-[#7D3F4B]/60 hover:bg-[#44413E]'
                        }`}
                      >
                        <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden p-1">
                          <BookStructureDiagram
                            kind={(preset.structureKind as BookStructureKind) || 'obj-shelf'}
                            selected={selected}
                          />
                          {selected && (
                            <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#7D3F4B] text-white shadow-sm ring-1 ring-white">
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          )}
                          <span
                            className={`absolute bottom-1 left-1 rounded px-1 py-0.5 text-[7px] font-bold leading-none text-white ${
                              isLarge ? 'bg-[#7D3F4B]/95' : 'bg-[#1C1917]/75'
                            }`}
                          >
                            {isLarge ? 'HD' : 'OBJ'}
                          </span>
                        </div>
                        <div className="px-1 pb-1.5 pt-0.5">
                          <p className="truncate text-[9px] font-bold leading-tight">
                            {preset.nameAr}
                          </p>
                          <p className={`text-[8px] leading-tight ${selected ? 'text-[#F9CBD0]' : 'text-[#C8C2BA]'}`}>
                            {preset.materialLabelAr || 'OBJ'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenMedallionDesigner('procedural')}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#7D3F4B] px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#66313C] cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>المرحلة الثانية: صمّم ميدالية وركّبها على الكتاب</span>
              </button>
            </div>
          )}

          {/* ── TAB 2: RESHAPE DIMENSIONS, FLAP, CORNERS, HARDWARE ── */}
          {activeTab === 'shape' && (
            <div className="space-y-4">
              {/* Size Presets */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#1C1917]">المقاسات القياسية</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {BOOK_SIZE_PRESETS.map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() =>
                        updateConfig({
                          sizePresetId: sz.id,
                          widthMm: sz.widthMm,
                          heightMm: sz.heightMm,
                          thicknessMm: sz.thicknessMm,
                        })
                      }
                      className={`rounded-lg border py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                        bookConfig.sizePresetId === sz.id
                          ? 'border-[#1C1917] bg-[#1C1917] text-white'
                          : 'border-[#1C1917]/15 bg-white text-[#44403C] hover:border-[#1C1917]/40'
                      }`}
                    >
                      {sz.id}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dimensions Sliders */}
              <CollapsibleCard title="الأبعاد والانحناء">
                <RangeRow
                  label="العرض"
                  value={bookConfig.widthMm}
                  min={75}
                  max={220}
                  unit="مم"
                  onChange={(v) => updateConfig({ widthMm: v })}
                />
                <RangeRow
                  label="الارتفاع"
                  value={bookConfig.heightMm}
                  min={105}
                  max={295}
                  unit="مم"
                  onChange={(v) => updateConfig({ heightMm: v })}
                />
                <RangeRow
                  label="سماكة الكعب / الصفحات"
                  value={bookConfig.thicknessMm}
                  min={16}
                  max={44}
                  unit="مم"
                  onChange={(v) => updateConfig({ thicknessMm: v })}
                />
                <RangeRow
                  label="انحناء الزوايا"
                  value={bookConfig.cornerRoundness}
                  min={5}
                  max={100}
                  unit="%"
                  onChange={(v) => updateConfig({ cornerRoundness: v })}
                />
                <RangeRow
                  label="فتح / إغلاق الغلاف"
                  value={Math.round(bookConfig.openAmount * 100)}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v) => updateConfig({ openAmount: v / 100 })}
                />
              </CollapsibleCard>

              {/* Flap Silhouette */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#1C1917]">تصميم الغلاف واللسان</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'band_wrap', label: 'لف قياسي' },
                      { id: 'trifold_wrap', label: 'لسان ثلاثي' },
                      { id: 'tab_buckle', label: 'لسان بإبزيم' },
                    ] as Array<{ id: BookFlapStyle; label: string }>
                  ).map((fl) => (
                    <button
                      key={fl.id}
                      type="button"
                      onClick={() =>
                        updateConfig({
                          flapStyle: fl.id,
                          ...(fl.id === 'trifold_wrap'
                            ? { extraFlapEnabled: true }
                            : fl.id === 'band_wrap'
                            ? { extraFlapEnabled: false }
                            : {}),
                        })
                      }
                      className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                        bookConfig.flapStyle === fl.id
                          ? 'border-[#7D3F4B] bg-[#7D3F4B]/10 text-[#7D3F4B] font-bold'
                          : 'border-[#1C1917]/12 bg-white text-[#57534E]'
                      }`}
                    >
                      {fl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Extra Overlapping Flap Options */}
              {(() => {
                const extraFlapActive =
                  bookConfig.flapStyle === 'trifold_wrap' || Boolean(bookConfig.extraFlapEnabled);
                const extraMode: BookExtraFlapMode = bookConfig.extraFlapMode ?? 'right';
                const defaultWidth = extraMode === 'wrap_over' ? 85 : extraMode === 'top' ? 45 : 68;
                return (
                  <CollapsibleCard
                    title="إضافة لسان زائد"
                    tone="tinted"
                    headerActions={
                      <input
                        type="checkbox"
                        checked={extraFlapActive}
                        onChange={(e) => {
                          const on = e.target.checked;
                          if (on) {
                            updateConfig({
                              extraFlapEnabled: true,
                              extraFlapMode: bookConfig.extraFlapMode ?? 'right',
                              extraFlapWidthPct: bookConfig.extraFlapWidthPct ?? 68,
                              extraFlapCornerMm: bookConfig.extraFlapCornerMm ?? 10,
                              extraFlapFlarePct: bookConfig.extraFlapFlarePct ?? 50,
                              extraFlapSuedeVisible: bookConfig.extraFlapSuedeVisible !== false,
                            });
                          } else {
                            updateConfig({
                              extraFlapEnabled: false,
                              ...(bookConfig.flapStyle === 'trifold_wrap'
                                ? { flapStyle: 'band_wrap' }
                                : {}),
                            });
                          }
                        }}
                        className="h-4 w-4 accent-[#7D3F4B] cursor-pointer"
                      />
                    }
                  >
                    {extraFlapActive && (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'right', label: 'جانبي يمين', width: 68 },
                              { id: 'wrap_over', label: 'التفاف كامل', width: 85 },
                              { id: 'top', label: 'لسان علوي', width: 45 },
                            ] as Array<{ id: BookExtraFlapMode; label: string; width: number }>
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() =>
                                updateConfig({
                                  extraFlapMode: mode.id,
                                  extraFlapWidthPct: mode.width,
                                })
                              }
                              className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                                extraMode === mode.id
                                  ? 'border-[#7D3F4B] bg-[#7D3F4B]/12 text-[#7D3F4B] font-bold'
                                  : 'border-[#1C1917]/12 bg-white text-[#57534E]'
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>

                        <RangeRow
                          label={extraMode === 'top' ? 'طول اللسان' : 'عرض اللسان'}
                          value={bookConfig.extraFlapWidthPct ?? defaultWidth}
                          min={35}
                          max={extraMode === 'top' ? 72 : 95}
                          step={1}
                          unit="%"
                          onChange={(v) => updateConfig({ extraFlapWidthPct: v })}
                        />
                        <RangeRow
                          label="استدارة الزوايا"
                          value={bookConfig.extraFlapCornerMm ?? 10}
                          min={0}
                          max={24}
                          step={1}
                          unit=" مم"
                          onChange={(v) => updateConfig({ extraFlapCornerMm: v })}
                        />
                        <RangeRow
                          label="انحناء وارتخاء الأطراف"
                          value={bookConfig.extraFlapFlarePct ?? 50}
                          min={0}
                          max={100}
                          step={5}
                          unit="%"
                          onChange={(v) => updateConfig({ extraFlapFlarePct: v })}
                        />
                        <RangeRow
                          label="ظل تحت الطيّة"
                          value={Math.round((bookConfig.foldShadowStrength ?? 0.7) * 100)}
                          min={0}
                          max={100}
                          step={5}
                          unit="%"
                          onChange={(v) => updateConfig({ foldShadowStrength: v / 100 })}
                        />
                        <ToggleRow
                          label="بطانة شامواه داخلية"
                          checked={bookConfig.extraFlapSuedeVisible !== false}
                          onChange={(v) => updateConfig({ extraFlapSuedeVisible: v })}
                        />
                      </div>
                    )}
                  </CollapsibleCard>
                );
              })()}

              {/* Cord & Wide Strap Closure */}
              <CollapsibleCard
                title="خيط / حزام الإغلاق"
                headerActions={
                  <input
                    type="checkbox"
                    checked={bookConfig.cordEnabled}
                    onChange={(e) => updateConfig({ cordEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[#7D3F4B] cursor-pointer"
                  />
                }
              >

                {bookConfig.cordEnabled && (
                  <>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'cord', label: 'خيط ممدود' },
                          { id: 'double-cord', label: 'خيط مزدوج' },
                          { id: 'wide-strap', label: 'شريط عريض' },
                        ] as Array<{ id: BookCordStyle; label: string }>
                      ).map((cs) => (
                        <button
                          key={cs.id}
                          type="button"
                          onClick={() => updateConfig({ cordStyle: cs.id })}
                          className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                            bookConfig.cordStyle === cs.id
                              ? 'border-[#7D3F4B] bg-[#7D3F4B]/10 text-[#7D3F4B] font-bold'
                              : 'border-[#1C1917]/12 text-[#57534E]'
                          }`}
                        >
                          {cs.label}
                        </button>
                      ))}
                    </div>

                    {bookConfig.cordStyle === 'wide-strap' ? (
                      <RangeRow
                        label="عرض الشريط الجلدي"
                        value={bookConfig.strapWidthMm}
                        min={8}
                        max={28}
                        unit="مم"
                        onChange={(v) => updateConfig({ strapWidthMm: v })}
                      />
                    ) : (
                      <RangeRow
                        label="سماكة الخيط"
                        value={bookConfig.cordDiameterMm}
                        min={1.4}
                        max={5}
                        step={0.2}
                        unit="مم"
                        onChange={(v) => updateConfig({ cordDiameterMm: v })}
                      />
                    )}

                    <RangeRow
                      label="ارتفاع موضع الخيط"
                      value={Math.round(bookConfig.cordOffsetYRatio * 100)}
                      min={-35}
                      max={35}
                      unit="%"
                      onChange={(v) => updateConfig({ cordOffsetYRatio: v / 100 })}
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#57534E]">لون الخيط / الشريط</span>
                      <div className="flex items-center gap-1.5">
                        {['#2B1815', '#622B24', '#8E594E', '#D6B4B6', '#1E1D1E'].map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => updateConfig({ cordColorHex: hex })}
                            className={`h-5 w-5 rounded-full border cursor-pointer ${
                              bookConfig.cordColorHex.toLowerCase() === hex.toLowerCase()
                                ? 'border-[#1C1917] scale-110'
                                : 'border-black/15'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                        <input
                          type="color"
                          value={bookConfig.cordColorHex}
                          onChange={(e) => updateConfig({ cordColorHex: e.target.value })}
                          className="h-6 w-6 cursor-pointer rounded border border-[#1C1917]/20"
                        />
                      </div>
                    </div>
                  </>
                )}
              </CollapsibleCard>

              {/* Cover Thickness, Flexibility & Cord Tension Imprint on Leather */}
              <CollapsibleCard
                title="سماكة ومرونة الغلاف وتأثير شد الخيط"
                tone="accent"
                badge={
                  <span className="rounded bg-[#F1ECE4] px-1.5 py-0.5 text-[10px] font-medium text-[#7D3F4B]">
                    {(bookConfig.coverFlexibility ?? 35) < 20
                      ? 'صلب'
                      : (bookConfig.coverFlexibility ?? 35) < 60
                        ? 'متوازن'
                        : 'مرن جداً'}
                  </span>
                }
              >
                <RangeRow
                  label="سماكة الغلاف"
                  value={bookConfig.coverThicknessMm ?? 2.6}
                  min={1.0}
                  max={6.0}
                  step={0.2}
                  unit="مم"
                  onChange={(v) => updateConfig({ coverThicknessMm: v })}
                />
                <ToggleRow
                  label="فيزياء الجلد السميك (ألواح صلبة وطيّة ضيقة)"
                  checked={Boolean(bookConfig.thickLeather?.on)}
                  onChange={(v) => updateConfig({ thickLeather: { ...(bookConfig.thickLeather ?? {}), on: v }, ...(v ? { coverDrape: 'leather' } : {}) })}
                />
                {bookConfig.thickLeather?.on && (
                  <>
                    <RangeRow
                      label="صلابة اللوح"
                      value={Math.round((bookConfig.thickLeather.boardStiffness ?? 0.98) * 100)}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(v) => updateConfig({ thickLeather: { ...bookConfig.thickLeather!, boardStiffness: v / 100 } })}
                    />
                    <RangeRow
                      label="ضيق الطيّة (نصف قطر المفصل)"
                      value={Math.round((bookConfig.thickLeather.creaseTightness ?? 0.85) * 100)}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(v) => updateConfig({ thickLeather: { ...bookConfig.thickLeather!, creaseTightness: v / 100 } })}
                    />
                    <RangeRow
                      label="أقصى زاوية فتح"
                      value={bookConfig.thickLeather.maxOpenDeg ?? 117}
                      min={60}
                      max={170}
                      unit="°"
                      onChange={(v) => updateConfig({ thickLeather: { ...bookConfig.thickLeather!, maxOpenDeg: v } })}
                    />
                    <RangeRow
                      label="مقاومة الفتح (ثقل الجلد)"
                      value={Math.round((bookConfig.thickLeather.resistance ?? 1) * 100)}
                      min={0}
                      max={200}
                      unit="%"
                      onChange={(v) => updateConfig({ thickLeather: { ...bookConfig.thickLeather!, resistance: v / 100 } })}
                    />
                  </>
                )}
                <ToggleRow
                  label="ليونة القماش الثقيل (ينسدل بطيّات ناعمة)"
                  checked={bookConfig.coverDrape === 'heavy-fabric'}
                  onChange={(v) =>
                    updateConfig({
                      coverDrape: v ? 'heavy-fabric' : 'leather',
                      ...(v && (bookConfig.coverFlexibility ?? 35) < 70 ? { coverFlexibility: 80 } : {}),
                    })
                  }
                />
                <RangeRow
                  label="مرونة وليونة الجلد"
                  value={bookConfig.coverFlexibility ?? 35}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v) => updateConfig({ coverFlexibility: v })}
                />
                <RangeRow
                  label="قوة شد الخيط على الجلد"
                  value={bookConfig.cordTension ?? 45}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v) => updateConfig({ cordTension: v })}
                />
                <p className="text-[10px] leading-snug text-[#78716C]">
                  {bookConfig.cordEnabled
                    ? 'يُحدث شد الخيط تجويفاً وانبعاجاً واقعياً في الجلد وحواف الكعب بحسب سماكة ومرونة الغلاف.'
                    : 'فعّل خيط الإغلاق أعلاه لإظهار أثر الشد والانبعاج على الجلد.'}
                </p>
              </CollapsibleCard>

              {/* Hardware Toggles */}
              <CollapsibleCard title="الحلقات والإكسسوارات">

                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[#57534E]">حلقات الكعب المعدنية</span>
                  <div className="flex gap-1">
                    {([0, 2, 4, 6] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => updateConfig({ spineEyeletPairs: cnt })}
                        className={`h-7 w-7 rounded-md border text-[11px] font-semibold cursor-pointer ${
                          bookConfig.spineEyeletPairs === cnt
                            ? 'border-[#1C1917] bg-[#1C1917] text-white'
                            : 'border-[#1C1917]/15 text-[#57534E]'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>

                <ToggleRow
                  label="أربطة السستة الداخلية (3) مع الخروم"
                  checked={bookConfig.spineElasticBandsEnabled !== false}
                  onChange={(v) => updateConfig({ spineElasticBandsEnabled: v })}
                />
                <ToggleRow
                  label="مسامير تزيينية على الغلاف"
                  checked={bookConfig.rivetsEnabled}
                  onChange={(v) => updateConfig({ rivetsEnabled: v })}
                />
                <ToggleRow
                  label="لوحة معدنية محفورة (with love)"
                  checked={bookConfig.brassPlateEnabled}
                  onChange={(v) => updateConfig({ brassPlateEnabled: v })}
                />
                <ToggleRow
                  label="خياطة محيطية بارزة"
                  checked={bookConfig.stitchEnabled}
                  onChange={(v) => updateConfig({ stitchEnabled: v })}
                />
                <div className="flex items-center justify-between text-[11px] text-[#44403C]">
                  <span>سستة حلق دائرية حديد</span>
                  <span className="flex items-center gap-1">
                    {[0, 2, 3, 4].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => updateConfig({ ringBinderCount: n })}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                          (bookConfig.ringBinderCount ?? 0) === n ? 'bg-[#7D3F4B] text-white' : 'bg-[#F3EFE9] text-[#57534E]'
                        }`}
                      >
                        {n === 0 ? 'بدون' : n}
                      </button>
                    ))}
                  </span>
                </div>
                <ToggleRow
                  label="حواف أوراق ممزقة (أثرية)"
                  checked={bookConfig.deckleEdges}
                  onChange={(v) => updateConfig({ deckleEdges: v })}
                />
                <ToggleRow
                  label="شريط فاصل حريري"
                  checked={bookConfig.ribbonEnabled}
                  onChange={(v) => updateConfig({ ribbonEnabled: v })}
                />
              </CollapsibleCard>
            </div>
          )}

          {/* ── TAB 5: STAGE 2 — MOUNTING MEDALLIONS & CHARMS ONTO BOOK ── */}
          {activeTab === 'charms' && (
            <div className="space-y-4">
              {/* Primary CTA to full custom medallion designer */}
              <div className="rounded-xl border border-[#7D3F4B]/25 bg-[#7D3F4B]/5 p-3 space-y-2">
                <p className="text-xs font-bold text-[#7D3F4B]">المرحلة الثانية · تصميم ميدالية مخصصة</p>
                <p className="text-[11px] leading-relaxed text-[#57534E]">
                  صمّم ميداليتك (جلد محبّب، معدن ذهب/فضة، أو نحت من صورة) ثم اضغط «تركيب على الكتاب» لتظهر مباشرة على هذا الدفتر.
                </p>
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenMedallionDesigner('procedural')}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-[#7D3F4B] px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-[#66313C] cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>مصمم الميداليات</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenMedallionDesigner('sculpted')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#7D3F4B]/40 bg-white px-2.5 py-2 text-[11px] font-semibold text-[#7D3F4B] hover:bg-[#7D3F4B]/5 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>من صورة جديدة</span>
                  </button>
                </div>
              </div>

              {/* Quick Built-in PDF-Inspired Charms */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#1C1917]">إضافة ميدالية جاهزة سريعة</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {STARTER_CHARMS.map((sc) => (
                    <button
                      key={sc.kind}
                      type="button"
                      onClick={() => addStarterCharm(sc.kind)}
                      className="flex items-center justify-between gap-1 rounded-lg border border-[#1C1917]/12 bg-white px-2.5 py-2 text-[11px] font-medium text-[#292524] hover:border-[#7D3F4B] cursor-pointer"
                    >
                      <span className="truncate">{sc.nameAr}</span>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-[#7D3F4B]" />
                    </button>
                  ))}
                </div>
              </div>

              {/* «مكتبة الميداليات»: medals saved from the medal designer */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#1C1917]">مكتبة الميداليات ({medalLib.length})</span>
                {medalLib.length === 0 ? (
                  <p className="text-[10px] text-[#78716C]">احفظ ميدالية من «تصميم الميدالية › حفظ إلى مكتبة الميداليات» وتظهر هنا.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {medalLib.map((m) => (
                      <div key={m.id} className="group relative">
                        <button
                          type="button"
                          onClick={() => addFromMedalLibrary(m)}
                          title={`إضافة «${m.nameAr}» للكتاب`}
                          className="block w-full overflow-hidden rounded-lg bg-white cursor-pointer hover:ring-2 hover:ring-[#7D3F4B]/40"
                        >
                          {m.thumb ? (
                            <img src={m.thumb} alt={m.nameAr} className="aspect-square w-full object-cover" />
                          ) : (
                            <div className="flex aspect-square items-center justify-center text-[#7D3F4B]"><Gem className="h-5 w-5" /></div>
                          )}
                          <span className="block truncate px-1 py-0.5 text-[9px] text-[#44403C]">{m.nameAr}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMedal(m.id)}
                          title="حذف من المكتبة"
                          className="absolute left-1 top-1 rounded bg-black/60 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Mounted Charms List with full transform controls */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1C1917]">
                    الميداليات المركّبة ({mountedCharms.length})
                  </span>
                  {mountedCharms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        mountedCharms.forEach((c) => delete customCharmGroupsRef.current[c.id]);
                        onChangeMountedCharms([]);
                      }}
                      className="text-[10px] text-[#B91C1C] hover:underline cursor-pointer"
                    >
                      إزالة الكل
                    </button>
                  )}
                </div>

                {mountedCharms.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#1C1917]/20 bg-white/60 p-4 text-center text-[11px] text-[#78716C]">
                    لا توجد ميداليات مركّبة حالياً. أضف ميدالية جاهزة أو صمّم ميدالية خاصة بك وركّبها هنا.
                  </div>
                ) : (
                  mountedCharms.map((item) => (
                    <div
                      key={item.id}
                      className="space-y-2.5 rounded-xl border border-[#1C1917]/12 bg-white p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {item.previewDataUrl ? (
                            <img
                              src={item.previewDataUrl}
                              alt={item.nameAr}
                              className="h-8 w-8 rounded-md border border-[#1C1917]/10 object-cover shrink-0"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#F2EDE4] text-[#7D3F4B]">
                              <Gem className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-bold text-[#1C1917]">
                              {item.nameAr}
                            </p>
                            <p className="text-[10px] text-[#78716C]">
                              {item.source === 'custom' ? 'ميدالية مصممة 3D' : 'ميدالية جاهزة'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const next = punchFor === item.id ? null : item.id;
                              punchForRef.current = next;
                              setPunchFor(next);
                              if (next) notify('خرّامة: اضغط على الغلاف حيث تريد الكبسة');
                            }}
                            title="خرّامة: اثقب كبسة في الغلاف واكبس الميدالية عليها"
                            className={`rounded px-1 py-0.5 text-[10px] font-bold cursor-pointer ${
                              punchFor === item.id ? 'bg-[#7D3F4B] text-white' : 'text-[#57534E] hover:bg-[#1C1917]/5'
                            }`}
                          >
                            خرّامة
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateCharm(item)}
                            title="نسخ"
                            className="rounded p-1 text-[#57534E] hover:bg-[#1C1917]/5 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCharm(item.id)}
                            title="حذف"
                            className="rounded p-1 text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Attachment Mode */}
                      <div className="grid grid-cols-2 gap-1">
                        {(
                          [
                            { id: 'cord-dual', label: 'خرمتين على الخيط' },
                            { id: 'cord-top', label: 'معلّق من الخيط' },
                            { id: 'cover-pin', label: 'دبوس على الغلاف' },
                            { id: 'spine-eyelet', label: 'حلقة الكعب' },
                          ] as Array<{ id: BookCharmAttachMode; label: string }>
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => updateCharm(item.id, { attachMode: mode.id })}
                            className={`rounded-md border px-2 py-1 text-[10px] font-medium cursor-pointer ${
                              item.attachMode === mode.id
                                ? 'border-[#7D3F4B] bg-[#7D3F4B]/10 text-[#7D3F4B] font-bold'
                                : 'border-[#1C1917]/10 text-[#57534E]'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>

                      <RangeRow
                        label="الحجم النسبي"
                        value={item.scalePercent}
                        min={25}
                        max={200}
                        unit="%"
                        onChange={(v) => updateCharm(item.id, { scalePercent: v })}
                      />
                      <RangeRow
                        label="الموضع الأفقي (X)"
                        value={Math.round(item.offsetXRatio * 100)}
                        min={-42}
                        max={42}
                        unit="%"
                        onChange={(v) => updateCharm(item.id, { offsetXRatio: v / 100 })}
                      />
                      <RangeRow
                        label="الموضع الرأسي (Y)"
                        value={item.offsetYMm}
                        min={-60}
                        max={60}
                        unit="مم"
                        onChange={(v) => updateCharm(item.id, { offsetYMm: v })}
                      />
                      <RangeRow
                        label="البعد عن السطح (Z)"
                        value={item.offsetZMm}
                        min={-4}
                        max={16}
                        step={0.5}
                        unit="مم"
                        onChange={(v) => updateCharm(item.id, { offsetZMm: v })}
                      />
                      <RangeRow
                        label="الدوران"
                        value={item.rotationDeg}
                        min={-180}
                        max={180}
                        unit="°"
                        onChange={(v) => updateCharm(item.id, { rotationDeg: v })}
                      />

                      {item.attachMode === 'spine-eyelet' && bookConfig.spineEyeletPairs > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-[#57534E]">رقم حلقة الكعب</span>
                          <div className="flex gap-1">
                            {Array.from({ length: bookConfig.spineEyeletPairs }).map((_, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => updateCharm(item.id, { spineEyeletIndex: idx })}
                                className={`h-6 w-6 rounded border text-[10px] font-semibold cursor-pointer ${
                                  item.spineEyeletIndex % bookConfig.spineEyeletPairs === idx
                                    ? 'border-[#7D3F4B] bg-[#7D3F4B] text-white'
                                    : 'border-[#1C1917]/15 text-[#57534E]'
                                }`}
                              >
                                {idx + 1}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="border-t border-[#1C1917]/10 bg-[#F7F4EF] px-4 py-3 space-y-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleExportPNG}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#1C1917]/15 bg-white px-3 py-2 text-[11px] font-semibold text-[#1C1917] hover:bg-[#EFECE6] cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>حفظ PNG</span>
            </button>
            <button
              type="button"
              onClick={handleExportGLB}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#332E2B] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>تصدير GLB</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Unobstructed 3D Viewport */}
      <div
        className={`relative flex-1 h-full overflow-hidden ${
          brushSettings.mode !== 'orbit' ? 'cursor-none touch-none' : ''
        }`}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
        onPointerLeave={() => {
          isPaintingRef.current = false;
          setBrushCursor(null);
        }}
      >
        <div ref={containerRef} className="h-full w-full" />

        {/* Live Brush Cursor Ring Overlay (no backdrop-blur over WebGL) */}
        {brushSettings.mode !== 'orbit' && brushCursor?.visible && (
          <div
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
            style={{
              left: brushCursor.x,
              top: brushCursor.y,
              width: `${Math.max(20, brushSettings.sizePercent * 2.4)}px`,
              height: `${Math.max(20, brushSettings.sizePercent * 2.4)}px`,
              borderColor: brushSettings.mode === 'paint' ? '#16A34A' : '#D97706',
              borderStyle: brushSettings.softnessPercent > 50 ? 'dashed' : 'solid',
              backgroundColor:
                brushSettings.mode === 'paint'
                  ? `rgba(22, 163, 74, ${0.06 + (brushSettings.opacityPercent / 100) * 0.16})`
                  : `rgba(217, 119, 6, ${0.06 + (brushSettings.opacityPercent / 100) * 0.16})`,
            }}
          />
        )}

        {/* Reopen panel button when collapsed */}
        {!panelOpen && (
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="absolute right-4 top-4 z-10 flex items-center gap-1.5 rounded-lg border border-[#1C1917]/15 bg-[#F7F4EF] px-3 py-2 text-xs font-semibold text-[#1C1917] shadow-sm hover:bg-white cursor-pointer"
          >
            <PanelLeftClose className="h-4 w-4" />
            <span>خيارات الكتاب</span>
          </button>
        )}

        {/* Top-left subtle quick info & open/close + Alpha & Brush toggles */}
        <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2 max-w-[calc(100%-2rem)]">
          {brushSettings.mode !== 'orbit' && (
            <button
              type="button"
              onClick={() => setBrushSettings((prev) => ({ ...prev, mode: 'orbit' }))}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold shadow-xs cursor-pointer ${
                brushSettings.mode === 'paint'
                  ? 'border-[#166534] bg-[#166534] text-white'
                  : 'border-[#B45309] bg-[#B45309] text-white'
              }`}
            >
              {brushSettings.mode === 'paint' ? (
                <Brush className="h-3.5 w-3.5" />
              ) : (
                <Eraser className="h-3.5 w-3.5" />
              )}
              <span>
                {brushSettings.mode === 'paint' ? 'فرشة التفعيل (إيقاف)' : 'فرشة المسح (إيقاف)'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const nextOn = bookConfig.alphaEnabled === false;
              updateConfig({ alphaEnabled: nextOn });
              setLeftPanelOpen(true);
              setLeftTab('color');
              notify(nextOn ? 'تم تفعيل الألفا والبروز' : 'تم إيقاف الألفا مؤقتاً');
            }}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold shadow-xs transition-colors cursor-pointer ${
              bookConfig.alphaEnabled !== false
                ? 'border-[#7D3F4B] bg-[#7D3F4B] text-white'
                : 'border-[#1C1917]/15 bg-[#F7F4EF] text-[#1C1917] hover:bg-white'
            }`}
          >
            <span>{bookConfig.alphaEnabled !== false ? 'Alpha: مفعّل' : 'Alpha: متوقف'}</span>
          </button>

          {!leftPanelOpen && (
            <button
              type="button"
              onClick={() => {
                setLeftPanelOpen(true);
                refreshInspection();
              }}
              className="flex items-center gap-1.5 rounded-lg border border-[#184F3F]/30 bg-[#F7F4EF] px-3 py-1.5 text-[11px] font-semibold text-[#184F3F] shadow-xs transition-colors hover:bg-white cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>الخامات والتلوين</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              updateConfig({ openAmount: bookConfig.openAmount < 0.5 ? 0.92 : 0 })
            }
            className="flex items-center gap-1.5 rounded-lg border border-[#1C1917]/15 bg-[#F7F4EF] px-3 py-1.5 text-[11px] font-semibold text-[#1C1917] shadow-xs hover:bg-white cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#7D3F4B]" />
            <span>{bookConfig.openAmount < 0.5 ? 'فتح الغلاف' : 'إغلاق الغلاف'}</span>
          </button>

          <button
            type="button"
            onClick={() => applyCameraPreset('hero')}
            title="إعادة ضبط الكاميرا"
            className="flex items-center justify-center rounded-lg border border-[#1C1917]/15 bg-[#F7F4EF] p-1.5 text-[#1C1917] shadow-xs hover:bg-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Bottom centered camera presets bar (solid opaque bg — zero backdrop-blur over WebGL!) */}
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-[#1C1917]/12 bg-[#F7F4EF] p-1 shadow-sm">
          {CAMERA_VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => applyCameraPreset(v.id)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                cameraPreset === v.id
                  ? 'bg-[#1C1917] text-white'
                  : 'text-[#57534E] hover:bg-[#1C1917]/5 hover:text-[#1C1917]'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        {/* Lazy OBJ loading banner */}
        {modelLoading && (
          <div className="absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-[#1C1917]/15 bg-[#F7F4EF] px-4 py-2 text-xs font-semibold text-[#1C1917] shadow-md">
            جاري تحميل نموذج الدفتر...
          </div>
        )}

        {/* Toast confirmation */}
        {exportNotice && (
          <div className="absolute bottom-16 left-1/2 z-20 -translate-x-1/2 rounded-lg bg-[#1C1917] px-4 py-2 text-xs font-medium text-[#F5F3EF] shadow-md">
            {exportNotice}
          </div>
        )}
      </div>

      {/* Dedicated Left Sidebar (Materials & Coloring — visual LEFT in RTL) */}
      <aside
        className={`relative z-20 flex h-full shrink-0 flex-col border-r border-[#1C1917]/10 bg-[#F7F4EF] transition-all duration-300 ${
          leftPanelOpen ? 'w-[300px] lg:w-[324px] xl:w-[356px]' : 'w-0 overflow-hidden border-r-0'
        }`}
      >
        <div className="border-b border-[#1C1917]/10 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold text-[#184F3F]">أدوات السطح واللون</p>
              <h2 className="font-display text-base font-bold text-[#1C1917]">الخامات والتلوين</h2>
            </div>
            <button
              type="button"
              onClick={() => setLeftPanelOpen(false)}
              title="إخفاء شريط الخامات والتلوين"
              className="rounded-md p-1.5 text-[#57534E] hover:bg-[#1C1917]/5 hover:text-[#1C1917] cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          {/* 2 Dedicated Tabs: Coloring & Materials */}
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-[#EAE4DA] p-1 text-[11px] font-medium">
            {(
              [
                { id: 'color', label: 'التلوين', icon: Palette },
                { id: 'inspector', label: 'الخامات', icon: Layers },
                { id: 'light', label: 'الإضاءة', icon: Sun },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = leftTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setLeftTab(tab.id);
                    if (tab.id === 'inspector') refreshInspection();
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FFFFFF] text-[#1C1917] shadow-xs font-semibold'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body for Coloring & Materials */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* ── TAB 3: RECOLOR & RESTRUCTURED 3-CARD LAYER STACK ── */}
          <input
            ref={matReplaceInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleMatReplaceFile(f);
              e.target.value = '';
            }}
          />
          {leftTab === 'light' && (
            <LightResponsePanel
              value={bookConfig.lightResponse}
              onChange={(lightResponse) => updateConfig({ lightResponse })}
              channels={bookConfig.lightChannels}
              onChannels={(lightChannels) => updateConfig({ lightChannels })}
              channelsPreview={channelsPreview}
            />
          )}
          {leftTab === 'color' && (
            <div className="space-y-3">
              {/* Hidden inputs for quick card thumbnail uploads */}
              <input
                ref={bumpTexInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setPrecisionReliefActive(false);
                  precisionReliefActiveRef.current = false;
                  updateConfig({
                    alphaEnabled: true,
                    bumpId: `custom-bump-${Date.now()}`,
                    bumpUrl: URL.createObjectURL(file),
                    bumpScale: bookConfig.bumpScale > 0.004 ? bookConfig.bumpScale : 0.025,
                  });
                  notify('تم تحديث صورة طبقة التضاريس');
                  e.target.value = '';
                }}
              />
              <input
                ref={colorTexInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = URL.createObjectURL(file);
                  updateConfig({
                    textureUrl: url,
                    textureId: `custom-color-${Date.now()}`,
                    textureEnabled: true,
                    coverColorHex: '#FFFFFF',
                  });
                  // an image with the unfolded cover's proportions (back + spine + front [+ flap]) is spread over the whole body
                  const probe = new Image();
                  probe.onload = () => {
                    const W = bookConfig.widthMm || 148, H = bookConfig.heightMm || 210, T = bookConfig.thicknessMm || 28;
                    const flap = bookConfig.extraFlapEnabled && bookConfig.extraFlapMode !== 'top'
                      ? W * ((bookConfig.extraFlapWidthPct ?? 68) / 100) : 0;
                    const want = (2 * W + T + flap) / H;
                    const got = probe.naturalWidth / Math.max(1, probe.naturalHeight);
                    const whole = Math.abs(got / want - 1) < 0.15;
                    updateConfig({ colorWrapWhole: whole });
                    if (whole) notify('الصورة بمقاس الغلاف مفرود — انلفّت على كامل الهيكل');
                  };
                  probe.src = url;
                  notify('تم تحديث صورة الطبقة اللونية');
                  e.target.value = '';
                }}
              />
              <input
                ref={suedeTexInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = URL.createObjectURL(file);
                  updateConfig({
                    suedeTextureUrl: url,
                    suedeTextureEnabled: true,
                    suedeColorHex: '#FFFFFF',
                  });
                  notify('تمت إضافة صورة البطانة');
                  e.target.value = '';
                }}
              />
              <input
                ref={extraReliefInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = URL.createObjectURL(file);
                  const nextLayer: ExtraReliefLayer = {
                    id: `relief-layer-${Date.now()}`,
                    nameAr: `تضاريس ${(bookConfig.extraReliefLayers?.length ?? 0) + 2}`,
                    url,
                    enabled: true,
                    upper: 0.7,
                    lower: -0.5,
                    opacity: 0.75,
                    transform: { ...DEFAULT_LAYER_TRANSFORM },
                  };
                  updateConfig({
                    extraReliefLayers: [...(bookConfig.extraReliefLayers ?? []), nextLayer],
                  });
                  notify('تمت إضافة طبقة تضاريس جديدة');
                  e.target.value = '';
                }}
              />

              {/* ── CARD 1: الطبقة اللونية (الأساس + الملمس + أقصى ارتفاع/انخفاض) ── */}
              <CollapsibleCard
                title="الطبقة اللونية"
                headerActions={
                  <>
                    <input
                      type="color"
                      value={bookConfig.coverColorHex}
                      onChange={(e) => updateConfig({ coverColorHex: e.target.value })}
                      title="لون الأساس"
                      className="h-5 w-8 cursor-pointer rounded border border-[#1C1917]/20"
                    />
                    <button
                      type="button"
                      onClick={() => colorTexInputRef.current?.click()}
                      className="rounded border border-[#1C1917]/15 bg-[#F7F4EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1C1917] hover:bg-[#EAE4DA] cursor-pointer"
                    >
                      صورة
                    </button>
                    {bookConfig.textureEnabled !== false && bookConfig.textureUrl && (
                      <button
                        type="button"
                        title="إزالة الصورة والاكتفاء باللون"
                        onClick={() => {
                          updateConfig({
                            textureEnabled: false,
                            coverColorHex:
                              (bookConfig.coverColorHex || '#FFFFFF').toUpperCase() === '#FFFFFF' ? '#6B2D29' : bookConfig.coverColorHex,
                          });
                          notify('أُزيلت الصورة — اللون وحده');
                        }}
                        className="rounded bg-[#F7F4EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#991B1B] hover:bg-red-50 cursor-pointer"
                      >
                        بدون صورة
                      </button>
                    )}
                  </>
                }
              >

                <LayerTransformPanel
                  previewUrl={bookConfig.textureEnabled !== false ? bookConfig.textureUrl : null}
                  fallbackColor={bookConfig.coverColorHex}
                  value={bookConfig.colorLayerTransform}
                  onChange={(next) => updateConfig({ colorLayerTransform: next })}
                  onPreviewClick={() => colorTexInputRef.current?.click()}
                  previewTitle="اضغط لاختيار صورة الطبقة اللونية"
                />
                <ToggleRow
                  label="التفاف الخامة على كامل الهيكل (صورة الغلاف مفرود)"
                  checked={Boolean(bookConfig.colorWrapWhole)}
                  onChange={(v) => updateConfig({ colorWrapWhole: v })}
                />

                <div className="grid grid-cols-2 gap-2">
                  <RangeRow
                    label="أقصى ارتفاع"
                    value={bookConfig.colorLayerMaxHeight ?? 1.0}
                    min={0}
                    max={2}
                    step={0.05}
                    unit="×"
                    onChange={(v) => updateConfig({ colorLayerMaxHeight: v, reliefUpper: v })}
                  />
                  <RangeRow
                    label="أقصى انخفاض"
                    value={bookConfig.colorLayerMinHeight ?? -0.5}
                    min={-2}
                    max={0}
                    step={0.05}
                    unit="×"
                    onChange={(v) => updateConfig({ colorLayerMinHeight: v, reliefLower: v })}
                  />
                </div>
              </CollapsibleCard>

              {/* Hidden file input for custom overlay shading/light image */}
              <input
                ref={overlayTexInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = URL.createObjectURL(file);
                  updateConfig({
                    overlayLayerUrl: url,
                    overlayLayerEnabled: true,
                  });
                  notify('تم تحديث صورة طبقة التراكب');
                  e.target.value = '';
                }}
              />

              {/* ── CARD 1B: طبقة التراكب (عميق / ضوئي) + فرد الكتاب ── */}
              <CollapsibleCard
                title="طبقة التراكب · تظليل / إضاءة"
                headerActions={
                  <label className="flex items-center gap-1 text-[10px] font-medium text-[#57534E] cursor-pointer">
                    <span>تفعيل</span>
                    <input
                      type="checkbox"
                      checked={Boolean(bookConfig.overlayLayerEnabled)}
                      onChange={(e) => updateConfig({ overlayLayerEnabled: e.target.checked })}
                      className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                    />
                  </label>
                }
              >

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => overlayTexInputRef.current?.click()}
                    title="اضغط لرفع صورة طبقة تراكب"
                    className="h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-[#1C1917]/15 bg-[#EFECE6] cursor-pointer"
                  >
                    <img
                      src={bookConfig.overlayLayerUrl ?? DEFAULT_OVERLAY_LAYER_URL}
                      alt="طبقة التراكب"
                      className="h-full w-full object-cover"
                    />
                  </button>
                  <div className="flex flex-1 flex-col gap-1.5">
                    <div className="flex items-center rounded-lg border border-[#1C1917]/15 bg-[#F7F4EF] p-0.5">
                      {(['deep', 'light'] as const).map((mode) => {
                        const active = (bookConfig.overlayBlendMode ?? 'deep') === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() =>
                              updateConfig({
                                overlayBlendMode: mode,
                                overlayLayerEnabled: true,
                              })
                            }
                            className={`flex-1 rounded py-1 text-[10px] font-bold transition cursor-pointer ${
                              active
                                ? 'bg-[#7D3F4B] text-white'
                                : 'text-[#57534E] hover:text-[#1C1917]'
                            }`}
                          >
                            {mode === 'deep' ? 'عميق' : 'ضوئي'}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => overlayTexInputRef.current?.click()}
                      className="rounded border border-[#1C1917]/15 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#1C1917] hover:bg-[#F3EFE9] cursor-pointer"
                    >
                      تغيير الصورة
                    </button>
                  </div>
                </div>

                <RangeRow
                  label="قوة التراكب"
                  value={bookConfig.overlayLayerOpacity ?? 65}
                  min={0}
                  max={100}
                  step={1}
                  unit="%"
                  onChange={(v) =>
                    updateConfig({
                      overlayLayerOpacity: v,
                      overlayLayerEnabled: true,
                    })
                  }
                />

                <button
                  type="button"
                  onClick={() => setUnfoldedEditorOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-3 py-2 text-[11px] font-bold text-white transition hover:bg-[#322D2A] cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  فرد الكتاب · إدارة أجزاء الخامة
                </button>
              </CollapsibleCard>

              {/* ── CARD 2: الخامة (طبقات التضاريس + النعومة + اللمعة + الضوء + العتمة) ── */}
              <CollapsibleCard
                title="الخامة · التضاريس"
                tone="accent"
                headerActions={
                  <label className="flex items-center gap-1 text-[10px] font-medium text-[#57534E] cursor-pointer">
                    <span>تفعيل</span>
                    <input
                      type="checkbox"
                      checked={bookConfig.alphaEnabled !== false}
                      onChange={(e) => updateConfig({ alphaEnabled: e.target.checked })}
                      className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                    />
                  </label>
                }
              >

                <LayerTransformPanel
                  previewUrl={bookConfig.bumpUrl}
                  fallbackColor="#6B6560"
                  value={{
                    ...(bookConfig.reliefLayerTransform ?? DEFAULT_LAYER_TRANSFORM),
                    scalePct:
                      bookConfig.reliefLayerTransform?.scalePct ??
                      Math.round(100 / Math.max(0.25, bookConfig.bumpRepeat ?? 1)),
                  }}
                  onChange={(next) =>
                    updateConfig({
                      reliefLayerTransform: next,
                      bumpRepeat: Number((100 / Math.max(20, next.scalePct)).toFixed(2)),
                    })
                  }
                  onPreviewClick={() => bumpTexInputRef.current?.click()}
                  previewTitle="اضغط لرفع صورة طبقة التضاريس الأولى"
                />

                <div className="space-y-1.5">
                  <RangeRow
                    label="أقصى ارتفاع"
                    value={bookConfig.reliefUpper ?? 1.0}
                    min={0}
                    max={2.0}
                    step={0.05}
                    unit="×"
                    onChange={(v) => updateConfig({ reliefUpper: v })}
                  />
                  <RangeRow
                    label="أقصى انخفاض"
                    value={bookConfig.reliefLower ?? -1.0}
                    min={-2.0}
                    max={0}
                    step={0.05}
                    unit="×"
                    onChange={(v) => updateConfig({ reliefLower: v })}
                  />
                  <RangeRow
                    label="نعومة الحواف"
                    value={Math.round((bookConfig.reliefEdgeFlexibility ?? 0.35) * 100)}
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => updateConfig({ reliefEdgeFlexibility: v / 100 })}
                  />
                  <RangeRow
                    label="شدة اللمعة"
                    value={bookConfig.reliefGlossIntensityPct ?? 55}
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => updateConfig({ reliefGlossIntensityPct: v })}
                  />
                  <RangeRow
                    label="شدة الضوء"
                    value={bookConfig.reliefRimLightPct ?? 60}
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => updateConfig({ reliefRimLightPct: v })}
                  />
                  <RangeRow
                    label="شدة العتمة"
                    value={Math.round((bookConfig.transitionShadowStrength ?? 0.65) * 100)}
                    min={0}
                    max={150}
                    step={5}
                    unit="%"
                    onChange={(v) => updateConfig({ transitionShadowStrength: v / 100 })}
                  />
                </div>

                {/* Extra Stacked Relief Layers */}
                {(bookConfig.extraReliefLayers ?? []).length > 0 && (
                  <div className="space-y-2 border-t border-[#1C1917]/10 pt-2">
                    {(bookConfig.extraReliefLayers ?? []).map((layer, idx) => (
                      <div
                        key={layer.id}
                        className="space-y-1.5 rounded-lg border border-[#1C1917]/12 bg-[#FAF8F5] p-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={layer.enabled}
                            onChange={(e) => {
                              const list = [...(bookConfig.extraReliefLayers ?? [])];
                              list[idx] = { ...layer, enabled: e.target.checked };
                              updateConfig({ extraReliefLayers: list });
                            }}
                            className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                          />
                          <img
                            src={layer.url}
                            alt={layer.nameAr}
                            className="h-6 w-6 rounded border border-black/15 object-cover"
                          />
                          <span className="flex-1 truncate text-[10.5px] font-bold text-[#1C1917]">
                            {layer.nameAr}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const list = (bookConfig.extraReliefLayers ?? []).filter(
                                (item) => item.id !== layer.id
                              );
                              updateConfig({ extraReliefLayers: list });
                            }}
                            className="rounded p-1 text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                            title="حذف الطبقة"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <RangeRow
                            label="ارتفاع"
                            value={layer.upper}
                            min={0}
                            max={2}
                            step={0.05}
                            unit="×"
                            onChange={(v) => {
                              const list = [...(bookConfig.extraReliefLayers ?? [])];
                              list[idx] = { ...layer, upper: v };
                              updateConfig({ extraReliefLayers: list });
                            }}
                          />
                          <RangeRow
                            label="شفافية"
                            value={Math.round(layer.opacity * 100)}
                            min={0}
                            max={100}
                            step={5}
                            unit="%"
                            onChange={(v) => {
                              const list = [...(bookConfig.extraReliefLayers ?? [])];
                              list[idx] = { ...layer, opacity: v / 100 };
                              updateConfig({ extraReliefLayers: list });
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => extraReliefInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#EAB308]/50 bg-[#FEF08A]/70 px-2.5 py-1.5 text-[11px] font-bold text-[#422006] transition-colors hover:bg-[#FEF08A] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة طبقة أخرى</span>
                </button>
              </CollapsibleCard>

              {/* ── CARD 3: خامة البطانة (لون أو صورة + مع الملمس + عتمة + تباين) ── */}
              <CollapsibleCard
                title="خامة البطانة"
                headerActions={
                  <>
                    <input
                      type="color"
                      value={bookConfig.suedeColorHex || '#3E2726'}
                      onChange={(e) => updateConfig({ suedeColorHex: e.target.value })}
                      title="لون البطانة"
                      className="h-5 w-8 cursor-pointer rounded border border-[#1C1917]/20"
                    />
                    <button
                      type="button"
                      onClick={() => suedeTexInputRef.current?.click()}
                      className="rounded border border-[#1C1917]/15 bg-[#F7F4EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1C1917] hover:bg-[#EAE4DA] cursor-pointer"
                    >
                      صورة
                    </button>
                  </>
                }
              >

                <LayerTransformPanel
                  previewUrl={bookConfig.suedeTextureEnabled !== false ? bookConfig.suedeTextureUrl : null}
                  fallbackColor={bookConfig.suedeColorHex || '#3E2726'}
                  value={bookConfig.suedeLayerTransform}
                  onChange={(next) => updateConfig({ suedeLayerTransform: next })}
                  onPreviewClick={() => suedeTexInputRef.current?.click()}
                  previewTitle="اضغط لرفع صورة خامة البطانة"
                />

                <div className="space-y-1.5">
                  <ToggleRow
                    label="مع الملمس"
                    checked={bookConfig.suedeGrainEnabled !== false}
                    onChange={(v) => updateConfig({ suedeGrainEnabled: v })}
                  />
                  <RangeRow
                    label="شدة العتمة"
                    value={bookConfig.suedeDarknessPct ?? 15}
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => updateConfig({ suedeDarknessPct: v })}
                  />
                  <RangeRow
                    label="شدة التباين"
                    value={bookConfig.suedeContrastPct ?? 100}
                    min={25}
                    max={150}
                    step={5}
                    unit="%"
                    onChange={(v) => updateConfig({ suedeContrastPct: v })}
                  />
                </div>

                {bookConfig.suedeTextureUrl ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-[#7D3F4B]/20 bg-[#F9F6F1] px-2 py-1">
                    <label className="flex items-center gap-1.5 text-[10px] font-medium text-[#1C1917] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bookConfig.suedeTextureEnabled !== false}
                        onChange={(e) => {
                          const nextOn = e.target.checked;
                          updateConfig({
                            suedeTextureEnabled: nextOn,
                            suedeColorHex:
                              !nextOn && (bookConfig.suedeColorHex || '').toUpperCase() === '#FFFFFF'
                                ? '#6B4244'
                                : bookConfig.suedeColorHex,
                          });
                        }}
                        className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                      />
                      <span>إظهار الصورة</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({
                          suedeTextureUrl: null,
                          suedeTextureEnabled: false,
                          suedeColorHex:
                            (bookConfig.suedeColorHex || '').toUpperCase() === '#FFFFFF'
                              ? '#6B4244'
                              : bookConfig.suedeColorHex,
                        })
                      }
                      className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>إزالة</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5">
                    {LEATHER_TEXTURE_LIBRARY.filter((t) => t.category === 'suede')
                      .slice(0, 4)
                      .map((sw) => (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() =>
                            updateConfig({
                              suedeTextureUrl: sw.url,
                              suedeTextureEnabled: true,
                              suedeColorHex: '#FFFFFF',
                            })
                          }
                          className="overflow-hidden rounded border border-[#1C1917]/12 hover:border-[#7D3F4B] cursor-pointer"
                          title={sw.nameAr}
                        >
                          <img src={sw.url} alt={sw.nameAr} className="aspect-square w-full object-cover" loading="lazy" />
                        </button>
                      ))}
                  </div>
                )}
              </CollapsibleCard>

              {/* Hidden file inputs for Cord texture & cord relief/bump images */}
              <input
                ref={cordTexInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = URL.createObjectURL(file);
                  updateConfig({
                    cordTextureUrl: url,
                    cordTextureEnabled: true,
                    cordColorHex: '#FFFFFF',
                  });
                  notify('تم تحديث خامة الغالق');
                  e.target.value = '';
                }}
              />
              <input
                ref={cordBumpInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = URL.createObjectURL(file);
                  updateConfig({
                    cordBumpUrl: url,
                    cordBumpEnabled: true,
                  });
                  notify('تم تحديث خامة وتضاريس الغالق');
                  e.target.value = '';
                }}
              />

              {/* ── CARD 4: خامة الخيط وسمكه وارتفاعه وتضاريسه وقوة ربطه ── */}
              <CollapsibleCard
                title={bookConfig.cordStyle === 'wide-strap' ? 'خامة الغالق (حزام)' : 'خامة الغالق (خيط)'}
                tone="accent"
                headerActions={
                  <>
                    <input
                      type="color"
                      value={bookConfig.cordColorHex || '#3B181B'}
                      onChange={(e) => updateConfig({ cordColorHex: e.target.value })}
                      title="لون الخيط"
                      className="h-5 w-8 cursor-pointer rounded border border-[#1C1917]/20"
                    />
                    <button
                      type="button"
                      onClick={() => cordTexInputRef.current?.click()}
                      className="rounded border border-[#1C1917]/15 bg-[#F7F4EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1C1917] hover:bg-[#EAE4DA] cursor-pointer"
                    >
                      صورة
                    </button>
                    <input
                      type="checkbox"
                      checked={bookConfig.cordEnabled}
                      onChange={(e) => updateConfig({ cordEnabled: e.target.checked })}
                      title="تفعيل أو إخفاء الخيط"
                      className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                    />
                  </>
                }
              >
                <LayerTransformPanel
                  previewUrl={bookConfig.cordTextureEnabled !== false ? bookConfig.cordTextureUrl : null}
                  fallbackColor={bookConfig.cordColorHex || '#3B181B'}
                  value={bookConfig.cordLayerTransform}
                  onChange={(next) => updateConfig({ cordLayerTransform: next })}
                  onPreviewClick={() => cordTexInputRef.current?.click()}
                  previewTitle="اضغط لاختيار صورة خامة الغالق"
                />

                {bookConfig.cordTextureUrl && (
                  <div className="flex items-center justify-between rounded-md border border-[#7D3F4B]/20 bg-[#F9F6F1] px-2 py-1">
                    <label className="flex items-center gap-1.5 text-[10px] font-medium text-[#1C1917] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bookConfig.cordTextureEnabled !== false}
                        onChange={(e) => updateConfig({ cordTextureEnabled: e.target.checked })}
                        className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                      />
                      <span>إظهار صورة الخيط</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({
                          cordTextureUrl: null,
                          cordTextureEnabled: false,
                          cordColorHex:
                            (bookConfig.cordColorHex || '').toUpperCase() === '#FFFFFF'
                              ? '#3B181B'
                              : bookConfig.cordColorHex,
                        })
                      }
                      className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>إزالة</span>
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  {bookConfig.cordStyle === 'wide-strap' ? (
                    <>
                    <ToggleRow
                      label="الحزام بنفس جلد الغلاف (الخامة ونوع الجلد)"
                      checked={bookConfig.strapMatchCover !== false}
                      onChange={(v) => updateConfig({ strapMatchCover: v })}
                    />
                    <RangeRow
                      label="عرض الشريط"
                      value={bookConfig.strapWidthMm}
                      min={8}
                      max={28}
                      unit="مم"
                      onChange={(v) => updateConfig({ strapWidthMm: v })}
                    />
                    </>
                  ) : (
                    <RangeRow
                      label="سمك الخيط"
                      value={bookConfig.cordDiameterMm}
                      min={1.2}
                      max={8.0}
                      step={0.2}
                      unit="مم"
                      onChange={(v) => updateConfig({ cordDiameterMm: v })}
                    />
                  )}
                  <RangeRow
                    label="موضع الارتفاع"
                    value={Math.round(bookConfig.cordOffsetYRatio * 100)}
                    min={-40}
                    max={40}
                    unit="%"
                    onChange={(v) => updateConfig({ cordOffsetYRatio: v / 100 })}
                  />
                  <RangeRow
                    label="ارتفاع الخيط عن الجلد"
                    value={bookConfig.cordHeightOffsetMm ?? 0}
                    min={-1.5}
                    max={4.0}
                    step={0.1}
                    unit="مم"
                    onChange={(v) => updateConfig({ cordHeightOffsetMm: v })}
                  />
                  <RangeRow
                    label="مدى قوة ربطه على الجلد"
                    value={bookConfig.cordTension ?? 45}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) => updateConfig({ cordTension: v })}
                  />
                </div>

                {/* Cord Relief / Bump Layer */}
                <div className="space-y-2 border-t border-[#1C1917]/10 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#1C1917]">خامة وتضاريس الغالق</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => cordBumpInputRef.current?.click()}
                        className="rounded border border-[#1C1917]/15 bg-[#F7F4EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1C1917] hover:bg-[#EAE4DA] cursor-pointer"
                      >
                        صورة
                      </button>
                      <input
                        type="checkbox"
                        checked={bookConfig.cordBumpEnabled !== false}
                        onChange={(e) => updateConfig({ cordBumpEnabled: e.target.checked })}
                        title="تفعيل تضاريس الغالق"
                        className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                      />
                    </div>
                  </div>

                  <LayerTransformPanel
                    previewUrl={bookConfig.cordBumpEnabled !== false ? bookConfig.cordBumpUrl : null}
                    fallbackColor="#6B6560"
                    value={bookConfig.cordBumpTransform}
                    onChange={(next) => updateConfig({ cordBumpTransform: next })}
                    onPreviewClick={() => cordBumpInputRef.current?.click()}
                    previewTitle="اضغط لرفع صورة تضاريس الغالق"
                  />

                  <div className="space-y-1.5">
                    <ToggleRow
                      label="كرّر التضاريس بمقدار طول الخيط (بنسب الصورة)"
                      checked={Boolean(bookConfig.cordBumpRepeatByLength)}
                      onChange={(v) => updateConfig({ cordBumpRepeatByLength: v })}
                    />
                    <RangeRow
                      label="عمق تضاريس الغالق"
                      value={bookConfig.cordBumpScale ?? 0.7}
                      min={0}
                      max={2.5}
                      step={0.05}
                      unit="×"
                      onChange={(v) => updateConfig({ cordBumpScale: v })}
                    />
                    <ToggleRow
                      label="عكس بروز تضاريس الغالق"
                      checked={Boolean(bookConfig.cordBumpInvert)}
                      onChange={(v) => updateConfig({ cordBumpInvert: v })}
                    />
                  </div>
                </div>
              </CollapsibleCard>

              {/* 12-Swatch Collection Palette from PDF Page 1 */}
              <CollapsibleCard
                title="ألوان الكولكشن"
                defaultOpen={false}
                headerActions={
                  <button
                    type="button"
                    onClick={() => updateConfig({ coverColorHex: '#FFFFFF' })}
                    className="text-[10px] font-semibold text-[#7D3F4B] hover:underline cursor-pointer"
                  >
                    طبيعي
                  </button>
                }
              >
                <div className="grid grid-cols-6 gap-2">
                  {COLLECTION_PALETTE.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.nameAr}
                      onClick={() =>
                        updateConfig({
                          coverColorHex: sw.hex,
                          suedeColorHex: new THREE.Color(sw.hex).multiplyScalar(0.65).getStyle(),
                          edgeColorHex: new THREE.Color(sw.hex).multiplyScalar(0.45).getStyle(),
                        })
                      }
                      className={`h-8 w-full rounded-lg border transition-transform cursor-pointer ${
                        bookConfig.coverColorHex.toLowerCase() === sw.hex.toLowerCase()
                          ? 'scale-105 border-[#1C1917] ring-2 ring-[#7D3F4B]/30'
                          : 'border-black/10 hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-[#57534E]">درجة لون مخصصة للغلاف</span>
                  <input
                    type="color"
                    value={bookConfig.coverColorHex}
                    onChange={(e) => updateConfig({ coverColorHex: e.target.value })}
                    className="h-7 w-12 cursor-pointer rounded border border-[#1C1917]/20"
                  />
                </div>
              </CollapsibleCard>

              {/* Metal Hardware Finish */}
              <CollapsibleCard title="معدن الحلقات والمسامير" defaultOpen={false}>
                <div className="grid grid-cols-2 gap-1.5">
                  {HARDWARE_FINISH_PRESETS.map((hw) => (
                    <button
                      key={hw.id}
                      type="button"
                      onClick={() => updateConfig({ hardwareFinish: hw.id })}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-medium cursor-pointer ${
                        bookConfig.hardwareFinish === hw.id
                          ? 'border-[#1C1917] bg-[#F5F2EC] font-bold text-[#1C1917]'
                          : 'border-[#1C1917]/10 text-[#57534E]'
                      }`}
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: hw.swatchHex }}
                      />
                      <span>{hw.nameAr}</span>
                    </button>
                  ))}
                </div>
              </CollapsibleCard>

              {/* Leather Texture Photo Library — Toggleable & Removable Color Image Layer */}
              <CollapsibleCard
                title="مكتبة الجلود"
                badge={<span className="text-[10px] text-[#78716C]">{allLeatherTextures.length} خامة</span>}
                defaultOpen={false}
              >

                {/* Active Leather Image Layer Row: Checkbox (hide/show) + Remove button */}
                {bookConfig.textureUrl ? (
                  <div className="flex items-center gap-2 rounded-lg border border-[#7D3F4B]/25 bg-[#F9F6F1] p-2">
                    <input
                      type="checkbox"
                      checked={bookConfig.textureEnabled !== false}
                      onChange={(e) => {
                        const nextOn = e.target.checked;
                        updateConfig({
                          textureEnabled: nextOn,
                          coverColorHex:
                            !nextOn && bookConfig.coverColorHex.toUpperCase() === '#FFFFFF'
                              ? '#622B24'
                              : bookConfig.coverColorHex,
                        });
                        notify(nextOn ? 'تم إظهار صورة الجلد' : 'تم إخفاء صورة الجلد مؤقتاً');
                      }}
                      title="إظهار أو إخفاء صورة الجلد"
                      className="h-4 w-4 shrink-0 accent-[#7D3F4B] cursor-pointer"
                    />
                    <img
                      src={bookConfig.textureUrl}
                      alt="صورة الجلد الحالية"
                      className={`h-8 w-8 shrink-0 rounded border border-black/15 object-cover transition-opacity ${
                        bookConfig.textureEnabled === false ? 'opacity-35 grayscale' : 'opacity-100'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold text-[#1C1917]">
                        {allLeatherTextures.find((t) => t.id === bookConfig.textureId)?.nameAr || 'صورة جلد مخصصة'}
                      </p>
                      <p className="text-[9px] text-[#78716C]">
                        {bookConfig.textureEnabled === false ? 'مخفية (يُعرض اللون السادة)' : 'ظاهرة فوق لون الغلاف'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        updateConfig({
                          textureUrl: null,
                          textureId: 'solid',
                          textureEnabled: false,
                          coverColorHex:
                            bookConfig.coverColorHex.toUpperCase() === '#FFFFFF'
                              ? '#622B24'
                              : bookConfig.coverColorHex,
                        });
                        notify('تمت إزالة صورة الجلد');
                      }}
                      className="flex shrink-0 items-center gap-1 rounded-md border border-[#991B1B]/25 bg-white px-2 py-1 text-[10px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>إزالة</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-lg border border-dashed border-[#1C1917]/20 bg-[#FAF8F5] px-2.5 py-2 text-[10px] text-[#78716C]">
                    <span>لا توجد صورة جلد حالياً — يُعرض اللون السادة</span>
                    <span
                      className="h-4 w-4 rounded-full border border-black/15"
                      style={{ backgroundColor: bookConfig.coverColorHex }}
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'all', label: 'الكل' },
                      { id: 'croc', label: 'تمساح' },
                      { id: 'smooth', label: 'ناعم' },
                      { id: 'suede', label: 'شامواه' },
                      { id: 'snake', label: 'أفعى' },
                      { id: 'fur', label: 'فرو' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setTextureFilter(cat.id)}
                      className={`rounded-md px-2 py-1 text-[10px] font-medium cursor-pointer ${
                        textureFilter === cat.id
                          ? 'bg-[#1C1917] text-white'
                          : 'bg-[#F1ECE4] text-[#57534E]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-1.5 max-h-56 overflow-y-auto pt-1">
                  {filteredTextures.map((tex) => {
                    const selected = bookConfig.textureId === tex.id && Boolean(bookConfig.textureUrl);
                    return (
                      <button
                        key={tex.id}
                        type="button"
                        title={tex.nameAr}
                        onClick={() => {
                          const bump = allBumpMaps.find((b) => b.id === tex.defaultBumpId);
                          setPrecisionReliefActive(false);
                          updateConfig({
                            textureId: tex.id,
                            textureUrl: tex.url,
                            textureEnabled: true,
                            coverColorHex: tex.defaultTint,
                            roughness: tex.defaultRoughness,
                            clearcoat: tex.defaultClearcoat,
                            bumpId: bump?.id ?? bookConfig.bumpId,
                            bumpUrl: bump?.url ?? bookConfig.bumpUrl,
                            bumpScale: tex.defaultBumpScale,
                          });
                        }}
                        className={`relative overflow-hidden rounded-lg border text-center cursor-pointer ${
                          selected
                            ? 'border-[#7D3F4B] ring-2 ring-[#7D3F4B]/30'
                            : 'border-[#1C1917]/10 hover:border-[#1C1917]/30'
                        }`}
                      >
                        <div className="relative aspect-square w-full">
                          <img src={tex.url} alt={tex.nameAr} className="h-full w-full object-cover" loading="lazy" />
                          {selected && (
                            <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#7D3F4B] text-white shadow-sm ring-1 ring-white">
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span className="block truncate px-1 py-0.5 text-[8.5px] font-medium text-[#292524]">
                          {tex.nameAr}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </CollapsibleCard>

              {/* 1024px Precision Leather Relief Map Card (mirrored from Medallion Studio) */}
              <CollapsibleCard
                title="خريطة النورمال"
                defaultOpen={false}
                headerActions={
                  <>
                  <label className="flex items-center gap-1 text-[10px] font-medium text-[#57534E] cursor-pointer">
                    <span>تفعيل</span>
                    <input
                      type="checkbox"
                      checked={precisionReliefActive}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setPrecisionReliefActive(on);
                        precisionReliefActiveRef.current = on;
                        if (on) updateConfig({ alphaEnabled: true });
                        else rebuildBook();
                      }}
                      className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleResetPrecisionRelief}
                    className="rounded-md bg-[#ECE8E0] px-2 py-0.5 text-[10px] font-medium text-[#44403C] hover:bg-[#E2DDD3] cursor-pointer"
                  >
                    +0.20 / -0.10 مم
                  </button>
                  </>
                }
              >
                <input
                  ref={reliefFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadCustomReliefFile(e.target.files?.[0])}
                />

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
                    <button
                      type="button"
                      onClick={() => reliefFileInputRef.current?.click()}
                      className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        precisionReliefActive && reliefConfig.mode === 'custom'
                          ? 'bg-[#9E5A68] text-white'
                          : 'bg-[#ECE8E0] text-[#1C1917] hover:bg-[#DDD7CC]'
                      }`}
                    >
                      <ImagePlus className="h-3 w-3" />
                      <span>{customReliefName ? 'تغيير الخريطة' : 'رفع خريطة خاصة'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[10px] font-bold text-[#57534E]">
                    مكتبة خرائط الألفا الجاهزة ({allBumpMaps.filter((b) => b.mapType === 'bump').length})
                  </span>
                  <div className="grid grid-cols-4 gap-1 max-h-28 overflow-y-auto">
                    {allBumpMaps.filter((b) => b.mapType === 'bump').map((b) => {
                      const isSelected =
                        precisionReliefActive && reliefConfig.mode === 'custom' && customReliefName === b.nameAr;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          title={b.nameAr}
                          onClick={() => handleSelectPrecisionAlphaPreset(b.url, b.nameAr)}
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
                      min={-0.3}
                      max={1.0}
                      step={0.01}
                      value={reliefConfig.maxMm}
                      onChange={(e) => {
                        setPrecisionReliefActive(true);
                        precisionReliefActiveRef.current = true;
                        setReliefConfig((prev) => ({
                          ...prev,
                          maxMm: Math.max(prev.minMm + 0.01, Number(e.target.value)),
                        }));
                      }}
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
                      min={-1.0}
                      max={0.3}
                      step={0.01}
                      value={reliefConfig.minMm}
                      onChange={(e) => {
                        setPrecisionReliefActive(true);
                        precisionReliefActiveRef.current = true;
                        setReliefConfig((prev) => ({
                          ...prev,
                          minMm: Math.min(prev.maxMm - 0.01, Number(e.target.value)),
                        }));
                      }}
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
                      min={6}
                      max={45}
                      step={1}
                      value={reliefConfig.tileSizeMm}
                      onChange={(e) => {
                        setPrecisionReliefActive(true);
                        precisionReliefActiveRef.current = true;
                        setReliefConfig((prev) => ({ ...prev, tileSizeMm: Number(e.target.value) }));
                      }}
                      className="studio-slider flex-1"
                    />
                    <span dir="ltr" className="w-14 text-left text-[11px] font-semibold text-[#1C1917] tabular-nums">
                      {reliefConfig.tileSizeMm.toFixed(0)} mm
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="w-20 text-[11px] text-[#57534E] shrink-0">حدة النورمال</span>
                    <input
                      type="range"
                      min={0.4}
                      max={2.5}
                      step={0.05}
                      value={reliefConfig.strength}
                      onChange={(e) => {
                        setPrecisionReliefActive(true);
                        precisionReliefActiveRef.current = true;
                        setReliefConfig((prev) => ({ ...prev, strength: Number(e.target.value) }));
                      }}
                      className="studio-slider flex-1"
                    />
                    <span dir="ltr" className="w-14 text-left text-[11px] font-semibold text-[#1C1917] tabular-nums">
                      {reliefConfig.strength.toFixed(2)}×
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextVal = !applyPhysicalDisplacement;
                      setApplyPhysicalDisplacement(nextVal);
                      applyPhysicalDispRef.current = nextVal;
                      setPrecisionReliefActive(true);
                      precisionReliefActiveRef.current = true;
                    }}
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
                          'book-leather-heightmap-1024.png'
                        );
                        notify('تم تحميل خريطة التضاريس 1024px');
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
                          'book-leather-normalmap-1024.png'
                        );
                        notify('تم تحميل خريطة النورمال 1024px');
                      }
                    }}
                    className="flex items-center gap-1 rounded-lg bg-[#ECE8E0] px-2 py-1.5 text-[10px] font-medium text-[#1C1917] hover:bg-[#DDD7CC] cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>نورمال</span>
                  </button>
                </div>
              </CollapsibleCard>

              {/* Surface Alpha / Normal Relief Maps & Local Brush */}
              <CollapsibleCard
                title="مكتبة التضاريس والفرشاة"
                subtitle={`${allBumpMaps.length} خريطة طبيعية عالية الدقة`}
                defaultOpen={false}
                headerActions={
                  <input
                    type="checkbox"
                    checked={bookConfig.alphaEnabled !== false}
                    onChange={(e) => {
                      const nextOn = e.target.checked;
                      updateConfig({ alphaEnabled: nextOn });
                      notify(nextOn ? 'تم تفعيل الألفا والبروز' : 'تم إيقاف الألفا مؤقتاً');
                    }}
                    className="h-4 w-4 accent-[#7D3F4B] cursor-pointer"
                  />
                }
              >

                {bookConfig.alphaEnabled !== false && (
                  <>
                    <div className="grid grid-cols-3 gap-1.5 max-h-60 overflow-y-auto pt-0.5">
                      {allBumpMaps.map((b) => {
                        const active = bookConfig.bumpId === b.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setPrecisionReliefActive(false);
                              precisionReliefActiveRef.current = false;
                              updateConfig({
                                alphaEnabled: true,
                                bumpId: b.id,
                                bumpUrl: b.url,
                                bumpScale: bookConfig.bumpScale > 0.004 ? bookConfig.bumpScale : 0.025,
                              });
                            }}
                            className={`overflow-hidden rounded-lg border text-right transition-all cursor-pointer ${
                              active
                                ? 'border-[#7D3F4B] ring-2 ring-[#7D3F4B]/25'
                                : 'border-[#1C1917]/10 hover:border-[#1C1917]/30'
                            }`}
                          >
                            <div className="relative h-12 w-full bg-[#E6E0D7]">
                              <img
                                src={b.url}
                                alt={b.nameAr}
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                              <span
                                className={`absolute left-1 top-1 rounded px-1 py-0.5 text-[8px] font-bold text-white ${
                                  b.mapType === 'normal' ? 'bg-[#5B4BC4]' : 'bg-[#1C1917]/80'
                                }`}
                              >
                                {b.mapType === 'normal' ? 'Normal' : 'Alpha'}
                              </span>
                            </div>
                            <span className="block truncate px-1 py-1 text-[9px] font-medium text-[#292524]">
                              {b.nameAr}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <RangeRow
                      label="بروز التضاريس ثلاثي الأبعاد (حقيقي)"
                      value={bookConfig.reliefDepthMm ?? 0.5}
                      min={0}
                      max={1.5}
                      step={0.05}
                      unit="مم"
                      onChange={(v) => updateConfig({ reliefDepthMm: v })}
                    />

                    <RangeRow
                      label="قوة الألفا الكلية"
                      value={Math.round(bookConfig.bumpScale * 1000)}
                      min={0}
                      max={65}
                      unit=""
                      onChange={(v) => updateConfig({ bumpScale: v / 1000 })}
                    />

                    {/* Independent Upper/Lower Relief Height + Dome Curvature & Edge Flexibility */}
                    <div className="space-y-2.5 rounded-lg border border-[#7D3F4B]/18 bg-[#F9F6F1] p-2.5">
                      <span className="block text-[11px] font-bold text-[#7D3F4B]">
                        ارتفاع وانخفاض الألفا وقبّة البروز
                      </span>
                      <RangeRow
                        label="التضاريس العلوية (بارز +)"
                        value={bookConfig.reliefUpper ?? 1.0}
                        min={0}
                        max={2.0}
                        step={0.05}
                        unit="×"
                        onChange={(v) => updateConfig({ reliefUpper: v })}
                      />
                      <RangeRow
                        label="التضاريس السفلية (غائر −)"
                        value={bookConfig.reliefLower ?? -1.0}
                        min={-2.0}
                        max={0}
                        step={0.05}
                        unit="×"
                        onChange={(v) => updateConfig({ reliefLower: v })}
                      />
                      <RangeRow
                        label="قبّة البروز (تحدّب السطح)"
                        value={Math.round((bookConfig.reliefDomeCurve ?? 0.55) * 100)}
                        min={0}
                        max={100}
                        step={5}
                        unit="%"
                        onChange={(v) => updateConfig({ reliefDomeCurve: v / 100 })}
                      />
                      <RangeRow
                        label="مرونة ونعومة الحواف"
                        value={Math.round((bookConfig.reliefEdgeFlexibility ?? 0.35) * 100)}
                        min={0}
                        max={100}
                        step={5}
                        unit="%"
                        onChange={(v) => updateConfig({ reliefEdgeFlexibility: v / 100 })}
                      />
                    </div>

                    <RangeRow
                      label="تكرار النقشة (Tiling)"
                      value={bookConfig.bumpRepeat ?? 1.0}
                      min={0.5}
                      max={4.0}
                      step={0.1}
                      unit="×"
                      onChange={(v) => updateConfig({ bumpRepeat: v })}
                    />
                    <ToggleRow
                      label="عكس الارتفاع (مرتفع / غائر)"
                      checked={Boolean(bookConfig.bumpInvert)}
                      onChange={(v) => updateConfig({ bumpInvert: v })}
                    />

                    {/* Smart Relief Gloss (white raised rim edges) & Narrow-Transition Slope Shading */}
                    <div className="space-y-2 rounded-lg border border-[#7D3F4B]/20 bg-[#FAF7F2] p-2.5">
                      <span className="block text-[11px] font-bold text-[#7D3F4B]">
                        اللمعة والنور على أطراف الارتفاع البيضاء
                      </span>
                      <ToggleRow
                        label="اللمعة والنور في أطراف المساحة البيضاء"
                        checked={bookConfig.reliefGlossEnabled !== false}
                        onChange={(v) => updateConfig({ reliefGlossEnabled: v })}
                      />
                      <ToggleRow
                        label="تظليل مساحة الانتقال الضيقة (AO)"
                        checked={bookConfig.smartTransitionShading !== false}
                        onChange={(v) => updateConfig({ smartTransitionShading: v })}
                      />
                      {bookConfig.smartTransitionShading !== false && (
                        <>
                          <RangeRow
                            label="عرض منطقة الانتقال"
                            value={bookConfig.transitionWidth ?? 6.8}
                            min={2.5}
                            max={14}
                            step={0.5}
                            unit=""
                            onChange={(v) => updateConfig({ transitionWidth: v })}
                          />
                          <RangeRow
                            label="عمق ظل الانتقال"
                            value={Math.round((bookConfig.transitionShadowStrength ?? 0.65) * 100)}
                            min={0}
                            max={150}
                            unit="%"
                            onChange={(v) => updateConfig({ transitionShadowStrength: v / 100 })}
                          />
                        </>
                      )}
                    </div>

                    {/* Local Alpha Paint / Erase Brush Controls */}
                    <div className="space-y-2.5 rounded-lg border border-[#1C1917]/12 bg-[#F7F4EF] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#1C1917]">
                          فرشة التفعيل والمسح الموضعي
                        </span>
                        {maskPreviewUrl && (
                          <img
                            src={maskPreviewUrl}
                            alt="معاينة قناع الألفا"
                            title="الأبيض = مفعّل، الأسود = ممسوح"
                            className="h-7 w-7 rounded border border-[#1C1917]/25 bg-black object-cover"
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'orbit', label: 'تحريك', icon: Hand },
                            { id: 'paint', label: 'تفعيل موضعي', icon: Brush },
                            { id: 'erase', label: 'مسح موضعي', icon: Eraser },
                          ] as Array<{ id: AlphaBrushMode; label: string; icon: typeof Hand }>
                        ).map((tool) => {
                          const Icon = tool.icon;
                          const active = brushSettings.mode === tool.id;
                          return (
                            <button
                              key={tool.id}
                              type="button"
                              onClick={() =>
                                setBrushSettings((prev) => ({ ...prev, mode: tool.id }))
                              }
                              className={`flex flex-col items-center justify-center gap-0.5 rounded-md border px-1 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                active
                                  ? tool.id === 'paint'
                                    ? 'border-[#166534] bg-[#166534] text-white'
                                    : tool.id === 'erase'
                                      ? 'border-[#B45309] bg-[#B45309] text-white'
                                      : 'border-[#1C1917] bg-[#1C1917] text-white'
                                  : 'border-[#1C1917]/12 bg-white text-[#44403C] hover:border-[#1C1917]/30'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              <span className="whitespace-nowrap">{tool.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {brushSettings.mode !== 'orbit' && (
                        <p className="text-[10px] leading-snug text-[#57534E]">
                          اسحب مباشرة فوق غلاف الكتاب ثلاثي الأبعاد لـ
                          {brushSettings.mode === 'paint' ? 'تفعيل البروز موضعيًا.' : 'مسح البروز وتنعيم السطح موضعيًا.'}
                        </p>
                      )}

                      <RangeRow
                        label="حجم الفرشاة"
                        value={brushSettings.sizePercent}
                        min={3}
                        max={45}
                        unit="%"
                        onChange={(v) =>
                          setBrushSettings((prev) => ({ ...prev, sizePercent: v }))
                        }
                      />
                      <RangeRow
                        label="ليونة الحواف (النعومة)"
                        value={brushSettings.softnessPercent}
                        min={0}
                        max={100}
                        unit="%"
                        onChange={(v) =>
                          setBrushSettings((prev) => ({ ...prev, softnessPercent: v }))
                        }
                      />
                      <RangeRow
                        label="شفافية الفرشاة"
                        value={brushSettings.opacityPercent}
                        min={5}
                        max={100}
                        unit="%"
                        onChange={(v) =>
                          setBrushSettings((prev) => ({ ...prev, opacityPercent: v }))
                        }
                      />

                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleFillMask(true)}
                          className="rounded-md border border-[#1C1917]/15 bg-white py-1.5 text-[10px] font-semibold text-[#1C1917] hover:bg-[#EFEBE4] cursor-pointer"
                        >
                          تفعيل الكل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFillMask(false)}
                          className="rounded-md border border-[#1C1917]/15 bg-white py-1.5 text-[10px] font-semibold text-[#B45309] hover:bg-amber-50 cursor-pointer"
                        >
                          مسح الكل
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <div className="border-t border-[#1C1917]/8 pt-2.5 space-y-2.5">
                  <RangeRow
                    label="الخشونة / المطفية"
                    value={Math.round(bookConfig.roughness * 100)}
                    min={15}
                    max={96}
                    unit="%"
                    onChange={(v) => updateConfig({ roughness: v / 100 })}
                  />
                  <RangeRow
                    label="طبقة اللمعة (Clearcoat)"
                    value={Math.round(bookConfig.clearcoat * 100)}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) => updateConfig({ clearcoat: v / 100 })}
                  />
                </div>
              </CollapsibleCard>

              {/* Paper Stock Library */}
              <CollapsibleCard title="نوعية الورق الداخلي" defaultOpen={false}>
                <div className="grid grid-cols-3 gap-1.5">
                  {PAPER_TEXTURE_LIBRARY.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        updateConfig({
                          paperId: p.id,
                          paperUrl: p.url,
                          paperEdgeHex: p.edgeHex,
                        })
                      }
                      className={`overflow-hidden rounded-lg border cursor-pointer ${
                        bookConfig.paperId === p.id
                          ? 'border-[#7D3F4B] ring-2 ring-[#7D3F4B]/20'
                          : 'border-[#1C1917]/10'
                      }`}
                    >
                      <img src={p.url} alt={p.nameAr} className="h-9 w-full object-cover" loading="lazy" />
                      <span className="block truncate px-1 py-0.5 text-[9px] text-[#44403C]">
                        {p.nameAr}
                      </span>
                    </button>
                  ))}
                </div>
              </CollapsibleCard>
            </div>
          )}

          {/* ── TAB 4: LIVE MODEL, PARTS & MATERIALS EDITOR ── */}
          {leftTab === 'inspector' && (() => {
            const activeMat: InspectedMaterialInfo | undefined =
              inspectorData.materials.find((m) => m.id === selectedMatId) ??
              inspectorData.materials[0];
            const activePart: InspectedPartInfo | undefined =
              inspectorData.parts.find((p) => p.id === selectedPartId) ??
              inspectorData.parts[0];
            const activePartTx = activePart
              ? partTransforms[activePart.id] ?? { ox: 0, oy: 0, oz: 0, scale: 1 }
              : { ox: 0, oy: 0, oz: 0, scale: 1 };

            const patchSelectedMaterial = (patch: MaterialPatch) => {
              if (!activeMat) return;
              applyMaterialPatch(activeMat.material, patch);
              setInspectorData((prev) => ({
                ...prev,
                materials: prev.materials.map((m) =>
                  m.id === activeMat.id
                    ? {
                        ...m,
                        ...(patch.colorHex ? { colorHex: patch.colorHex } : {}),
                        ...(typeof patch.roughness === 'number' ? { roughness: patch.roughness } : {}),
                        ...(typeof patch.metalness === 'number' ? { metalness: patch.metalness } : {}),
                        ...(typeof patch.opacity === 'number' ? { opacity: patch.opacity } : {}),
                        ...(typeof patch.clearcoat === 'number' ? { clearcoat: patch.clearcoat } : {}),
                        ...(typeof patch.repeatX === 'number' ? { repeatX: patch.repeatX } : {}),
                        ...(typeof patch.repeatY === 'number' ? { repeatY: patch.repeatY } : {}),
                        ...(typeof patch.wireframe === 'boolean' ? { wireframe: patch.wireframe } : {}),
                        ...(typeof patch.sideDouble === 'boolean' ? { sideDouble: patch.sideDouble } : {}),
                      }
                    : m
                ),
              }));
              requestRenderRef.current();
            };

            const triggerMaterialTexUpload = (slot: MaterialTextureSlot) => {
              if (!activeMat) return;
              matTexTargetRef.current = { mat: activeMat.material, slot, id: activeMat.id };
              matTexInputRef.current?.click();
            };

            const handleClearSlot = (slot: MaterialTextureSlot) => {
              if (!activeMat) return;
              clearMaterialTexture(activeMat.material, slot);
              setInspectorData((prev) => ({
                ...prev,
                materials: prev.materials.map((m) =>
                  m.id === activeMat.id
                    ? {
                        ...m,
                        ...(slot === 'map' ? { hasMap: false, hasDisabledMap: false, mapPreviewUrl: null } : {}),
                        ...(slot === 'normalMap' ? { hasNormalMap: false } : {}),
                        ...(slot === 'bumpMap' ? { hasBumpMap: false } : {}),
                        ...(slot === 'roughnessMap' ? { hasRoughnessMap: false } : {}),
                      }
                    : m
                ),
              }));
              requestRenderRef.current();
              notify('تمت إزالة الخريطة');
            };

            const handleToggleAlbedoMap = (enabled: boolean) => {
              if (!activeMat) return;
              toggleMaterialColorMap(activeMat.material, enabled);
              const std = activeMat.material as THREE.MeshStandardMaterial;
              const newColorHex =
                'color' in std && std.color instanceof THREE.Color
                  ? `#${std.color.getHexString()}`
                  : activeMat.colorHex;
              setInspectorData((prev) => ({
                ...prev,
                materials: prev.materials.map((m) =>
                  m.id === activeMat.id
                    ? {
                        ...m,
                        hasMap: Boolean(std.map),
                        hasDisabledMap: Boolean(activeMat.material.userData?.__disabledColorMap),
                        colorHex: newColorHex,
                      }
                    : m
                ),
              }));
              requestRenderRef.current();
              notify(enabled ? 'تم إظهار صورة الخامة' : 'تم إخفاء صورة الخامة مؤقتاً');
            };

            const isMetalMaterial =
              activeMat
                ? activeMat.metalness > 0.25 ||
                  /معدن|ذهب|فض|برونز|gold|silver|bronze|brass|metal|pen|eyel/i.test(activeMat.name)
                : false;

            const updateSelectedPartTransform = (
              part: InspectedPartInfo,
              patch: { ox?: number; oy?: number; oz?: number; scale?: number }
            ) => {
              const cur = partTransforms[part.id] ?? { ox: 0, oy: 0, oz: 0, scale: 1 };
              const next = { ...cur, ...patch };
              setPartTransforms((prev) => ({ ...prev, [part.id]: next }));
              applyPartTransform(part.mesh, {
                offsetX: next.ox,
                offsetY: next.oy,
                offsetZ: next.oz,
                scaleMul: next.scale,
              });
              requestRenderRef.current();
            };

            return (
              <div className="space-y-3.5">
                <input
                  ref={matTexInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    const target = matTexTargetRef.current;
                    if (!file || !target) return;
                    try {
                      const dataUrl = await replaceMaterialTextureFromFile(
                        target.mat,
                        target.slot,
                        file,
                        maxAnisoRef.current
                      );
                      setInspectorData((prev) => ({
                        ...prev,
                        materials: prev.materials.map((m) =>
                          m.id === target.id
                            ? {
                                ...m,
                                ...(target.slot === 'map'
                                  ? { hasMap: true, mapPreviewUrl: dataUrl }
                                  : {}),
                                ...(target.slot === 'normalMap' ? { hasNormalMap: true } : {}),
                                ...(target.slot === 'bumpMap' ? { hasBumpMap: true } : {}),
                                ...(target.slot === 'roughnessMap' ? { hasRoughnessMap: true } : {}),
                              }
                            : m
                        ),
                      }));
                      requestRenderRef.current();
                      notify(`تم تحديث خامة «${file.name}»`);
                    } catch {
                      notify('تعذر قراءة صورة الخامة');
                    } finally {
                      if (matTexInputRef.current) matTexInputRef.current.value = '';
                    }
                  }}
                />

                {/* Original Quality vs Custom Override Toggle (for OBJ / GLB / Imported Books) */}
                {bookConfig.objModelKey && (
                  <div className="rounded-xl border border-[#184F3F]/25 bg-[#184F3F]/5 p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#184F3F]">
                        {bookConfig.preserveOriginalMaterials !== false
                          ? 'الوضع الأصلي الكامل (دقة وجودة 100%)'
                          : 'وضع إعادة التلوين والتخصيص'}
                      </span>
                    </div>
                    <p className="text-[10px] leading-snug text-[#44403C]">
                      {bookConfig.preserveOriginalMaterials !== false
                        ? 'النموذج مفتوح كما صُدّر بأبعاده وخاماته وألوانه الكاملة بدون أي تقليص.'
                        : 'يمكنك الآن إعادة تلوين الغلاف وتطبيق جلود وألفا جديدة فوق النموذج.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const nextOriginal = bookConfig.preserveOriginalMaterials === false;
                        updateConfig({ preserveOriginalMaterials: nextOriginal });
                        notify(
                          nextOriginal
                            ? 'تمت استعادة النموذج والخامات الأصلية بالكامل'
                            : 'تم تفعيل وضع إعادة التلوين وتخصيص الغلاف'
                        );
                      }}
                      className={`w-full rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                        bookConfig.preserveOriginalMaterials !== false
                          ? 'bg-[#184F3F] text-white hover:bg-[#133F32]'
                          : 'bg-[#7D3F4B] text-white hover:bg-[#66313C]'
                      }`}
                    >
                      {bookConfig.preserveOriginalMaterials !== false
                        ? 'التبديل إلى وضع إعادة التلوين والتخصيص'
                        : 'استعادة الحالة الأصلية الكاملة 100%'}
                    </button>
                  </div>
                )}

                {/* Live Geometry Stats Card */}
                <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#1C1917]/10 bg-white p-2 text-center">
                  <div>
                    <span className="block text-[11px] font-bold text-[#1C1917] tabular-nums">
                      {inspectorData.totalTriangles.toLocaleString('en-US')}
                    </span>
                    <span className="text-[9px] text-[#78716C]">مضلع</span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold text-[#1C1917] tabular-nums">
                      {inspectorData.totalVertices.toLocaleString('en-US')}
                    </span>
                    <span className="text-[9px] text-[#78716C]">رأس</span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold text-[#1C1917] tabular-nums">
                      {inspectorData.parts.length}
                    </span>
                    <span className="text-[9px] text-[#78716C]">أجزاء</span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold text-[#1C1917] tabular-nums">
                      {inspectorData.materials.length}
                    </span>
                    <span className="text-[9px] text-[#78716C]">خامات</span>
                  </div>
                </div>

                {/* Open Cover & Explode Parts Controls */}
                <div className="space-y-2.5 rounded-xl border border-[#1C1917]/10 bg-white p-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({ openAmount: bookConfig.openAmount < 0.5 ? 0.92 : 0 })
                      }
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-[#332E2B] cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>{bookConfig.openAmount < 0.5 ? 'فتح النموذج / الغلاف' : 'إغلاق الغلاف'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExplodeAmount(0);
                        setPartTransforms({});
                        resetAllParts(inspectorData.parts);
                        rebuildBook();
                        notify('تمت إعادة ضبط النموذج وخاماته');
                      }}
                      title="إعادة ضبط التعديلات"
                      className="rounded-lg border border-[#1C1917]/15 bg-[#F7F4EF] p-2 text-[#1C1917] hover:bg-white cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <RangeRow
                    label="فتح وتفكيك أجزاء النموذج"
                    value={Math.round(explodeAmount * 100)}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) => {
                      const next = v / 100;
                      setExplodeAmount(next);
                      applyPartsExplode(inspectorData.parts, next);
                      requestRenderRef.current();
                    }}
                  />
                  <p className="text-[10px] text-[#78716C]">
                    انقر مباشرة على أي جزء فوق النموذج ثلاثي الأبعاد لتحديده وتعديل خامته.
                  </p>
                </div>

                {/* Sub-tabs: Materials vs Parts */}
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#EAE4DA] p-1 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setInspectorSubTab('materials')}
                    className={`rounded-md py-1.5 cursor-pointer ${
                      inspectorSubTab === 'materials'
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#57534E]'
                    }`}
                  >
                    الخامات والخرائط ({inspectorData.materials.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorSubTab('parts')}
                    className={`rounded-md py-1.5 cursor-pointer ${
                      inspectorSubTab === 'parts'
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#57534E]'
                    }`}
                  >
                    أجزاء النموذج ({inspectorData.parts.length})
                  </button>
                </div>

                {/* SUB-TAB A: MATERIALS & TEXTURES EDITOR */}
                {inspectorSubTab === 'materials' && (
                  <div className="space-y-3">
                    <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-[#1C1917]/10 bg-white p-2">
                      {inspectorData.materials.filter((m) => !matVis.deleted.includes(m.name)).map((m) => {
                        const selected = activeMat?.id === m.id;
                        const isHidden = matVis.hidden.includes(m.name);
                        return (
                          <div
                            key={m.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedMatId(m.id)}
                            className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-right transition-colors cursor-pointer ${isHidden ? 'opacity-50 ' : ''}${
                              selected
                                ? 'border-[#7D3F4B] bg-[#7D3F4B]/8'
                                : 'border-transparent hover:bg-[#F7F4EF]'
                            }`}
                          >
                            <span
                              role="button"
                              title="اضغطي لاستبدال الخامة بصورة من جهازك"
                              onClick={(e) => {
                                e.stopPropagation();
                                matReplaceTargetRef.current = m.name;
                                matReplaceInputRef.current?.click();
                              }}
                              className="shrink-0 cursor-pointer rounded hover:ring-2 hover:ring-[#7D3F4B]/40"
                            >
                              {m.mapPreviewUrl ? (
                                <img
                                  src={m.mapPreviewUrl}
                                  alt={m.name}
                                  className="block h-7 w-7 rounded border border-black/15 object-cover"
                                />
                              ) : (
                                <span
                                  className="block h-7 w-7 rounded border border-black/15"
                                  style={{ backgroundColor: m.colorHex }}
                                />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="block truncate text-[11px] font-bold text-[#1C1917]">
                                {m.name}
                              </span>
                              <span className="block truncate text-[9px] text-[#78716C]">
                                {m.hasMap ? 'تحتوي صورة خامة' : 'لون صلب'} · {m.meshNames.length} جزء
                              </span>
                            </div>
                            <button
                              type="button"
                              title={isHidden ? 'إظهار الأجزاء التي تستخدم هذه الخامة' : 'إخفاء الأجزاء التي تستخدم هذه الخامة'}
                              onClick={(e) => {
                                e.stopPropagation();
                                setMatVis((v) => ({
                                  ...v,
                                  hidden: isHidden ? v.hidden.filter((n) => n !== m.name) : [...v.hidden, m.name],
                                }));
                              }}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#57534E] hover:bg-[#1C1917]/5 cursor-pointer"
                            >
                              {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              title="حذف: إزالة الأجزاء التي تستخدم هذه الخامة من النموذج"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!window.confirm(`حذف «${m.name}» وأجزائه (${m.meshNames.length}) من النموذج؟ تقدرين ترجعينه من «إعادة الأجزاء المحذوفة».`)) return;
                                setMatVis((v) => ({ ...v, deleted: [...v.deleted, m.name] }));
                              }}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#991B1B] hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                      {matVis.deleted.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setMatVis((v) => ({ ...v, deleted: [] }))}
                          className="w-full rounded-md bg-[#F3F0EA] py-1 text-[10px] font-semibold text-[#44403C] hover:bg-[#EAE4DA] cursor-pointer"
                        >
                          إعادة الأجزاء المحذوفة ({matVis.deleted.length})
                        </button>
                      )}
                    </div>

                    {activeMat && (
                      <div className="space-y-3 rounded-xl border border-[#1C1917]/10 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-[#1C1917]">
                            تعديل: {activeMat.name}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span dir="ltr" className="text-[10px] font-mono text-[#78716C]">
                              {activeMat.colorHex}
                            </span>
                            <input
                              type="color"
                              value={activeMat.colorHex}
                              onChange={(e) => patchSelectedMaterial({ colorHex: e.target.value })}
                              className="h-6 w-6 cursor-pointer rounded border border-[#1C1917]/20"
                            />
                          </div>
                        </div>

                        {/* Texture Maps Slots */}
                        <div className="space-y-1.5">
                          <span className="block text-[10px] font-bold text-[#57534E]">
                            خرائط الخامة (Texture Maps)
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                { slot: 'map', label: 'الصورة (Albedo)', has: activeMat.hasMap || activeMat.hasDisabledMap },
                                { slot: 'normalMap', label: 'النورمال', has: activeMat.hasNormalMap },
                                { slot: 'bumpMap', label: 'البروز (Bump)', has: activeMat.hasBumpMap },
                              ] as Array<{ slot: MaterialTextureSlot; label: string; has: boolean }>
                            ).map((item) => (
                              <div
                                key={item.slot}
                                className="rounded-lg border border-[#1C1917]/12 bg-[#F7F4EF] p-1.5 text-center space-y-1"
                              >
                                <span className="block truncate text-[9px] font-semibold text-[#1C1917]">
                                  {item.label}
                                </span>
                                {item.slot === 'map' && item.has && (
                                  <label className="flex items-center justify-center gap-1 text-[9px] font-medium text-[#57534E] cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={activeMat.hasMap}
                                      onChange={(e) => handleToggleAlbedoMap(e.target.checked)}
                                      className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
                                    />
                                    <span>{activeMat.hasMap ? 'مفعّلة' : 'مخفية'}</span>
                                  </label>
                                )}
                                <button
                                  type="button"
                                  onClick={() => triggerMaterialTexUpload(item.slot)}
                                  className="w-full rounded bg-[#1C1917] px-1.5 py-1 text-[9px] font-medium text-white hover:bg-[#332E2B] cursor-pointer"
                                >
                                  {item.has ? 'تغيير' : 'رفع'}
                                </button>
                                {item.has && (
                                  <button
                                    type="button"
                                    onClick={() => handleClearSlot(item.slot)}
                                    className="w-full rounded bg-white px-1 py-0.5 text-[9px] text-[#991B1B] border border-[#991B1B]/20 hover:bg-[#FEE2E2] cursor-pointer"
                                  >
                                    إزالة
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        <RangeRow
                          label={isMetalMaterial ? 'الخشونة (Roughness)' : 'ملمس السطح (مطفي ← ناعم)'}
                          value={Math.round(activeMat.roughness * 100)}
                          min={2}
                          max={100}
                          unit="%"
                          onChange={(v) => patchSelectedMaterial({ roughness: v / 100 })}
                        />
                        {isMetalMaterial && (
                          <RangeRow
                            label="المعدنية (Metalness)"
                            value={Math.round(activeMat.metalness * 100)}
                            min={0}
                            max={100}
                            unit="%"
                            onChange={(v) => patchSelectedMaterial({ metalness: v / 100 })}
                          />
                        )}
                        {activeMat.isPhysical && (
                          <>
                            <RangeRow
                              label={isMetalMaterial ? 'طبقة اللمعان (Clearcoat)' : 'لمعة الجلد البارز (Clearcoat)'}
                              value={Math.round(activeMat.clearcoat * 100)}
                              min={0}
                              max={100}
                              unit="%"
                              onChange={(v) => patchSelectedMaterial({ clearcoat: v / 100 })}
                            />
                            {!isMetalMaterial && (
                              <RangeRow
                                label="نعومة الشامواه (Sheen)"
                                value={Math.round(activeMat.sheen * 100)}
                                min={0}
                                max={100}
                                unit="%"
                                onChange={(v) => patchSelectedMaterial({ sheen: v / 100 })}
                              />
                            )}
                          </>
                        )}
                        {!isMetalMaterial && (
                          <RangeRow
                            label="عمق ظل التضاريس (AO)"
                            value={Math.round(activeMat.aoMapIntensity * 100)}
                            min={0}
                            max={150}
                            unit="%"
                            onChange={(v) => patchSelectedMaterial({ aoMapIntensity: v / 100 })}
                          />
                        )}
                        <RangeRow
                          label="تكرار النقشة X"
                          value={Number(activeMat.repeatX.toFixed(1))}
                          min={0.5}
                          max={8}
                          step={0.5}
                          unit="×"
                          onChange={(v) => patchSelectedMaterial({ repeatX: v })}
                        />
                        <RangeRow
                          label="تكرار النقشة Y"
                          value={Number(activeMat.repeatY.toFixed(1))}
                          min={0.5}
                          max={8}
                          step={0.5}
                          unit="×"
                          onChange={(v) => patchSelectedMaterial({ repeatY: v })}
                        />

                        <ToggleRow
                          label="عرض الشبكة السلكية (Wireframe)"
                          checked={activeMat.wireframe}
                          onChange={(v) => patchSelectedMaterial({ wireframe: v })}
                        />
                        <ToggleRow
                          label="إظهار الوجهين (DoubleSide)"
                          checked={activeMat.sideDouble}
                          onChange={(v) => patchSelectedMaterial({ sideDouble: v })}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* SUB-TAB B: MODEL PARTS / HIERARCHY EDITOR */}
                {inspectorSubTab === 'parts' && (
                  <div className="space-y-3">
                    <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-[#1C1917]/10 bg-white p-2">
                      {inspectorData.parts.map((p) => {
                        const selected = activePart?.id === p.id;
                        return (
                          <div
                            key={p.id}
                            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${
                              selected
                                ? 'border-[#7D3F4B] bg-[#7D3F4B]/8'
                                : 'border-transparent hover:bg-[#F7F4EF]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPartId(p.id);
                                if (p.materialUuid) setSelectedMatId(p.materialUuid);
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 text-right cursor-pointer"
                            >
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                                style={{ backgroundColor: p.colorHex }}
                              />
                              <div className="min-w-0 flex-1">
                                <span className="block truncate text-[11px] font-bold text-[#1C1917]">
                                  {p.name}
                                </span>
                                <span className="block truncate text-[9px] text-[#78716C]">
                                  {p.triangles.toLocaleString('en-US')} مضلع · {p.materialName}
                                </span>
                              </div>
                            </button>
                            <button
                              type="button"
                              title={p.visible ? 'إخفاء الجزء' : 'إظهار الجزء'}
                              onClick={() => {
                                const nextVis = !p.visible;
                                applyPartTransform(p.mesh, { visible: nextVis });
                                setInspectorData((prev) => ({
                                  ...prev,
                                  parts: prev.parts.map((x) =>
                                    x.id === p.id ? { ...x, visible: nextVis } : x
                                  ),
                                }));
                                requestRenderRef.current();
                              }}
                              className="rounded p-1 text-[#57534E] hover:bg-[#1C1917]/10 hover:text-[#1C1917] cursor-pointer"
                            >
                              {p.visible ? (
                                <Eye className="h-3.5 w-3.5" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5 opacity-50" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {activePart && (
                      <div className="space-y-2.5 rounded-xl border border-[#1C1917]/10 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-[#1C1917]">
                            تحريك وتعديل: {activePart.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMatId(activePart.materialUuid);
                              setInspectorSubTab('materials');
                            }}
                            className="shrink-0 rounded-md bg-[#7D3F4B]/10 px-2 py-0.5 text-[10px] font-bold text-[#7D3F4B] hover:bg-[#7D3F4B]/20 cursor-pointer"
                          >
                            خامة الجزء
                          </button>
                        </div>

                        <RangeRow
                          label="إزاحة أفقية (X)"
                          value={Number(activePartTx.ox.toFixed(2))}
                          min={-3}
                          max={3}
                          step={0.05}
                          unit=""
                          onChange={(v) => updateSelectedPartTransform(activePart, { ox: v })}
                        />
                        <RangeRow
                          label="إزاحة رأسية (Y)"
                          value={Number(activePartTx.oy.toFixed(2))}
                          min={-3}
                          max={3}
                          step={0.05}
                          unit=""
                          onChange={(v) => updateSelectedPartTransform(activePart, { oy: v })}
                        />
                        <RangeRow
                          label="إزاحة عمق (Z)"
                          value={Number(activePartTx.oz.toFixed(2))}
                          min={-3}
                          max={3}
                          step={0.05}
                          unit=""
                          onChange={(v) => updateSelectedPartTransform(activePart, { oz: v })}
                        />
                        <RangeRow
                          label="حجم الجزء (Scale)"
                          value={Math.round(activePartTx.scale * 100)}
                          min={20}
                          max={250}
                          unit="%"
                          onChange={(v) =>
                            updateSelectedPartTransform(activePart, { scale: v / 100 })
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedPartTransform(activePart, {
                              ox: 0,
                              oy: 0,
                              oz: 0,
                              scale: 1,
                            })
                          }
                          className="w-full rounded-lg border border-[#1C1917]/12 bg-[#F7F4EF] py-1.5 text-[11px] font-semibold text-[#1C1917] hover:bg-white cursor-pointer"
                        >
                          إعادة ضبط هذا الجزء
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

        </div>
      </aside>

      <UnfoldedBookEditor
        open={unfoldedEditorOpen}
        onClose={() => setUnfoldedEditorOpen(false)}
        config={bookConfig}
        onUpdateConfig={updateConfig}
        onUploadOverlay={() => overlayTexInputRef.current?.click()}
      />
    </div>
  );
}

function RangeRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#44403C]">{label}</span>
        <span className="font-mono font-semibold text-[#1C1917] tabular-nums">
          {step < 0.1 ? value.toFixed(2) : step < 1 ? value.toFixed(1) : value}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#7D3F4B] cursor-pointer"
      />
    </label>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between text-[11px] text-[#44403C] cursor-pointer">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-[#7D3F4B] cursor-pointer"
      />
    </label>
  );
}
