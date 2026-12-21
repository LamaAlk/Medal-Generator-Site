export type BookFlapStyle = 'band_wrap' | 'trifold_wrap' | 'tab_buckle';
export type BookExtraFlapMode = 'right' | 'wrap_over' | 'top';
export type BookCordStyle = 'cord' | 'double-cord' | 'wide-strap';

export interface BookLayerTransform {
  scalePct: number;
  overlapPct: number;
  edgeFadePct: number;
  flipX: boolean;
  flipY: boolean;
  mirrorMode: boolean;
  /** «الاستدارة» degrees */
  rotationDeg?: number;
  /** «مقدار التداخل» 0..100 — how far neighbouring repeats overlap in from each border */
  blendPct?: number;
}

export interface ExtraReliefLayer {
  id: string;
  nameAr: string;
  url: string;
  enabled: boolean;
  upper: number;
  lower: number;
  opacity: number;
  transform: BookLayerTransform;
}
export type BookOverlayBlendMode = 'deep' | 'light';
export type BookPartId = 'back' | 'spine' | 'front' | 'flap';
export interface BookPartMaterialTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
  flipX: boolean;
  flipY: boolean;
  rotationDeg: number;
}
export type BookPartTransforms = Partial<Record<BookPartId, BookPartMaterialTransform>>;
export type BookHardwareFinish = 'gold' | 'silver' | 'rose-gold' | 'bronze';
export type BookSizePresetId = 'M5' | 'A7' | 'A6' | 'A5' | 'A4';
export type BookCharmAttachMode =
  | 'cord-dual'
  | 'cord-top'
  | 'cover-pin'
  | 'spine-eyelet';
export type BookStarterCharmKind = 'heart-dual' | 'leaf-gold' | 'medallion-silver' | 'oval-gem';

export interface BookSizePreset {
  id: BookSizePresetId;
  nameAr: string;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
}

export interface TextureLibraryItem {
  id: string;
  nameAr: string;
  category: 'croc' | 'smooth' | 'suede' | 'snake' | 'fur';
  url: string;
  defaultTint: string;
  defaultRoughness: number;
  defaultClearcoat: number;
  defaultBumpId: string;
  defaultBumpScale: number;
}

export interface BumpLibraryItem {
  id: string;
  nameAr: string;
  url: string;
  mapType: 'bump' | 'normal';
}

export interface PaperLibraryItem {
  id: string;
  nameAr: string;
  url: string;
  edgeHex: string;
}

export interface BookHardwarePreset {
  id: BookHardwareFinish;
  nameAr: string;
  colorHex: string;
  metalness: number;
  roughness: number;
  swatchHex: string;
}

export interface BookConfig {
  presetId: string;
  nameAr: string;
  /** Optional root OBJ/MTL model key (e.g. 'book_khatma_1_shelf_book') loaded lazily via loadBookModel.ts */
  objModelKey?: string;
  /** When true (default for loaded/imported 3D notebooks), preserves exact original proportions, geometry, materials & textures untouched */
  preserveOriginalMaterials?: boolean;
  sizePresetId: BookSizePresetId;
  /** Book dimensions in millimeters */
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  /** Corner roundness percentage (0..100) */
  cornerRoundness: number;
  /** Leather flap geometry style */
  flapStyle: BookFlapStyle;
  /** Toggle an extra overlapping curved leather flap independently */
  extraFlapEnabled?: boolean;
  /** Extra flap placement & silhouette ('right' side wrap, 'wrap_over' wide wrap, 'top' fold-over) */
  extraFlapMode?: BookExtraFlapMode;
  /** Extra flap overlap width/length ratio as percentage (35 .. 95, default 68) */
  extraFlapWidthPct?: number;
  /** Extra flap free-edge corner roundness in mm (0 .. 24, default 10) */
  extraFlapCornerMm?: number;
  /** Extra flap organic flare/lift at top & bottom edges (0 .. 100%, default 50) */
  extraFlapFlarePct?: number;
  /** «ظل تحت الطيّة»: contact shadow under the flap's fold, 0–1 (default 0.7) */
  foldShadowStrength?: number;
  /** Show contrasting inner suede lining on the underside of the extra flap */
  extraFlapSuedeVisible?: boolean;
  /** Cover opening angle 0 (closed) .. 1 (flat open 180°) */
  openAmount: number;
  /** Albedo leather texture URL (or null for pure color) */
  textureUrl: string | null;
  textureId: string;
  /** Toggle visibility of the leather color image layer without deleting it */
  textureEnabled?: boolean;
  /** Layer transform settings for the Color/Albedo image */
  colorLayerTransform?: BookLayerTransform;
  /** Max raised/recessed influence of the color texture grain */
  colorLayerMaxHeight?: number;
  colorLayerMinHeight?: number;
  /** Hex tint multiplied with texture (use #FFFFFF for natural photo tone) */
  coverColorHex: string;
  /** Inner suede lining hex */
  suedeColorHex: string;
  /** Optional custom inner lining image URL (suede/fabric/leather) */
  suedeTextureUrl?: string | null;
  /** Toggle visibility of the inner lining image without removing it */
  suedeTextureEnabled?: boolean;
  /** Apply tactile grain bump onto inner lining */
  suedeGrainEnabled?: boolean;
  /** Inner lining darkness (0 .. 100%) & contrast (0 .. 150%) */
  suedeDarknessPct?: number;
  suedeContrastPct?: number;
  /** Layer transform settings for the inner lining image */
  suedeLayerTransform?: BookLayerTransform;
  /** Burnished leather edge paint hex */
  edgeColorHex: string;
  /** Enable/disable alpha relief or tangent-space normal maps */
  alphaEnabled?: boolean;
  /** Bind white raised areas of the relief map to the glossy clearcoat layer */
  reliefGlossEnabled?: boolean;
  /** Highlight intensity on raised white surfaces (0 .. 100%, default 55) */
  reliefGlossIntensityPct?: number;
  /** Edge/shoulder light reception intensity (0 .. 100%, default 60) */
  reliefRimLightPct?: number;
  /** Darken narrow transition slopes (|∇h|) using smart AO + roughness shading */
  smartTransitionShading?: boolean;
  /** Smart narrow-transition shadow intensity (0 .. 1.5, default 0.65) */
  transitionShadowStrength?: number;
  /** Smart narrow-transition slope sensitivity / width (2.5 .. 14, default 6.8) */
  transitionWidth?: number;
  /** Bump/height/normal relief texture URL */
  bumpUrl: string | null;
  bumpId: string;
  bumpScale: number;
  /** Texture repeat tiling scale (0.5..4.0) */
  bumpRepeat?: number;
  /** Invert raised vs recessed relief */
  bumpInvert?: boolean;
  /** Independent upper (raised) relief strength multiplier (0.0 .. 2.0) */
  reliefUpper?: number;
  /** Independent lower (recessed) relief strength multiplier (-2.0 .. 0.0) */
  reliefLower?: number;
  /** Raised plate dome/crown convexity (0.0 .. 1.0, higher = softer plump dome) */
  reliefDomeCurve?: number;
  /** Relief edge flexibility/softening (0.0 .. 1.0, higher = smoother supple edges) */
  reliefEdgeFlexibility?: number;
  /** Layer transform settings for primary relief layer */
  reliefLayerTransform?: BookLayerTransform;
  /** Additional stacked relief layers blended into the live heightfield */
  extraReliefLayers?: ExtraReliefLayer[];
  /** Physical 3D vertex displacement depth in millimeters (default 0.5 mm) */
  reliefDepthMm?: number;
  /** Leather cover board thickness in millimeters (1.0 .. 6.0 mm, default 2.6) */
  coverThicknessMm?: number;
  /** Leather cover flexibility/suppleness (0 = stiff .. 100 = soft supple, default 35) */
  coverFlexibility?: number;
  /** Cord/strap tying tension imprint on leather (0 .. 100%, default 45) */
  cordTension?: number;
  /** Surface gloss/roughness & clearcoat */
  roughness: number;
  clearcoat: number;
  /** Closure cord/strap configuration */
  cordEnabled: boolean;
  cordStyle: BookCordStyle;
  cordColorHex: string;
  /** Cord diameter or wide strap thickness (mm) */
  cordDiameterMm: number;
  /** Cord radial height lift/recess off the leather surface (mm, -1.5 .. +4.0) */
  cordHeightOffsetMm?: number;
  /** Wide flat leather strap height/width (mm) */
  strapWidthMm: number;
  /** Vertical position along cover (-0.42..+0.42 of book height) */
  cordOffsetYRatio: number;
  /** Optional cord surface texture image & transform */
  cordTextureUrl?: string | null;
  cordTextureEnabled?: boolean;
  cordLayerTransform?: BookLayerTransform;
  /** Optional cord relief/bump/alpha texture layer & controls */
  cordBumpUrl?: string | null;
  cordBumpEnabled?: boolean;
  cordBumpScale?: number;
  cordBumpInvert?: boolean;
  /** repeat the cord relief image along the cord by its own proportions (as many times as the cord is long) */
  cordBumpRepeatByLength?: boolean;
  cordBumpTransform?: BookLayerTransform;
  /** Hardware accessories */
  hardwareFinish: BookHardwareFinish;
  /** Number of eyelet pairs on the spine (0, 2, 4, 6) */
  spineEyeletPairs: 0 | 2 | 4 | 6;
  /** Decorative corner/edge rivet studs */
  rivetsEnabled: boolean;
  /** Subtle brass nameplate on the front cover */
  brassPlateEnabled: boolean;
  /** Front cover edge stitching */
  stitchEnabled: boolean;
  stitchColorHex: string;
  /** «سستة حلق»: number of round steel binder rings on the spine (0 = none) */
  ringBinderCount?: number;
  /** «قنوات استقبال الضوء والظل» */
  lightChannels?: import('../components/LightResponsePanel').LightChannelsConfig;
  /** «فيزياء الجلد السميك»: board stiffness 0..1, crease tightness 0..1, max opening angle (deg), opening resistance 0..2 */
  thickLeather?: { on: boolean; boardStiffness?: number; creaseTightness?: number; maxOpenDeg?: number; resistance?: number };
  /** «الاستجابة للإضاءة»: drawn diffuse/specular response curves */
  lightResponse?: import('../three/lightResponse').LightResponseConfig;
  /** how the cover leather hangs: stiff-ish leather (default) or «ليونة القماش الثقيل» */
  coverDrape?: 'leather' | 'heavy-fabric';
  /** wide strap uses the cover leather (image, colour, relief); default true */
  strapMatchCover?: boolean;
  /** «التفاف الخامة على كامل الهيكل»: the colour image covers the unfolded cover once instead of repeating */
  colorWrapWhole?: boolean;
  /** enlargement of the whole-body image, % (100..400) */
  colorWrapZoomPct?: number;
  /** Paper block styling */
  paperId: string;
  paperUrl: string;
  paperEdgeHex: string;
  deckleEdges: boolean;
  /** Woven bookmark ribbon */
  ribbonEnabled: boolean;
  ribbonColorHex: string;
  /** Optional shading/light overlay layer blended over leather color ('deep' multiply | 'light' screen) */
  overlayLayerEnabled?: boolean;
  overlayLayerUrl?: string | null;
  overlayBlendMode?: BookOverlayBlendMode;
  overlayLayerOpacity?: number;
  /** Per-part UV transforms edited inside the unfolded flat book editor */
  partTransforms?: BookPartTransforms;
  partOverlayTransforms?: BookPartTransforms;
  /** Three parallel vertical inner spine elastic cords (السستة) with aligned outer/inner punched eyelets */
  spineElasticBandsEnabled?: boolean;
}

