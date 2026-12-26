import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  LayoutGrid,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  computeDaysUntilIso,
  DESK_STUDY_QUOTES,
  resolveCityWeatherFallback,
} from '@/components/desk-display/deskDisplayUtils';
import {
  deleteDeskFramePhoto,
  listDeskFramePhotos,
  reorderDeskFramePhotos,
  saveDeskFramePhoto,
  type DeskFramePhotoRecord,
} from '@/lib/dexie';
import { computeGlobalStreak } from '@/lib/commandUtils';
import { cn } from '@/lib/utils';
import { useCommandStore } from '@/stores/useCommandStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import {
  useDeskDisplayStore,
  type PhotoFrameLayout,
} from '@/stores/useDeskDisplayStore';
import { useThemeStore } from '@/stores/useThemeStore';

interface MultiPhotoFrameViewProps {
  compact?: boolean;
  einkMode?: boolean;
}

interface PhotoItem {
  id: string;
  title: string;
  url: string;
  isBuiltIn?: boolean;
}

export type TelemetryDialMode = 'temp-c' | 'temp-f' | 'streak' | 'exam' | 'focus';

const TELEMETRY_CYCLE: readonly TelemetryDialMode[] = [
  'temp-c',
  'temp-f',
  'streak',
  'exam',
  'focus',
];

/**
 * 4 Curated calm architectural/nature SVG scenes so the 3-Dial Photo Frame looks museum-ready
 * immediately before the user uploads their own local photos to Dexie IndexedDB.
 */
