export interface LeatherPalette {
  id: 'rose' | 'tan' | 'emerald' | 'charcoal';
  nameAr: string;
  subtitleAr: string;
  swatchHex: string;
  heartHex: string;
  heartDarkHex: string;
  edgeHex: string;
  beadHex: string;
  calligraphyHex: string;
  stitchHex: string;
  skylinePrimaryHex: string;
  skylineSecondaryHex: string;
  skylineBaseHex: string;
  skylineLineHex: string;
  defaultMetal: MetalId;
}

export type MaterialEdition = 'leather' | 'metal';

export type MetalId =
  | 'gold'
  | 'gold-satin'
  | 'rose-gold'
  | 'silver'
  | 'silver-brushed'
  | 'brass';

export interface MetalPreset {
  id: MetalId;
  nameAr: string;
  swatchHex: string;
  colorHex: string;
  metalness: number;
  roughness: number;
  family: 'gold' | 'silver';
}

export interface MetalBodyPalette {
  id: 'gold-21' | 'silver-925' | 'gold-silver-duo' | 'rose-silver-duo';
  nameAr: string;
  subtitleAr: string;
  swatchHex: string;
  swatchSecondaryHex: string;
  backPlateHex: string;
  heartScallopHex: string;
  heartPuffHex: string;
  edgeHex: string;
  beadHex: string;
  calligraphyHex: string;
  stitchHex: string;
  skylinePrimaryHex: string;
  skylineSecondaryHex: string;
  skylineBaseHex: string;
  skylineLineHex: string;
  defaultMetal: MetalId;
  bodyMetalness: number;
  bodyRoughness: number;
}

export interface RenderShot {
  id: string;
  paletteId?: LeatherPalette['id'];
  titleAr: string;
  captionAr: string;
  aspect: 'portrait' | 'landscape';
  src: string;
  fileName: string;
  supportsCompare: boolean;
}

export const ORIGINAL_REFERENCE_SRC =
  '/assets/aistudio/04544173ef89957891c92b0e61c83dd4_b609d690.jpg';

export const LEATHER_PALETTES: LeatherPalette[] = [
  {
    id: 'rose',
    nameAr: 'وردي مغبّر',
    subtitleAr: 'مطابق للون التصميم الأصلي مع رمادي حمامي',
    swatchHex: '#C57F8B',
    heartHex: '#C98591',
    heartDarkHex: '#A65D6A',
    edgeHex: '#7D3F4B',
    beadHex: '#8E4352',
    calligraphyHex: '#F3EFEA',
    stitchHex: '#8B4251',
    skylinePrimaryHex: '#A4A7AB',
    skylineSecondaryHex: '#E5CBD0',
    skylineBaseHex: '#7D8186',
    skylineLineHex: '#6F5D63',
    defaultMetal: 'gold',
  },
  {
    id: 'tan',
    nameAr: 'جملي طبيعي',
    subtitleAr: 'جلد مدبوغ نباتياً بدرجات الرمل والعاج',
    swatchHex: '#BC773B',
    heartHex: '#C17B3E',
    heartDarkHex: '#945622',
    edgeHex: '#5A3213',
    beadHex: '#7B461D',
    calligraphyHex: '#F6EFE3',
    stitchHex: '#EFE2CB',
    skylinePrimaryHex: '#CBB99F',
    skylineSecondaryHex: '#EFE5D6',
    skylineBaseHex: '#9B8265',
    skylineLineHex: '#6B553E',
    defaultMetal: 'brass',
  },
  {
    id: 'emerald',
    nameAr: 'أخضر ملكي',
    subtitleAr: 'إصدار تراثي بجلد زمردي وتفاصيل شامبانيا',
    swatchHex: '#184F3F',
    heartHex: '#1A5443',
    heartDarkHex: '#113A2E',
    edgeHex: '#0C281F',
    beadHex: '#BFA46E',
    calligraphyHex: '#EAE0C9',
    stitchHex: '#DECBA1',
    skylinePrimaryHex: '#BEB9AF',
    skylineSecondaryHex: '#EEECE5',
    skylineBaseHex: '#9B9589',
    skylineLineHex: '#5B564D',
    defaultMetal: 'gold',
  },
  {
    id: 'charcoal',
    nameAr: 'فحمي ليلي',
    subtitleAr: 'جلد داكن فاخر مع بروز فضي وحواف مصقولة',
    swatchHex: '#33363C',
    heartHex: '#373A41',
    heartDarkHex: '#23252A',
    edgeHex: '#151619',
    beadHex: '#A7B0BC',
    calligraphyHex: '#EAECEF',
    stitchHex: '#C7CCD4',
    skylinePrimaryHex: '#707680',
    skylineSecondaryHex: '#C9CDD3',
    skylineBaseHex: '#4C5159',
    skylineLineHex: '#2D3036',
    defaultMetal: 'silver',
  },
];

