import {AmbientPill} from '@/components/power/PowerLayer'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { recordStudyEvent } from '@/lib/ecosystem/bridge';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Film,
  Flame,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Target,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FocusLivingArtifactVisual,
  FocusReceiptCard,
  type FocusReceiptData,
} from '@/components/focus/FocusLivingArtifacts';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import { useEvents } from '@/lib/studyPulse';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';
import { useQuoteStore } from '@/stores/useQuoteStore';
import { AppleDropdown, AppleSegmentedControl } from '@/components/ui/apple';
import { AnimatePresence, motion } from 'motion/react';
import { computeGlobalStreak, filterTasks, PRIORITY_META } from '@/lib/commandUtils';
import { formatSmartDuration } from '@/lib/durationFormat';
import {
  AMBIENT_CHANNELS,
  AMBIENT_PRESETS,
  clampCustomTimerMins,
  countActiveAmbientChannels,
  formatClockTime,
  getEffectiveModeMeta,
  MAX_CUSTOM_TIMER_MINS,
  MIN_CUSTOM_TIMER_MINS,
  POMODORO_MODES,
  type PomodoroModeId,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { subscribeLumiBridge } from '@/lib/lumi/lumiDomBridge';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useRetentionStore } from '@/stores/retentionStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { FlowButton } from '@/components/ui/FlowButton';
import { HoldToConfirmButton } from '@/components/ui/HoldToConfirmButton';
import { formatTimestamp } from '@/lib/youtube';
import { getRitualCopy } from '@/theme/ritualCopy';
import { playThemeSfx } from '@/theme/sfx';

const PRESS_SPRING = { type: 'spring' as const, stiffness: 500, damping: 24, mass: 0.6 };

type FocusFaceId = 'ring-lumi' | 'standby' | 'plant';

const FOCUS_FACE_STORAGE_KEY = 'locus_focus_face_v1';

const FOCUS_FACES: readonly { id: FocusFaceId; label: string }[] = [
  { id: 'ring-lumi', label: 'Ring + Lumi' },
  { id: 'standby', label: 'StandBy' },
  { id: 'plant', label: 'Plant' },
] as const;

const FOCUS_FALLBACK_QUOTES: readonly [string, string][] = [
  ['Deep work is the superpower of the focused mind.', 'Cal Newport'],
  ['One clean block at a time beats ten distracted hours.', 'LOCUS'],
  ['What I cannot create, I do not understand.', 'Richard Feynman'],
  ['Small daily discipline compounds into mastery.', 'LOCUS'],
  ['What stands in the way becomes the way.', 'Marcus Aurelius'],
];