export interface BookStylePreset {
  id: string;
  nameAr: string;
  subtitleAr: string;
  thumbnailUrl: string;
  accentHex: string;
  modelCategory?: 'procedural' | 'obj' | 'obj-large';
  structureKind?: string;
  materialLabelAr?: string;
  config: Omit<BookConfig, 'presetId' | 'nameAr'>;
  /** a book made in «مولّد الكتب بالمسارات»: its project in «مشاريعي», to open it there again for editing */
  sourceProjectId?: string;
}

export interface MountedCharmItem {
  id: string;
  nameAr: string;
  source: 'custom' | 'starter';
  starterKind?: BookStarterCharmKind;
  /** Optional thumbnail preview captured from the medallion designer */
  previewDataUrl?: string;
  /** Attachment method onto the active book */
  attachMode: BookCharmAttachMode;
  /** Horizontal position along the cord or cover (-0.45 .. +0.45 of cover width) */
  offsetXRatio: number;
  /** Vertical offset in millimeters relative to cord/cover center */
  offsetYMm: number;
  /** Depth offset in millimeters perpendicular to front cover surface */
  offsetZMm: number;
  /** Charm scale percentage (25% .. 200%) */
  scalePercent: number;
  /** In-plane rotation around cover normal in degrees (-180..180) */
  rotationDeg: number;
  /** Optional custom tint override for starter charms */
  tintHex?: string;
  /** Hardware finish for starter charm eyelets/rings */
  metalFinish: BookHardwareFinish;
  /** Opening hardware style around the charm (for starter dual/top charms) */
  openingType: 'hole' | 'slit';
  /** Optional target eyelet index when attachMode === 'spine-eyelet' */
  spineEyeletIndex: number;
}

/**
 * 12-swatch gradient collection directly from the user's PDF page 1 & page 14
 * (deep espresso brown -> oxblood/rust -> dusty mauve -> blush pink).
 */
export const COLLECTION_PALETTE = [
  { hex: '#2B1815', nameAr: 'إسبريسو داكن' },
  { hex: '#442B27', nameAr: 'بني شوكولاتة' },
  { hex: '#634B46', nameAr: 'رمادي دافئ' },
  { hex: '#622B24', nameAr: 'عنابي عميق' },
  { hex: '#6B2D29', nameAr: 'أوكسبلود ملكي' },
  { hex: '#75433D', nameAr: 'قرميدي معتق' },
  { hex: '#7A4644', nameAr: 'موف داكن' },
  { hex: '#8E594E', nameAr: 'كونياك ترابي' },
  { hex: '#BA8587', nameAr: 'وردي مغبر' },
  { hex: '#BC9594', nameAr: 'زهري حريري' },
  { hex: '#D6B4B6', nameAr: 'بلاشر ناعم' },
  { hex: '#F9CBD0', nameAr: 'وردي فاتح' },
] as const;