export const METAL_PRESETS: MetalPreset[] = [
  {
    id: 'gold',
    nameAr: 'ذهبي 21 لامع',
    swatchHex: '#E5C158',
    colorHex: '#E8C560',
    metalness: 0.98,
    roughness: 0.14,
    family: 'gold',
  },
  {
    id: 'gold-satin',
    nameAr: 'ذهبي مطفي',
    swatchHex: '#D4B475',
    colorHex: '#D9BC7E',
    metalness: 0.95,
    roughness: 0.28,
    family: 'gold',
  },
  {
    id: 'rose-gold',
    nameAr: 'ذهب وردي 18',
    swatchHex: '#DDA18C',
    colorHex: '#E2A894',
    metalness: 0.97,
    roughness: 0.18,
    family: 'gold',
  },
  {
    id: 'silver',
    nameAr: 'فضة 925 لامعة',
    swatchHex: '#D8DCE2',
    colorHex: '#E1E5EA',
    metalness: 0.99,
    roughness: 0.12,
    family: 'silver',
  },
  {
    id: 'silver-brushed',
    nameAr: 'فضة مصقولة',
    swatchHex: '#BFC5CE',
    colorHex: '#C7CDD6',
    metalness: 0.95,
    roughness: 0.29,
    family: 'silver',
  },
  {
    id: 'brass',
    nameAr: 'نحاسي معتّق',
    swatchHex: '#9A844C',
    colorHex: '#A38B50',
    metalness: 0.92,
    roughness: 0.34,
    family: 'gold',
  },
];

