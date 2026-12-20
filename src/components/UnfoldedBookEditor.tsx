import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  Upload,
  X,
} from 'lucide-react';
import type {
  BookConfig,
  BookOverlayBlendMode,
  BookPartId,
  BookPartMaterialTransform,
  BookPartTransforms,
} from '../data/bookPresets';
import {
  composePartLeatherCanvas,
  DEFAULT_OVERLAY_LAYER_URL,
  DEFAULT_PART_TRANSFORM,
  loadHtmlImageCached,
} from '../three/partTextureComposer';

interface UnfoldedBookEditorProps {
  open: boolean;
  onClose: () => void;
  config: BookConfig;
  onUpdateConfig: (patch: Partial<BookConfig>) => void;
  onUploadOverlay: () => void;
}

interface PartDescriptor {
  id: BookPartId;
  labelAr: string;
  flexClass: string;
  aspectHint: string;
}

const PART_CANVAS_SIZE = 384;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getTransformForPart(
  map: BookPartTransforms | undefined,
  partId: BookPartId
): BookPartMaterialTransform {
  return map?.[partId] ? { ...DEFAULT_PART_TRANSFORM, ...map[partId] } : { ...DEFAULT_PART_TRANSFORM };
}

export function UnfoldedBookEditor({
  open,
  onClose,
  config,
  onUpdateConfig,
  onUploadOverlay,
}: UnfoldedBookEditorProps) {
  const hasExtraFlap = config.flapStyle === 'trifold_wrap' || Boolean(config.extraFlapEnabled);
  const [selectedPart, setSelectedPart] = useState<BookPartId>('front');
  const [targetLayer, setTargetLayer] = useState<'base' | 'overlay'>('base');
  const [imgTick, setImgTick] = useState(0);

  const canvasRefs = useRef<Partial<Record<BookPartId, HTMLCanvasElement | null>>>({});
  const dragRef = useRef<{
    partId: BookPartId;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
    rectW: number;
    rectH: number;
  } | null>(null);

  const parts = useMemo<PartDescriptor[]>(() => {
    const base: PartDescriptor[] = [
      { id: 'back', labelAr: 'الخلفي', flexClass: 'flex-[1.35]', aspectHint: 'aspect-[3/4]' },
      { id: 'spine', labelAr: 'الكعب', flexClass: 'flex-[0.48]', aspectHint: 'aspect-[1/3]' },
      { id: 'front', labelAr: 'الأمامي', flexClass: 'flex-[1.35]', aspectHint: 'aspect-[3/4]' },
    ];
    if (hasExtraFlap) {
      base.push({ id: 'flap', labelAr: 'اللسان', flexClass: 'flex-[0.95]', aspectHint: 'aspect-[2/3]' });
    }
    return base;
  }, [hasExtraFlap]);

  useEffect(() => {
    if (!hasExtraFlap && selectedPart === 'flap') {
      setSelectedPart('front');
    }
  }, [hasExtraFlap, selectedPart]);

  // Repaint every panel canvas whenever config or loaded images update
  useEffect(() => {
    if (!open) return;
    const onImgLoaded = () => setImgTick((t) => t + 1);
    const albedoUrl = config.textureEnabled !== false ? config.textureUrl : null;
    const overlayUrl = config.overlayLayerUrl ?? DEFAULT_OVERLAY_LAYER_URL;
    const albedoImg = loadHtmlImageCached(albedoUrl, onImgLoaded);
    const overlayImg = loadHtmlImageCached(overlayUrl, onImgLoaded);

    for (const part of parts) {
      const canvas = canvasRefs.current[part.id];
      if (!canvas) continue;
      composePartLeatherCanvas({
        canvas,
        partId: part.id,
        hasExtraFlap,
        albedoImg,
        baseColorHex: config.coverColorHex || '#FFFFFF',
        colorTransform: config.colorLayerTransform,
        wrapWhole: Boolean(config.colorWrapWhole),
        wrapZoomPct: config.colorWrapZoomPct ?? 100,
        partTransform: getTransformForPart(config.partTransforms, part.id),
        overlayEnabled: Boolean(config.overlayLayerEnabled),
        overlayImg,
        overlayBlendMode: config.overlayBlendMode ?? 'deep',
        overlayOpacityPct: config.overlayLayerOpacity ?? 65,
        partOverlayTransform: getTransformForPart(config.partOverlayTransforms, part.id),
      });
    }
  }, [open, config, parts, hasExtraFlap, imgTick]);

  if (!open) return null;

  const activeMap = targetLayer === 'overlay' ? config.partOverlayTransforms : config.partTransforms;
  const activeTransform = getTransformForPart(activeMap, selectedPart);
  const activePartLabel = parts.find((p) => p.id === selectedPart)?.labelAr ?? 'الأمامي';

  const commitPartTransform = (partId: BookPartId, patch: Partial<BookPartMaterialTransform>) => {
    const key = targetLayer === 'overlay' ? 'partOverlayTransforms' : 'partTransforms';
    const currentMap = config[key] ?? {};
    const prev = getTransformForPart(currentMap, partId);
    onUpdateConfig({
      [key]: {
        ...currentMap,
        [partId]: { ...prev, ...patch },
      },
      ...(targetLayer === 'overlay' && !config.overlayLayerEnabled ? { overlayLayerEnabled: true } : {}),
    });
  };

  const applyToAllParts = () => {
    const key = targetLayer === 'overlay' ? 'partOverlayTransforms' : 'partTransforms';
    const nextMap: BookPartTransforms = {};
    for (const p of parts) {
      nextMap[p.id] = { ...activeTransform };
    }
    onUpdateConfig({ [key]: nextMap });
  };

  const resetActivePart = () => {
    commitPartTransform(selectedPart, { ...DEFAULT_PART_TRANSFORM });
  };

  const handlePointerDown = (partId: BookPartId, e: React.PointerEvent<HTMLCanvasElement>) => {
    setSelectedPart(partId);
    const rect = e.currentTarget.getBoundingClientRect();
    const prev = getTransformForPart(activeMap, partId);
    dragRef.current = {
      partId,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: prev.offsetX,
      origOffsetY: prev.offsetY,
      rectW: Math.max(40, rect.width),
      rectH: Math.max(40, rect.height),
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / d.rectW;
    const dy = (e.clientY - d.startY) / d.rectH;
    commitPartTransform(d.partId, {
      offsetX: Number(clamp(d.origOffsetX + dx, -1, 1).toFixed(3)),
      offsetY: Number(clamp(d.origOffsetY + dy, -1, 1).toFixed(3)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore capture release errors
      }
      dragRef.current = null;
    }
  };

  const blendMode: BookOverlayBlendMode = config.overlayBlendMode ?? 'deep';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#1C1917]/15 bg-[#FBF9F5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1C1917]/10 bg-white px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[#1C1917]">فرد الكتاب · إدارة أجزاء الخامة</h2>
            <p className="text-[11px] text-[#78716C]">
              اختر أي جزء أو اسحب فوقه مباشرةً لتحريك الخامة أو عكسها وتدويرها مع تحديث فوري للمجسم ثلاثي الأبعاد.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1C1917]/12 text-[#57534E] hover:bg-[#F3EFE9] hover:text-[#1C1917] cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Target layer & Overlay quick bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1C1917]/10 bg-[#F7F4EF] px-5 py-2.5">
          <div className="flex items-center gap-1.5 rounded-lg border border-[#1C1917]/12 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setTargetLayer('base')}
              className={`rounded-md px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                targetLayer === 'base'
                  ? 'bg-[#1C1917] text-white'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              الخامة واللون
            </button>
            <button
              type="button"
              onClick={() => setTargetLayer('overlay')}
              className={`rounded-md px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                targetLayer === 'overlay'
                  ? 'bg-[#7D3F4B] text-white'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              طبقة التراكب
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#44403C] cursor-pointer" title="صورة واحدة تنفرد على الخلفي والكعب والأمامي (واللسان) بدل التكرار">
              <input
                type="checkbox"
                checked={Boolean(config.colorWrapWhole)}
                onChange={(e) => onUpdateConfig({ colorWrapWhole: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
              />
              <span>فرد الخامة على كامل الكتاب</span>
            </label>
            {config.colorWrapWhole && (
              <label className="flex items-center gap-1 text-[10px] text-[#57534E]">
                <span>تكبير</span>
                <input
                  type="range"
                  min={100}
                  max={400}
                  step={5}
                  value={config.colorWrapZoomPct ?? 100}
                  onChange={(e) => onUpdateConfig({ colorWrapZoomPct: Number(e.target.value) })}
                  className="w-24 accent-[#7D3F4B] cursor-pointer"
                />
                <span className="w-9 tabular-nums">{config.colorWrapZoomPct ?? 100}%</span>
              </label>
            )}
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#44403C] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.overlayLayerEnabled)}
                onChange={(e) => onUpdateConfig({ overlayLayerEnabled: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
              />
              <span>إظهار التراكب</span>
            </label>

            <div className="flex items-center rounded-lg border border-[#1C1917]/12 bg-white p-0.5">
              {(['deep', 'light'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ overlayBlendMode: m, overlayLayerEnabled: true })
                  }
                  className={`rounded px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                    blendMode === m
                      ? 'bg-[#7D3F4B] text-white'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {m === 'deep' ? 'عميق' : 'ضوئي'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onUploadOverlay}
              className="flex items-center gap-1 rounded-lg border border-[#1C1917]/15 bg-white px-2.5 py-1 text-[10px] font-semibold text-[#1C1917] hover:bg-[#EFEAE2] cursor-pointer"
            >
              <Upload className="h-3 w-3" />
              تغيير صورة التراكب
            </button>
          </div>
        </div>

        {/* Unfolded Flat Book Preview Stage */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <div className="mx-auto max-w-3xl rounded-xl border border-[#1C1917]/12 bg-[#ECE7DE] p-4 shadow-inner">
            <div className="flex h-[270px] w-full items-stretch gap-1 sm:h-[310px]">
              {parts.map((part) => {
                const isSelected = selectedPart === part.id;
                return (
                  <div
                    key={part.id}
                    className={`group relative flex min-w-0 flex-col overflow-hidden rounded-lg border-2 transition ${part.flexClass} ${
                      isSelected
                        ? 'border-[#7D3F4B] ring-2 ring-[#7D3F4B]/25'
                        : 'border-[#1C1917]/20 hover:border-[#1C1917]/45'
                    }`}
                  >
                    <canvas
                      ref={(el) => {
                        canvasRefs.current[part.id] = el;
                      }}
                      width={PART_CANVAS_SIZE}
                      height={PART_CANVAS_SIZE}
                      onPointerDown={(e) => handlePointerDown(part.id, e)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedPart(part.id)}
                      className={`absolute bottom-2 right-2 left-2 rounded-md px-2 py-1 text-center text-[11px] font-bold transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#7D3F4B] text-white'
                          : 'bg-[#1C1917]/70 text-white hover:bg-[#1C1917]'
                      }`}
                    >
                      {part.labelAr}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[10px] text-[#57534E]">
              <span>مخطط مفرد للغلاف الخارجي ({hasExtraFlap ? 'خلفي | كعب | أمامي | لسان' : 'خلفي | كعب | أمامي'})</span>
              <span>اسحب داخل أي مربع للتحريك المباشر</span>
            </div>
          </div>

          {/* Controls for Selected Part */}
          <div className="mx-auto mt-4 max-w-3xl rounded-xl border border-[#1C1917]/12 bg-white p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#1C1917]">
                  إعدادات الجزء: <span className="text-[#7D3F4B]">{activePartLabel}</span>
                </span>
                <span className="rounded bg-[#F3EFE9] px-1.5 py-0.5 text-[10px] font-semibold text-[#57534E]">
                  {targetLayer === 'overlay' ? 'طبقة التراكب' : 'الخامة واللون'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => commitPartTransform(selectedPart, { flipX: !activeTransform.flipX })}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${
                    activeTransform.flipX
                      ? 'border-[#7D3F4B] bg-[#7D3F4B] text-white'
                      : 'border-[#1C1917]/15 bg-[#F7F4EF] text-[#1C1917] hover:bg-[#EFEAE2]'
                  }`}
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                  عكس أفقي
                </button>
                <button
                  type="button"
                  onClick={() => commitPartTransform(selectedPart, { flipY: !activeTransform.flipY })}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${
                    activeTransform.flipY
                      ? 'border-[#7D3F4B] bg-[#7D3F4B] text-white'
                      : 'border-[#1C1917]/15 bg-[#F7F4EF] text-[#1C1917] hover:bg-[#EFEAE2]'
                  }`}
                >
                  <FlipVertical2 className="h-3.5 w-3.5" />
                  عكس رأسي
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitPartTransform(selectedPart, {
                      rotationDeg: (activeTransform.rotationDeg + 90) % 360,
                    })
                  }
                  className="flex items-center gap-1 rounded-lg border border-[#1C1917]/15 bg-[#F7F4EF] px-2.5 py-1 text-[10px] font-semibold text-[#1C1917] hover:bg-[#EFEAE2] cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  تدوير 90° ({activeTransform.rotationDeg}°)
                </button>
                <button
                  type="button"
                  onClick={resetActivePart}
                  className="flex items-center gap-1 rounded-lg border border-[#1C1917]/15 bg-white px-2.5 py-1 text-[10px] font-semibold text-[#57534E] hover:bg-[#F3EFE9] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  إعادة ضبط الجزء
                </button>
                <button
                  type="button"
                  onClick={applyToAllParts}
                  className="rounded-lg border border-[#1C1917] bg-[#1C1917] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#2E2A27] cursor-pointer"
                >
                  تطبيق على الكل
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-medium text-[#44403C]">تحريك أفقي (X)</span>
                  <span className="font-mono font-semibold text-[#1C1917]">
                    {Math.round(activeTransform.offsetX * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.01}
                  value={activeTransform.offsetX}
                  onChange={(e) =>
                    commitPartTransform(selectedPart, { offsetX: Number(e.target.value) })
                  }
                  className="w-full accent-[#7D3F4B] cursor-pointer"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-medium text-[#44403C]">تحريك رأسي (Y)</span>
                  <span className="font-mono font-semibold text-[#1C1917]">
                    {Math.round(activeTransform.offsetY * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.01}
                  value={activeTransform.offsetY}
                  onChange={(e) =>
                    commitPartTransform(selectedPart, { offsetY: Number(e.target.value) })
                  }
                  className="w-full accent-[#7D3F4B] cursor-pointer"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-medium text-[#44403C]">التكبير / التصغير</span>
                  <span className="font-mono font-semibold text-[#1C1917]">
                    {Math.round(activeTransform.scale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={2.8}
                  step={0.05}
                  value={activeTransform.scale}
                  onChange={(e) =>
                    commitPartTransform(selectedPart, { scale: Number(e.target.value) })
                  }
                  className="w-full accent-[#7D3F4B] cursor-pointer"
                />
              </label>
            </div>

            {targetLayer === 'overlay' && (
              <label className="block space-y-1 border-t border-[#1C1917]/8 pt-2.5">
                <div className="flex justify-between text-[11px]">
                  <span className="font-medium text-[#44403C]">
                    شفافية طبقة التراكب ({blendMode === 'deep' ? 'عميق' : 'ضوئي'})
                  </span>
                  <span className="font-mono font-semibold text-[#1C1917]">
                    {config.overlayLayerOpacity ?? 65}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={config.overlayLayerOpacity ?? 65}
                  onChange={(e) =>
                    onUpdateConfig({
                      overlayLayerOpacity: Number(e.target.value),
                      overlayLayerEnabled: true,
                    })
                  }
                  className="w-full accent-[#7D3F4B] cursor-pointer"
                />
              </label>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
