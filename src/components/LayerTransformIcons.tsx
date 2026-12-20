import React from 'react';
import * as THREE from 'three';

export interface LayerTransformConfig {
  /** Pattern scale percentage (20..400, default 100). Smaller = denser repeat, larger = zoomed in */
  scalePct: number;
  /** Seam overlap blend percentage (0..100, default 0) */
  overlapPct: number;
  /** Edge feathering/transparency percentage (0..100, default 0) */
  edgeFadePct: number;
  /** Horizontal flip / mirror axis */
  flipX: boolean;
  /** Vertical flip / mirror axis */
  flipY: boolean;
  /** Seamless mirrored tiling on both axes */
  mirrorMode: boolean;
  /** «الاستدارة» degrees (-180..180) */
  rotationDeg?: number;
  /** «مقدار التداخل» 0..100 */
  blendPct?: number;
}

export const DEFAULT_LAYER_TRANSFORM: LayerTransformConfig = {
  scalePct: 100,
  overlapPct: 0,
  edgeFadePct: 0,
  flipX: false,
  flipY: false,
  mirrorMode: false,
  rotationDeg: 0,
};

/** Apply compact layer transform settings directly onto a Three.js Texture handle */
export function applyLayerTransformToTexture(
  tex: THREE.Texture | null | undefined,
  cfg?: Partial<LayerTransformConfig>
) {
  if (!tex) return;
  const t: LayerTransformConfig = { ...DEFAULT_LAYER_TRANSFORM, ...cfg };
  const repBase = THREE.MathUtils.clamp(100 / Math.max(15, t.scalePct || 100), 0.25, 5);
  const rx = t.flipX ? -repBase : repBase;
  const ry = t.flipY ? -repBase : repBase;
  const wrap = t.mirrorMode ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;

  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(rx, ry);

  tex.offset.set(t.flipX ? 1 : 0, t.flipY ? 1 : 0);
  tex.needsUpdate = true;
}

/** 1. نسبة التصغير — diagonal double arrow + % */
export const ScalePctIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M5 19L19 5" />
    <path d="M13 5h6v6" />
    <path d="M11 19H5v-6" />
    <text x="15" y="21" fontSize="8" fontWeight="700" stroke="none" fill="currentColor" fontFamily="sans-serif">%</text>
  </svg>
);

/** 2. نسبة التداخل — overlapping squares + % */
export const OverlapPctIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="3" width="11" height="11" rx="2" />
    <rect x="10" y="10" width="11" height="11" rx="2" />
    <text x="11.2" y="15.4" fontSize="6.2" fontWeight="700" stroke="none" fill="currentColor" fontFamily="sans-serif">%</text>
  </svg>
);

/** 3. نسبة شفافية الحواف — dotted border + inner rounded square + % */
export const EdgeFadePctIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="2.5" y="2.5" width="19" height="19" rx="3" strokeDasharray="2 2.4" />
    <rect x="6.5" y="6.5" width="11" height="11" rx="2" />
    <text x="8.6" y="15.2" fontSize="8.2" fontWeight="700" stroke="none" fill="currentColor" fontFamily="sans-serif">%</text>
  </svg>
);

/** الاستدارة — circular arrow */
export const RotateIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M20 12a8 8 0 1 1-2.34-5.66" />
    <path d="M20 4v5h-5" />
  </svg>
);

/** مقدار التداخل — two tiles sharing a soft band */
export const BlendAmountIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="2.5" y="5" width="11" height="14" rx="2" />
    <rect x="10.5" y="5" width="11" height="14" rx="2" strokeDasharray="2 2" />
    <path d="M11 9v6M13 9v6" />
  </svg>
);

/** 4. تعاكس أفقي — split vertical brackets across dashed axis */
export const FlipXIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3v18" strokeDasharray="2.5 2.5" />
    <path d="M9 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3" />
    <path d="M15 5h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3" />
  </svg>
);

/** 5. تعاكس رأسي — split horizontal brackets across dashed axis */
export const FlipYIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 12h18" strokeDasharray="2.5 2.5" />
    <path d="M5 9V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3" />
    <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
  </svg>
);

/** 6. تعاكس مرآتي — opposing triangles around vertical dashed mirror axis */
export const MirrorModeIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3v18" strokeDasharray="2.4 2.4" />
    <path d="M4 19L9 6v13z" />
    <path d="M20 19l-5-13v13z" />
  </svg>
);

/**
 * Layer panel: preview swatch + the repeat-blending controls
 *  التكبير/التصغير · الاستدارة · الشفافية · مقدار التداخل · نعومة الحواف · نوع التداخل (تعاكس أفقي / رأسي / مرآة) + «تداخل ذكي»
 */
