import { useCallback, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

interface PhotoComparisonSliderProps {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel: string;
  afterLabel: string;
  alt: string;
}

export function PhotoComparisonSlider({
  beforeSrc,
  afterSrc,
  beforeLabel,
  afterLabel,
  alt,
}: PhotoComparisonSliderProps) {
  const [position, setPosition] = useState(64);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [afterError, setAfterError] = useState(false);
  const [beforeError, setBeforeError] = useState(false);

  const updatePosition = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(100, Math.max(0, ratio)));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updatePosition(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updatePosition(e.clientX);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  return (
    <div
      ref={containerRef}
      dir="ltr"
      role="slider"
      tabIndex={0}
      aria-label="مقارنة التصميم الأصلي بالميدالية الجلدية ثلاثية الأبعاد"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(position)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') setPosition((p) => Math.max(0, p - 4));
        if (e.key === 'ArrowRight') setPosition((p) => Math.min(100, p + 4));
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative aspect-[3/4] w-full select-none overflow-hidden rounded-2xl bg-[#E8E3DA] cursor-ew-resize touch-none shadow-[0_18px_48px_rgba(28,25,23,0.10)]"
    >
      {/* After image (Converted 3D Leather Keychain) fills the right / full base */}
      {!afterError ? (
        <img
          src={afterSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setAfterError(true)}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#DFD5C8] to-[#C8B9AB] text-sm text-[#44403C]">
          تعذّر تحميل صورة الميدالية
        </div>
      )}

      {/* Before image (Original felt attachment) clipped smoothly */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        {!beforeError ? (
          <img
            src={beforeSrc}
            alt="التصميم الأصلي المطرز"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setBeforeError(true)}
            className="h-full w-full object-cover object-center"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#E4DFD6] text-sm text-[#57534E]">
            الصورة الأصلية غير متاحة
          </div>
        )}
      </div>

      {/* Measured contrast label scrims */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/55 via-black/20 to-transparent" />
      <span className="pointer-events-none absolute bottom-3.5 left-4 text-xs font-medium text-white">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute bottom-3.5 right-4 text-xs font-medium text-white">
        {afterLabel}
      </span>

      {/* Divider line & drag handle */}
      <div
        className="pointer-events-none absolute inset-y-0 w-px bg-white/95 shadow-[0_0_8px_rgba(0,0,0,0.35)]"
        style={{ left: `${position}%` }}
      >
        <div className="flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#1C1917]/90 text-white shadow-lg absolute top-1/2 left-0">
          <MoveHorizontal className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}