export const METAL_BODY_PALETTES: MetalBodyPalette[] = [
  {
    id: 'gold-21',
    nameAr: 'ذهب أصفر 21',
    subtitleAr: 'ميدالية ذهب كامل مصقول بتباين ساتان وحفر بارز',
    swatchHex: '#E5C158',
    swatchSecondaryHex: '#B68A2E',
    backPlateHex: '#9C7628',
    heartScallopHex: '#CFA544',
    heartPuffHex: '#E8C668',
    edgeHex: '#8E681E',
    beadHex: '#FFF0B8',
    calligraphyHex: '#7A5414',
    stitchHex: '#F3D98B',
    skylinePrimaryHex: '#C29A3E',
    skylineSecondaryHex: '#EFD584',
    skylineBaseHex: '#A67F2D',
    skylineLineHex: '#6E4C14',
    defaultMetal: 'gold',
    bodyMetalness: 0.97,
    bodyRoughness: 0.2,
  },
  {
    id: 'silver-925',
    nameAr: 'فضة 925',
    subtitleAr: 'ميدالية فضة استرليني مصقولة بدرجات الروديوم المصفرّ والمطفّى',
    swatchHex: '#DCE0E6',
    swatchSecondaryHex: '#8E96A3',
    backPlateHex: '#8B93A0',
    heartScallopHex: '#B9C0CB',
    heartPuffHex: '#E2E6EC',
    edgeHex: '#6E7682',
    beadHex: '#F5F7FA',
    calligraphyHex: '#4F5763',
    stitchHex: '#EDF0F5',
    skylinePrimaryHex: '#A6AEBA',
    skylineSecondaryHex: '#E5E9F0',
    skylineBaseHex: '#818996',
    skylineLineHex: '#4A515C',
    defaultMetal: 'silver',
    bodyMetalness: 0.98,
    bodyRoughness: 0.17,
  },
  {
    id: 'gold-silver-duo',
    nameAr: 'ذهب × فضة ثنائي',
    subtitleAr: 'قاعدة وإطار فضة 925 مع قلب ومعالم من الذهب عيار 21',
    swatchHex: '#E5C158',
    swatchSecondaryHex: '#CBD1DA',
    backPlateHex: '#939BA8',
    heartScallopHex: '#C9D0DA',
    heartPuffHex: '#E6C25F',
    edgeHex: '#7A828F',
    beadHex: '#F4F7FA',
    calligraphyHex: '#7D5817',
    stitchHex: '#F4DB96',
    skylinePrimaryHex: '#BFC6D1',
    skylineSecondaryHex: '#E9CA70',
    skylineBaseHex: '#8D96A3',
    skylineLineHex: '#59606B',
    defaultMetal: 'gold',
    bodyMetalness: 0.97,
    bodyRoughness: 0.18,
  },
  {
    id: 'rose-silver-duo',
    nameAr: 'ذهب وردي × فضة',
    subtitleAr: 'قلب ذهب وردي 18 قيراطاً متناغم مع معالم فضة استرليني مصقولة',
    swatchHex: '#E2A894',
    swatchSecondaryHex: '#CFD4DC',
    backPlateHex: '#9A8482',
    heartScallopHex: '#C78A78',
    heartPuffHex: '#E6B2A0',
    edgeHex: '#8C6255',
    beadHex: '#F6E0D6',
    calligraphyHex: '#704338',
    stitchHex: '#F2CEC0',
    skylinePrimaryHex: '#BDC4CE',
    skylineSecondaryHex: '#E6EBF1',
    skylineBaseHex: '#8E95A0',
    skylineLineHex: '#545B66',
    defaultMetal: 'rose-gold',
    bodyMetalness: 0.97,
    bodyRoughness: 0.19,
  },
];

export const RENDER_SHOTS: RenderShot[] = [
  {
    id: 'rose-hero',
    paletteId: 'rose',
    titleAr: 'الوردي المغبّر — النسخة المطابقة',
    captionAr:
      'تحويل مباشر للقلب المطرز ومعالم المملكة إلى جلد طبيعي محبب منتفخ، بخط عربي بارز وإكسسوارات ذهبية مطفية.',
    aspect: 'portrait',
    src: '/src/assets/images/leather_keychain_rose_hero_1797730509524.jpg',
    fileName: 'keychain-leather-rose-3d.jpg',
    supportsCompare: true,
  },
  {
    id: 'saddle-tan',
    paletteId: 'tan',
    titleAr: 'الجملي الطبيعي — دباغة نباتية',
    captionAr:
      'جلد كونياك دافئ بخياطة سرجية عاجية وحواف مصقولة بنية داكنة مع حلقة نحاس معتّق.',
    aspect: 'portrait',
    src: '/src/assets/images/leather_keychain_saddle_tan_1797730509981.jpg',
    fileName: 'keychain-leather-tan-3d.jpg',
    supportsCompare: true,
  },
  {
    id: 'emerald-heritage',
    paletteId: 'emerald',
    titleAr: 'الأخضر الملكي — إصدار التراث',
    captionAr:
      'قلب من الجلد الزمردي المحبب مع خط شامبانيا بارز وأفق معالم بدرجات الحجر والعاج.',
    aspect: 'portrait',
    src: '/src/assets/images/leather_keychain_emerald_1797730510717.jpg',
    fileName: 'keychain-leather-emerald-3d.jpg',
    supportsCompare: true,
  },
  {
    id: 'macro-angle',
    titleAr: 'لقطة ماكرو للعمق والطبقات',
    captionAr:
      'زاوية ثلاثة أرباع تُبرز سماكة 5 مم (0.5 سم) للطبقات الجلدية المتدرجة، الحواف المصقولة يدوياً، وبروز الخط العربي تحت الإضاءة الجانبية.',
    aspect: 'landscape',
    src: '/src/assets/images/leather_keychain_macro_angle_1797730510532.jpg',
    fileName: 'keychain-leather-macro-angle.jpg',
    supportsCompare: false,
  },
];

