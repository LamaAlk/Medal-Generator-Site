import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  LEATHER_PALETTES,
  type LeatherPalette,
  type MetalId,
} from './data/keychainConfig';
import {
  BOOK_PRESETS,
  createConfigFromPreset,
  type BookConfig,
  type MountedCharmItem,
} from './data/bookPresets';
import { RenderShowcase } from './components/RenderShowcase';
import {
  InteractiveViewer3D,
  type MountedMedallionPayload,
} from './components/InteractiveViewer3D';
import { BookStudio3D } from './components/BookStudio3D';

type ViewMode = 'books' | 'interactive' | 'showcase';

const BOOK_CONFIG_STORAGE_KEY = 'albalad_alameen_book_config_v1';

function loadSavedBookConfig(): BookConfig {
  try {
    const raw = window.localStorage.getItem(BOOK_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BookConfig>;
      if (parsed && typeof parsed.presetId === 'string' && typeof parsed.widthMm === 'number') {
        return { ...createConfigFromPreset(BOOK_PRESETS[0]), ...parsed };
      }
    }
  } catch {
    // ignore storage errors
  }
  return createConfigFromPreset(BOOK_PRESETS[0]);
}

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('books');
  const [initialStudioMode, setInitialStudioMode] = useState<'procedural' | 'sculpted'>('procedural');
  const [palette, setPalette] = useState<LeatherPalette>(LEATHER_PALETTES[0]);
  const [metalId, setMetalId] = useState<MetalId>(LEATHER_PALETTES[0].defaultMetal);
  const [uploadedImage, setUploadedImage] = useState<{ url: string; name: string } | null>(null);
  const [bookConfig, setBookConfig] = useState<BookConfig>(() => loadSavedBookConfig());
  const [mountedCharms, setMountedCharms] = useState<MountedCharmItem[]>([]);

  const customCharmGroupsRef = useRef<Record<string, THREE.Group>>({});
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const uploadUrlRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(BOOK_CONFIG_STORAGE_KEY, JSON.stringify(bookConfig));
    } catch {
      // ignore quota errors
    }
  }, [bookConfig]);

  useEffect(() => {
    return () => {
      if (uploadUrlRef.current) {
        URL.revokeObjectURL(uploadUrlRef.current);
      }
    };
  }, []);

  const handleSelectPalette = (next: LeatherPalette) => {
    setPalette(next);
    setMetalId(next.defaultMetal);
  };

  const openViewer = (mode: 'procedural' | 'sculpted' = 'procedural') => {
    setInitialStudioMode(mode);
    setViewMode('interactive');
  };

  const handleMountToBook = (payload: MountedMedallionPayload) => {
    const id = `custom-${Date.now()}`;
    customCharmGroupsRef.current[id] = payload.object3D;

    const existingCount = mountedCharms.length;
    const spread =
      existingCount === 0
        ? 0
        : (existingCount % 2 === 1 ? -0.15 : 0.15) * Math.ceil(existingCount / 2);

    const newItem: MountedCharmItem = {
      id,
      nameAr: payload.nameAr,
      source: 'custom',
      previewDataUrl: payload.previewDataUrl,
      attachMode: payload.recommendedAttach,
      offsetXRatio: THREE.MathUtils.clamp(payload.offsetXRatio ?? spread, -0.45, 0.45),
      offsetYMm: payload.offsetYMm ?? 0,
      offsetZMm: 0,
      scalePercent: payload.scalePercent ?? 100,
      rotationDeg: 0,
      metalFinish: bookConfig.hardwareFinish,
      openingType: payload.openingType,
      spineEyeletIndex: existingCount,
    };

    setMountedCharms((prev) => [...prev, newItem]);
    // Make sure the book cover is closed enough to immediately display the mounted charm cleanly
    if (bookConfig.openAmount >= 0.18 && payload.recommendedAttach !== 'cover-pin') {
      setBookConfig((prev) => ({ ...prev, openAmount: 0, ...(payload.replaceBookStrap ? { cordEnabled: false } : {}) }));
    }
    setViewMode('books');
  };

  const handleGlobalImageSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadUrlRef.current) {
      URL.revokeObjectURL(uploadUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    uploadUrlRef.current = url;
    setUploadedImage({ url, name: file.name });
    setInitialStudioMode('sculpted');
    setViewMode('interactive');
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-[#F5F3EF] text-[#1C1917]">
      {/* Global image picker for launching directly into 3D sculpting */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleGlobalImageSelected}
        className="hidden"
      />

      {/* Clean 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-6 border-b border-[#1C1917]/10 bg-[#F5F3EF] px-6 lg:px-10">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setViewMode('books')}
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
        >
          استديو الكتب
        </button>

        {/* Zone 2: Clean text navigation links for Stage 1, Stage 2, Showcase */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]">
          <button
            type="button"
            onClick={() => setViewMode('books')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              viewMode === 'books'
                ? 'border-[#7D3F4B] text-[#1C1917] font-semibold'
                : 'border-transparent hover:text-[#1C1917]'
            }`}
          >
            1. الكتب (10 أنماط)
          </button>
          <button
            type="button"
            onClick={() => openViewer('procedural')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              viewMode === 'interactive'
                ? 'border-[#7D3F4B] text-[#1C1917] font-semibold'
                : 'border-transparent hover:text-[#1C1917]'
            }`}
          >
            2. تصميم الميدالية
          </button>
          <button
            type="button"
            onClick={() => setViewMode('showcase')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              viewMode === 'showcase'
                ? 'border-[#7D3F4B] text-[#1C1917] font-semibold'
                : 'border-transparent hover:text-[#1C1917]'
            }`}
          >
            الصور الواقعية
          </button>
        </nav>

        {/* Zone 3: Single primary action button */}
        <button
          type="button"
          onClick={() =>
            viewMode === 'books' ? openViewer('procedural') : setViewMode('books')
          }
          className="rounded-lg bg-[#1C1917] px-4 py-2 text-xs font-medium text-[#F5F3EF] transition-colors hover:bg-[#332E2B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {viewMode === 'books' ? 'تصميم ميدالية وتركيبها' : 'العودة لاستوديو الكتب'}
        </button>
      </header>

      {/* Active Workspace */}
      {viewMode === 'books' ? (
        <BookStudio3D
          bookConfig={bookConfig}
          onChangeBookConfig={setBookConfig}
          mountedCharms={mountedCharms}
          onChangeMountedCharms={setMountedCharms}
          customCharmGroupsRef={customCharmGroupsRef}
          onOpenMedallionDesigner={(mode) => openViewer(mode ?? 'procedural')}
        />
      ) : viewMode === 'showcase' ? (
        <>
          <RenderShowcase
            selectedPalette={palette}
            onSelectPalette={handleSelectPalette}
            onOpenInteractive3D={() => openViewer('procedural')}
            onOpenSculptor={() => openViewer('sculpted')}
            onUploadNewImage={() => uploadInputRef.current?.click()}
          />
          <footer className="mt-16 border-t border-[#1C1917]/10 px-6 py-8 text-center text-xs text-[#78716C]">
            <span>تحويل رقمي ثلاثي الأبعاد من التصميم الأصلي</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>جلد طبيعي محبب وإكسسوارات معدنية مصقولة</span>
          </footer>
        </>
      ) : (
        <InteractiveViewer3D
          key={`${initialStudioMode}-${uploadedImage?.url ?? 'default'}`}
          palette={palette}
          onSelectPalette={handleSelectPalette}
          metalId={metalId}
          onSelectMetal={setMetalId}
          initialMode={initialStudioMode}
          initialImageUrl={uploadedImage?.url ?? null}
          initialImageName={uploadedImage?.name ?? null}
          activeBookName={bookConfig.nameAr}
          onMountToBook={handleMountToBook}
          bookConfig={bookConfig}
        />
      )}
    </div>
  );
}