const NumField: React.FC<{
  title: string;
  icon: React.ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ title, icon, value, min, max, step, unit, onChange }) => (
  <label title={title} className="flex min-w-0 items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[#1C1917]">
    <span className="shrink-0 text-[#57534E]">{icon}</span>
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => {
        const n = Number(e.target.value);
        onChange(THREE.MathUtils.clamp(Number.isFinite(n) ? n : 0, min, max));
      }}
      className="w-full min-w-0 bg-transparent text-[10px] font-semibold tabular-nums outline-none"
    />
    {unit && <span className="shrink-0 text-[9px] text-[#A8A29E]">{unit}</span>}
  </label>
);

export const LayerTransformPanel: React.FC<{
  previewUrl?: string | null;
  fallbackColor?: string;
  value?: Partial<LayerTransformConfig>;
  onChange: (next: LayerTransformConfig) => void;
  onPreviewClick?: () => void;
  previewTitle?: string;
}> = ({ previewUrl, fallbackColor = '#78716C', value, onChange, onPreviewClick, previewTitle }) => {
  const cfg: LayerTransformConfig = { ...DEFAULT_LAYER_TRANSFORM, ...value };
  const patch = (p: Partial<LayerTransformConfig>) => onChange({ ...cfg, ...p });
  // older settings had no separate amount: the edge field was the band itself
  const blend = cfg.blendPct ?? cfg.edgeFadePct;
  const soft = cfg.blendPct === undefined ? (cfg.edgeFadePct ? 100 : 60) : cfg.edgeFadePct;
  const setBlend = (p: Partial<{ blend: number; soft: number }>) =>
    patch({ blendPct: p.blend ?? blend, edgeFadePct: p.soft ?? soft });
  const ic = 'h-3.5 w-3.5';
  const tog = (on: boolean) =>
    `flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors cursor-pointer ${
      on ? 'bg-[#7D3F4B] text-white' : 'bg-white text-[#57534E] hover:bg-[#FAF8F5]'
    }`;

  return (
    <div className="flex items-start gap-2.5 rounded-lg bg-[#F3F0EA] p-2">
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <NumField title="التكبير والتصغير (%)" icon={<ScalePctIcon className={ic} />} value={cfg.scalePct} min={20} max={400} step={5}
            onChange={(v) => patch({ scalePct: v || 100 })} />
          <NumField title="الاستدارة (درجة)" icon={<RotateIcon className={ic} />} value={cfg.rotationDeg ?? 0} min={-180} max={180} step={5} unit="°"
            onChange={(v) => patch({ rotationDeg: v })} />
          <NumField title="مستوى الشفافية (%)" icon={<OverlapPctIcon className={ic} />} value={cfg.overlapPct} min={0} max={100} step={5}
            onChange={(v) => patch({ overlapPct: v })} />
          <NumField title="مقدار التداخل بين التكرارات (%)" icon={<BlendAmountIcon className={ic} />} value={blend} min={0} max={100} step={5}
            onChange={(v) => setBlend({ blend: v })} />
        </div>

        <div className="flex items-center gap-1">
          <div className="flex-1 min-w-0">
            <NumField title="مستوى نعومة الحواف (%)" icon={<EdgeFadePctIcon className={ic} />} value={soft} min={0} max={100} step={5}
              onChange={(v) => setBlend({ soft: v })} />
          </div>
          <button type="button" title="نوع التداخل: تعاكس أفقي" onClick={() => patch({ flipX: !cfg.flipX })} className={tog(cfg.flipX)}>
            <FlipXIcon className={ic} />
          </button>
          <button type="button" title="نوع التداخل: تعاكس رأسي" onClick={() => patch({ flipY: !cfg.flipY })} className={tog(cfg.flipY)}>
            <FlipYIcon className={ic} />
          </button>
          <button type="button" title="نوع التداخل: مرآة (كل تكرار يقابل جاره)" onClick={() => patch({ mirrorMode: !cfg.mirrorMode })} className={tog(cfg.mirrorMode)}>
            <MirrorModeIcon className={ic} />
          </button>
        </div>

        <button
          type="button"
          title="يضبط التداخل تلقائياً: تداخل متوسط بحواف ناعمة، بدون مرآة، والشفافية كما هي"
          onClick={() => patch({ blendPct: 30, edgeFadePct: 85, mirrorMode: false })}
          className="w-full rounded-md bg-white py-0.5 text-[10px] font-bold text-[#7D3F4B] hover:bg-[#FAF8F5] cursor-pointer"
        >
          ✦ تداخل ذكي بلا خطوط
        </button>
      </div>

      <button
        type="button"
        onClick={onPreviewClick}
        title={previewTitle || 'تغيير الصورة'}
        className="h-12 w-12 shrink-0 overflow-hidden rounded-lg shadow-xs cursor-pointer hover:ring-2 hover:ring-[#7D3F4B]/30"
        style={{ backgroundColor: fallbackColor }}
      >
        {previewUrl && (
          <img
            src={previewUrl}
            alt=""
            className="h-full w-full object-cover"
            style={{
              transform: `scale(${cfg.flipX ? -1 : 1}, ${cfg.flipY ? -1 : 1}) rotate(${cfg.rotationDeg ?? 0}deg)`,
            }}
          />
        )}
      </button>
    </div>
  );
};