export type CameraPresetId = 'front' | 'angle' | 'side' | 'detail' | 'back';

export const CAMERA_PRESETS: Array<{
  id: CameraPresetId;
  labelAr: string;
  position: [number, number, number];
  target: [number, number, number];
}> = [
  { id: 'front', labelAr: 'أمامي', position: [0, 0.55, 11.4], target: [0, 0.5, 0] },
  { id: 'angle', labelAr: 'زاوية 3D', position: [5.2, 2.2, 9.4], target: [0, 0.45, 0] },
  { id: 'side', labelAr: 'جانبي 5 مم', position: [10.4, 0.4, 0.7], target: [0, 0.45, 0] },
  { id: 'detail', labelAr: 'تفاصيل الخط', position: [-1.4, 1.3, 5.1], target: [0, 0.55, 0.15] },
  { id: 'back', labelAr: 'الخلف', position: [0.4, 0.55, -11.2], target: [0, 0.5, 0] },
];

export type StrapStyleId =
  | 'clasp'
  | 'luggage-loop'
  | 'keyhole-wide'
  | 'tapered-knot'
  | 'round-chain';

export interface StrapStyleOption {
  id: StrapStyleId;
  nameAr: string;
  shortAr: string;
  descriptionAr: string;
  previewSrc?: string;
}

export interface StrapDimensions {
  /** Length of the narrow stretchable band segment in millimeters (unbounded > 0). */
  lengthMm: number;
  /** Width of the narrow band cross-section in millimeters (unbounded > 0). */
  widthMm: number;
  /** Leather thickness of the narrow band in millimeters (unbounded > 0). */
  thicknessMm: number;
  /** Metal keyring radius in millimeters (clasp mode only, unbounded > 0). */
  metalRadiusMm: number;
}

export const DEFAULT_STRAP_DIMS: Record<StrapStyleId, StrapDimensions> = {
  'clasp': { lengthMm: 12.5, widthMm: 8.2, thicknessMm: 1.2, metalRadiusMm: 18 },
  'luggage-loop': { lengthMm: 25, widthMm: 4.5, thicknessMm: 1.1, metalRadiusMm: 18 },
  'keyhole-wide': { lengthMm: 20, widthMm: 13, thicknessMm: 1.3, metalRadiusMm: 18 },
  'tapered-knot': { lengthMm: 25.5, widthMm: 6.5, thicknessMm: 1.2, metalRadiusMm: 18 },
  'round-chain': { lengthMm: 34, widthMm: 9.5, thicknessMm: 1.9, metalRadiusMm: 10.5 },
};

export const STRAP_REFERENCE_SKETCH_SRC = '/assets/aistudio/image_04a943cf.png';

