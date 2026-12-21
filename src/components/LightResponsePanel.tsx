import React, { useRef, useState } from 'react';
import {
  DEFAULT_LIGHT_RESPONSE,
  LIGHT_RESPONSE_PRESETS,
  sampleCurve,
  type CurvePt,
  type LightResponseConfig,
} from '../three/lightResponse';

/** an X→Y response graph: drag points, double-click empty space to add one, double-click a point to remove it */
const CurveGraph: React.FC<{
  title: string;
  xLabel: string;
  yLabel: string;
  yMax: number;
  pts: CurvePt[];
  onChange: (p: CurvePt[]) => void;
}> = ({ title, xLabel, yLabel, yMax, pts, onChange }) => {
  const W = 260, H = 130, P = 14;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const toPx = ([x, y]: CurvePt) => [P + x * (W - 2 * P), H - P - (y / yMax) * (H - 2 * P)] as const;
  const fromEvt = (e: React.PointerEvent | React.MouseEvent): CurvePt => {
    const r = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
    return [
      Math.min(1, Math.max(0, (x - P) / (W - 2 * P))),
      Math.min(yMax, Math.max(0, ((H - P - y) / (H - 2 * P)) * yMax)),
    ];
  };
  const samples = sampleCurve(pts, 96);
  const path = Array.from(samples)
    .map((y, i) => {
      const [px, py] = toPx([i / 95, y]);
      return `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] text-[#57534E]">
        <span className="font-bold text-[#1C1917]">{title}</span>
        <span>اسحب النقاط · نقرتين للإضافة/الحذف</span>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none rounded-lg bg-[#1C1917] cursor-crosshair"
        onPointerMove={(e) => {
          if (drag === null) return;
          const np = fromEvt(e);
          const next = pts.map((p, i) => (i === drag ? np : p));
          onChange(next);
        }}
        onPointerUp={() => setDrag(null)}
        onPointerLeave={() => setDrag(null)}
        onDoubleClick={(e) => {
          if ((e.target as Element).tagName === 'circle') return;
          onChange([...pts, fromEvt(e)].sort((a, b) => a[0] - b[0]));
        }}
      >
        {[0.25, 0.5, 0.75].map((g) => (
          <g key={g} stroke="#3A3532" strokeWidth="0.6">
            <line x1={P + g * (W - 2 * P)} y1={P} x2={P + g * (W - 2 * P)} y2={H - P} />
            <line x1={P} y1={P + g * (H - 2 * P)} x2={W - P} y2={P + g * (H - 2 * P)} />
          </g>
        ))}
        <line x1={P} y1={H - P} x2={W - P} y2={H - P} stroke="#A8A29E" strokeWidth="1" />
        <line x1={P} y1={P} x2={P} y2={H - P} stroke="#A8A29E" strokeWidth="1" />
        <text x={W - P} y={H - 3} fill="#A8A29E" fontSize="8" textAnchor="end">X · {xLabel}</text>
        <text x={P + 2} y={P - 4} fill="#A8A29E" fontSize="8">Y · {yLabel}</text>
        <path d={path} fill="none" stroke="#5B9BF5" strokeWidth="2" />
        {pts.map((p, i) => {
          const [cx, cy] = toPx(p);
          return (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={4.5}
              fill="#F5F3EF"
              stroke="#5B9BF5"
              strokeWidth="1.5"
              className="cursor-grab"
              onPointerDown={(e) => {
                (e.target as Element).setPointerCapture?.(e.pointerId);
                setDrag(i);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (pts.length > 2) onChange(pts.filter((_, j) => j !== i));
              }}
            />
          );
        })}
      </svg>
    </div>
  );
};

export interface LightChannelsConfig {
  on: boolean;
  source: 'color' | 'relief';
  contrast: number;  // 1..6
  levels: number;    // 2..10 tone bands
  lineWidth: number; // 1..4 px
  strength: number;  // 0..2
}
export const DEFAULT_LIGHT_CHANNELS: LightChannelsConfig = { on: false, source: 'relief', contrast: 3, levels: 5, lineWidth: 1, strength: 0.8 };

export const LightResponsePanel: React.FC<{
  value?: LightResponseConfig;
  onChange: (v: LightResponseConfig) => void;
  channels?: LightChannelsConfig;
  onChannels?: (c: LightChannelsConfig) => void;
  channelsPreview?: string | null;
}> = ({ value, onChange, channels, onChannels, channelsPreview }) => {
  const ch = channels ?? DEFAULT_LIGHT_CHANNELS;
  const setCh = (p: Partial<LightChannelsConfig>) => onChannels?.({ ...ch, ...p });
  const v = value ?? DEFAULT_LIGHT_RESPONSE;
  const set = (p: Partial<LightResponseConfig>) => onChange({ ...v, ...p, on: p.on ?? true });
  const slider = (label: string, k: 'diffuseMix' | 'specStrength' | 'specWidth', min: number, max: number, step: number) => (
    <label className="block text-[10px] text-[#57534E]">
      <span className="flex justify-between">
        <span>{label}</span>
        <span className="tabular-nums font-semibold text-[#1C1917]">{v[k].toFixed(2)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={v[k]}
        onChange={(e) => set({ [k]: Number(e.target.value) } as Partial<LightResponseConfig>)}
        className="w-full accent-[#7D3F4B] cursor-pointer"
      />
    </label>
  );
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-white p-3 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-[#1C1917]">الاستجابة للإضاءة</h3>
          <label className="flex items-center gap-1 text-[10px] font-medium text-[#57534E] cursor-pointer">
            <span>تفعيل</span>
            <input
              type="checkbox"
              checked={v.on}
              onChange={(e) => onChange({ ...v, on: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
            />
          </label>
        </div>
        <p className="text-[10px] leading-relaxed text-[#78716C]">
          منحنيان يحددان كيف يرد الجلد على الضوء الرئيسي، ويتحدّثان مباشرة بدون إعادة بناء.
        </p>
      </div>

      <div className="rounded-xl bg-white p-3 shadow-sm space-y-2">
        <h3 className="text-xs font-bold text-[#1C1917]">أنماط جاهزة</h3>
        <div className="grid grid-cols-2 gap-1">
          {LIGHT_RESPONSE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange({ ...p.cfg, on: true })}
              className="flex items-center gap-1.5 rounded-md bg-[#F3F0EA] px-1.5 py-1 text-[10px] font-semibold text-[#44403C] hover:bg-[#EAE4DA] cursor-pointer"
            >
              <svg viewBox="0 0 40 20" className="h-4 w-8 shrink-0 rounded bg-[#1C1917]">
                <path
                  d={Array.from(sampleCurve(p.cfg.specular.some((s) => s[1] > 0) ? p.cfg.specular : p.cfg.diffuse, 20))
                    .map((y, i) => `${i ? 'L' : 'M'}${2 + i * 1.9},${18 - Math.min(1.4, y) * 11}`)
                    .join(' ')}
                  fill="none"
                  stroke="#5B9BF5"
                  strokeWidth="1.5"
                />
              </svg>
              <span className="truncate">{p.nameAr}</span>
            </button>
          ))}
        </div>
      </div>

      {onChannels && (
        <div className="rounded-xl bg-white p-3 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#1C1917]">قنوات استقبال الضوء والظل</h3>
            <label className="flex items-center gap-1 text-[10px] font-medium text-[#57534E] cursor-pointer">
              <span>تفعيل</span>
              <input
                type="checkbox"
                checked={ch.on}
                onChange={(e) => setCh({ on: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#7D3F4B] cursor-pointer"
              />
            </label>
          </div>
          <p className="text-[10px] leading-relaxed text-[#78716C]">
            تلقائياً: الخامة بتباين عالٍ ← تُحوَّل لمسارات (فيكتور) ← خطوط بلا تلوين، تصير حدوداً يتجمع عندها الضوء في الجهة المضاءة والظل في الجهة المعتمة.
          </p>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                ['relief', 'من التضاريس'],
                ['color', 'من صورة اللون'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCh({ source: id, on: true })}
                className={`rounded-md py-1 text-[10px] font-semibold cursor-pointer ${
                  ch.source === id ? 'bg-[#1C1917] text-white' : 'bg-[#F3F0EA] text-[#44403C]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {channelsPreview && ch.on && (
            <img src={channelsPreview} alt="" className="h-20 w-full rounded-md bg-black object-cover" />
          )}
          {(
            [
              ['contrast', 'التباين', 1, 6, 0.1],
              ['levels', 'عدد المسارات (درجات التحويل)', 2, 10, 1],
              ['lineWidth', 'سماكة الخط', 1, 4, 1],
              ['strength', 'قوة تجمّع الضوء والظل', 0, 2, 0.05],
            ] as Array<[keyof Omit<LightChannelsConfig, 'on' | 'source'>, string, number, number, number]>
          ).map(([k, label, mn, mx, st]) => (
            <label key={k} className="block text-[10px] text-[#57534E]">
              <span className="flex justify-between">
                <span>{label}</span>
                <span className="tabular-nums font-semibold text-[#1C1917]">{ch[k]}</span>
              </span>
              <input
                type="range"
                min={mn}
                max={mx}
                step={st}
                value={ch[k]}
                onChange={(e) => setCh({ [k]: Number(e.target.value), on: true } as Partial<LightChannelsConfig>)}
                className="w-full accent-[#7D3F4B] cursor-pointer"
              />
            </label>
          ))}
        </div>
      )}

      <div className="rounded-xl bg-white p-3 shadow-sm space-y-3">
        <CurveGraph
          title="منحنى الإضاءة المنتشرة (الخفوت)"
          xLabel="زاوية سقوط الضوء"
          yLabel="الإضاءة"
          yMax={1.2}
          pts={v.diffuse}
          onChange={(diffuse) => set({ diffuse })}
        />
        {slider('مقدار تطبيق منحنى الانتشار', 'diffuseMix', 0, 1, 0.05)}
        <CurveGraph
          title="منحنى اللمعان (توزيع الانعكاس)"
          xLabel="من حافة اللمعة إلى مركزها"
          yLabel="الشدة"
          yMax={1.5}
          pts={v.specular}
          onChange={(specular) => set({ specular })}
        />
        {slider('قوة اللمعان', 'specStrength', 0, 3, 0.05)}
        {slider('عرض انتشار اللمعان', 'specWidth', 0.02, 1, 0.01)}
      </div>
    </div>
  );
};
