import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  Flame,
  ImagePlus,
  MoreHorizontal,
  Pencil,
  Pin,
  Play,
  RotateCcw,
  RotateCw,
  Timer,
  X,
} from 'lucide-react';
import { entry, pulse, useEvents, owner } from '@/lib/studyPulse';
import { supabase } from '@/lib/supabase';
import {
  isMissingTableOrColumnError,
  isTableKnownMissing,
  markTableMissing,
} from '@/lib/supabaseHelpers';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { cleanYouTubeTitle, formatTimestamp } from '@/lib/youtube';
import { compressCourseCoverFile } from '@/lib/courseCoverUtils';
import { prepareRoute } from '@/lib/lumi/navigation';
import { cn } from '@/lib/utils';
import { useNavigate } from '@tanstack/react-router';
import { pushSmartToast } from '@/components/ui/SmartToast';

const quotes = [
  ['Learning gives creativity.', 'A. P. J. Abdul Kalam'],
  ['What I cannot create, I do not understand.', 'Richard Feynman'],
  ['Simplicity is prerequisite for reliability.', 'Edsger Dijkstra'],
  ['What stands in the way becomes the way.', 'Marcus Aurelius'],
  ['Clarity about what matters provides clarity about what does not.', 'Cal Newport'],
];

type HeroSceneId = 'clean' | 'midnight' | 'warm-paper' | 'aurora' | 'photo' | 'custom';

interface HeroBgPrefs {
  scene: HeroSceneId;
  customUrl?: string;
}

const HERO_BG_STORAGE_KEY = 'locus_home_hero_bg_v1';

const SCENE_OPTIONS: readonly { id: Exclude<HeroSceneId, 'custom'>; label: string }[] = [
  { id: 'clean', label: 'Clean' },
  { id: 'midnight', label: 'Midnight' },
  { id: 'warm-paper', label: 'Warm Paper' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'photo', label: 'Scenic' },
];

function loadHeroBgPrefs(): HeroBgPrefs {
  if (typeof window === 'undefined') return { scene: 'clean' };
  try {
    const raw = window.localStorage.getItem(HERO_BG_STORAGE_KEY);
    if (!raw) return { scene: 'clean' };
    const parsed = JSON.parse(raw) as Partial<HeroBgPrefs>;
    const scene = parsed.scene;
    if (
      scene === 'clean' ||
      scene === 'midnight' ||
      scene === 'warm-paper' ||
      scene === 'aurora' ||
      scene === 'photo' ||
      scene === 'custom'
    ) {
      return {
        scene,
        customUrl: typeof parsed.customUrl === 'string' ? parsed.customUrl : undefined,
      };
    }
    return { scene: 'clean' };
  } catch {
    return { scene: 'clean' };
  }
}