function loadSavedFocusFace(): FocusFaceId {
  if (typeof window === 'undefined') return 'ring-lumi';
  try {
    const raw = window.localStorage.getItem(FOCUS_FACE_STORAGE_KEY);
    if (raw === 'ring-lumi' || raw === 'standby' || raw === 'plant') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'ring-lumi';
}

/**
 * Atomic leaf timer bound strictly to timeLeftSec + mode + isRunning
 * so 1-second ticks never re-render the sound tray or task selector.
 */
function FocusTimerStage({ face }: { face: FocusFaceId }) {
  const mode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const timeLeftSec = usePomodoroStore((s) => s.timeLeftSec);
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const batterySaverMode = useThemeStore((s) => s.batterySaverMode);

  const meta = getEffectiveModeMeta(mode, customDurationMins);
  const isStopwatch = Boolean(meta.isStopwatch);
  const progress = isStopwatch
    ? Math.min(1, (timeLeftSec % 3600) / 3600)
    : Math.max(0, Math.min(1, 1 - timeLeftSec / Math.max(1, meta.durationSec)));
  const elapsedMinutes = isStopwatch
    ? Math.floor(timeLeftSec / 60)
    : Math.max(0, Math.floor((meta.durationSec - timeLeftSec) / 60));
  const radius = 130;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const statusText = isRunning
    ? 'Running'
    : (!isStopwatch && timeLeftSec > 0 && timeLeftSec < meta.durationSec) ||
        (isStopwatch && timeLeftSec > 0)
      ? 'Paused'
      : 'Ready';

  // Face 2: Minimal StandBy Digits — pure OLED black in dark mode for ultra-low battery draw
  if (face === 'standby') {
    const pct = Math.round(progress * 100);
    return (
      <div
        data-testid="focus-face-standby"
        className="mx-auto flex w-[min(100%,340px)] flex-col items-center justify-center rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-7 py-9 text-center shadow-sm [[data-mode=extra-dark]_&]:border-white/10 [[data-mode=extra-dark]_&]:bg-black"
      >
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
          {meta.label} · {isStopwatch ? 'Flowtime' : formatSmartDuration(meta.durationMins)}
        </div>
        <div
          data-testid="focus-chronometer-display"
          className={cn(
            'mt-3 font-mono font-bold leading-none tracking-tight tabular-nums text-[var(--text-primary)] [[data-mode=extra-dark]_&]:text-white',
            timeLeftSec >= 3600 ? 'text-5xl sm:text-6xl' : 'text-6xl sm:text-7xl',
          )}
        >
          {formatClockTime(timeLeftSec)}
        </div>
        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)] [[data-mode=extra-dark]_&]:bg-white/10">
          <div
            className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-500 ease-out"
            style={{ width: `${Math.max(2, pct)}%` }}
          />
        </div>
        <div
          data-testid="focus-status-label"
          className="mt-3 flex items-center gap-2 font-mono text-xs font-medium tabular-nums text-[var(--text-muted)]"
        >
          <span>{statusText}</span>
          <span>·</span>
          <span>{isStopwatch ? `${elapsedMinutes}m elapsed` : `${pct}%`}</span>
        </div>
      </div>
    );
  }

  // Face 3: Plant Growth inside thicker progress ring
  if (face === 'plant') {
    const growthStage =
      progress >= 0.85
        ? 'Full Bloom'
        : progress >= 0.5
          ? 'Flourishing'
          : progress >= 0.2
            ? 'Sprouting'
            : 'Seedling';
    return (
      <div
        data-testid="focus-face-plant"
        className="focus-clock relative mx-auto flex h-[284px] w-[284px] flex-col items-center justify-center p-7 sm:h-[304px] sm:w-[304px]"
      >
        <svg
          viewBox="-14 -14 308 308"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90 overflow-visible"
        >
          <circle
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="6.5"
          />
          <circle
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke="var(--accent-primary)"
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className={cn(
              'transition-[stroke-dashoffset] duration-500 ease-out',
              isRunning &&
                !batterySaverMode &&
                'drop-shadow-[0_0_12px_color-mix(in_srgb,var(--accent-primary)_48%,transparent)]',
            )}
          />
        </svg>

        <div className="relative z-10 flex flex-col items-center justify-center gap-1 text-center">
          <div className="flex h-[74px] items-center justify-center overflow-visible">
            <div className="scale-90">
              <FocusLivingArtifactVisual
                artifact="crystalline-bonsai"
                progress={progress}
                elapsedMinutes={elapsedMinutes}
                isRunning={isRunning}
              />
            </div>
          </div>
          <div
            data-testid="focus-chronometer-display"
            className={cn(
              'font-mono text-4xl font-bold leading-none tracking-tight tabular-nums text-[var(--text-primary)]',
              timeLeftSec >= 3600 && 'text-3xl',
            )}
          >
            {formatClockTime(timeLeftSec)}
          </div>
          <div
            data-testid="focus-status-label"
            className="mt-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--text-muted)]"
          >
            {growthStage} · {statusText}
          </div>
        </div>
      </div>
    );
  }

  // Face 1 (Default): Ring + Lumi — Lumi floated cleanly ABOVE the ring so headphones/aura never clip
  return (
    <div
      data-testid="focus-face-ring-lumi"
      className="mx-auto flex flex-col items-center justify-center"
    >
      <div className="relative z-20 mb-2 flex items-center justify-center overflow-visible">
        <LumiAvatarStage size="md" />
      </div>

      <div className="focus-clock relative mx-auto flex h-[268px] w-[268px] flex-col items-center justify-center p-7 sm:h-[292px] sm:w-[292px]">
        <svg
          viewBox="-14 -14 308 308"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90 overflow-visible"
        >
          <circle
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="6.5"
          />
          <circle
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke="var(--accent-primary)"
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className={cn(
              'transition-[stroke-dashoffset] duration-500 ease-out',
              isRunning &&
                !batterySaverMode &&
                'drop-shadow-[0_0_14px_color-mix(in_srgb,var(--accent-primary)_50%,transparent)]',
            )}
          />
        </svg>

        <div className="relative z-10 flex flex-col items-center justify-center gap-2 text-center">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            {meta.label} · {isStopwatch ? 'Flowtime' : formatSmartDuration(meta.durationMins)}
          </div>
          <div
            data-testid="focus-chronometer-display"
            className={cn(
              'font-mono text-5xl font-bold leading-none tracking-tight tabular-nums text-[var(--text-primary)]',
              timeLeftSec >= 3600 && 'text-4xl',
            )}
          >
            {formatClockTime(timeLeftSec)}
          </div>
          <div
            data-testid="focus-status-label"
            className="font-mono text-xs font-medium tabular-nums text-[var(--text-muted)]"
          >
            {statusText}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FocusPage() {
  const navigate = useNavigate();
  const mode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const autoPauseVideo = usePomodoroStore((s) => s.autoPauseVideo);
  const completedSessions = usePomodoroStore((s) => s.completedSessions);
  const setMode = usePomodoroStore((s) => s.setMode);
  const setCustomTimer = usePomodoroStore((s) => s.setCustomTimer);
  const toggleRun = usePomodoroStore((s) => s.toggleRun);
  const reset = usePomodoroStore((s) => s.reset);
  const toggleAutoPauseVideo = usePomodoroStore((s) => s.toggleAutoPauseVideo);
  const completeCurrentSession = usePomodoroStore(
    (s) => s.completeCurrentSession,
  );

  const ambientVolumes = useMusicStore((s) => s.ambientVolumes);
  const isAmbientPaused = useMusicStore((s) => s.isAmbientPaused);
  const setAmbientChannel = useMusicStore((s) => s.setAmbientChannel);
  const applyAmbientPreset = useMusicStore((s) => s.applyAmbientPreset);
  const toggleAmbientPause = useMusicStore((s) => s.toggleAmbientPause);
  const silenceAmbient = useMusicStore((s) => s.silenceAmbient);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const batches = useBatchStore((s) => s.batches);
  const batchOrder = useBatchStore((s) => s.batchOrder);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);

  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);
  const focusSessions = useCommandStore((s) => s.focusSessions);
  const toggleTaskDone = useCommandStore((s) => s.toggleTaskDone);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const ritualCopyOn = useThemeStore((s) => s.ritualCopyOn);
  const staticMotion = useThemeStore(s => s.batterySaverMode || s.motionMode === 'minimal');
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const copy = getRitualCopy(effectiveTheme, ritualCopyOn);

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [ambientOpen, setAmbientOpen] = useState(false);
  const [zenRevealed, setZenRevealed] = useState(false);
  const [momentumVisible, setMomentumVisible] = useState(false);
  const [takeawayOpen, setTakeawayOpen] = useState(false);
  const [takeawayDraft, setTakeawayDraft] = useState('');
  const [takeawaySaved, setTakeawaySaved] = useState(false);
  const [focusFace, setFocusFace] = useState<FocusFaceId>(() => loadSavedFocusFace());
  const [customBarExpanded, setCustomBarExpanded] = useState(false);
  const [mantra] = useState(() => {
    try {
      const value = JSON.parse(localStorage.getItem('locus_focus_mantra_v1') ?? '{}');
      return { index: Number.isSafeInteger(value.index) && value.index >= 0 ? Number(value.index) : 0, hidden: value.hidden === true };
    } catch { return { index: 0, hidden: false }; }
  });
  const [quoteIdx, setQuoteIdx] = useState(mantra.index);
  const [quoteHidden, setQuoteHidden] = useState(mantra.hidden);
  useEffect(() => {
    try { localStorage.setItem('locus_focus_mantra_v1', JSON.stringify({ index: quoteIdx, hidden: quoteHidden })); }
    catch { /* Keep the selection in memory in private browsing. */ }
  }, [quoteIdx, quoteHidden]);
  useEffect(() => { setCustomBarExpanded(false); }, [isRunning]);
  const [deepLockOn, setDeepLockOn] = useState(false);

  const savedMantra = useEvents()?.find((e) => e.kind === 'quote');
  const currentStoreQuote = useQuoteStore((s) => s.currentQuote);

  const focusQuotes = useMemo(() => {
    const list: [string, string][] = [];
    if (savedMantra?.target) {
      list.push([
        savedMantra.target,
        savedMantra.target === savedMantra.title ? 'My mantra' : 'Pinned',
      ]);
    } else if (savedMantra?.title) {
      list.push([savedMantra.title, 'My mantra']);
    }
    if (currentStoreQuote?.text) {
      const already = list.some((q) => q[0] === currentStoreQuote.text);
      if (!already) {
        list.push([currentStoreQuote.text, currentStoreQuote.author || 'Study note']);
      }
    }
    for (const q of FOCUS_FALLBACK_QUOTES) {
      if (!list.some((existing) => existing[0] === q[0])) {
        list.push([q[0], q[1]]);
      }
    }
    return list;
  }, [savedMantra, currentStoreQuote]);

  const activeFocusQuote = focusQuotes[quoteIdx % focusQuotes.length] ?? FOCUS_FALLBACK_QUOTES[0];

  const handleSelectFocusFace = (nextFace: FocusFaceId) => {
    setFocusFace(nextFace);
    try {
      window.localStorage.setItem(FOCUS_FACE_STORAGE_KEY, nextFace);
    } catch {
      // ignore storage errors
    }
  };
  const [shieldBanner, setShieldBanner] = useState<string | null>(null);
  const [flowBreaksCount, setFlowBreaksCount] = useState(0);
  const [receipt, setReceipt] = useState<FocusReceiptData | null>(null);
  const [plannedSubject, setPlannedSubject] = useState<string | null>(null);
  const [hospitalityDismissed, setHospitalityDismissed] = useState(false);
  const [ignitionActive, setIgnitionActive] = useState(false);

  // Hospitality #1: anticipate the user's active study context from their latest paused lecture
  const recentLectureCue = useMemo(() => {
    for (const batchId of batchOrder) {
      const batch = batches[batchId];
      if (!batch) continue;
      const vids = videosByBatch[batchId] ?? [];
      const inProgress = vids.find((v) => !v.is_completed && (v.last_watched_sec ?? 0) > 15);
      if (inProgress) {
        return {
          batchTitle: batch.title,
          videoTitle: inProgress.title,
          pausedAtLabel: formatTimestamp(inProgress.last_watched_sec ?? 0),
        };
      }
    }
    return null;
  }, [batchOrder, batches, videosByBatch]);
  const [pendingSwitchMode, setPendingSwitchMode] = useState<PomodoroModeId | null>(null);
  const leftTabAtRef = useRef<number | null>(null);
  const [customDraft, setCustomDraft] = useState<string>(
    String(customDurationMins),
  );

  // Sync optional Planner launch query params (?title=...&subject=...&mins=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const minsParam = Number(sp.get('mins'));
    const titleParam = sp.get('title');
    const subjectParam = sp.get('subject');
    if (!usePomodoroStore.getState().isRunning && Number.isFinite(minsParam) && minsParam >= 1 && minsParam <= 240) {
      setCustomTimer(clampCustomTimerMins(minsParam));
    }
    if (titleParam) {
      usePomodoroStore.setState({ focusLabel: titleParam });
    }
    if (subjectParam) {
      setPlannedSubject(subjectParam);
    }
  }, [setCustomTimer]);

  // Sync Lumi focus state with Focus Sanctuary session status
  useEffect(() => {
    const meta = getEffectiveModeMeta(mode, customDurationMins);
    useLumiPresenceStore
      .getState()
      .setFocusState(isRunning ? (meta.isBreak ? 'focus_break' : 'deep_focus') : null);
    return () => {
      useLumiPresenceStore.getState().setFocusState(null);
    };
  }, [isRunning, mode, customDurationMins]);

  // Regain-style Deep Lock Shield via document visibilitychange
  useEffect(() => {
    if (!deepLockOn || !isRunning || typeof document === 'undefined') return;
    const onVis = () => {
      if (document.hidden) {
        leftTabAtRef.current = Date.now();
      } else if (leftTabAtRef.current !== null) {
        const awaySec = Math.max(1, Math.round((Date.now() - leftTabAtRef.current) / 1000));
        leftTabAtRef.current = null;
        useLumiPresenceStore.getState().emitLumiEvent('tab_nudge', 1800);
        if (awaySec <= 15) {
          setShieldBanner(`Back in ${awaySec}s — your flow held. Stay with it.`);
        } else {
          setFlowBreaksCount((c) => c + 1);
          setShieldBanner(
            `You set this sprint for a reason (${awaySec}s away). Past you wanted this finished.`,
          );
        }
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [deepLockOn, isRunning]);

  const handleLaunchIgnition = () => {
    setIgnitionActive(true);
    setShieldBanner(null);
    setCustomTimer(5);
    if (!usePomodoroStore.getState().isRunning) {
      usePomodoroStore.getState().start();
    }
    useLumiPresenceStore.getState().emitLumiEvent('ignition_launch', 1400);
  };

  useEffect(() => {
    setCustomDraft(String(customDurationMins));
  }, [customDurationMins]);

  const openWorkspaceTasks = useMemo(() => {
    const all = taskOrder
      .map((id) => tasksById[id])
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    return filterTasks(all, {
      activeWorkspaceId,
      filter: 'all',
    }).filter((t) => !t.is_done);
  }, [taskOrder, tasksById, activeWorkspaceId]);

  const spotlightTask =
    (selectedTaskId &&
      openWorkspaceTasks.find((t) => t.id === selectedTaskId)) ||
    openWorkspaceTasks[0] ||
    null;

  const streak = useMemo(
    () => computeGlobalStreak(focusSessions),
    [focusSessions],
  );

  const activeAmbientCount = countActiveAmbientChannels(ambientVolumes);
  const workspaceName =
    activeWorkspaceId === 'all'
      ? 'All Workspaces'
      : workspaces[activeWorkspaceId]?.name ?? 'Workspace';

  const fadeClass = cn(
    'transition-opacity duration-500',
    isRunning && !zenRevealed
      ? 'opacity-15 hover:opacity-100 focus-within:opacity-100'
      : 'opacity-100',
  );

  const handleModeSwitch = (nextMode: PomodoroModeId) => {
    if (isRunning && nextMode !== mode) {
      setPendingSwitchMode(nextMode);
      playThemeSfx(effectiveTheme, 'tap', sfxOn);
      return;
    }
    setPendingSwitchMode(null);
    setMode(nextMode);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const confirmPendingModeSwitch = () => {
    if (!pendingSwitchMode) return;
    const targetMode = pendingSwitchMode;
    setPendingSwitchMode(null);
    setMode(targetMode);
    reset();
    usePomodoroStore.getState().start();
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const handleApplyCustomTimer = (e: FormEvent) => {
    e.preventDefault();
    const clamped = clampCustomTimerMins(Number(customDraft));
    setCustomTimer(clamped);
    setCustomDraft(String(clamped));
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const handleCompleteTargetTask = async (taskId: string) => {
    const done = await toggleTaskDone(taskId);
    if (done) {
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (target?.isContentEditable || target?.closest(
        'input, textarea, select, button, a[href], summary, [role="button"], [role="dialog"], [role="alertdialog"]',
      )) return;
      if (event.key === ' ') {
        event.preventDefault();
        toggleRun();
        setZenRevealed(false);
        playThemeSfx(effectiveTheme, 'tap', sfxOn);
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        reset();
        playThemeSfx(effectiveTheme, 'tap', sfxOn);
      } else if (event.key.toLowerCase() === 'm') {
        event.preventDefault();
        toggleAmbientPause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const unsubZen = subscribeLumiBridge('focus:toggleZen', ({ zen }) => {
      setZenRevealed((prev) => (typeof zen === 'boolean' ? !zen : !prev));
      return true;
    });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unsubZen();
    };
  }, [toggleRun, reset, toggleAmbientPause, effectiveTheme, sfxOn]);

  return (
    <div
      onClick={() => {
        if (isRunning) setZenRevealed((prev) => !prev);
      }}
      className="workspace-page focus-workspace"
    >
      {/* Minimal 1-Line Header (fades gently while timer is running) */}
      <header
        onClick={(e) => e.stopPropagation()}
        className={cn('flex flex-wrap items-center justify-between gap-4', fadeClass)}
      >
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Focus
          </h1>
          <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
            {formatSmartDuration(streak.todayMinutes)} today · {streak.currentStreakDays}d streak
          </span>
        </div>

        <AmbientPill/>{/* Immersive mode — FlowButton with spring press */}
        <FlowButton
          variant="ghost"
          size="sm"
          onClick={() => {
            playThemeSfx(effectiveTheme, 'tap', sfxOn);
            navigate({ to: '/study' });
          }}
          className="min-h-[38px] min-w-auto px-3.5 py-1.5"
        >
          <Film className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Immersive mode</span>
        </FlowButton>
      </header>

      {/* Pure Zen Stage */}
      <section
        aria-label="Focus timer"
        className="mt-3 flex flex-col items-center py-2 sm:py-3"
      >
        {/* Switchable Focus Faces Pill (Ring + Lumi / StandBy / Plant) + Quick Actions */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={cn('mb-2.5 flex flex-wrap items-center justify-center gap-2', fadeClass)}
        >
          <div
            role="tablist"
            aria-label="Focus timer face"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] p-0.5"
          >
            {FOCUS_FACES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={focusFace === item.id}
                data-testid={`focus-face-tab-${item.id}`}
                onClick={() => handleSelectFocusFace(item.id)}
                className={cn(
                  'min-h-10 rounded-full px-2.5 py-1 text-xs font-medium transition-transform focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]',
                  focusFace === item.id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="focus-ignition-5m-btn"
            onClick={handleLaunchIgnition}
            className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-500/20 [[data-mode=extra-dark]_&]:text-amber-300"
          >
            <Flame className="h-3 w-3" aria-hidden="true" />
            <span>5-Min Ignition</span>
          </button>

          <button
            type="button"
            data-testid="focus-mode-flowtime-btn"
            onClick={() => {
              setIgnitionActive(false);
              handleModeSwitch('stopwatch');
            }}
            className={cn(
              'rounded-full border px-3 py-1 text-[11px] font-medium transition',
              mode === 'stopwatch'
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                : 'border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            Flowtime
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={deepLockOn}
            data-testid="focus-deep-lock-toggle"
            onClick={() => {
              setDeepLockOn((v) => !v);
              setShieldBanner(null);
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-medium transition',
              deepLockOn
                ? 'border-sky-500/40 bg-sky-500/12 text-sky-700 [[data-mode=extra-dark]_&]:text-sky-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <Shield className="h-3 w-3" aria-hidden="true" />
            <span>Deep Lock {deepLockOn ? 'On' : 'Off'}</span>
          </button>
        </div>

        {/* Hospitality Pre-Fill Context Cue — meets you where you paused */}
        {!plannedSubject && !hospitalityDismissed && recentLectureCue && !isRunning ? (
          <div
            data-testid="focus-hospitality-cue"
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'mb-2 flex flex-wrap items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)] shadow-sm',
              fadeClass,
            )}
          >
            <span className="max-w-[260px] truncate sm:max-w-[360px]">
              Paused on <strong className="font-semibold text-[var(--text-primary)]">{recentLectureCue.videoTitle}</strong> ({recentLectureCue.pausedAtLabel})
            </span>
            <button
              type="button"
              data-testid="focus-use-hospitality-subject-btn"
              onClick={() => {
                setPlannedSubject(recentLectureCue.batchTitle);
                usePomodoroStore.setState({ focusLabel: recentLectureCue.videoTitle });
                playThemeSfx(effectiveTheme, 'tap', sfxOn);
              }}
              className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:opacity-90"
            >
              Set as Sprint Focus
            </button>
            <button
              type="button"
              aria-label="Dismiss lecture suggestion"
              onClick={() => setHospitalityDismissed(true)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              ×
            </button>
          </div>
        ) : null}

        {/* Soft Regain Recovery Banner (non-blocking) */}
        {shieldBanner ? (
          <div
            role="status"
            data-testid="focus-shield-banner"
            onClick={(e) => e.stopPropagation()}
            className="mb-2 flex items-center gap-2 rounded-full border border-sky-500/35 bg-sky-500/10 px-3.5 py-1.5 text-xs text-[var(--text-primary)]"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-500" aria-hidden="true" />
            <span>{shieldBanner}</span>
            <button
              type="button"
              onClick={() => setShieldBanner(null)}
              className="ml-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              ×
            </button>
          </div>
        ) : null}

        {/* Running Preset Switch Confirmation Banner */}
        {pendingSwitchMode && isRunning ? (
          <div
            role="status"
            data-testid="focus-switch-confirm-banner"
            onClick={(e) => e.stopPropagation()}
            className="mb-2 flex flex-wrap items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/12 px-3.5 py-1.5 text-xs text-[var(--text-primary)] shadow-md"
          >
            <span>Timer is running — pause or switch now?</span>
            <button
              type="button"
              data-testid="focus-confirm-switch-btn"
              onClick={confirmPendingModeSwitch}
              className="rounded-full bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
            >
              Switch
            </button>
            <button
              type="button"
              onClick={() => setPendingSwitchMode(null)}
              className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Cancel mode switch"
            >
              ×
            </button>
          </div>
        ) : null}

        {/* Mode Switcher (fades while running; wraps cleanly on narrow mobile) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={cn('flex max-w-full justify-center', fadeClass)}
        >
          <AppleSegmentedControl<PomodoroModeId>
            layoutId="focus-mode-switch"
            ariaLabel="Focus timer presets"
            value={mode}
            className="flex-wrap justify-center"
            items={POMODORO_MODES.map((m) => ({
              id: m.id,
              label: m.label,
              badge: formatSmartDuration(m.durationMins),
              testId: `focus-mode-${m.id}`,
            }))}
            onChange={(id) => handleModeSwitch(id)}
          />
        </div>

        {/* Custom User Timer (1–240 min) — auto-collapses into a compact '1h · Edit' chip while running */}
        {isRunning && !customBarExpanded ? (
          <button
            type="button"
            data-testid="focus-custom-timer-collapsed-chip"
            onClick={(e) => {
              e.stopPropagation();
              setCustomBarExpanded(true);
            }}
            className={cn(
              'mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]',
              fadeClass,
            )}
          >
            <span className="font-mono tabular-nums">
              {formatSmartDuration(getEffectiveModeMeta(mode, customDurationMins).durationMins)}
            </span>
            <span className="opacity-45">·</span>
            <span className="inline-flex items-center gap-1 text-[var(--accent-primary)]">
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Details
            </span>
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              if (isRunning) e.preventDefault();
              else handleApplyCustomTimer(e);
              setCustomBarExpanded(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'mt-2.5 inline-flex items-center gap-2 rounded-full border px-3 py-1 ring-1 ring-transparent transition',
              mode === 'custom'
                ? cn(
                    'border-[var(--accent-border)] bg-[var(--accent-soft)]',
                    'focus-within:ring-[var(--accent-primary)]/50 focus-within:bg-[var(--accent-soft)]/90',
                  )
                : cn(
                    'border-[var(--border-subtle)] bg-[var(--bg-glass)]',
                    'hover:border-[var(--border-strong)] hover:bg-[var(--bg-glass)]/90',
                  ),
              fadeClass,
            )}
          >
            <label
              htmlFor="focus-custom-timer-input"
              className={cn(
                'text-xs font-medium',
                mode === 'custom'
                  ? 'text-[var(--accent-primary)]'
                  : 'text-[var(--text-muted)]',
              )}
            >
              Custom
            </label>
            <input
              id="focus-custom-timer-input"
              data-testid="focus-custom-timer-input"
              type="number"
              min={MIN_CUSTOM_TIMER_MINS}
              max={MAX_CUSTOM_TIMER_MINS}
              value={customDraft}
              readOnly={isRunning}
              title={isRunning ? 'Pause to change duration' : undefined}
              onChange={(e) => setCustomDraft(e.target.value)}
              aria-label="Custom timer minutes (1 to 240)"
              className={cn(
                'h-7 w-14 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-center font-mono text-xs text-[var(--text-primary)] tabular-nums focus:border-[var(--accent-primary)] focus:outline-none ring-1 ring-transparent focus:ring-[var(--accent-primary)]/60',
                '[&::-webkit-outer-spin-button]:appearance-none',
                '[&::-webkit-inner-spin-button]:appearance-none',
              )}
            />
            <span className="text-xs text-[var(--text-muted)]">min</span>
            <FlowButton
              type="submit"
              data-testid="focus-custom-timer-set-btn"
              variant="accent"
              size="sm"
            >
              {isRunning ? 'Done' : 'Set'}
            </FlowButton>
          </form>
        )}

        {/* Centerpiece Timer */}
        <div className="my-4 sm:my-5 w-full">
          <div key={focusFace} className="focus-face-enter"><FocusTimerStage face={focusFace} /></div>
        </div>

        {/* Single Clean Start/Pause Pill + Subtle Secondary Actions */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex flex-wrap items-center justify-center gap-3"
        >
          {/* Main Start/Pause pill */}
          <FlowButton data-testid="focus-run-toggle"
            variant="accent"
            size="lg"
            leadingIcon={
              isRunning ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              )
            }
            onClick={() => {
              toggleRun();
              setZenRevealed(false);
              playThemeSfx(effectiveTheme, 'tap', sfxOn);
            }}
            className={cn(
              'min-w-[200px]',
              isRunning
                ? 'shadow-[0_0_24px_color-mix(in_srgb,var(--accent-primary)_45%,transparent)]'
                : 'shadow-[var(--glass-rim)]',
            )}
          >
            {isRunning ? 'Pause' : copy.focusCta}
          </FlowButton>

          <div className={cn('flex items-center gap-2', fadeClass)}>
            {/* Reset — 1.5s Hold-to-End guard during active Deep Lock sprint; instant otherwise */}
            {deepLockOn && isRunning ? (
              <HoldToConfirmButton
                testId="focus-hold-reset-btn"
                durationMs={1500}
                label="Hold to Reset"
                holdingLabel="Holding…"
                ariaLabel="Hold 1.5 seconds to reset Deep Lock sprint"
                title="Hold 1.5s to end Deep Lock sprint early"
                icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onConfirm={() => {
                  reset();
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                }}
              />
            ) : (
              <FlowButton
                variant="ghost"
                size="sm"
                onClick={() => {
                  reset();
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                }}
                aria-label="Reset timer"
                title="Reset"
                className="min-w-[46px] min-h-[46px] p-0 hover:shadow-[var(--glass-rim)]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </FlowButton>
            )}

            {/* Finish — glass icon button, spring press */}
            <FlowButton
              variant="ghost"
              size="sm"
              data-testid="complete-sprint-btn"
              onClick={async () => {
                const { outcome } = await completeCurrentSession({ manual: true });
                setMomentumVisible(true);
                const flowPct = Math.max(55, 100 - flowBreaksCount * 15);
                setReceipt({
                  durationMins: Math.max(1, outcome.durationMins),
                  xpEarned: Math.max(15, outcome.durationMins * 2),
                  flowPct,
                  subject: plannedSubject || spotlightTask?.title || workspaceName,
                  modeLabel:
                    mode === 'stopwatch'
                      ? 'Flowtime'
                      : mode === 'marathon'
                        ? 'Exam Sprint (90m)'
                        : getEffectiveModeMeta(mode, customDurationMins).label,
                  completedAtIso: new Date().toISOString(),
                });
                void recordStudyEvent({
                  type: 'focus_sprint',
                  xp: Math.max(15, outcome.durationMins * 2),
                  minutes: Math.max(1, outcome.durationMins),
                  entityId: spotlightTask?.id || mode,
                  title: plannedSubject || spotlightTask?.title || workspaceName,
                });
              }}
              aria-label="Complete session"
              title="Complete session"
              className="min-w-[46px] min-h-[46px] p-0 hover:shadow-[var(--glass-rim)]"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </FlowButton>
          </div>
        </div>

        {/* Clearly visible 1–2 line pinned quote/mantra right below controls (tap to cycle or hide) */}
        <div
          data-testid="focus-mantra-strip"
          onClick={(e) => e.stopPropagation()}
          className="mt-4 flex max-w-md flex-col items-center text-center"
        >
          {quoteHidden ? (
            <button
              type="button"
              onClick={() => setQuoteHidden(false)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <Eye className="h-3 w-3" aria-hidden="true" />
              <span>Show mantra</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-2 text-center">
              <button
                type="button"
                onClick={() => setQuoteIdx((i) => i + 1)}
                title="Tap for next mantra"
                className="min-w-0 text-center outline-none"
              >
                <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  “{activeFocusQuote[0]}”{' '}
                  <span className="whitespace-nowrap text-[11px] text-[var(--text-muted)]">
                    — {activeFocusQuote[1]}
                  </span>
                </p>
              </button>
              <button
                type="button"
                aria-label="Hide mantra"
                title="Hide mantra"
                onClick={() => setQuoteHidden(true)}
                className="shrink-0 rounded-full p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <EyeOff className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Post-Completion Momentum Pill & Ignition Roll-over */}
        <AnimatePresence>
          {momentumVisible ? (
            <motion.div
              data-testid="focus-momentum-pill"
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={staticMotion ? { duration: 0 } : PRESS_SPRING}
              onClick={(e) => e.stopPropagation()}
              className="mt-4 flex flex-col items-center gap-2"
            >
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 shadow-[var(--shadow-card)]">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {ignitionActive ? '5m Ignition complete' : 'Sprint logged'}
                </span>
                {ignitionActive ? (
                  <button
                    type="button"
                    data-testid="ignition-rollover-25m"
                    onClick={() => {
                      setIgnitionActive(false);
                      setMode('pomodoro');
                      setMomentumVisible(false);
                      usePomodoroStore.getState().start();
                    }}
                    className="locus-accent-btn inline-flex min-h-[30px] items-center rounded-full px-3 text-xs font-semibold transition"
                  >
                    Roll Over → Full 25m
                  </button>
                ) : null}
                <button
                  type="button"
                  data-testid="focus-log-takeaway-btn"
                  onClick={() => {
                    setTakeawaySaved(false);
                    setTakeawayOpen((v) => !v);
                  }}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-primary)] transition hover:opacity-90"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {takeawaySaved ? 'Takeaway Saved ✓' : '1-Line Takeaway'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMomentumVisible(false);
                    void navigate({ to: '/batches' });
                  }}
                  className="locus-accent-btn inline-flex min-h-[30px] items-center rounded-full px-3 text-xs font-semibold transition"
                >
                  Keep Momentum → Courses
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('short-break');
                    setMomentumVisible(false);
                    if (!usePomodoroStore.getState().isRunning) {
                      toggleRun();
                    }
                  }}
                  className="inline-flex min-h-[30px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  5m Break
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTakeawayOpen(false);
                    setMomentumVisible(false);
                  }}
                  aria-label="Dismiss momentum prompt"
                  className="px-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  ×
                </button>
              </div>
              {takeawayOpen ? (
                <form
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    const clean = takeawayDraft.trim();
                    if (!clean) return;
                    const wsIds = activeWorkspaceId !== 'all' ? [activeWorkspaceId] : [];
                    const subjectTitle = plannedSubject || spotlightTask?.title || 'Focus Sprint';
                    void useLibraryStore.getState().createMarkdownNote({
                      title: `Takeaway: ${subjectTitle}`,
                      folderId: null,
                      workspaceIds: wsIds,
                      contentMd: `# ${subjectTitle}\n\n- **Key Takeaway:** ${clean}\n`,
                      openImmediately: false,
                    });
                    useRetentionStore.getState().recordStudyActivity({
                      kind: 'feynman',
                      amount: 1,
                    });
                    setTakeawayDraft('');
                    setTakeawayOpen(false);
                    setTakeawaySaved(true);
                  }}
                  className="flex w-full max-w-md items-center gap-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 shadow-[var(--shadow-card)]"
                >
                  <input
                    type="text"
                    value={takeawayDraft}
                    onChange={(ev) => setTakeawayDraft(ev.target.value)}
                    placeholder="One concept that clicked in this sprint..."
                    className="min-h-[32px] flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="locus-accent-btn inline-flex min-h-[30px] items-center rounded-locus-sm px-3 text-xs font-semibold"
                  >
                    Save (+XP)
                  </button>
                </form>
              ) : null}
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Apple-Wallet Focus Receipt */}
        <AnimatePresence>
          {receipt ? (
            <div onClick={(e) => e.stopPropagation()} className="mt-4 w-full max-w-lg">
              <FocusReceiptCard receipt={receipt} onClose={() => setReceipt(null)} />
            </div>
          ) : null}
        </AnimatePresence>
      </section>

      {/* Quiet Secondary Tray: Target Task + Soundscapes (fades while running) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn('focus-options mt-3 space-y-2.5', fadeClass)}
      >
        {/* Compact Target Task Row — glass surface, better select styling, accent mini complete button */}
        <motion.div
          whileTap={staticMotion ? undefined : { scale: 0.99 }}
          transition={staticMotion ? { duration: 0 } : PRESS_SPRING}
          className="glass-card flex items-center justify-between gap-3 rounded-locus-md px-4 py-3"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Target
              className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            {spotlightTask ? (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {openWorkspaceTasks.length > 1 ? (
                    <AppleDropdown<string>
                      size="sm"
                      fullWidth
                      ariaLabel="Select target task"
                      value={spotlightTask.id}
                      onChange={setSelectedTaskId}
                      options={openWorkspaceTasks.map((task) => ({
                        value: task.id,
                        label: task.title,
                      }))}
                    />
                  ) : (
                    <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {spotlightTask.title}
                    </span>
                  )}
                </div>
                <span
                  className="hidden h-1.5 w-1.5 shrink-0 rounded-full sm:inline-block ring-1 ring-white/60 shadow"
                  style={{
                    backgroundColor: PRIORITY_META[spotlightTask.priority].color,
                  }}
                  aria-hidden="true"
                />
              </>
            ) : (
              <Link
                to="/tasks"
                className="text-xs text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
              >
                No open tasks in {workspaceName} — add one in Tasks
              </Link>
            )}
          </div>

          {spotlightTask ? (
            <FlowButton
              variant="accent"
              size="sm"
              onClick={() => void handleCompleteTargetTask(spotlightTask.id)}
              aria-label={`Mark '${spotlightTask.title}' done`}
              className="min-w-[40px] min-h-[40px] p-0"
            >
              <Check className="h-4 w-4 fill-current" aria-hidden="true" />
            </FlowButton>
          ) : null}
        </motion.div>

        {/* Compact Utility Bar: Ambient Soundscape Drawer Trigger + Auto-Pause */}
        <motion.div
          whileTap={staticMotion ? undefined : { scale: 0.99 }}
          transition={staticMotion ? { duration: 0 } : PRESS_SPRING}
          className="glass-card rounded-locus-md px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {/* Ambient mute toggle — glass pill */}
              <FlowButton
                variant="ghost"
                size="sm"
                onClick={toggleAmbientPause}
                aria-label={
                  isAmbientPaused ? 'Resume soundscape' : 'Mute soundscape'
                }
                className={cn(
                  'min-w-[46px] min-h-[46px] p-0',
                  (isAmbientPaused || activeAmbientCount === 0) &&
                    'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  !(isAmbientPaused || activeAmbientCount === 0) &&
                    'text-[var(--accent-primary)] shadow-[var(--glass-rim)]',
                )}
              >
                {isAmbientPaused || activeAmbientCount === 0 ? (
                  <VolumeX className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                )}
              </FlowButton>

              <FlowButton
                type="button"
                onClick={() => setAmbientOpen((prev) => !prev)}
                aria-expanded={ambientOpen}
                variant="ghost"
                size="sm"
                className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap hover:text-[var(--text-primary)] hover:shadow-[var(--glass-rim)]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Soundscapes
                  {activeAmbientCount > 0 ? ` (${activeAmbientCount})` : ''}
                </span>
              </FlowButton>
            </div>

            <div className="flex items-center gap-4 text-xs text-[var(--text-muted)]">
              {/* Auto-pause video switch — better toggle styling */}
              <button
                type="button"
                role="switch"
                aria-checked={autoPauseVideo}
                onClick={() => {
                  toggleAutoPauseVideo();
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                }}
                className={cn(
                  'inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap transition',
                  'rounded-full px-3 py-1.5',
                  autoPauseVideo
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold shadow-[var(--glass-rim)]'
                    : 'bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]',
                )}
              >
                <VideoOff
                  className={cn(
                    'h-3.5 w-3.5',
                    autoPauseVideo && 'text-[var(--accent-primary)]',
                  )}
                  aria-hidden="true"
                />
                <span>Auto-pause video</span>
                <span className="font-mono font-medium text-[var(--text-primary)]">
                  {autoPauseVideo ? 'On' : 'Off'}
                </span>
              </button>

              <span className="hidden font-mono tabular-nums sm:inline">
                {completedSessions} sessions
              </span>
            </div>
          </div>

          {ambientOpen ? (
            <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {/* Preset buttons — rounded-full with hover depth */}
                  {AMBIENT_PRESETS.map((preset) => (
                    <FlowButton
                      key={preset.id}
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        applyAmbientPreset(preset.mix);
                        playThemeSfx(effectiveTheme, 'tap', sfxOn);
                      }}
                      className={cn(
                        'rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                        'hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] hover:shadow-[var(--glass-rim)]',
                      )}
                    >
                      {preset.name}
                    </FlowButton>
                  ))}
                </div>
                {activeAmbientCount > 0 ? (
                  <FlowButton
                    type="button"
                    onClick={silenceAmbient}
                    variant="ghost"
                    size="sm"
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Clear
                  </FlowButton>
                ) : null}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {AMBIENT_CHANNELS.map((ch) => {
                  const value = ambientVolumes[ch.id] ?? 0;
                  const pct = Math.round(value * 100);
                  return (
                    <div key={ch.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor={`focus-ambient-${ch.id}`}
                          className="text-[var(--text-secondary)]"
                        >
                          {ch.label}
                        </label>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {pct}%
                        </span>
                      </div>
                      <input
                        id={`focus-ambient-${ch.id}`}
                        type="range"
                        min={0}
                        max={100}
                        value={pct}
                        onChange={(e) =>
                          setAmbientChannel(ch.id, Number(e.target.value) / 100)
                        }
                        aria-label={`${ch.label} volume`}
                        className={cn(
                          'h-1.5 w-full cursor-pointer accent-[var(--accent-primary)] rounded-full',
                          'bg-[var(--bg-pill-track)]',
                          '[&::-webkit-slider-runnable-track]:bg-[var(--bg-pill-track)]',
                          '[&::-webkit-slider-runnable-track]:h-1.5',
                          '[&::-webkit-slider-runnable-track]:rounded-full',
                          '[&::-webkit-slider-thumb]:w-4',
                          '[&::-webkit-slider-thumb]:h-4',
                          '[&::-webkit-slider-thumb]:bg-[var(--accent-primary)]',
                          '[&::-webkit-slider-thumb]:rounded-full',
                          '[&::-webkit-slider-thumb]:cursor-pointer',
                          '[&::-webkit-slider-thumb]:shadow-[var(--glass-rim)]',
                          'focus:outline-none focus:ring-[var(--accent-primary)]/40',
                        )}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </motion.div>
      </div>
    </div>
  );
}