const CURATED_FALLBACK_SCENES: readonly PhotoItem[] = [
  {
    id: 'curated-kyoto-rain',
    title: 'Kyoto Rain Sanctuary',
    isBuiltIn: true,
    url: `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0F172A"/><stop offset="55%" stop-color="#1E293B"/><stop offset="100%" stop-color="#334155"/></linearGradient></defs><rect width="800" height="520" fill="url(#g1)"/><circle cx="620" cy="130" r="52" fill="#F5B971" opacity="0.88"/><path d="M0 390 Q220 310 430 370 T800 340 L800 520 L0 520 Z" fill="#0B1120"/><path d="M0 430 Q300 370 550 420 T800 400 L800 520 L0 520 Z" fill="#060913"/></svg>`,
    )}`,
  },
  {
    id: 'curated-nordic-fjord',
    title: 'Nordic Fjord Dawn',
    isBuiltIn: true,
    url: `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520"><defs><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E293B"/><stop offset="60%" stop-color="#475569"/><stop offset="100%" stop-color="#94A3B8"/></linearGradient></defs><rect width="800" height="520" fill="url(#g2)"/><polygon points="80,420 260,180 440,420" fill="#1E2530"/><polygon points="310,420 520,140 730,420" fill="#141A22"/><rect y="410" width="800" height="110" fill="#0F141C"/></svg>`,
    )}`,
  },
  {
    id: 'curated-warm-library',
    title: 'Warm Timber Study',
    isBuiltIn: true,
    url: `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520"><defs><linearGradient id="g3" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#271B14"/><stop offset="60%" stop-color="#3E2A1E"/><stop offset="100%" stop-color="#1A120D"/></linearGradient></defs><rect width="800" height="520" fill="url(#g3)"/><circle cx="240" cy="220" r="110" fill="#F5B971" opacity="0.22"/><rect x="120" y="340" width="560" height="18" rx="9" fill="#6E4D36"/><rect x="180" y="230" width="38" height="110" rx="6" fill="#B9985A"/><rect x="226" y="250" width="32" height="90" rx="6" fill="#7A9184"/><rect x="266" y="215" width="42" height="125" rx="6" fill="#C57B57"/></svg>`,
    )}`,
  },
  {
    id: 'curated-alpine-stars',
    title: 'Alpine Starlight Observatory',
    isBuiltIn: true,
    url: `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520"><rect width="800" height="520" fill="#070B14"/><circle cx="150" cy="95" r="2.5" fill="#FFF"/><circle cx="340" cy="65" r="2" fill="#7DD3FC"/><circle cx="520" cy="115" r="3" fill="#FDE68A"/><circle cx="670" cy="80" r="2" fill="#FFF"/><path d="M0 410 L210 250 L390 370 L590 210 L800 390 L800 520 L0 520 Z" fill="#111827"/></svg>`,
    )}`,
  },
];

export function MultiPhotoFrameView({
  compact = false,
  einkMode = false,
}: MultiPhotoFrameViewProps) {
  const photoLayout = useDeskDisplayStore((s) => s.photoLayout);
  const setPhotoLayout = useDeskDisplayStore((s) => s.setPhotoLayout);
  const photoIntervalSec = useDeskDisplayStore((s) => s.photoIntervalSec);
  const setPhotoIntervalSec = useDeskDisplayStore((s) => s.setPhotoIntervalSec);
  const photoShowQuote = useDeskDisplayStore((s) => s.photoShowQuote);
  const setPhotoShowQuote = useDeskDisplayStore((s) => s.setPhotoShowQuote);
  const use24HourClock = useDeskDisplayStore((s) => s.use24HourClock);
  const weatherCity = useDeskDisplayStore((s) => s.weatherCity);
  const oledNightMode = useDeskDisplayStore((s) => s.oledNightMode);
  const nightTint = useDeskDisplayStore((s) => s.nightTint);
  const colorMode = useThemeStore((s) => s.colorMode);

  const countdowns = useCountdownStore((s) => s.items);
  const focusSessions = useCommandStore((s) => s.focusSessions);

  const [userPhotos, setUserPhotos] = useState<PhotoItem[]>([]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [manageOpen, setManageOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [dialMode, setDialMode] = useState<TelemetryDialMode>('temp-c');
  const [now, setNow] = useState(() => new Date());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    const urlsToRevoke: string[] = [];

    listDeskFramePhotos()
      .then((records) => {
        if (!active) return;
        const mapped = records.map((r) => {
          const url = URL.createObjectURL(r.blob);
          urlsToRevoke.push(url);
          return { id: r.id, title: r.title, url };
        });
        setUserPhotos(mapped);
      })
      .catch(() => {
        // Fallback silently in non-IndexedDB environments
      });

    return () => {
      active = false;
      urlsToRevoke.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const displayPhotos: readonly PhotoItem[] =
    userPhotos.length > 0 ? userPhotos : CURATED_FALLBACK_SCENES;

  useEffect(() => {
    const id = window.setInterval(() => {
      setSlideIndex((i) => (i + 1) % Math.max(1, displayPhotos.length));
    }, photoIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [photoIntervalSec, displayPhotos.length]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: PhotoItem[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      if (!file || !file.type.startsWith('image/')) continue;
      const record: DeskFramePhotoRecord = {
        id: `frame-photo-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        title: file.name.replace(/\.[^.]+$/, '').slice(0, 36) || 'Desk Frame Photo',
        mimeType: file.type,
        sizeBytes: file.size,
        blob: file,
        sortOrder: userPhotos.length + i,
        createdAt: Date.now(),
      };
      await saveDeskFramePhoto(record);
      added.push({
        id: record.id,
        title: record.title,
        url: URL.createObjectURL(file),
      });
    }
    if (added.length > 0) {
      setUserPhotos((prev) => [...prev, ...added]);
    }
  };

  const handleMovePhoto = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= userPhotos.length) return;
    const next = [...userPhotos];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    setUserPhotos(next);
    await reorderDeskFramePhotos(next.map((p) => p.id));
  };

  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const handleDeletePhoto = (id: string) => {
    const target = userPhotos.find((p) => p.id === id);
    requestDelete({
      title: 'Remove desk photo?',
      description: target
        ? `Remove "${target.title}" from your Standby Photo Frame?`
        : 'Remove this photo from your Standby Frame?',
      confirmLabel: 'Remove Photo',
      onConfirm: async () => {
        setUserPhotos((prev) => prev.filter((p) => p.id !== id));
        await deleteDeskFramePhoto(id);
      },
    });
  };

  const cycleRightDial = () => {
    setDialMode((curr) => {
      const idx = TELEMETRY_CYCLE.indexOf(curr);
      return TELEMETRY_CYCLE[(idx + 1) % TELEMETRY_CYCLE.length] ?? 'temp-c';
    });
  };

  // Date & Time values matching the physical 3-Dial Frame LCD layout
  const monthNum = now.getMonth() + 1;
  const dayNum = now.getDate();
  const weekdayShort = now
    .toLocaleDateString('en-US', { weekday: 'short' })
    .toUpperCase();

  const rawHours = now.getHours();
  const isPm = rawHours >= 12;
  const displayHour = use24HourClock
    ? String(rawHours).padStart(2, '0')
    : String(rawHours % 12 || 12);
  const displayMinute = String(now.getMinutes()).padStart(2, '0');
  const colonVisible = now.getSeconds() % 2 === 0;

  const weatherSnap = resolveCityWeatherFallback(weatherCity);
  const tempCVal = Number(weatherSnap.tempC).toFixed(1);
  const [tempCWhole, tempCDec] = tempCVal.split('.');
  const tempFVal = (weatherSnap.tempC * 1.8 + 32).toFixed(1);
  const [tempFWhole, tempFDec] = tempFVal.split('.');

  const streakSummary = useMemo(
    () => computeGlobalStreak(focusSessions, now),
    [focusSessions, now],
  );
  const primaryExam = countdowns[0];
  const examDaysLeft = primaryExam
    ? computeDaysUntilIso(primaryExam.target_date, now)
    : 14;
  const quote =
    DESK_STUDY_QUOTES[now.getDate() % DESK_STUDY_QUOTES.length] ?? DESK_STUDY_QUOTES[0]!;

  const pickPhoto = (offset: number): PhotoItem =>
    displayPhotos[(slideIndex + offset) % displayPhotos.length] ??
    CURATED_FALLBACK_SCENES[0]!;

  // Physical frame material polarity: Ceramic White in Light, Matte Obsidian in OLED, Warm Paper in E-Ink
  const isLightFrame = colorMode === 'light' && !oledNightMode && !einkMode;

  const outerFrameClass = einkMode
    ? 'bg-[#EAE6DC] border-[#161616] text-[#161616] shadow-none'
    : isLightFrame
      ? 'bg-[#F6F6F4] border-[#E4E3DF] text-[#181A18] shadow-[0_24px_64px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.95)]'
      : 'bg-[#0E0E11] border-white/[0.09] text-[#F4F2EC] shadow-[0_28px_72px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.06)]';

  const steppedMoldingClass = einkMode
    ? 'bg-[#F4F2EC] border-[#161616]'
    : isLightFrame
      ? 'bg-[#FAFAF8] border-[#E7E6E2] shadow-[0_4px_12px_rgba(0,0,0,0.05),inset_0_1px_0_rgba(255,255,255,1)]'
      : 'bg-[#141519] border-white/[0.08] shadow-[0_6px_18px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.05)]';

  const dialOuterRimClass = einkMode
    ? 'bg-[#F4F2EC] border-[#161616]'
    : isLightFrame
      ? 'bg-[#ECECE9] border-[#DCDCD8] shadow-[inset_0_3px_8px_rgba(0,0,0,0.16),0_1px_0_rgba(255,255,255,0.9)]'
      : 'bg-[#070709] border-white/[0.09] shadow-[inset_0_4px_12px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.05)]';

  const dialLcdClass = einkMode
    ? 'bg-[#F4F2EC] text-[#161616]'
    : oledNightMode
      ? nightTint === 'red'
        ? 'bg-[#000000] text-rose-300'
        : 'bg-[#000000] text-[#F5B971]'
      : isLightFrame
        ? 'bg-[radial-gradient(circle_at_35%_28%,#C3CDC0_0%,#A4B0A0_62%,#8E9A8A_100%)] text-[#171D17] shadow-[inset_0_4px_10px_rgba(18,28,18,0.28)]'
        : 'bg-[radial-gradient(circle_at_35%_25%,#14161D_0%,#090A0E_70%,#040406_100%)] text-[#F1EFE9] shadow-[inset_0_5px_14px_rgba(0,0,0,0.9)]';

  const renderPhotoGrid = () => {
    if (photoLayout === 'duo-2') {
      return (
        <div className="grid h-full w-full grid-cols-2 gap-1.5">
          {[pickPhoto(0), pickPhoto(1)].map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="relative overflow-hidden bg-black/15">
              <img
                src={item.url}
                alt={item.title}
                className={cn(
                  'h-full w-full object-cover transition-transform duration-700',
                  einkMode && 'grayscale contrast-125',
                )}
              />
            </div>
          ))}
        </div>
      );
    }

    if (photoLayout === 'strip-3') {
      return (
        <div className="grid h-full w-full grid-cols-3 gap-1.5">
          {[pickPhoto(0), pickPhoto(1), pickPhoto(2)].map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="relative overflow-hidden bg-black/15">
              <img
                src={item.url}
                alt={item.title}
                className={cn(
                  'h-full w-full object-cover',
                  einkMode && 'grayscale contrast-125',
                )}
              />
            </div>
          ))}
        </div>
      );
    }

    if (photoLayout === 'bento-4') {
      return (
        <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-1.5">
          {[pickPhoto(0), pickPhoto(1), pickPhoto(2), pickPhoto(3)].map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="relative overflow-hidden bg-black/15">
              <img
                src={item.url}
                alt={item.title}
                className={cn(
                  'h-full w-full object-cover',
                  einkMode && 'grayscale contrast-125',
                )}
              />
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="relative h-full w-full overflow-hidden bg-black/15">
        <img
          key={pickPhoto(0).id}
          src={pickPhoto(0).url}
          alt={pickPhoto(0).title}
          className={cn(
            'h-full w-full object-cover transition-opacity duration-700',
            einkMode && 'grayscale contrast-125',
          )}
        />
      </div>
    );
  };

  return (
    <div
      data-testid="multi-photo-frame-view"
      onMouseEnter={() => setControlsVisible(true)}
      onMouseLeave={() => {
        if (!manageOpen) setControlsVisible(false);
      }}
      className={cn(
        'relative flex h-full w-full flex-col items-center justify-center overflow-hidden',
        compact ? 'p-1.5' : 'px-3 py-2 sm:px-6 sm:py-4',
      )}
    >
      {/* Floating Auto-Hiding Controls Pill (.locus-overlay-safe) */}
      {!compact ? (
        <div
          data-testid="photo-frame-controls-pill"
          className={cn(
            'locus-overlay-safe absolute top-2.5 z-30 flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] px-2.5 py-1.5 shadow-lg transition-opacity duration-300',
            controlsVisible || manageOpen
              ? 'opacity-100'
              : 'opacity-0 focus-within:opacity-100 hover:opacity-100',
          )}
        >
          {(
            [
              { id: 'slideshow', label: 'Single' },
              { id: 'duo-2', label: 'Duo' },
              { id: 'strip-3', label: 'Strip' },
              { id: 'bento-4', label: 'Bento' },
            ] as const
          ).map((l) => (
            <button
              key={l.id}
              type="button"
              data-testid={`photo-layout-${l.id}`}
              onClick={() => setPhotoLayout(l.id as PhotoFrameLayout)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                photoLayout === l.id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {l.label}
            </button>
          ))}

          <span className="h-3.5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

          {([10, 20, 30] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setPhotoIntervalSec(sec)}
              className={cn(
                'rounded-full px-2 py-0.5 font-mono text-[10px] transition-colors',
                photoIntervalSec === sec
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {sec}s
            </button>
          ))}

          <button
            type="button"
            onClick={() => setPhotoShowQuote(!photoShowQuote)}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
              photoShowQuote
                ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            Quote
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleUploadFiles(e.target.files)}
          />
          <button
            type="button"
            data-testid="upload-desk-photos-btn"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90"
          >
            <ImagePlus className="h-3 w-3" />
            <span>Add ({userPhotos.length})</span>
          </button>

          {userPhotos.length > 0 ? (
            <button
              type="button"
              onClick={() => setManageOpen((o) => !o)}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <LayoutGrid className="h-3 w-3" />
              <span>Reorder</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Reorder / Delete Tray for local Dexie photos */}
      {manageOpen && userPhotos.length > 0 && !compact ? (
        <div className="locus-overlay-safe absolute top-14 z-30 flex max-w-[92%] items-center gap-2 overflow-x-auto rounded-locus-md border border-[var(--border-strong)] p-2 shadow-xl">
          {userPhotos.map((p, idx) => (
            <div
              key={p.id}
              className="flex shrink-0 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5"
            >
              <img
                src={p.url}
                alt={p.title}
                className="h-9 w-12 rounded-locus-sm object-cover"
              />
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => void handleMovePhoto(idx, -1)}
                  className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)]"
                  title="Move Left"
                >
                  <ArrowLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleMovePhoto(idx, 1)}
                  className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)]"
                  title="Move Right"
                >
                  <ArrowRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeletePhoto(p.id)}
                  className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                  title="Remove Photo"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* =====================================================================
          SCULPTED ARCHITECTURAL 3-DIAL DESK PHOTO FRAME
          Proportionally modeled after the physical ceramic 3-dial frame:
          - Upper ~68%: Stepped inner rectangular molding + recessed photo cavity
          - Lower ~32%: 3 Horizontally aligned recessed circular LCD dials
         ===================================================================== */}
      <div
        data-testid="sculpted-3dial-photo-frame"
        onClick={() => setControlsVisible((v) => !v)}
        className={cn(
          'relative flex h-full max-h-[82dvh] w-full max-w-[660px] flex-col justify-between rounded-locus-md border transition-colors duration-300',
          compact ? 'p-2.5 gap-2' : 'p-4 sm:p-7 gap-4 sm:gap-6',
          outerFrameClass,
        )}
      >
        {/* Top ~68%: Stepped Inner Picture Molding + Recessed Photo Cavity */}
        <div
          className={cn(
            'relative flex min-h-0 flex-[68] flex-col rounded-locus-sm border',
            compact ? 'p-1.5' : 'p-2.5 sm:p-3.5',
            steppedMoldingClass,
          )}
        >
          <div className="relative h-full w-full overflow-hidden rounded-[4px] shadow-[inset_0_2px_8px_rgba(0,0,0,0.32)]">
            {renderPhotoGrid()}

            {/* Optional quiet quote overlay strip along bottom edge of photo */}
            {photoShowQuote && !compact ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-3.5 pt-6 pb-2.5 text-white">
                <p className="flex items-center gap-1.5 text-[11px] leading-snug italic opacity-95">
                  <Sparkles className="h-3 w-3 shrink-0 text-[#F5B971]" />
                  <span>&ldquo;{quote.text}&rdquo;</span>
                </p>
              </div>
            ) : null}
          </div>
        </div>

        {/* Bottom ~32%: 3 Recessed Circular LCD Dials Horizontally Aligned */}
        <div
          data-testid="photo-frame-bottom-info-bar"
          className="grid flex-[32] min-h-[96px] max-h-[168px] grid-cols-3 place-items-center gap-3 px-1 sm:gap-6 sm:px-4"
        >
          {/* DIAL 1 (LEFT): Calendar Date (M / D + hairline + DAY) */}
          <div
            data-testid="photo-frame-dial-date"
            className={cn(
              'flex aspect-square h-full max-h-[132px] w-auto items-center justify-center rounded-full border-[3px] p-1',
              dialOuterRimClass,
            )}
          >
            <div
              className={cn(
                'flex h-full w-full flex-col items-center justify-center rounded-full px-2 text-center select-none',
                dialLcdClass,
              )}
            >
              {/* Month / Day Row */}
              <div className="flex items-baseline justify-center gap-0.5 leading-none">
                <span className="font-mono text-[8px] font-bold tracking-wider opacity-65 sm:text-[9px]">
                  M
                </span>
                <span className="font-mono text-lg font-bold tracking-tight tabular-nums sm:text-[26px]">
                  {monthNum}/{dayNum}
                </span>
                <span className="font-mono text-[8px] font-bold tracking-wider opacity-65 sm:text-[9px]">
                  D
                </span>
              </div>

              {/* Crisp LCD Horizontal Hairline */}
              <span
                aria-hidden="true"
                className="my-1 h-[1.5px] w-[76%] bg-current opacity-35"
              />

              {/* Weekday Row */}
              <div className="flex items-baseline justify-center gap-1 leading-none">
                <span className="font-mono text-[7.5px] font-bold tracking-wider opacity-65 sm:text-[8.5px]">
                  DAY
                </span>
                <span className="font-mono text-base font-bold tracking-[0.12em] uppercase sm:text-[22px]">
                  {weekdayShort}
                </span>
              </div>
            </div>
          </div>

          {/* DIAL 2 (CENTER): Time (TIME + AM/PM + HH:MM) */}
          <div
            data-testid="photo-frame-dial-time"
            className={cn(
              'flex aspect-square h-full max-h-[132px] w-auto items-center justify-center rounded-full border-[3px] p-1',
              dialOuterRimClass,
            )}
          >
            <div
              className={cn(
                'flex h-full w-full flex-col items-center justify-center rounded-full px-2 text-center select-none',
                dialLcdClass,
              )}
            >
              <span className="font-mono text-[8.5px] font-bold tracking-[0.22em] uppercase opacity-70 sm:text-[9.5px]">
                TIME
              </span>
              <div className="mt-1 flex items-center justify-center gap-1 leading-none">
                {!use24HourClock ? (
                  <span className="self-start pt-0.5 font-mono text-[8px] font-bold uppercase opacity-75 sm:text-[9px]">
                    {isPm ? 'PM' : 'AM'}
                  </span>
                ) : null}
                <span className="font-mono text-xl font-bold tracking-tight tabular-nums sm:text-[29px]">
                  {displayHour}
                  <span
                    className={cn(
                      'mx-[1px] transition-opacity duration-200',
                      colonVisible ? 'opacity-90' : 'opacity-25',
                    )}
                  >
                    :
                  </span>
                  {displayMinute}
                </span>
              </div>
            </div>
          </div>

          {/* DIAL 3 (RIGHT): Interactive Telemetry (Tap to cycle °C -> °F -> STREAK -> EXAM -> FOCUS) */}
          <button
            type="button"
            data-testid="photo-frame-dial-telemetry"
            onClick={(e) => {
              e.stopPropagation();
              cycleRightDial();
            }}
            title="Tap to cycle: Temp °C → Temp °F → Streak → Exam → Today Focus"
            aria-label="Cycle telemetry dial between temperature, study streak, exam countdown, and focus minutes"
            className={cn(
              'group flex aspect-square h-full max-h-[132px] w-auto cursor-pointer items-center justify-center rounded-full border-[3px] p-1 transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
              dialOuterRimClass,
            )}
          >
            <div
              className={cn(
                'flex h-full w-full flex-col items-center justify-center rounded-full px-2 text-center select-none',
                dialLcdClass,
              )}
            >
              {dialMode === 'temp-c' ? (
                <>
                  <span className="font-mono text-[8.5px] font-bold tracking-[0.22em] uppercase opacity-70 sm:text-[9.5px]">
                    TEMP
                  </span>
                  <div className="mt-0.5 flex items-center justify-center gap-0.5 leading-none">
                    <span className="font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-[32px]">
                      {tempCWhole}.
                    </span>
                    <div className="flex flex-col items-start justify-between text-left leading-none">
                      <span className="font-mono text-[9px] font-bold sm:text-[10px]">
                        °C
                      </span>
                      <span className="mt-0.5 font-mono text-sm font-bold tabular-nums sm:text-base">
                        {tempCDec}
                      </span>
                    </div>
                  </div>
                </>
              ) : null}

              {dialMode === 'temp-f' ? (
                <>
                  <span className="font-mono text-[8.5px] font-bold tracking-[0.22em] uppercase opacity-70 sm:text-[9.5px]">
                    TEMP
                  </span>
                  <div className="mt-0.5 flex items-center justify-center gap-0.5 leading-none">
                    <span className="font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-[32px]">
                      {tempFWhole}.
                    </span>
                    <div className="flex flex-col items-start justify-between text-left leading-none">
                      <span className="font-mono text-[9px] font-bold sm:text-[10px]">
                        °F
                      </span>
                      <span className="mt-0.5 font-mono text-sm font-bold tabular-nums sm:text-base">
                        {tempFDec}
                      </span>
                    </div>
                  </div>
                </>
              ) : null}

              {dialMode === 'streak' ? (
                <>
                  <span className="font-mono text-[8px] font-bold tracking-[0.2em] uppercase opacity-70 sm:text-[9px]">
                    STREAK
                  </span>
                  <span className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-[30px]">
                    {streakSummary.currentStreakDays}
                    <span className="ml-0.5 text-xs font-semibold opacity-75">d</span>
                  </span>
                </>
              ) : null}

              {dialMode === 'exam' ? (
                <>
                  <span className="max-w-[78%] truncate font-mono text-[8px] font-bold tracking-[0.16em] uppercase opacity-70 sm:text-[9px]">
                    {primaryExam ? primaryExam.title.slice(0, 8) : 'EXAM'}
                  </span>
                  <span className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-[30px]">
                    {examDaysLeft}
                    <span className="ml-0.5 text-xs font-semibold opacity-75">d</span>
                  </span>
                </>
              ) : null}

              {dialMode === 'focus' ? (
                <>
                  <span className="font-mono text-[8px] font-bold tracking-[0.18em] uppercase opacity-70 sm:text-[9px]">
                    FOCUS
                  </span>
                  <span className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-[28px]">
                    {streakSummary.todayMinutes}
                    <span className="ml-0.5 text-xs font-semibold opacity-75">m</span>
                  </span>
                </>
              ) : null}
            </div>
          </button>
        </div>
      </div>
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
