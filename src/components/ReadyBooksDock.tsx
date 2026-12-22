import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { BOOK_PRESETS, createConfigFromPreset, type BookConfig } from '../data/bookPresets';

/** كتب «لمى» الجاهزة: صورة غلاف مفرود + ألفا مفرودة بنفس المقاس، تتركب على المخطط 20×26 */
const COLOR_NAMES = ['أسود', 'ماهوجني', 'برغندي', 'روزوود', 'وردي ترابي', 'وردي فاتح', 'بني شوكولاتة'];

const SETS = [
  {
    id: 'l1',
    nameAr: 'لمى ١',
    hex: ['#383637', '#5b2927', '#48272d', '#905c55', '#d7919e', '#f0bfc5', '#553428'],
    reliefDepthMm: 1.0,
    bumpScale: 0.032,
  },
  {
    id: 'l2',
    nameAr: 'لمى ٢',
    hex: ['#302f30', '#55211f', '#411f25', '#8c564f', '#d58e9a', '#efbdc3', '#4e2c20'],
    reliefDepthMm: 0.6,
    bumpScale: 0.028,
  },
];

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(v * k).toString(16).padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

function readyBookConfig(set: (typeof SETS)[number], i: number): BookConfig {
  const preset = BOOK_PRESETS.find((p) => p.id === 'custom-dieline-20x26') ?? BOOK_PRESETS[0];
  const alpha = `/assets/aistudio/lama/${set.id}-a.png`;
  const hex = set.hex[i];
  return {
    ...createConfigFromPreset(preset),
    nameAr: `${set.nameAr} ${COLOR_NAMES[i]}`,
    textureUrl: `/assets/aistudio/lama/${set.id}-c${i + 1}.jpg`,
    textureId: `lama-${set.id}-c${i + 1}`,
    textureEnabled: true,
    coverColorHex: '#FFFFFF',
    colorWrapWhole: true,
    colorWrapZoomPct: 100,
    alphaEnabled: true,
    bumpId: `lama-${set.id}`,
    bumpUrl: alpha,
    bumpWholeUrl: alpha,
    bumpRepeat: 1,
    bumpInvert: false,
    bumpScale: set.bumpScale,
    reliefDepthMm: set.reliefDepthMm,
    suedeColorHex: shade(hex, 0.75),
    edgeColorHex: shade(hex, 0.55),
    cordColorHex: shade(hex, 0.7),
    ribbonColorHex: shade(hex, 0.85),
  };
}

interface ReadyBooksDockProps {
  activeTextureId?: string | null;
  onPick: (config: BookConfig) => void;
}

export function ReadyBooksDock({ activeTextureId, onPick }: ReadyBooksDockProps) {
  const [open, setOpen] = useState(true);
  return (
    <div className="shrink-0 bg-[#1C1917] px-3 py-2 text-[#F5F3EF]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 text-xs font-bold cursor-pointer"
      >
        <span>مكتبة لمى — كتب جاهزة</span>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
      </button>
      {open &&
        SETS.map((set) => (
          <div key={set.id} className="mt-1.5 flex items-center gap-2">
            <span className="w-10 shrink-0 text-[11px] font-semibold text-[#D6D3D1]">{set.nameAr}</span>
            <div className="grid min-w-0 flex-1 grid-cols-7 gap-1.5">
              {COLOR_NAMES.map((name, i) => {
                const selected = activeTextureId === `lama-${set.id}-c${i + 1}`;
                return (
                  <button
                    key={name}
                    type="button"
                    title={`${set.nameAr} ${name}`}
                    aria-pressed={selected}
                    onClick={() => onPick(readyBookConfig(set, i))}
                    className={`flex min-w-0 flex-col items-center rounded-lg py-1 cursor-pointer ${
                      selected ? 'bg-[#7D3F4B]' : 'bg-white/5 hover:bg-white/15'
                    }`}
                  >
                    <img
                      src={`/assets/aistudio/lama/b-${set.id}-c${i + 1}.png`}
                      alt=""
                      className="h-[clamp(40px,7vh,76px)] w-auto max-w-full object-contain"
                    />
                    <span className="max-w-full truncate text-[10px]">{name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
    </div>
  );
}