export const BOOK_SIZE_PRESETS: BookSizePreset[] = [
  { id: 'M5', nameAr: 'M5 جيب', widthMm: 82, heightMm: 118, thicknessMm: 22 },
  { id: 'A7', nameAr: 'A7 صغير', widthMm: 98, heightMm: 138, thicknessMm: 24 },
  { id: 'A6', nameAr: 'A6 وسط', widthMm: 118, heightMm: 164, thicknessMm: 26 },
  { id: 'A5', nameAr: 'A5 قياسي', widthMm: 148, heightMm: 210, thicknessMm: 28 },
  { id: 'A4', nameAr: 'A4 كبير', widthMm: 205, heightMm: 280, thicknessMm: 32 },
];

export const HARDWARE_FINISH_PRESETS: BookHardwarePreset[] = [
  {
    id: 'gold',
    nameAr: 'ذهب مصقول',
    colorHex: '#E6C26E',
    metalness: 0.96,
    roughness: 0.22,
    swatchHex: '#D8AF56',
  },
  {
    id: 'silver',
    nameAr: 'فضة مصقولة',
    colorHex: '#DFE3E8',
    metalness: 0.97,
    roughness: 0.2,
    swatchHex: '#CFD4DA',
  },
  {
    id: 'rose-gold',
    nameAr: 'ذهب وردي',
    colorHex: '#E2A699',
    metalness: 0.95,
    roughness: 0.24,
    swatchHex: '#D39184',
  },
  {
    id: 'bronze',
    nameAr: 'برونز معتّق',
    colorHex: '#A67A4A',
    metalness: 0.88,
    roughness: 0.36,
    swatchHex: '#8E663A',
  },
];

export const BUMP_MAP_LIBRARY: BumpLibraryItem[] = [
  {
    id: 'croc-scale-hd',
    nameAr: 'تمساح تفصيلي (Alpha)',
    url: '/assets/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27.jpg',
    mapType: 'bump',
  },
  {
    id: 'croc-belly-tile',
    nameAr: 'بطن تمساح متكرر',
    url: '/assets/aistudio/f215172015762ed3397d91d6627706ce_37867f72.jpg',
    mapType: 'bump',
  },
  {
    id: 'alligator-cells',
    nameAr: 'خلايا تمساح هندسية',
    url: '/assets/aistudio/a7c903ba83a9468ea6bc371734d2e3ae_79ad96e7.jpg',
    mapType: 'bump',
  },
  {
    id: 'ostrich-natural',
    nameAr: 'نعام طبيعي بارز',
    url: '/assets/aistudio/e98e5a84eefcb43c922b2aee5f510be2_835faf9e.jpg',
    mapType: 'bump',
  },
  {
    id: 'ostrich-dimples',
    nameAr: 'مسام نعام عميقة',
    url: '/assets/aistudio/f968cca599bc28601f223ae8a2c8a15d_7b8a2686.jpg',
    mapType: 'bump',
  },
  {
    id: 'hornback-bumps',
    nameAr: 'نتوءات هورنباك كبيرة',
    url: '/assets/aistudio/ce7d01d48dbfcb1ca1783700badc77fa_9c18258a.jpg',
    mapType: 'bump',
  },
  {
    id: 'pebble-cobble',
    nameAr: 'حصى جلد ناعم',
    url: '/assets/aistudio/a76c88de92d2154542088faf823f06b4_d49eeb17.jpg',
    mapType: 'bump',
  },
  {
    id: 'voronoi-cracked',
    nameAr: 'شبكة عروق دقيقة',
    url: '/assets/aistudio/26ae405a238639008df5666b504fbe9c_52c6045f.jpg',
    mapType: 'bump',
  },
  {
    id: 'suede-perforated',
    nameAr: 'شامواه مثقب قطري',
    url: '/assets/aistudio/67a6fe9966d224c8ce9d79be2da31915_2eab953f.jpg',
    mapType: 'bump',
  },
  {
    id: 'nubuck-microfiber',
    nameAr: 'نوبوك محبّب مطفي',
    url: '/assets/aistudio/70c2ab28ac5a3aba96a474edd8623607_fdc07037.jpg',
    mapType: 'bump',
  },
  {
    id: 'calfskin-pores',
    nameAr: 'مسام جلد عجل ناعم',
    url: '/assets/aistudio/23ccf56674571d8a8c46aa32e75a291e_508a7e47.jpg',
    mapType: 'bump',
  },
  {
    id: 'normal-pebble-fine',
    nameAr: 'نورمال محبّب ناعم',
    url: '/assets/aistudio/f46084ff2268d7640d6a5ff274e68c09_a7ca90f7.jpg',
    mapType: 'normal',
  },
  {
    id: 'normal-pebble-coarse',
    nameAr: 'نورمال محبّب خشن',
    url: '/assets/aistudio/656337b0b2c7287a6dcc3db9067f1d71_6bc45fda.jpg',
    mapType: 'normal',
  },
  {
    id: 'normal-bison-crease',
    nameAr: 'نورمال بايسون مجعّد',
    url: '/assets/aistudio/399352b6fa0639eba382773bd26d07a7_e0885008.jpg',
    mapType: 'normal',
  },
  {
    id: 'wrinkled',
    nameAr: 'جلد مجعّد طبيعي',
    url: '/assets/aistudio/60e6f202c1f5af6c4a1dafc919aedfdd_29039268_29039268.jpg',
    mapType: 'bump',
  },
  {
    id: 'croc-scale',
    nameAr: 'حراشف تمساح ناعمة',
    url: '/assets/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27_f5686f27.jpg',
    mapType: 'bump',
  },
  {
    id: 'alligator-belly',
    nameAr: 'مربعات تمساح بارزة',
    url: '/assets/aistudio/9d7d9c56947224f09b5fd43f16552111_e3a1c9b0_e3a1c9b0.jpg',
    mapType: 'bump',
  },
];

export const PAPER_TEXTURE_LIBRARY: PaperLibraryItem[] = [
  {
    id: 'cream',
    nameAr: 'كريمي ناعم',
    url: '/assets/aistudio/paper_cream_9f8a938f.jpg',
    edgeHex: '#EAE0CE',
  },
  {
    id: 'antique',
    nameAr: 'عتيق دافئ',
    url: '/assets/aistudio/paper_antique_36d6f522.jpg',
    edgeHex: '#DAC8A8',
  },
  {
    id: 'speckled',
    nameAr: 'معاد التدوير منقط',
    url: '/assets/aistudio/paper_speckled_f4a6d6bd.jpg',
    edgeHex: '#DFD4BF',
  },
  {
    id: 'white',
    nameAr: 'قطن أبيض',
    url: '/assets/aistudio/paper_white_5bf16778.jpg',
    edgeHex: '#EFECE6',
  },
  {
    id: 'handmade-ivory',
    nameAr: 'عاجي يدوي',
    url: '/assets/aistudio/image_bef0f9a4_bef0f9a4.png',
    edgeHex: '#E5DBCA',
  },
  {
    id: 'kraft-flecked',
    nameAr: 'كرافت طبيعي',
    url: '/assets/aistudio/image_99a4b8e6_99a4b8e6.png',
    edgeHex: '#D8CCBA',
  },
];

