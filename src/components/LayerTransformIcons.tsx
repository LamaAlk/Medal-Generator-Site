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
}

export const DEFAULT_LAYER_TRANSFORM: LayerTransformConfig = {
  scalePct: 100,
  overlapPct: 0,
  edgeFadePct: 0,
  flipX: false,
  flipY: false,
  mirrorMode: false,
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

  const overlapShift = (THREE.MathUtils.clamp(t.overlapPct, 0, 100) / 100) * 0.5;
  tex.offset.set(t.flipX ? 1 + overlapShift : overlapShift, t.flipY ? 1 : 0);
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
 * Compact thumbnail + 6-icon transform bar matching the user's exact diagram layout:
 *  - Preview swatch box (click to upload/pick)
 *  - Numeric inputs for scale%, overlap%, edgeFade%
 *  - Toggle icon buttons for flipX, flipY, mirrorMode
 */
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

  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-[#1C1917]/10 bg-[#F3F0EA] p-2">
      {/* Compact 2-row icon + numeric grid */}
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <label
            title="نسبة التصغير (%)"
            className="flex items-center gap-1 rounded-md border border-[#1C1917]/15 bg-white px-1.5 py-0.5 text-[#1C1917]"
          >
            <ScalePctIcon className="h-3.5 w-3.5 shrink-0 text-[#57534E]" />
            <input
              type="number"
              min={20}
              max={400}
              step={5}
              value={cfg.scalePct}
              onChange={(e) => patch({ scalePct: THREE.MathUtils.clamp(Number(e.target.value) || 100, 20, 400) })}
              className="w-full bg-transparent text-[10px] font-semibold tabular-nums outline-none"
            />
          </label>
          <label
            title="نسبة التداخل (%)"
            className="flex items-center gap-1 rounded-md border border-[#1C1917]/15 bg-white px-1.5 py-0.5 text-[#1C1917]"
          >
            <OverlapPctIcon className="h-3.5 w-3.5 shrink-0 text-[#57534E]" />
            <input
              type="number"
              min={0}
              max={100}
              step={5}
              value={cfg.overlapPct}
              onChange={(e) => patch({ overlapPct: THREE.MathUtils.clamp(Number(e.target.value) || 0, 0, 100) })}
              className="w-full bg-transparent text-[10px] font-semibold tabular-nums outline-none"
            />
          </label>
        </div>

        <div className="flex items-center gap-1">
          <label
            title="نسبة شفافية الحواف (%)"
            className="flex flex-1 min-w-0 items-center gap-1 rounded-md border border-[#1C1917]/15 bg-white px-1.5 py-0.5 text-[#1C1917]"
          >
            <EdgeFadePctIcon className="h-3.5 w-3.5 shrink-0 text-[#57534E]" />
            <input
              type="number"
              min={0}
              max={100}
              step={5}
              value={cfg.edgeFadePct}
              onChange={(e) => patch({ edgeFadePct: THREE.MathUtils.clamp(Number(e.target.value) || 0, 0, 100) })}
              className="w-full bg-transparent text-[10px] font-semibold tabular-nums outline-none"
            />
          </label>

          <button
            type="button"
            title="تعاكس أفقي"
            onClick={() => patch({ flipX: !cfg.flipX })}
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              cfg.flipX
                ? 'border-[#7D3F4B] bg-[#7D3F4B] text-white'
                : 'border-[#1C1917]/15 bg-white text-[#57534E] hover:bg-[#FAF8F5]'
            }`}
          >
            <FlipXIcon className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="تعاكس رأسي"
            onClick={() => patch({ flipY: !cfg.flipY })}
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              cfg.flipY
                ? 'border-[#7D3F4B] bg-[#7D3F4B] text-white'
                : 'border-[#1C1917]/15 bg-white text-[#57534E] hover:bg-[#FAF8F5]'
            }`}
          >
            <FlipYIcon className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="تعاكس مرآتي"
            onClick={() => patch({ mirrorMode: !cfg.mirrorMode })}
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              cfg.mirrorMode
                ? 'border-[#7D3F4B] bg-[#7D3F4B] text-white'
                : 'border-[#1C1917]/15 bg-white text-[#57534E] hover:bg-[#FAF8F5]'
            }`}
          >
            <MirrorModeIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Preview thumbnail swatch */}
      <button
        type="button"
        onClick={onPreviewClick}
        title={previewTitle || 'تغيير الصورة'}
        className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#1C1917]/18 shadow-xs cursor-pointer hover:ring-2 hover:ring-[#7D3F4B]/30"
        style={{ backgroundColor: fallbackColor }}
      >
        {previewUrl && (
          <img
            src={previewUrl}
            alt=""
            className="h-full w-full object-cover"
            style={{
              transform: `scale(${cfg.flipX ? -1 : 1}, ${cfg.flipY ? -1 : 1})`,
            }}
          />
        )}
      </button>
    </div>
  );
};
