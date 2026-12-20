import { useState } from 'react';
import { Box, Download, Check, ImagePlus } from 'lucide-react';
import {
  LEATHER_PALETTES,
  ORIGINAL_REFERENCE_SRC,
  RENDER_SHOTS,
  type LeatherPalette,
  type RenderShot,
} from '../data/keychainConfig';
import { PhotoComparisonSlider } from './PhotoComparisonSlider';

interface RenderShowcaseProps {
  selectedPalette: LeatherPalette;
  onSelectPalette: (palette: LeatherPalette) => void;
  onOpenInteractive3D: () => void;
  onOpenSculptor: () => void;
  onUploadNewImage: () => void;
}

export function RenderShowcase({
  selectedPalette,
  onSelectPalette,
  onOpenInteractive3D,
  onOpenSculptor,
  onUploadNewImage,
}: RenderShowcaseProps) {
  const compareShots = RENDER_SHOTS.filter((s) => s.supportsCompare);
  const macroShot = RENDER_SHOTS.find((s) => s.id === 'macro-angle')!;

  const activeShot: RenderShot =
    compareShots.find((s) => s.paletteId === selectedPalette.id) ??
    compareShots[0];

  const [downloadedId, setDownloadedId] = useState<string | null>(null);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  const handleDownload = (shot: RenderShot) => {
    const link = document.createElement('a');
    link.href = shot.src;
    link.download = shot.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloadedId(shot.id);
    window.setTimeout(() => setDownloadedId(null), 1800);
  };

  return (
    <main className="mx-auto max-w-[1220px] px-6 py-10 lg:py-14">
      {/* Hero Split: Balanced 2-column showcase */}
      <section className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-14">
        {/* Right Column (Visual First in RTL reads comfortably on desktop right) */}
        <div className="lg:col-span-6">
          <PhotoComparisonSlider
            beforeSrc={ORIGINAL_REFERENCE_SRC}
            afterSrc={activeShot.src}
            beforeLabel="التصميم الأصلي (لباد)"
            afterLabel="جلد ثلاثي الأبعاد"
            alt={activeShot.titleAr}
          />
        </div>

        {/* Left Column: Editorial Narrative, Colorway Selector & Actions */}
        <div className="flex flex-col justify-between gap-8 py-2 lg:col-span-6">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
              <span>جلد طبيعي محبب</span>
              <span aria-hidden="true">·</span>
              <span>خط عربي بارز</span>
              <span aria-hidden="true">·</span>
              <span>خياطة سرجية</span>
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.22] text-[#1C1917] sm:text-5xl [text-wrap:balance]">
              رَبِّ اجْعَلْ هَٰذَا الْبَلَدَ آمِناً
            </h1>

            <p className="max-w-[56ch] text-[15px] leading-relaxed text-[#57534E]">
              تم تحويل تصميمكِ المطرز باللباد إلى ميدالية جلدية فاخرة ثلاثية
              الأبعاد مع الحفاظ الكامل على تفاصيل القلب المتموج، تشكيل الخط
              العربي البارز، ومعالم المملكة (برج جدة، الفيصلية، المملكة، برج
              الساعة والحرم المكي) مضافاً إليها حلقة مفاتيح ومشبك معدني متكامل.
            </p>

            {/* Hairline specification strip */}
            <div className="grid grid-cols-3 gap-4 border-y border-[#1C1917]/10 py-5">
              <div>
                <p className="text-xs text-[#78716C]">سماكة المجسم</p>
                <p className="mt-1 text-base font-semibold text-[#1C1917] tabular-nums">
                  5 مم (0.5 سم)
                </p>
              </div>
              <div>
                <p className="text-xs text-[#78716C]">طبقات الجلد</p>
                <p className="mt-1 text-base font-semibold text-[#1C1917] tabular-nums">
                  4 طبقات بارزة
                </p>
              </div>
              <div>
                <p className="text-xs text-[#78716C]">التشطيب</p>
                <p className="mt-1 text-base font-semibold text-[#1C1917]">
                  حواف مصقولة
                </p>
              </div>
            </div>

            {/* Interactive Leather Colorway Selector */}
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-[#1C1917]">
                  اختر لون الجلد للمقارنة
                </span>
                <span className="text-xs text-[#78716C]">
                  {selectedPalette.nameAr}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {compareShots.map((shot) => {
                  const p = LEATHER_PALETTES.find((x) => x.id === shot.paletteId);
                  if (!p) return null;
                  const isActive = shot.id === activeShot.id;
                  return (
                    <button
                      key={shot.id}
                      type="button"
                      onClick={() => onSelectPalette(p)}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-right text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'border-[#1C1917] bg-[#1C1917] text-[#F5F3EF]'
                          : 'border-[#1C1917]/10 bg-white text-[#44403C] hover:border-[#1C1917]/25'
                      }`}
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: p.swatchHex }}
                      />
                      <span className="truncate">{p.nameAr}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenInteractive3D}
              className="flex items-center gap-2 rounded-xl bg-[#1C1917] px-6 py-3 text-sm font-medium text-[#F5F3EF] transition-colors hover:bg-[#312D2A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Box className="h-4 w-4" />
              <span>تدوير المجسم 360°</span>
            </button>

            <button
              type="button"
              onClick={onUploadNewImage}
              className="flex items-center gap-2 rounded-xl bg-[#9E5A68] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#894A57] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" />
              <span>إضافة صورة جديدة</span>
            </button>

            <button
              type="button"
              onClick={onOpenSculptor}
              className="flex items-center gap-2 rounded-xl border border-[#9E5A68]/35 bg-[#FAF4F5] px-5 py-3 text-sm font-medium text-[#7A3F4B] transition-colors hover:bg-[#F3E6E9] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>تشكيل الأصلية</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownload(activeShot)}
              className="flex items-center gap-2 rounded-xl border border-[#1C1917]/15 bg-white px-5 py-3 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#FAF9F6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {downloadedId === activeShot.id ? (
                <>
                  <Check className="h-4 w-4 text-[#184F3F]" />
                  <span>تم التنزيل</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>تحميل الصورة</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Macro 3D Depth Spotlight */}
      <section className="mt-20 grid grid-cols-1 items-center gap-8 border-t border-[#1C1917]/10 pt-14 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-2xl bg-[#E8E3DA] shadow-[0_14px_40px_rgba(28,25,23,0.08)]">
            {!imageErrors[macroShot.id] ? (
              <img
                src={macroShot.src}
                alt={macroShot.titleAr}
                referrerPolicy="no-referrer"
                onError={() =>
                  setImageErrors((prev) => ({ ...prev, [macroShot.id]: true }))
                }
                className="aspect-[4/3] w-full object-cover"
              />
            ) : (
              <div className="flex aspect-[4/3] w-full items-center justify-center bg-[#E4DFD6] text-sm text-[#57534E]">
                تعذّر تحميل صورة الماكرو
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <p className="text-xs text-[#78716C]">تفاصيل الصنعة</p>
          <h2 className="font-display text-3xl font-bold text-[#1C1917]">
            {macroShot.titleAr}
          </h2>
          <p className="text-[15px] leading-relaxed text-[#57534E]">
            {macroShot.captionAr}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleDownload(macroShot)}
              className="flex items-center gap-2 rounded-xl border border-[#1C1917]/15 bg-white px-5 py-2.5 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#FAF9F6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {downloadedId === macroShot.id ? (
                <>
                  <Check className="h-4 w-4 text-[#184F3F]" />
                  <span>تم التنزيل</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>تحميل لقطة الماكرو</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Complete Colorway Variations Gallery */}
      <section className="mt-20 border-t border-[#1C1917]/10 pt-14">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[#78716C]">خيارات الجلود الطبيعية</p>
            <h2 className="font-display mt-1 text-3xl font-bold text-[#1C1917]">
              ثلاثة إصدارات جلدية جاهزة
            </h2>
          </div>
          <p className="text-xs text-[#78716C]">
            انقر على أي إصدار لعرضه داخل أداة المقارنة أعلاه
          </p>
        </div>

        <div className="grid grid-cols-1 gap-7 md:grid-cols-3">
          {compareShots.map((shot) => {
            const p = LEATHER_PALETTES.find((x) => x.id === shot.paletteId)!;
            const isSelected = shot.id === activeShot.id;
            return (
              <article
                key={shot.id}
                className="group flex flex-col gap-4"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectPalette(p);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`block w-full overflow-hidden rounded-2xl bg-[#E8E3DA] text-right transition-all cursor-pointer ${
                    isSelected
                      ? 'ring-2 ring-[#1C1917] ring-offset-4 ring-offset-[#F5F3EF]'
                      : 'hover:opacity-95'
                  }`}
                >
                  {!imageErrors[shot.id] ? (
                    <img
                      src={shot.src}
                      alt={shot.titleAr}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImageErrors((prev) => ({ ...prev, [shot.id]: true }))
                      }
                      className="aspect-[3/4] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex aspect-[3/4] w-full items-center justify-center bg-[#E4DFD6] text-sm text-[#57534E]">
                      {shot.titleAr}
                    </div>
                  )}
                </button>

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#1C1917]">
                      {p.nameAr}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#78716C]">
                      {p.subtitleAr}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownload(shot)}
                    aria-label={`تحميل صورة ${p.nameAr}`}
                    title={`تحميل صورة ${p.nameAr}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#1C1917]/12 bg-white text-[#1C1917] transition-colors hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    {downloadedId === shot.id ? (
                      <Check className="h-4 w-4 text-[#184F3F]" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