/** All uploaded real leather, croc, python, suede & cowhide photo textures */
export const LEATHER_TEXTURE_LIBRARY: TextureLibraryItem[] = [
  {
    id: 'croc-oxblood',
    nameAr: 'تمساح عنابي لامع',
    category: 'croc',
    url: '/assets/aistudio/ee53f39b8c4c352a54e485777f9f42f5_a2630e50.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.28,
    defaultClearcoat: 0.65,
    defaultBumpId: 'croc-scale',
    defaultBumpScale: 0.025,
  },
  {
    id: 'croc-obsidian',
    nameAr: 'تمساح إسبريسو أسود',
    category: 'croc',
    url: '/assets/aistudio/dark_croc_clean.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.26,
    defaultClearcoat: 0.7,
    defaultBumpId: 'alligator-belly',
    defaultBumpScale: 0.028,
  },
  {
    id: 'croc-mahogany',
    nameAr: 'تمساح ماهوجني عريض',
    category: 'croc',
    url: '/assets/aistudio/_______19__c5fb748b.png',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.3,
    defaultClearcoat: 0.62,
    defaultBumpId: 'alligator-belly',
    defaultBumpScale: 0.024,
  },
  {
    id: 'croc-hornback-dark',
    nameAr: 'هورنباك شوكولاتة',
    category: 'croc',
    url: '/assets/aistudio/425a6e228bdaff5dce032055bdcd7407_6001162e.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.32,
    defaultClearcoat: 0.58,
    defaultBumpId: 'croc-scale',
    defaultBumpScale: 0.03,
  },
  {
    id: 'croc-burgundy-pebble',
    nameAr: 'تمساح مخيّط عنابي',
    category: 'croc',
    url: '/assets/aistudio/da780cc35c486e15dbf67882a052b139_257eeb82.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.42,
    defaultClearcoat: 0.4,
    defaultBumpId: 'croc-scale',
    defaultBumpScale: 0.022,
  },
  {
    id: 'croc-cognac',
    nameAr: 'تمساح كونياك مطفي',
    category: 'croc',
    url: '/assets/aistudio/68b24fab31dc374aed92e78976080fc8_280ff55b.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.54,
    defaultClearcoat: 0.18,
    defaultBumpId: 'croc-scale',
    defaultBumpScale: 0.026,
  },
  {
    id: 'alligator-gloss',
    nameAr: 'تمساح بني لامع',
    category: 'croc',
    url: '/assets/aistudio/8ef7c983a4a646b5603ec75d0e4ea05f_92af0c89.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.25,
    defaultClearcoat: 0.72,
    defaultBumpId: 'alligator-belly',
    defaultBumpScale: 0.03,
  },
  {
    id: 'lizard-cracked',
    nameAr: 'سحلية عنابي معتّق',
    category: 'croc',
    url: '/assets/aistudio/37a47aa26e4f057fc53c42ede33f9f73_2caaddd5.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.48,
    defaultClearcoat: 0.28,
    defaultBumpId: 'croc-scale',
    defaultBumpScale: 0.02,
  },
  {
    id: 'lizard-tile',
    nameAr: 'مربعات جلد هندسية',
    category: 'croc',
    url: '/assets/aistudio/c17061c65d38d5deba161b5139fa93b4_82e2613d.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.45,
    defaultClearcoat: 0.3,
    defaultBumpId: 'wrinkled',
    defaultBumpScale: 0.015,
  },
  {
    id: 'espresso-smooth',
    nameAr: 'إسبريسو ناعم مخيّط',
    category: 'smooth',
    url: '/assets/aistudio/70bf77c4a90314b83189b90eb66a993f_41534e51.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.56,
    defaultClearcoat: 0.14,
    defaultBumpId: 'wrinkled',
    defaultBumpScale: 0.016,
  },
  {
    id: 'espresso-pebble',
    nameAr: 'جلد محبّب فاخر',
    category: 'smooth',
    url: '/assets/aistudio/4eadb079c70148bb3c51c763aafac39e__1__ef98c658.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.62,
    defaultClearcoat: 0.1,
    defaultBumpId: 'wrinkled',
    defaultBumpScale: 0.02,
  },
  {
    id: 'crazy-horse',
    nameAr: 'جلد كريزي هورس معتّق',
    category: 'smooth',
    url: '/assets/aistudio/3c5ca65b0e3915c12f6112659a763a0d_edcb8b65.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.72,
    defaultClearcoat: 0.06,
    defaultBumpId: 'wrinkled',
    defaultBumpScale: 0.018,
  },
  {
    id: 'velvet-plum',
    nameAr: 'شامواه برغندي ناعم',
    category: 'suede',
    url: '/assets/aistudio/97eedbd1517393d597521baf24aedb94_ebefe7bb.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.9,
    defaultClearcoat: 0.0,
    defaultBumpId: 'wrinkled',
    defaultBumpScale: 0.014,
  },
  {
    id: 'nubuck-espresso',
    nameAr: 'نوبوك إسبريسو مطفي',
    category: 'suede',
    url: '/assets/aistudio/d80ca5110fdc7f5a910856f268c4f313__1__b921823c.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.92,
    defaultClearcoat: 0.0,
    defaultBumpId: 'wrinkled',
    defaultBumpScale: 0.014,
  },
  {
    id: 'blush-suede',
    nameAr: 'وردي مغبّر شامواه',
    category: 'suede',
    url: '/assets/aistudio/9c2a84fb4f11ee131d8ce3ccb381a6bb_83dbd427.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.88,
    defaultClearcoat: 0.0,
    defaultBumpId: 'wrinkled',
    defaultBumpScale: 0.012,
  },
  {
    id: 'antique-rose',
    nameAr: 'كتان وردي عتيق',
    category: 'suede',
    url: '/assets/aistudio/88f69c121455484c7e1fcd18d046ec0d_3c0e17ed.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.86,
    defaultClearcoat: 0.0,
    defaultBumpId: 'wrinkled',
    defaultBumpScale: 0.013,
  },
  {
    id: 'python-blush',
    nameAr: 'أفعى بايثون وردي',
    category: 'snake',
    url: '/assets/aistudio/e5fd33b96f633ee89b4a0957bc9d923c_9ba4bed1.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.56,
    defaultClearcoat: 0.16,
    defaultBumpId: 'croc-scale',
    defaultBumpScale: 0.022,
  },
  {
    id: 'python-golden',
    nameAr: 'أفعى بايثون ذهبي',
    category: 'snake',
    url: '/assets/aistudio/cb3cb1cf24d25cf24dd2771adf16b92c_9d2fec7a.jpg',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.54,
    defaultClearcoat: 0.18,
    defaultBumpId: 'croc-scale',
    defaultBumpScale: 0.022,
  },
  {
    id: 'cowhide-fur',
    nameAr: 'فرو بقري مزدوج',
    category: 'fur',
    url: '/assets/aistudio/_______3__d55ed39a_d55ed39a.png',
    defaultTint: '#FFFFFF',
    defaultRoughness: 0.94,
    defaultClearcoat: 0.0,
    defaultBumpId: 'wrinkled',
    defaultBumpScale: 0.01,
  },
];

/**
 * Distinct Book Structure & Ornamentation Presets.
 * Each preset represents a genuinely different book structure, flap layout, closure,
 * or hardware/stitch ornamentation — NOT a color or leather texture duplicate.
 */