function saveHeroBgPrefs(prefs: HeroBgPrefs) {
  try {
    window.localStorage.setItem(HERO_BG_STORAGE_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    pushSmartToast('Could not save the background. Free browser storage or choose a smaller photo.', 'error');
    return false;
  }
}

function getLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ContextualQuoteStrip({ photo }: { photo: string }) {
  const [now, tick] = useState(() => new Date());
  const [index, next] = useState(0);
  const [adding, add] = useState(false);
  const [quoteActionsOpen, setQuoteActionsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bgPrefs, setBgPrefs] = useState<HeroBgPrefs>(() => loadHeroBgPrefs());

  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const user = useAuthStore((s) => s.user?.id);
  const demo = useAuthStore((s) => s.isDemoMode);
  const saved = useEvents()?.find((e) => e.kind === 'quote');
  const exams = useCountdownStore((s) => s.items);
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  const batches = useBatchStore((s) => s.batches);
  const videos = useBatchStore((s) => s.videosByBatch);
  const focusSessions = useCommandStore((s) => s.focusSessions);
  const dailyGoalMins = useThemeStore((s) => s.dailyGoalMins);
  const colorMode = useThemeStore((s) => s.colorMode);
  const batterySaverMode = useThemeStore((s) => s.batterySaverMode);
  const nav = useNavigate();

  useEffect(() => {
    const id = setInterval(() => tick(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!user || demo || isTableKnownMissing('study_preferences')) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('study_preferences')
          .select('user_id, mantra, favorite, changed')
          .eq('user_id', user)
          .maybeSingle();
        if (cancelled) return;
        if (error) {
          if (isMissingTableOrColumnError(error)) {
            markTableMissing('study_preferences', error);
          }
          return;
        }
        const local = await pulse.events.get(user + ':quote:personal');
        if (cancelled || owner() !== user) return;
        if (data && (data.changed ?? 0) > (local?.time ?? 0)) {
          await pulse.events.put({
            ...entry('quote', data.mantra ?? '', data.favorite ?? '', undefined, 'personal'),
            time: data.changed ?? Date.now(),
          });
        } else if (local && (!data || local.time > (data.changed ?? 0))) {
          const { error: upsertErr } = await supabase.from('study_preferences').upsert({
            user_id: user,
            mantra: local.title,
            favorite: local.target ?? '',
            changed: local.time,
          });
          if (upsertErr && isMissingTableOrColumnError(upsertErr)) {
            markTableMissing('study_preferences', upsertErr);
          }
        }
      } catch {
        // ignore transient network errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, demo]);

  const hour = now.getHours();
  const late = hour < 5 || hour >= 22;

  const nearestUpcomingExam = useMemo(() => {
    const nowMs = Date.parse(getLocalIsoDate(now));
    const upcoming = exams
      .map((e) => ({
        title: e.title,
        daysLeft: (Date.parse(e.target_date.length === 10 ? e.target_date :
          getLocalIsoDate(new Date(e.target_date))) - nowMs) / 86400000,
      }))
      .filter((e) => Number.isFinite(e.daysLeft) && e.daysLeft >= 0)
      .sort((a, b) => a.daysLeft - b.daysLeft);
    return upcoming[0] ?? null;
  }, [exams, now]);

  const examSoon = Boolean(nearestUpcomingExam && nearestUpcomingExam.daysLeft <= 7);

  const todayStudiedMins = useMemo(() => {
    const todayKey = getLocalIsoDate(now);
    let total = 0;
    for (const session of focusSessions) {
      if (!session.completed_at) continue;
      const parsedDate = new Date(session.completed_at);
      const sessionKey = Number.isNaN(parsedDate.getTime())
        ? session.completed_at.slice(0, 10)
        : getLocalIsoDate(parsedDate);
      if (sessionKey === todayKey) {
        total += Math.max(0, Math.round(session.duration_mins || 0));
      }
    }
    return total;
  }, [focusSessions, now]);

  const goalPct = Math.min(100, Math.round((todayStudiedMins / Math.max(15, dailyGoalMins)) * 100));

  const catalog = saved?.title ? [[saved.title, 'My mantra'], ...quotes] : quotes;
  const base = catalog.findIndex((q) => q[0] === saved?.target);
  const start =
    base >= 0
      ? base
      : (examSoon ? 1 : late ? 3 : hour < 12 ? 0 : hour < 17 ? 2 : 4) + (saved?.title ? 1 : 0);
  const [text, author] = catalog[(start + index) % catalog.length];
  const isPinned = saved?.target === text;

  async function save(mantra: string, favorite: string) {
    const record = entry('quote', mantra, favorite, undefined, 'personal');
    try { await pulse.events.put(record); }
    catch {
      pushSmartToast('Could not save the mantra. Check browser storage and try again.', 'error');
      return;
    }
    next(0);
    add(false);
    setQuoteActionsOpen(false);
    if (user && !demo && !isTableKnownMissing('study_preferences')) {
      const { error } = await supabase
        .from('study_preferences')
        .upsert({ user_id: user, mantra, favorite, changed: record.time });
      if (error) {
        if (isMissingTableOrColumnError(error)) {
          markTableMissing('study_preferences', error);
        }
        pushSmartToast('Saved on this device · cloud sync pending', 'info');
      }
    }
  }

  const updateBgPrefs = (nextPrefs: HeroBgPrefs) => {
    if (!saveHeroBgPrefs(nextPrefs)) return false;
    setBgPrefs(nextPrefs);
    return true;
  };

  const handleUploadCustomWallpaper = async (file: File | null) => {
    if (!file) return;
    try {
      const compressed = await compressCourseCoverFile(file, 1280, 640, 0.8);
      if (!updateBgPrefs({ scene: 'custom', customUrl: compressed })) return;
      setMenuOpen(false);
      pushSmartToast('Hero atmosphere updated', 'success');
    } catch {
      pushSmartToast('Could not read that image file', 'error');
    }
  };

  const resume = useMemo(
    () =>
      Object.values(batches)
        .filter((b) => workspace === 'all' || b.workspace_ids.includes(workspace))
        .flatMap((b) => videos[b.id] ?? [])
        .filter((v) => !v.is_completed && v.last_watched_sec > 0)
        .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0] ?? null,
    [batches, videos, workspace],
  );

  const isLight = colorMode === 'light';
  const effectiveScene: HeroSceneId =
    bgPrefs.scene === 'custom' && !bgPrefs.customUrl ? 'clean' : bgPrefs.scene;
  const usesDarkOverlayText =
    effectiveScene === 'midnight' ||
    effectiveScene === 'aurora' ||
    effectiveScene === 'photo' ||
    effectiveScene === 'custom';
  const isWarmPaper = effectiveScene === 'warm-paper';

  const greeting = late
    ? 'Late-night flow'
    : hour < 12
      ? 'Good morning'
      : hour < 17
        ? 'Afternoon focus'
        : 'Good evening';

  // Subtle time-of-day ambient tint on the Clean default surface (zero heavy blur)
  const cleanSurfaceStyle = useMemo(() => {
    if (effectiveScene === 'custom' && bgPrefs.customUrl) {
      return {
        backgroundImage: `linear-gradient(100deg, rgba(6,8,14,0.86) 0%, rgba(6,8,14,0.72) 55%, rgba(6,8,14,0.72) 100%), url("${bgPrefs.customUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    if (effectiveScene === 'photo' && photo) {
      return {
        backgroundImage: `linear-gradient(96deg, rgba(5,12,24,0.92), rgba(5,12,24,0.72)), url("${photo}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center 55%',
      };
    }
    if (effectiveScene === 'midnight') {
      return {
        background:
          'radial-gradient(120% 100% at 95% 0%, rgba(56,189,248,0.16), transparent 55%), linear-gradient(145deg, #070911 0%, #0E1324 100%)',
      };
    }
    if (effectiveScene === 'aurora') {
      return {
        background:
          'radial-gradient(90% 90% at 88% 12%, rgba(45,212,191,0.22), transparent 55%), radial-gradient(80% 80% at 10% 95%, rgba(129,140,248,0.20), transparent 55%), #090C14',
      };
    }
    if (effectiveScene === 'warm-paper') {
      return {
        background:
          'radial-gradient(100% 90% at 92% 8%, rgba(217,119,6,0.10), transparent 58%), #F8F3E8',
      };
    }
    // Clean default: OLED Dark / Warm-Alabaster Light with whisper-quiet time-of-day tint
    if (batterySaverMode) {
      return {
        background: isLight ? '#FDFCF8' : '#0A0B0F',
      };
    }
    const tint = late
      ? isLight
        ? 'rgba(99, 102, 241, 0.08)'
        : 'rgba(99, 102, 241, 0.13)'
      : hour < 12
        ? isLight
          ? 'rgba(245, 158, 11, 0.09)'
          : 'rgba(245, 158, 11, 0.10)'
        : hour < 17
          ? isLight
            ? 'rgba(14, 165, 233, 0.08)'
            : 'rgba(56, 189, 248, 0.10)'
          : isLight
            ? 'rgba(168, 85, 247, 0.08)'
            : 'rgba(168, 85, 247, 0.12)';
    return {
      background: `radial-gradient(85% 95% at 92% 6%, ${tint}, transparent 60%), ${isLight ? '#FDFCF8' : '#0B0C10'}`,
    };
  }, [effectiveScene, bgPrefs.customUrl, photo, batterySaverMode, isLight, late, hour]);

  const textPrimary = usesDarkOverlayText
    ? 'text-white'
    : isWarmPaper
      ? 'text-[#1C1917]'
      : 'text-[var(--text-primary)]';
  const textSecondary = usesDarkOverlayText
    ? 'text-white/80'
    : isWarmPaper
      ? 'text-[#57534E]'
      : 'text-[var(--text-secondary)]';
  const textMuted = usesDarkOverlayText
    ? 'text-white/60'
    : isWarmPaper
      ? 'text-[#78716C]'
      : 'text-[var(--text-muted)]';
  const pillSurface = usesDarkOverlayText
    ? 'border-white/15 bg-white/10 text-white/90'
    : isWarmPaper
      ? 'border-[#1C1917]/12 bg-[#1C1917]/[0.05] text-[#1C1917]'
      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]';

  return (
    <section
      data-testid="home-editorial-hero"
      style={cleanSurfaceStyle}
      className={cn(
        'relative min-w-0 overflow-visible rounded-locus-lg border p-4 sm:p-6',
        usesDarkOverlayText
          ? 'border-white/12 shadow-[0_12px_32px_-16px_rgba(0,0,0,0.6)]'
          : isWarmPaper
            ? 'border-[#1C1917]/12 shadow-sm'
            : 'border-[var(--border-subtle)] shadow-[var(--shadow-card)]',
      )}
    >
      {/* Hidden image uploader for optional personal wallpaper */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0] ?? null;
          e.target.value = '';
          void handleUploadCustomWallpaper(file);
        }}
      />

      {/* Top Row: Greeting + Live Today Progress & Exam Countdown + Subtle ••• Customize */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className={cn('text-xl font-semibold tracking-tight sm:text-2xl', textPrimary)}>
            {greeting}
          </h2>
        </div>

        <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
          {/* Today's Study Progress Badge */}
          <span
            data-testid="hero-today-progress-badge"
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums',
              pillSurface,
            )}
            title={`Today's study progress: ${todayStudiedMins} of ${dailyGoalMins} min (${goalPct}%)`}
          >
            <Flame
              size={12}
              className={cn(
                'shrink-0',
                todayStudiedMins >= dailyGoalMins
                  ? 'text-emerald-500'
                  : 'text-[var(--accent-primary)]',
              )}
            />
            <span>
              {todayStudiedMins}/{dailyGoalMins}m
            </span>
          </span>

          {/* Nearest Exam Countdown Badge */}
          {nearestUpcomingExam ? (
            <button
              type="button"
              data-testid="hero-exam-countdown-badge"
              onClick={() => {
                prepareRoute('/tasks');
                void nav({ to: '/tasks' });
              }}
              className={cn(
                'inline-flex max-w-[180px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:border-[var(--accent-border)]',
                examSoon
                  ? usesDarkOverlayText || (!isLight && !isWarmPaper) ? 'border-amber-300/40 bg-black/40 text-amber-200' : 'border-amber-700/30 bg-amber-100 text-amber-950'
                  : pillSurface,
              )}
              title={`${nearestUpcomingExam.title} in ${nearestUpcomingExam.daysLeft} day${nearestUpcomingExam.daysLeft === 1 ? '' : 's'}`}
            >
              <CalendarClock size={12} className="shrink-0" />
              <span className="truncate">{nearestUpcomingExam.title}</span>
              <span className="shrink-0 font-mono font-semibold tabular-nums">
                {nearestUpcomingExam.daysLeft === 0 ? 'Today' : `${nearestUpcomingExam.daysLeft}d`}
              </span>
            </button>
          ) : null}

          {/* Single Subtle ••• Customize Popover */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              data-testid="hero-customize-btn"
              aria-label="Customize hero brief"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className={cn(
                'inline-flex h-10 w-10 items-center justify-center rounded-full border transition-transform active:scale-95',
                pillSurface,
                'hover:border-[var(--accent-border)]',
              )}
            >
              <MoreHorizontal size={14} />
            </button>

            {menuOpen ? (
              <div
                role="dialog"
                aria-label="Hero customization"
                data-testid="hero-customize-popover"
                className="absolute right-0 top-full z-40 mt-2 max-h-[55dvh] w-[min(16rem,76vw)] overflow-auto rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-[var(--text-primary)] shadow-xl"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Atmosphere
                  </span>
                  {effectiveScene !== 'clean' ? (
                    <button
                      type="button"
                      onClick={() => updateBgPrefs({ scene: 'clean' })}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                    >
                      <RotateCcw size={11} />
                      Reset
                    </button>
                  ) : null}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {SCENE_OPTIONS.map((opt) => {
                    const active = effectiveScene === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateBgPrefs({ scene: opt.id, customUrl: bgPrefs.customUrl })
                        }
                        className={cn(
                          'rounded-locus-xs border px-2 py-1.5 text-[11px] font-medium transition',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      'inline-flex items-center justify-center gap-1 rounded-locus-xs border px-2 py-1.5 text-[11px] font-medium transition',
                      effectiveScene === 'custom'
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <ImagePlus size={11} />
                    <span>Upload</span>
                  </button>
                </div>

                <div className="my-2.5 h-px bg-[var(--border-subtle)]" />

                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Mantra
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => next((i) => i + 1)}
                    className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <RotateCw size={11} />
                    Next
                  </button>
                  <button
                    type="button"
                    onClick={() => void save(saved?.title ?? '', isPinned ? '' : text)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-locus-xs border px-2 py-1 text-[11px] font-medium',
                      isPinned
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Pin size={11} />
                    {isPinned ? 'Pinned' : 'Pin'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      add(true);
                      setMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Pencil size={11} />
                    Write Mantra
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Tap-the-quote itself to edit / pin / shuffle */}
      <div className="mt-2.5">
        <button
          type="button"
          data-testid="hero-quote-tap-target"
          onClick={() => setQuoteActionsOpen((v) => !v)}
          className="group block max-w-full rounded-locus-sm text-left [overflow-wrap:anywhere]"
          title="Tap to shuffle, pin, or write your own mantra"
        >
          <p className={cn('text-[13.5px] leading-relaxed sm:text-sm', textSecondary)}>
            “{text}”{' '}
            <span className={cn('whitespace-nowrap text-xs', textMuted)}>— {author}</span>
            {isPinned ? (
              <Pin
                size={11}
                className="ml-1.5 inline-block text-[var(--accent-primary)] opacity-80"
                aria-label="Pinned mantra"
              />
            ) : null}
          </p>
        </button>

        {quoteActionsOpen && !adding ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => next((i) => i + 1)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:border-[var(--accent-border)]',
                pillSurface,
              )}
            >
              <RotateCw size={11} />
              Next
            </button>
            <button
              type="button"
              aria-pressed={isPinned}
              onClick={() => void save(saved?.title ?? '', isPinned ? '' : text)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
                isPinned
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : pillSurface,
              )}
            >
              <Pin size={11} />
              {isPinned ? 'Pinned' : 'Pin'}
            </button>
            <button
              type="button"
              onClick={() => add(true)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:border-[var(--accent-border)]',
                pillSurface,
              )}
            >
              <Pencil size={11} />
              Edit Mantra
            </button>
            <button
              type="button"
              aria-label="Close quote controls"
              onClick={() => setQuoteActionsOpen(false)}
              className={cn('ml-0.5 rounded-full p-1', textMuted)}
            >
              <X size={12} />
            </button>
          </div>
        ) : null}
      </div>

      {/* Inline Mantra Editor */}
      {adding ? (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = String(new FormData(e.currentTarget).get('mantra')).trim();
            if (value) void save(value, value);
          }}
        >
          <input
            className={cn(
              'min-w-[180px] flex-1 rounded-locus-sm border px-3 py-1.5 text-xs outline-none focus:border-[var(--accent-primary)]',
              usesDarkOverlayText
                ? 'border-white/20 bg-black/50 text-white placeholder:text-white/50'
                : 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]',
            )}
            name="mantra"
            aria-label="Study mantra"
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.preventDefault();
                add(false);
                setQuoteActionsOpen(false);
                document.querySelector<HTMLButtonElement>('[data-testid="hero-quote-tap-target"]')?.focus();
              }
            }}
            required
            maxLength={180}
            defaultValue={saved?.title}
            placeholder="Write your personal study mantra..."
            autoFocus
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
          >
            <Check size={12} />
            Save
          </button>
          <button
            type="button"
            onClick={() => add(false)}
            className={cn('rounded-full border px-2.5 py-1.5 text-xs font-medium', pillSurface)}
          >
            Cancel
          </button>
        </form>
      ) : null}

      {/* Bottom Action Bar: Crisp Resume Lecture + One-Tap Focus Button */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        {resume ? (
          <button
            type="button"
            data-testid="hero-resume-lecture-btn"
            className={cn(
              'inline-flex min-w-0 max-w-full flex-1 items-center gap-2 rounded-full border px-3.5 py-2 text-left text-xs font-semibold transition active:scale-[0.99] sm:max-w-[440px] sm:flex-initial',
              usesDarkOverlayText
                ? 'border-white/18 bg-white/12 text-white hover:bg-white/18'
                : isWarmPaper
                  ? 'border-[#1C1917]/15 bg-[#1C1917]/[0.06] text-[#1C1917] hover:bg-[#1C1917]/[0.10]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-border)]',
            )}
            onClick={() => {
              prepareRoute('/batches');
              void nav({
                to: '/batches/$batchId',
                params: { batchId: resume.batch_id },
                search: { v: resume.id, t: Math.floor(resume.last_watched_sec) },
              });
            }}
          >
            <Play size={13} className="shrink-0 fill-current text-[var(--accent-primary)]" />
            <span className="min-w-0 flex-1 truncate">
              Continue {cleanYouTubeTitle(batches[resume.batch_id]?.title)} ·{' '}
              {cleanYouTubeTitle(resume.title)}
            </span>
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--accent-primary)]">
              @ {formatTimestamp(resume.last_watched_sec)}
            </span>
          </button>
        ) : (
          <button type="button" onClick={() => void nav({ to: '/batches' })}
            className={cn('min-h-10 rounded-full border px-4 text-xs font-semibold', pillSurface)}>
            Browse courses
          </button>
        )}

        <button
          type="button"
          data-testid="hero-quick-focus-btn"
          onClick={() => {
            prepareRoute('/focus');
            void nav({ to: '/focus' });
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-[var(--accent-contrast)] shadow-sm transition hover:brightness-110 active:scale-[0.97]"
        >
          <Timer size={13} aria-hidden="true" />
          <span>Focus</span>
        </button>
      </div>
    </section>
  );
}