export const STRAP_STYLES: StrapStyleOption[] = [
  {
    id: 'clasp',
    nameAr: 'مشبك وحلقة معدنية',
    shortAr: 'مشبك معدني',
    descriptionAr: 'عروة جلدية قصيرة ببرشام معدني مع حلقة مفاتيح مزدوجة ومشبك دوّار.',
  },
  {
    id: 'luggage-loop',
    nameAr: 'رأس مشقوق متداخل',
    shortAr: 'رأس مشقوق',
    descriptionAr: 'شريط جلدي رفيع مخيّط برأس عريض مشقوق وطرف (A) يتداخل لإغلاق ذاتي بدون معدن.',
    previewSrc: STRAP_REFERENCE_SKETCH_SRC,
  },
  {
    id: 'keyhole-wide',
    nameAr: 'رأس فتحة عريض',
    shortAr: 'فتحة عريضة',
    descriptionAr: 'شريط جلدي عريض بياقة مستديرة وفتحة دائرية وشق طولي يُطوى حول نفسه.',
  },
  {
    id: 'tapered-knot',
    nameAr: 'رأس مدبب بحلقة جلد',
    shortAr: 'رأس مدبب',
    descriptionAr: 'شريط جلدي ينتهي بطرف مدبب يمر عبر حزام تثبيت جلدي أنيق مع برشام.',
  },
  {
    id: 'round-chain',
    nameAr: 'سلسلة حلقات دائرية',
    shortAr: 'سلسلة دائرية',
    descriptionAr: 'سلسلة معدنية حقيقية من حلقات دائرية متداخلة مع حلقة تعليق ومفاتيح مزدوجة.',
  },
];

export type ProceduralLayerId =
  | 'backPlate'
  | 'heartScallop'
  | 'heartPuff'
  | 'stitchesAndBeads'
  | 'skylineBack'
  | 'skylineFront'
  | 'strapGroup'
  | 'hardwareGroup';

export interface LayerControlMeta {
  id: ProceduralLayerId;
  labelAr: string;
  minOffset: number;
  maxOffset: number;
  defaultColorKey:
    | 'edgeHex'
    | 'heartDarkHex'
    | 'heartHex'
    | 'stitchHex'
    | 'skylinePrimaryHex'
    | 'skylineSecondaryHex'
    | 'metal';
}

export const PROCEDURAL_LAYERS: LayerControlMeta[] = [
  { id: 'backPlate', labelAr: 'اللوح الخلفي', minOffset: -2.0, maxOffset: 0.4, defaultColorKey: 'edgeHex' },
  { id: 'heartScallop', labelAr: 'الإطار المموّج', minOffset: -1.2, maxOffset: 1.2, defaultColorKey: 'heartDarkHex' },
  { id: 'heartPuff', labelAr: 'القلب المنتفخ', minOffset: -0.8, maxOffset: 1.5, defaultColorKey: 'heartHex' },
  { id: 'stitchesAndBeads', labelAr: 'الغرز والخرز', minOffset: -0.5, maxOffset: 2.0, defaultColorKey: 'stitchHex' },
  { id: 'skylineBack', labelAr: 'المعالم الخلفية', minOffset: -0.6, maxOffset: 1.8, defaultColorKey: 'skylinePrimaryHex' },
  { id: 'skylineFront', labelAr: 'المعالم الأمامية', minOffset: -0.4, maxOffset: 2.2, defaultColorKey: 'skylineSecondaryHex' },
  { id: 'strapGroup', labelAr: 'خيط الجلد', minOffset: -1.2, maxOffset: 1.2, defaultColorKey: 'heartHex' },
  { id: 'hardwareGroup', labelAr: 'الإكسسوار المعدني', minOffset: -1.0, maxOffset: 1.5, defaultColorKey: 'metal' },
];

export type SculptLayerId = 'front' | 'back' | 'side' | 'strap';

export interface SculptLayerControlMeta {
  id: SculptLayerId;
  labelAr: string;
  minOffset: number;
  maxOffset: number;
}

export const SCULPT_LAYERS: SculptLayerControlMeta[] = [
  { id: 'front', labelAr: 'الوجه الأمامي', minOffset: -0.6, maxOffset: 1.8 },
  { id: 'back', labelAr: 'الظهر الخلفي', minOffset: -1.8, maxOffset: 0.6 },
  { id: 'side', labelAr: 'الحواف المصقولة', minOffset: -1.0, maxOffset: 1.0 },
  { id: 'strap', labelAr: 'خيط الجلد / الحلقة', minOffset: -1.0, maxOffset: 1.4 },
];