export const BOOK_PRESETS: BookStylePreset[] = [
  {
    id: 'traveler-cord-classic',
    nameAr: 'دفتر المسافر',
    subtitleAr: 'رباط مطاطي وحلقات كعب (4 أزواج)',
    thumbnailUrl: '/assets/aistudio/ee53f39b8c4c352a54e485777f9f42f5_a2630e50.jpg',
    accentHex: '#6B2D29',
    structureKind: 'traveler-cord',
    materialLabelAr: 'جلد',
    config: {
      sizePresetId: 'A6',
      widthMm: 118,
      heightMm: 164,
      thicknessMm: 26,
      cornerRoundness: 42,
      flapStyle: 'band_wrap',
      extraFlapEnabled: false,
      openAmount: 0,
      textureUrl: '/assets/aistudio/ee53f39b8c4c352a54e485777f9f42f5_a2630e50.jpg',
      textureId: 'croc-oxblood',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#432024',
      edgeColorHex: '#2B1114',
      bumpUrl: '/assets/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27_f5686f27.jpg',
      bumpId: 'croc-scale',
      bumpScale: 0.025,
      roughness: 0.28,
      clearcoat: 0.65,
      cordEnabled: true,
      cordStyle: 'cord',
      cordColorHex: '#3B181B',
      cordDiameterMm: 2.6,
      strapWidthMm: 15,
      cordOffsetYRatio: 0,
      hardwareFinish: 'gold',
      spineEyeletPairs: 4,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: false,
      stitchColorHex: '#D8AF56',
      paperId: 'cream',
      paperUrl: '/assets/aistudio/paper_cream_9f8a938f.jpg',
      paperEdgeHex: '#EAE0CE',
      deckleEdges: false,
      ribbonEnabled: true,
      ribbonColorHex: '#6B2D29',
    },
  },
  {
    // custom layout from her dieline: back 20 × 26 · spine 4 × 26 · front 20 × 26 · side flap ≈ 13 × 26 cm,
    // 2 mm leather, 2.5 mm cord with the twisted-rope alpha relief repeated along its length
    id: 'custom-dieline-20x26',
    nameAr: 'مخطط خاص 20×26',
    subtitleAr: 'خلفي وأمامي 20×26 · كعب 4 سم · لسان جانبي · خيط 2.5 مم مبروم',
    thumbnailUrl: '/assets/aistudio/68b24fab31dc374aed92e78976080fc8_280ff55b.jpg',
    accentHex: '#1B5E7E',
    structureKind: 'extra-flap',
    materialLabelAr: 'جلد',
    config: {
      sizePresetId: 'A4',
      widthMm: 200,
      heightMm: 260,
      thicknessMm: 40,
      cornerRoundness: 30,
      coverThicknessMm: 2,
      flapStyle: 'band_wrap',
      extraFlapEnabled: true,
      extraFlapMode: 'right',
      extraFlapWidthPct: 65,
      extraFlapCornerMm: 10,
      extraFlapFlarePct: 0,
      extraFlapSuedeVisible: true,
      openAmount: 0,
      textureUrl: '/assets/aistudio/ee53f39b8c4c352a54e485777f9f42f5_a2630e50.jpg',
      textureId: 'croc-oxblood',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#432024',
      edgeColorHex: '#2B1114',
      bumpUrl: '/assets/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27_f5686f27.jpg',
      bumpId: 'croc-scale',
      bumpScale: 0.025,
      roughness: 0.32,
      clearcoat: 0.5,
      cordEnabled: true,
      cordStyle: 'cord',
      cordColorHex: '#3B181B',
      cordDiameterMm: 2.5,
      cordBumpUrl: '/assets/aistudio/twisted-rope-alpha.png',
      cordBumpEnabled: true,
      cordBumpScale: 1.2,
      cordBumpInvert: false,
      cordBumpRepeatByLength: true,
      strapWidthMm: 15,
      cordOffsetYRatio: 0,
      hardwareFinish: 'gold',
      spineEyeletPairs: 0,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: true,
      stitchColorHex: '#EFE2CB',
      paperId: 'cream',
      paperUrl: '/assets/aistudio/paper_cream_9f8a938f.jpg',
      paperEdgeHex: '#EAE0CE',
      deckleEdges: false,
      ribbonEnabled: true,
      ribbonColorHex: '#6B2D29',
    },
  },
  {
    id: 'extra-flap-folio',
    nameAr: 'بقلّاب إضافي',
    subtitleAr: 'غلاف بلسان جانبي متداخل وخياطة',
    thumbnailUrl: '/assets/aistudio/68b24fab31dc374aed92e78976080fc8_280ff55b.jpg',
    accentHex: '#7A4644',
    structureKind: 'extra-flap',
    materialLabelAr: 'جلد',
    config: {
      sizePresetId: 'A6',
      widthMm: 120,
      heightMm: 168,
      thicknessMm: 26,
      cornerRoundness: 46,
      flapStyle: 'band_wrap',
      extraFlapEnabled: true,
      extraFlapMode: 'right',
      extraFlapWidthPct: 68,
      extraFlapCornerMm: 10,
      extraFlapFlarePct: 50,
      extraFlapSuedeVisible: true,
      openAmount: 0,
      textureUrl: '/assets/aistudio/ee53f39b8c4c352a54e485777f9f42f5_a2630e50.jpg',
      textureId: 'croc-oxblood',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#432024',
      edgeColorHex: '#2B1114',
      bumpUrl: '/assets/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27_f5686f27.jpg',
      bumpId: 'croc-scale',
      bumpScale: 0.025,
      roughness: 0.28,
      clearcoat: 0.65,
      cordEnabled: true,
      cordStyle: 'cord',
      cordColorHex: '#3B181B',
      cordDiameterMm: 2.6,
      strapWidthMm: 15,
      cordOffsetYRatio: 0,
      hardwareFinish: 'gold',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: true,
      stitchColorHex: '#D8B38B',
      paperId: 'cream',
      paperUrl: '/assets/aistudio/paper_cream_9f8a938f.jpg',
      paperEdgeHex: '#EAE0CE',
      deckleEdges: false,
      ribbonEnabled: true,
      ribbonColorHex: '#6B2D29',
    },
  },
  {
    id: 'trifold-wrap-folio',
    nameAr: 'ثلاثي الطيّات',
    subtitleAr: 'لسان التفاف كامل ثلاثي الألواح',
    thumbnailUrl: '/assets/aistudio/97eedbd1517393d597521baf24aedb94_ebefe7bb.jpg',
    accentHex: '#622B24',
    structureKind: 'trifold-wrap',
    materialLabelAr: 'جلد',
    config: {
      sizePresetId: 'A5',
      widthMm: 146,
      heightMm: 204,
      thicknessMm: 29,
      cornerRoundness: 52,
      flapStyle: 'trifold_wrap',
      extraFlapEnabled: true,
      extraFlapMode: 'wrap_over',
      extraFlapWidthPct: 85,
      extraFlapCornerMm: 12,
      extraFlapFlarePct: 50,
      extraFlapSuedeVisible: true,
      openAmount: 0,
      textureUrl: '/assets/aistudio/97eedbd1517393d597521baf24aedb94_ebefe7bb.jpg',
      textureId: 'velvet-plum',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#462630',
      edgeColorHex: '#28131A',
      bumpUrl: '/assets/aistudio/60e6f202c1f5af6c4a1dafc919aedfdd_29039268_29039268.jpg',
      bumpId: 'wrinkled',
      bumpScale: 0.014,
      roughness: 0.88,
      clearcoat: 0.0,
      cordEnabled: true,
      cordStyle: 'cord',
      cordColorHex: '#524B3F',
      cordDiameterMm: 2.8,
      strapWidthMm: 16,
      cordOffsetYRatio: 0,
      hardwareFinish: 'gold',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: false,
      stitchColorHex: '#BA8587',
      paperId: 'handmade-ivory',
      paperUrl: '/assets/aistudio/image_bef0f9a4_bef0f9a4.png',
      paperEdgeHex: '#E5DBCA',
      deckleEdges: false,
      ribbonEnabled: true,
      ribbonColorHex: '#622B24',
    },
  },
  {
    id: 'top-flap-envelope',
    nameAr: 'بقلّاب علوي',
    subtitleAr: 'حافظة بلسان علوي مطوي وخياطة',
    thumbnailUrl: '/assets/aistudio/70bf77c4a90314b83189b90eb66a993f_41534e51.jpg',
    accentHex: '#442B27',
    structureKind: 'top-flap',
    materialLabelAr: 'جلد',
    config: {
      sizePresetId: 'A6',
      widthMm: 120,
      heightMm: 166,
      thicknessMm: 25,
      cornerRoundness: 44,
      flapStyle: 'band_wrap',
      extraFlapEnabled: true,
      extraFlapMode: 'top',
      extraFlapWidthPct: 45,
      extraFlapCornerMm: 14,
      extraFlapFlarePct: 35,
      extraFlapSuedeVisible: true,
      openAmount: 0,
      textureUrl: '/assets/aistudio/ee53f39b8c4c352a54e485777f9f42f5_a2630e50.jpg',
      textureId: 'croc-oxblood',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#432024',
      edgeColorHex: '#2B1114',
      bumpUrl: '/assets/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27_f5686f27.jpg',
      bumpId: 'croc-scale',
      bumpScale: 0.025,
      roughness: 0.28,
      clearcoat: 0.65,
      cordEnabled: true,
      cordStyle: 'cord',
      cordColorHex: '#3B181B',
      cordDiameterMm: 2.5,
      strapWidthMm: 15,
      cordOffsetYRatio: 0,
      hardwareFinish: 'gold',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: true,
      stitchColorHex: '#D8AF56',
      paperId: 'cream',
      paperUrl: '/assets/aistudio/paper_cream_9f8a938f.jpg',
      paperEdgeHex: '#EAE0CE',
      deckleEdges: false,
      ribbonEnabled: true,
      ribbonColorHex: '#6B2D29',
    },
  },
  {
    id: 'wide-strap-wrap',
    nameAr: 'كتاب الحزام',
    subtitleAr: 'حزام جلدي عريض وخياطة محيطية',
    thumbnailUrl: '/assets/aistudio/d80ca5110fdc7f5a910856f268c4f313__1__b921823c.jpg',
    accentHex: '#442B27',
    structureKind: 'wide-strap',
    materialLabelAr: 'جلد',
    config: {
      sizePresetId: 'A5',
      widthMm: 140,
      heightMm: 196,
      thicknessMm: 28,
      cornerRoundness: 46,
      flapStyle: 'band_wrap',
      extraFlapEnabled: false,
      openAmount: 0,
      textureUrl: '/assets/aistudio/d80ca5110fdc7f5a910856f268c4f313__1__b921823c.jpg',
      textureId: 'nubuck-espresso',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#3B2823',
      edgeColorHex: '#211512',
      bumpUrl: '/assets/aistudio/60e6f202c1f5af6c4a1dafc919aedfdd_29039268_29039268.jpg',
      bumpId: 'wrinkled',
      bumpScale: 0.015,
      roughness: 0.88,
      clearcoat: 0.02,
      cordEnabled: true,
      cordStyle: 'wide-strap',
      cordColorHex: '#3D241E',
      cordDiameterMm: 2.2,
      strapWidthMm: 18,
      cordOffsetYRatio: 0,
      hardwareFinish: 'bronze',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: true,
      stitchColorHex: '#9C7A65',
      paperId: 'antique',
      paperUrl: '/assets/aistudio/paper_antique_36d6f522.jpg',
      paperEdgeHex: '#DAC8A8',
      deckleEdges: false,
      ribbonEnabled: true,
      ribbonColorHex: '#75433D',
    },
  },
  {
    id: 'double-cord-stitched',
    nameAr: 'مخيط برباط مزدوج',
    subtitleAr: 'خياطة يدوية محيطية ورباط مزدوج',
    thumbnailUrl: '/assets/aistudio/68b24fab31dc374aed92e78976080fc8_280ff55b.jpg',
    accentHex: '#8E594E',
    structureKind: 'double-cord',
    materialLabelAr: 'جلد',
    config: {
      sizePresetId: 'A6',
      widthMm: 122,
      heightMm: 170,
      thicknessMm: 26,
      cornerRoundness: 44,
      flapStyle: 'band_wrap',
      extraFlapEnabled: false,
      openAmount: 0,
      textureUrl: '/assets/aistudio/68b24fab31dc374aed92e78976080fc8_280ff55b.jpg',
      textureId: 'croc-cognac',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#5C3B28',
      edgeColorHex: '#3A2315',
      bumpUrl: '/assets/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27_f5686f27.jpg',
      bumpId: 'croc-scale',
      bumpScale: 0.026,
      roughness: 0.52,
      clearcoat: 0.22,
      cordEnabled: true,
      cordStyle: 'double-cord',
      cordColorHex: '#683F26',
      cordDiameterMm: 2.6,
      strapWidthMm: 16,
      cordOffsetYRatio: 0.02,
      hardwareFinish: 'bronze',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: true,
      stitchColorHex: '#D8B38B',
      paperId: 'cream',
      paperUrl: '/assets/aistudio/paper_cream_9f8a938f.jpg',
      paperEdgeHex: '#EAE0CE',
      deckleEdges: false,
      ribbonEnabled: true,
      ribbonColorHex: '#8E594E',
    },
  },
  {
    id: 'tab-buckle-deckle',
    nameAr: 'بلسان وإبزيم',
    subtitleAr: 'لسان إغلاق بإبزيم وحواف ورق طبيعية',
    thumbnailUrl: '/assets/aistudio/3c5ca65b0e3915c12f6112659a763a0d_edcb8b65.jpg',
    accentHex: '#75433D',
    structureKind: 'tab-buckle',
    materialLabelAr: 'جلد',
    config: {
      sizePresetId: 'A5',
      widthMm: 144,
      heightMm: 200,
      thicknessMm: 31,
      cornerRoundness: 38,
      flapStyle: 'tab_buckle',
      extraFlapEnabled: false,
      openAmount: 0,
      textureUrl: '/assets/aistudio/3c5ca65b0e3915c12f6112659a763a0d_edcb8b65.jpg',
      textureId: 'crazy-horse',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#472B1F',
      edgeColorHex: '#28160F',
      bumpUrl: '/assets/aistudio/60e6f202c1f5af6c4a1dafc919aedfdd_29039268_29039268.jpg',
      bumpId: 'wrinkled',
      bumpScale: 0.022,
      roughness: 0.78,
      clearcoat: 0.05,
      cordEnabled: true,
      cordStyle: 'wide-strap',
      cordColorHex: '#522E1E',
      cordDiameterMm: 2.5,
      strapWidthMm: 20,
      cordOffsetYRatio: 0,
      hardwareFinish: 'bronze',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: true,
      stitchColorHex: '#CBB99F',
      paperId: 'kraft-flecked',
      paperUrl: '/assets/aistudio/image_99a4b8e6_99a4b8e6.png',
      paperEdgeHex: '#D8CCBA',
      deckleEdges: true,
      ribbonEnabled: true,
      ribbonColorHex: '#75433D',
    },
  },
  {
    id: 'riveted-eyelets-journal',
    nameAr: 'مرصّع بمسامير',
    subtitleAr: 'مسامير زوايا معدنية و6 حلقات كعب',
    thumbnailUrl: '/assets/aistudio/70bf77c4a90314b83189b90eb66a993f_41534e51.jpg',
    accentHex: '#2B1815',
    structureKind: 'riveted-eyelets',
    materialLabelAr: 'جلد',
    config: {
      sizePresetId: 'A6',
      widthMm: 118,
      heightMm: 164,
      thicknessMm: 27,
      cornerRoundness: 32,
      flapStyle: 'band_wrap',
      extraFlapEnabled: false,
      openAmount: 0,
      textureUrl: '/assets/aistudio/70bf77c4a90314b83189b90eb66a993f_41534e51.jpg',
      textureId: 'espresso-smooth',
      coverColorHex: '#4B484A',
      suedeColorHex: '#242224',
      edgeColorHex: '#151315',
      bumpUrl: '/assets/aistudio/60e6f202c1f5af6c4a1dafc919aedfdd_29039268_29039268.jpg',
      bumpId: 'wrinkled',
      bumpScale: 0.015,
      roughness: 0.48,
      clearcoat: 0.22,
      cordEnabled: true,
      cordStyle: 'cord',
      cordColorHex: '#1E1D1E',
      cordDiameterMm: 2.8,
      strapWidthMm: 15,
      cordOffsetYRatio: 0,
      hardwareFinish: 'silver',
      spineEyeletPairs: 6,
      rivetsEnabled: true,
      brassPlateEnabled: false,
      stitchEnabled: false,
      stitchColorHex: '#CFD4DA',
      paperId: 'white',
      paperUrl: '/assets/aistudio/paper_white_5bf16778.jpg',
      paperEdgeHex: '#EFECE6',
      deckleEdges: false,
      ribbonEnabled: true,
      ribbonColorHex: '#333033',
    },
  },

  // ── 1 Representative Standard OBJ Shelf-Book (duplicate color/texture clones removed) ──
  {
    id: 'obj-shelf-book',
    nameAr: 'كتاب الرف الجاهز',
    subtitleAr: 'هيكل كتاب قياسي جاهز (OBJ)',
    thumbnailUrl: '/assets/aistudio/ee53f39b8c4c352a54e485777f9f42f5_a2630e50.jpg',
    accentHex: '#6B2D29',
    modelCategory: 'obj',
    structureKind: 'obj-shelf',
    materialLabelAr: 'OBJ',
    config: {
      objModelKey: 'book_khatma_1_shelf_book',
      preserveOriginalMaterials: false,
      sizePresetId: 'A6',
      widthMm: 118,
      heightMm: 164,
      thicknessMm: 26,
      cornerRoundness: 40,
      flapStyle: 'band_wrap',
      openAmount: 0,
      textureUrl: '/assets/aistudio/ee53f39b8c4c352a54e485777f9f42f5_a2630e50.jpg',
      textureId: 'croc-oxblood',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#432024',
      edgeColorHex: '#2B1114',
      bumpUrl: '/assets/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27_f5686f27.jpg',
      bumpId: 'croc-scale',
      bumpScale: 0.024,
      roughness: 0.36,
      clearcoat: 0.45,
      cordEnabled: true,
      cordStyle: 'cord',
      cordColorHex: '#3B181B',
      cordDiameterMm: 2.5,
      strapWidthMm: 15,
      cordOffsetYRatio: 0,
      hardwareFinish: 'gold',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: false,
      stitchColorHex: '#EFE2CB',
      paperId: 'cream',
      paperUrl: '/assets/aistudio/paper_cream_9f8a938f.jpg',
      paperEdgeHex: '#E8DAC2',
      deckleEdges: false,
      ribbonEnabled: false,
      ribbonColorHex: '#6B2D29',
    },
  },

  // ── 3 Distinct High-Detail Imported OBJ Structures ──
  {
    id: 'obj-traveler-pen',
    nameAr: 'رحّال بقلم',
    subtitleAr: 'هيكل تفصيلي ثلاثي الطي مع حامل قلم',
    thumbnailUrl: '/assets/aistudio/68b24fab31dc374aed92e78976080fc8_280ff55b.jpg',
    accentHex: '#6E4735',
    modelCategory: 'obj-large',
    structureKind: 'obj-pen',
    materialLabelAr: 'HD',
    config: {
      objModelKey: 'book_traveler_pen_1_notebook',
      preserveOriginalMaterials: false,
      sizePresetId: 'A5',
      widthMm: 148,
      heightMm: 210,
      thicknessMm: 28,
      cornerRoundness: 38,
      flapStyle: 'trifold_wrap',
      openAmount: 0,
      textureUrl: '/assets/aistudio/68b24fab31dc374aed92e78976080fc8_280ff55b.jpg',
      textureId: 'croc-cognac',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#472B1F',
      edgeColorHex: '#28160F',
      bumpUrl: '/assets/aistudio/60e6f202c1f5af6c4a1dafc919aedfdd_29039268_29039268.jpg',
      bumpId: 'wrinkled',
      bumpScale: 0.02,
      roughness: 0.58,
      clearcoat: 0.14,
      cordEnabled: true,
      cordStyle: 'cord',
      cordColorHex: '#3B2318',
      cordDiameterMm: 2.6,
      strapWidthMm: 16,
      cordOffsetYRatio: 0,
      hardwareFinish: 'bronze',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: false,
      stitchColorHex: '#EFE2CB',
      paperId: 'cream',
      paperUrl: '/assets/aistudio/paper_cream_9f8a938f.jpg',
      paperEdgeHex: '#E8DAC2',
      deckleEdges: false,
      ribbonEnabled: false,
      ribbonColorHex: '#6E4735',
    },
  },
  {
    id: 'obj-laced-flap-pen',
    nameAr: 'لسان مشدود وقلم',
    subtitleAr: 'هيكل بأربطة متقاطعة ولسان وقلم',
    thumbnailUrl: '/assets/aistudio/3c5ca65b0e3915c12f6112659a763a0d_edcb8b65.jpg',
    accentHex: '#7A4338',
    modelCategory: 'obj-large',
    structureKind: 'obj-laced-pen',
    materialLabelAr: 'HD',
    config: {
      objModelKey: 'book_laced_flap_pen',
      preserveOriginalMaterials: false,
      sizePresetId: 'A5',
      widthMm: 148,
      heightMm: 210,
      thicknessMm: 30,
      cornerRoundness: 38,
      flapStyle: 'trifold_wrap',
      openAmount: 0,
      textureUrl: '/assets/aistudio/3c5ca65b0e3915c12f6112659a763a0d_edcb8b65.jpg',
      textureId: 'crazy-horse',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#472B1F',
      edgeColorHex: '#28160F',
      bumpUrl: '/assets/aistudio/60e6f202c1f5af6c4a1dafc919aedfdd_29039268_29039268.jpg',
      bumpId: 'wrinkled',
      bumpScale: 0.02,
      roughness: 0.68,
      clearcoat: 0.08,
      cordEnabled: true,
      cordStyle: 'cord',
      cordColorHex: '#4F291E',
      cordDiameterMm: 2.6,
      strapWidthMm: 16,
      cordOffsetYRatio: 0,
      hardwareFinish: 'bronze',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: false,
      stitchColorHex: '#EFE2CB',
      paperId: 'handmade-ivory',
      paperUrl: '/assets/aistudio/image_bef0f9a4_bef0f9a4.png',
      paperEdgeHex: '#E5DBCA',
      deckleEdges: true,
      ribbonEnabled: false,
      ribbonColorHex: '#7A4338',
    },
  },
  {
    id: 'obj-deckle-grimoire',
    nameAr: 'مخطوطة أثرية',
    subtitleAr: 'هيكل مجلّد سميك بحواف ورق طبيعية',
    thumbnailUrl: '/assets/aistudio/425a6e228bdaff5dce032055bdcd7407_6001162e.jpg',
    accentHex: '#63412B',
    modelCategory: 'obj-large',
    structureKind: 'obj-grimoire',
    materialLabelAr: 'HD',
    config: {
      objModelKey: 'book_deckle_grimoire',
      preserveOriginalMaterials: false,
      sizePresetId: 'A5',
      widthMm: 148,
      heightMm: 210,
      thicknessMm: 32,
      cornerRoundness: 38,
      flapStyle: 'tab_buckle',
      openAmount: 0,
      textureUrl: '/assets/aistudio/425a6e228bdaff5dce032055bdcd7407_6001162e.jpg',
      textureId: 'croc-hornback-dark',
      coverColorHex: '#FFFFFF',
      suedeColorHex: '#3E271D',
      edgeColorHex: '#24160F',
      bumpUrl: '/assets/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27_f5686f27.jpg',
      bumpId: 'croc-scale',
      bumpScale: 0.024,
      roughness: 0.44,
      clearcoat: 0.3,
      cordEnabled: true,
      cordStyle: 'wide-strap',
      cordColorHex: '#522E1E',
      cordDiameterMm: 2.5,
      strapWidthMm: 18,
      cordOffsetYRatio: 0,
      hardwareFinish: 'bronze',
      spineEyeletPairs: 2,
      rivetsEnabled: false,
      brassPlateEnabled: false,
      stitchEnabled: false,
      stitchColorHex: '#CBB99F',
      paperId: 'kraft-flecked',
      paperUrl: '/assets/aistudio/image_99a4b8e6_99a4b8e6.png',
      paperEdgeHex: '#D8CCBA',
      deckleEdges: true,
      ribbonEnabled: false,
      ribbonColorHex: '#63412B',
    },
  },
];

export function createConfigFromPreset(preset: BookStylePreset): BookConfig {
  return {
    presetId: preset.id,
    nameAr: preset.nameAr,
    textureEnabled: true,
    alphaEnabled: true,
    reliefGlossEnabled: true,
    smartTransitionShading: true,
    transitionShadowStrength: 0.65,
    transitionWidth: 6.8,
    extraFlapMode: 'right',
    extraFlapWidthPct: 68,
    extraFlapCornerMm: 10,
    extraFlapFlarePct: 50,
    extraFlapSuedeVisible: true,
    bumpRepeat: 1.0,
    bumpInvert: false,
    reliefUpper: 1.0,
    reliefLower: -1.0,
    reliefDomeCurve: 0.55,
    reliefEdgeFlexibility: 0.35,
    reliefGlossIntensityPct: 55,
    reliefRimLightPct: 60,
    reliefDepthMm: 0.5,
    colorLayerMaxHeight: 1.0,
    colorLayerMinHeight: -0.5,
    suedeTextureEnabled: true,
    suedeGrainEnabled: true,
    suedeDarknessPct: 15,
    suedeContrastPct: 100,
    extraReliefLayers: [],
    overlayLayerEnabled: false,
    overlayLayerUrl: '/assets/aistudio/________ea5ad0ee.png',
    overlayBlendMode: 'deep',
    overlayLayerOpacity: 65,
    spineElasticBandsEnabled: true,
    cordTextureEnabled: true,
    cordBumpEnabled: true,
    cordBumpScale: 0.7,
    cordBumpInvert: false,
    cordHeightOffsetMm: 0,
    ...preset.config,
  };
}

/**
 * Switch book structure & ornamentation (shape, flaps, closures, eyelets, rivets, stitching, deckle edges)
 * while preserving the user's current leather color, texture, relief layers, and inner lining.
 */
export function applyStructurePreset(current: BookConfig, preset: BookStylePreset): BookConfig {
  const next = preset.config;
  return {
    ...current,
    presetId: preset.id,
    nameAr: preset.nameAr,
    objModelKey: next.objModelKey,
    preserveOriginalMaterials: next.objModelKey ? false : undefined,
    sizePresetId: next.sizePresetId,
    widthMm: next.widthMm,
    heightMm: next.heightMm,
    thicknessMm: next.thicknessMm,
    cornerRoundness: next.cornerRoundness,
    flapStyle: next.flapStyle,
    extraFlapEnabled: Boolean(next.extraFlapEnabled),
    extraFlapMode: next.extraFlapMode ?? 'right',
    extraFlapWidthPct: next.extraFlapWidthPct ?? 68,
    extraFlapCornerMm: next.extraFlapCornerMm ?? 10,
    extraFlapFlarePct: next.extraFlapFlarePct ?? 50,
    extraFlapSuedeVisible: next.extraFlapSuedeVisible ?? true,
    cordEnabled: next.cordEnabled,
    cordStyle: next.cordStyle,
    cordDiameterMm: next.cordDiameterMm,
    strapWidthMm: next.strapWidthMm,
    cordOffsetYRatio: next.cordOffsetYRatio,
    spineEyeletPairs: next.spineEyeletPairs,
    rivetsEnabled: next.rivetsEnabled,
    brassPlateEnabled: next.brassPlateEnabled,
    stitchEnabled: next.stitchEnabled,
    deckleEdges: next.deckleEdges,
    ribbonEnabled: next.ribbonEnabled,
    // a layout that names its own leather thickness / cord relief brings them along
    ...(next.coverThicknessMm !== undefined ? { coverThicknessMm: next.coverThicknessMm } : {}),
    ...(next.cordBumpUrl
      ? {
          cordBumpUrl: next.cordBumpUrl,
          cordBumpEnabled: next.cordBumpEnabled ?? true,
          cordBumpScale: next.cordBumpScale ?? current.cordBumpScale,
          cordBumpInvert: next.cordBumpInvert ?? false,
          cordBumpRepeatByLength: Boolean(next.cordBumpRepeatByLength),
        }
      : { cordBumpRepeatByLength: false }),
  };
}

