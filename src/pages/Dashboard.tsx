
import {
  AppleCard,
  AppleCompletionRing,
  AppleDisclosure,
} from '@/components/ui/apple';
import { CourseArtwork } from '@/components/batches/CourseArtwork';
import { TopHudLiveClock } from '@/components/layout/TopHudPopovers';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { doesScheduleBlockOccurOnDate } from '@/lib/scheduleUtils';
import { isLiveMaterial } from '@/lib/noteStudioUtils';
import { StudyNudge } from '@/components/dashboard/StudyNudge';
import { useOrganizer } from '@/hooks/useOrganizer';
import { WeaknessRadarCard } from '@/components/dashboard/WeaknessRadarCard';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  FileText,
  Film,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Youtube,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import studyRoomImage from '@/assets/images/hero_locus_cinema_1795871751912.jpg';
import { DashboardCountdownStrip } from '@/components/countdowns/DashboardCountdownStrip';
import { TodaysRitualsCard } from '@/components/dashboard/TodaysRitualsCard';
import { RetentionShowcaseCard } from '@/components/dashboard/RetentionShowcaseCard';
import { useRetentionStore } from '@/stores/retentionStore';
import { MitTrifectaCard } from '@/components/dashboard/MitTrifectaCard';
import {ContextualQuoteStrip} from '@/components/dashboard/ContextualQuoteStrip'
import {RevisionRadarCard} from '@/components/dashboard/RevisionRadarCard'
import { PinnedStickiesWidget } from '@/features/sticky-walls/PinnedStickiesWidget';
import { groupScreenshotsByFolder } from '@/features/video-screenshots/screenshotUtils';
import {
  computeGlobalStreak,
  filterRevisionItems,
  filterTasks,
  formatDueLabel,
  PRIORITY_META,
} from '@/lib/commandUtils';
import { formatSmartDuration } from '@/lib/durationFormat';
import {
  clampCustomTimerMins,
  formatClockTime,
  getEffectiveModeMeta,
  MAX_CUSTOM_TIMER_MINS,
  MIN_CUSTOM_TIMER_MINS,
  type PomodoroModeId,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { cleanYouTubeTitle, formatTimestamp } from '@/lib/youtube';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useVideoScreenshotsStore } from '@/stores/useVideoScreenshotsStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { FlowButton } from '@/components/ui/FlowButton';
import { triggerTactileFeedback } from '@/lib/tactileFeedback';
import { playThemeSfx } from '@/theme/sfx';

const DASHBOARD_TIMER_PRESETS: ReadonlyArray<{
  id: PomodoroModeId;
  mins: number;
}> = [
  { id: 'sprint', mins: 15 },
  { id: 'pomodoro', mins: 25 },
  { id: 'deep-work', mins: 50 },
  { id: 'deep-session', mins: 60 },
];

// Shared ultra spring physics for mount / hover / press micro-interactions.
const SPRING = { type: 'spring' as const, stiffness: 420, damping: 26, mass: 0.8 };
const TILT_SPRING = { type: 'spring' as const, stiffness: 500, damping: 30, mass: 0.7 };

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface RecentLearningEntry {
  id: string;
  kind: 'lecture' | 'pdf' | 'note' | 'folder';
  title: string;
  subtitle: string;
  actionLabel: string;
  updatedAt: number;
  progressPct?: number;
  materialId?: string;
  page?: number;
  batchId?: string;
  videoId?: string;
  resumeSec?: number;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const dailyGoalMins = useThemeStore((s) => s.dailyGoalMins);
  const motionMode = useThemeStore((s) => s.motionMode);

  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const switchUniverse = useUniverseStore((s) => s.switchUniverse);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const materialsById = useLibraryStore((s) => s.materialsById);
  const materialOrder = useLibraryStore((s) => s.materialOrder);
  const annotationsByKey = useLibraryStore((s) => s.annotationsByKey);

  const screenshots = useVideoScreenshotsStore((s) => s.screenshots);

  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);
  const focusSessions = useCommandStore((s) => s.focusSessions);
  const createTask = useCommandStore((s) => s.createTask);
  const toggleTaskDone = useCommandStore((s) => s.toggleTaskDone);

  const batches = useBatchStore((s) => s.batches);
  const batchOrder = useBatchStore((s) => s.batchOrder);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);
  const revisionQueue = useBatchStore((s) => s.revisionQueue);

  const pomoMode = usePomodoroStore((s) => s.mode);
  const pomoCustomDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const pomoIsRunning = usePomodoroStore((s) => s.isRunning);
  const setPomoMode = usePomodoroStore((s) => s.setMode);
  const setCustomTimer = usePomodoroStore((s) => s.setCustomTimer);
  const startPomo = usePomodoroStore((s) => s.start);

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [savingQuickTask, setSavingQuickTask] = useState(false);
  const organizer = useOrganizer(quickTaskTitle);
  const [justCompletedTaskId, setJustCompletedTaskId] = useState<string | null>(null);
  const [calmMode, setCalmMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('locus:dashboard_calm_mode_v1') === '1';
  });
  const [customTimerDraft, setCustomTimerDraft] = useState<string>(
    String(pomoCustomDurationMins),
  );

  useEffect(() => {
    setCustomTimerDraft(String(pomoCustomDurationMins));
  }, [pomoCustomDurationMins]);

  const activeWorkspace =
    activeWorkspaceId === 'all' ? null : (workspaces[activeWorkspaceId] ?? null);
  const targetWorkspaceId =
    activeWorkspaceId !== 'all' ? activeWorkspaceId : (workspaceOrder[0] ?? 'ws-exam');

  const streak = useMemo(() => computeGlobalStreak(focusSessions), [focusSessions]);
  const retentionStreak = useRetentionStore((s) => s.currentStreak);
  const dailyActionsCount = useRetentionStore((s) => s.dailyActionsCount);
  const dailyQuests = useRetentionStore((s) => s.dailyQuests);
  const claimMicroWin = useRetentionStore((s) => s.claimMicroWin);
  const openDailyQuestsCount = dailyQuests.filter((q) => !q.completed).length;

  // Top open tasks (showing top 3 in Row 1)
  const allTasks = useMemo(
    () =>
      taskOrder
        .map((id) => tasksById[id])
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [taskOrder, tasksById],
  );

  const openTasks = useMemo(
    () =>
      filterTasks(allTasks, {
        activeWorkspaceId,
        filter: 'all',
      }).filter((t) => !t.is_done),
    [allTasks, activeWorkspaceId],
  );

  const topThreeTasks = openTasks.slice(0, 3);
  const dailyGoalPct = Math.min(
    100,
    Math.round((streak.todayMinutes / Math.max(15, dailyGoalMins || 90)) * 100),
  );

  // Unified Continue Learning: Recent Batchify Lecture + PDFs, Notes & Lecture Folders
  const recentLearningItems = useMemo<RecentLearningEntry[]>(() => {
    const entries: RecentLearningEntry[] = [];

    // 1. Most recent in-progress or active Batchify lecture (Zeigarnik resume hook)
    for (const batchId of batchOrder) {
      const batch = batches[batchId];
      if (!batch) continue;
      if (activeWorkspaceId !== 'all' && !batch.workspace_ids.includes(activeWorkspaceId)) {
        continue;
      }
      const videos = videosByBatch[batchId] ?? [];
      if (videos.length === 0) continue;
      const candidate =
        videos.find((v) => !v.is_completed && v.last_watched_sec > 0) ??
        videos.find((v) => !v.is_completed) ??
        videos[0];
      if (!candidate) continue;

      const pct =
        candidate.duration_sec > 0
          ? Math.min(
              100,
              Math.round((candidate.last_watched_sec / candidate.duration_sec) * 100),
            )
          : 0;

      entries.push({
        id: `lec-${candidate.id}`,
        kind: 'lecture',
        title: candidate.title,
        subtitle:
          candidate.last_watched_sec > 0
            ? `${batch.title} · ${formatTimestamp(candidate.last_watched_sec)} (${pct}%)`
            : `${batch.title} · Next lecture`,
        actionLabel: candidate.last_watched_sec > 0 ? 'Resume Video' : 'Watch Lecture',
        updatedAt: Date.parse(candidate.updated_at || batch.updated_at) + 1000,
        progressPct: pct,
        batchId: batch.id,
        videoId: candidate.id,
        resumeSec: Math.floor(candidate.last_watched_sec || 0),
      });
      break;
    }

    // 2. Recent PDFs and Notes
    for (const id of materialOrder) {
      const mat = materialsById[id];
      if (!mat || !isLiveMaterial(mat)) continue;
      if (activeWorkspaceId !== 'all' && !mat.workspace_ids.includes(activeWorkspaceId)) {
        continue;
      }
      if (mat.file_type !== 'pdf' && mat.file_type !== 'note') continue;

      if (mat.file_type === 'pdf') {
        let lastPage = 1;
        for (const ann of Object.values(annotationsByKey)) {
          if (ann.material_id === mat.id && ann.page_number > lastPage) {
            lastPage = ann.page_number;
          }
        }
        entries.push({
          id: mat.id,
          kind: 'pdf',
          title: mat.title,
          subtitle: `PDF · Page ${lastPage}`,
          actionLabel: `Open p. ${lastPage}`,
          updatedAt: Date.parse(mat.updated_at) || 0,
          materialId: mat.id,
          page: lastPage,
        });
      } else {
        entries.push({
          id: mat.id,
          kind: 'note',
          title: mat.title,
          subtitle: 'Study Note',
          actionLabel: 'Open Note',
          updatedAt: Date.parse(mat.updated_at) || 0,
          materialId: mat.id,
        });
      }
    }

    // 3. Auto-created [Video Name] lecture screenshot folders
    const videoFolders = groupScreenshotsByFolder(screenshots);
    for (const folder of videoFolders) {
      const latestShot = folder.screenshots[0];
      if (!latestShot) continue;
      if (activeWorkspaceId !== 'all' && latestShot.workspaceId !== activeWorkspaceId) {
        continue;
      }
      entries.push({
        id: `vf-${folder.videoId}`,
        kind: 'folder',
        title: folder.folderName,
        subtitle: `Lecture Folder · ${folder.screenshots.length} ${
          folder.screenshots.length === 1 ? 'frame' : 'frames'
        }`,
        actionLabel: 'Open Folder',
        updatedAt: latestShot.createdAt || 0,
      });
    }

    entries.sort(
      (a, b) =>
        Number(b.kind === 'lecture') - Number(a.kind === 'lecture') ||
        b.updatedAt - a.updatedAt,
    );
    return entries.slice(0, 3);
  }, [
    batchOrder,
    batches,
    videosByBatch,
    materialOrder,
    materialsById,
    annotationsByKey,
    screenshots,
    activeWorkspaceId,
  ]);

  const continueHeroEntry = recentLearningItems.find((e) => e.kind === 'lecture') ?? recentLearningItems[0] ?? null;
  const continueHeroBatch =
    continueHeroEntry?.batchId ? batches[continueHeroEntry.batchId] : undefined;
  const continueHeroVideo =
    continueHeroEntry?.batchId && continueHeroEntry?.videoId
      ? (videosByBatch[continueHeroEntry.batchId] ?? []).find(
          (v) => v.id === continueHeroEntry.videoId,
        )
      : undefined;

  // Active Exam Revision Queue items due for active workspace
  const activeRevisionItems = useMemo(
    () =>
      filterRevisionItems(revisionQueue, {
        activeWorkspaceId,
        sourceFilter: 'all',
        statusFilter: 'active',
        priorityFilter: 'all',
        search: '',
      }),
    [revisionQueue, activeWorkspaceId],
  );
  const dueRevisionCount = activeRevisionItems.length;
  // Focus ring metrics (live-synced with user's dailyGoalMins)
  const resolvedDailyGoal = Math.max(15, dailyGoalMins || 90);
  const pomoMeta = getEffectiveModeMeta(pomoMode, pomoCustomDurationMins);

  const handleQuickStartPreset = (presetId: PomodoroModeId) => {
    setPomoMode(presetId);
    startPomo();
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const handleToggleTask = async (taskId: string) => {
    if (motionMode !== 'minimal') {
      setJustCompletedTaskId(taskId);
      window.setTimeout(() => {
        setJustCompletedTaskId((curr) => (curr === taskId ? null : curr));
      }, 260);
    }
    const done = await toggleTaskDone(taskId);
    playThemeSfx(effectiveTheme, done ? 'complete' : 'tap', sfxOn);
  };

  const handleStepCustomTimer = (delta: number) => {
    const current = Number(customTimerDraft) || pomoCustomDurationMins || 25;
    const next = clampCustomTimerMins(current + delta);
    setCustomTimer(next);
    setCustomTimerDraft(String(next));
  };

  const handleQuickAddTask = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = quickTaskTitle.trim();
    if (!trimmed || savingQuickTask) return;
    setSavingQuickTask(true);
    try {
      await createTask({
        workspaceId: targetWorkspaceId,
        title: trimmed,
        priority: 'high',
        ...organizer.choice,
        dueAt: new Date().toISOString(),
      });
      setQuickTaskTitle('');
      setQuickAddOpen(false);
      pushSmartToast(`Added "${trimmed}"`, 'success');
      playThemeSfx(effectiveTheme, 'tap', sfxOn);
    } catch {
      pushSmartToast('Could not save task. Please try again.', 'info');
    } finally {
      setSavingQuickTask(false);
    }
  };

  const handleOpenLearningEntry = (entry: RecentLearningEntry) => {
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    if (entry.kind === 'lecture' && entry.batchId) {
      const openLecture = () => {
        void navigate({
          to: '/batches/$batchId',
          params: { batchId: entry.batchId! },
          search: {
            v: entry.videoId,
            t: entry.resumeSec,
          },
        });
      };
      if (activeUniverse !== 'batchify') {
        switchUniverse({
          currentPathname: pathname,
          explicitTarget: 'batchify',
          navigateTo: openLecture,
        });
      } else {
        openLecture();
      }
      return;
    }

    if (entry.materialId) {
      void navigate({
        to: '/library',
        search: {
          materialId: entry.materialId,
          page: entry.page,
        },
      });
    } else {
      void navigate({ to: '/library' });
    }
  };

  const dateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="workspace-page today-page space-y-3 overflow-x-hidden pb-28 md:pb-8">
      <header className="flex items-center justify-between gap-2">
        <h1 className="min-w-0 truncate text-sm font-semibold">
          {dateLabel} ·{' '}
          <span className="text-[var(--accent-primary)]">
            {activeWorkspace?.name ?? 'All Workspaces'}
          </span>
        </h1>
        <div className="flex shrink-0 items-center gap-1">
          <div className="lg:hidden">
            <TopHudLiveClock compact popoverAlign="right" />
          </div>
          {/* Quick Add — FlowButton accent variant, spring press */}
          <FlowButton
            data-testid="dashboard-quick-add-btn"
            aria-expanded={quickAddOpen}
            variant="accent"
            size="sm"
            onClick={() => {
              playThemeSfx(effectiveTheme, 'tap', sfxOn);
              setQuickAddOpen((prev) => !prev);
            }}
            className={cn(
              quickAddOpen
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--glass-rim)] hover:border-[var(--border-strong)]',
            )}
          >
            {quickAddOpen ? 'Close' : 'Quick Add'}
          </FlowButton>
        </div>
      </header>

      {/* Expandable Inline Quick-Add Strip — glass panel with spring entrance */}
      <AnimatePresence>
        {quickAddOpen ? (
          <motion.div
            data-testid="dashboard-quick-add-bar"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={SPRING}
            className="glass-card flex flex-col gap-3 rounded-locus-md p-4 sm:flex-row sm:items-center sm:gap-4"
          >
            <form
              onSubmit={(e) => void handleQuickAddTask(e)}
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              <label htmlFor="quick-add-header-task" className="sr-only">
                New task title
              </label>
              <input
                id="quick-add-header-task"
                type="text"
                autoFocus
                disabled={savingQuickTask}
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder={`Add a task to ${activeWorkspace ? activeWorkspace.name : 'Exam'}...`}
                className="h-9 min-w-0 flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none ring-1 ring-[var(--accent-primary)]/20"
              />
              <FlowButton
                type="submit"
                disabled={savingQuickTask || !quickTaskTitle.trim()}
                variant="accent"
                size="sm"
                leadingIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {savingQuickTask ? 'Saving…' : 'Add Task'}
              </FlowButton>
            </form>
            {organizer.chip}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {!calmMode ? <ContextualQuoteStrip photo={studyRoomImage} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="truncate text-xs font-medium tabular-nums text-[var(--text-secondary)]">
          ✦ Momentum · {retentionStreak} day streak · {dueRevisionCount} reviews due · {openTasks.length} open tasks
        </p>
        <button
          type="button"
          data-testid="dashboard-calm-toggle"
          aria-pressed={calmMode}
          onClick={() => {
            setCalmMode((prev) => {
              const next = !prev;
              if (typeof window !== 'undefined') {
                window.localStorage.setItem('locus:dashboard_calm_mode_v1', next ? '1' : '0');
              }
              return next;
            });
            triggerTactileFeedback('tap');
          }}
          className={cn(
            'inline-flex min-h-[28px] items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition',
            calmMode
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          {calmMode ? 'Calm View · Show All' : 'Calm View'}
        </button>
      </div>

      <RetentionShowcaseCard dueRevisions={dueRevisionCount} openTasks={openTasks.length} />
      {!calmMode ? <MitTrifectaCard /> : null}

      {/* Continue Where You Left Off Card — 1-Tap Re-entry into Flow */}
      <AppleCard
        surface="solid"
        padding="sm"
        data-testid="dashboard-continue-card"
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        {continueHeroEntry ? (
          <>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {continueHeroBatch ? (
                <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-locus-sm bg-black">
                  <CourseArtwork
                    title={continueHeroBatch.title}
                    url={continueHeroBatch.thumbnail_url}
                  />
                  {typeof continueHeroEntry.progressPct === 'number' && continueHeroEntry.progressPct > 0 ? (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
                      <div
                        className="h-full bg-[var(--accent-primary)]"
                        style={{ width: `${continueHeroEntry.progressPct}%` }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : (
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                  <Youtube className="h-5 w-5" aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-primary)]">
                  <span>Continue Where You Left Off</span>
                  {openDailyQuestsCount > 0 ? (
                    <span className="font-normal text-[var(--text-muted)]">
                      · {openDailyQuestsCount} {openDailyQuestsCount === 1 ? 'quest' : 'quests'} open today
                    </span>
                  ) : null}
                </div>
                <div
                  title={
                    continueHeroVideo
                      ? cleanYouTubeTitle(continueHeroVideo.title)
                      : cleanYouTubeTitle(continueHeroEntry.title)
                  }
                  className="line-clamp-2 text-sm leading-snug font-semibold text-[var(--text-primary)]"
                >
                  {continueHeroVideo
                    ? `Resume ${cleanYouTubeTitle(continueHeroVideo.title)}`
                    : cleanYouTubeTitle(continueHeroEntry.title)}
                </div>
                <div className="truncate text-xs text-[var(--text-muted)]">
                  {continueHeroEntry.subtitle}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {dailyActionsCount === 0 ? (
                <FlowButton
                  variant="ghost"
                  size="sm"
                  data-testid="dashboard-micro-win-btn"
                  onClick={() => {
                    const res = claimMicroWin('5m Streak Saver');
                    triggerTactileFeedback('success');
                    pushSmartToast(
                      `Streak locked (${res.streakLocked}d) · Micro-win logged (+${res.xpEarned} XP)`,
                    );
                  }}
                  className="min-h-[44px] sm:min-h-[36px] shrink-0 border border-[var(--border-subtle)]"
                  leadingIcon={<Zap className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />}
                >
                  5m Streak Saver
                </FlowButton>
              ) : null}
              <FlowButton
                variant="accent"
                size="sm"
                data-testid="dashboard-continue-launch-btn"
                onClick={() => handleOpenLearningEntry(continueHeroEntry)}
                className="min-h-[44px] sm:min-h-[36px] shrink-0"
                leadingIcon={<Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
              >
                {continueHeroEntry.kind === 'lecture' && (continueHeroEntry.resumeSec ?? 0) > 0
                  ? `Resume · ${formatTimestamp(continueHeroEntry.resumeSec ?? 0)}`
                  : continueHeroEntry.actionLabel}
              </FlowButton>
            </div>
          </>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-primary)]">
                <span>Continue Where You Left Off</span>
                {openDailyQuestsCount > 0 ? (
                  <span className="font-normal text-[var(--text-muted)]">
                    · {openDailyQuestsCount} {openDailyQuestsCount === 1 ? 'quest' : 'quests'} open today
                  </span>
                ) : null}
              </div>
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                {dueRevisionCount > 0
                  ? `${dueRevisionCount} revision checkpoints ready for active recall`
                  : 'Ready for a fresh deep-focus sprint'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {dailyActionsCount === 0 ? (
                <FlowButton
                  variant="ghost"
                  size="sm"
                  data-testid="dashboard-micro-win-btn"
                  onClick={() => {
                    const res = claimMicroWin('5m Streak Saver');
                    triggerTactileFeedback('success');
                    pushSmartToast(
                      `Streak locked (${res.streakLocked}d) · Micro-win logged (+${res.xpEarned} XP)`,
                    );
                  }}
                  className="min-h-[44px] sm:min-h-[36px] shrink-0 border border-[var(--border-subtle)]"
                  leadingIcon={<Zap className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />}
                >
                  5m Streak Saver
                </FlowButton>
              ) : null}
              <FlowButton
                variant="accent"
                size="sm"
                onClick={() => void navigate({ to: dueRevisionCount > 0 ? '/revision' : '/focus' })}
                className="min-h-[44px] sm:min-h-[36px] shrink-0"
                leadingIcon={<Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
              >
                {dueRevisionCount > 0 ? 'Start Revision' : 'Start Focus'}
              </FlowButton>
            </div>
          </div>
        )}
      </AppleCard>

      {!calmMode ? (
        <>
      <RevisionRadarCard/>
      <div
        data-testid="studyvibe-bento-grid"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        <div className="grid grid-cols-1 content-start gap-4 md:grid-cols-2 lg:col-span-8">
          <NextSchedule workspace={activeWorkspaceId} />

          {/* Today's priorities — glass card, 3D tilt on hover */}
          <motion.div
            whileHover={{ rotateX: -2, rotateY: 3, scale: 1.006 }}
            whileTap={{ scale: 0.985 }}
            transition={TILT_SPRING}
            className="glass-card"
          >
            <section
              aria-labelledby="cmd-tasks-heading"
              data-testid="todays-mission-panel"
              className="flex h-full flex-col justify-between rounded-locus-md p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <h2
                      id="cmd-tasks-heading"
                      className="whitespace-nowrap text-sm font-semibold text-[var(--text-primary)]"
                    >
                      Today&apos;s priorities
                    </h2>
                    <span className="text-xs tabular-nums text-[var(--text-muted)]">
                      {openTasks.length}
                    </span>
                  </div>

                  <Link
                    to="/tasks"
                    onClick={() => playThemeSfx(effectiveTheme, 'tap', sfxOn)}
                    className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
                  >
                    <span>Tasks</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </div>

                {topThreeTasks.length > 0 ? (
                  <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
                    {topThreeTasks.map((task) => (
                      <li
                        key={task.id}
                        className="flex items-center gap-2 py-1.5 first:pt-0 last:pb-0"
                      >
                        {/* Task checkbox — spring scale on press */}
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.85 }}
                          animate={justCompletedTaskId === task.id ? { scale: [0.85, 1.12, 1] } : { scale: 1 }}
                          transition={SPRING}
                          onClick={() => void handleToggleTask(task.id)}
                          aria-label={`Complete '${task.title}'`}
                          className="group/chk -my-1.5 -ml-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full focus:outline-none"
                        >
                          <span
                            className={cn(
                              'flex h-5 w-5 items-center justify-center rounded-full border transition',
                              justCompletedTaskId === task.id
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-[var(--glass-rim)]'
                                : 'border-[var(--border-strong)] bg-transparent text-transparent group-hover/chk:border-[var(--accent-primary)] group-hover/chk:text-[var(--accent-primary)]',
                            )}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                        </motion.button>
                        <div className="min-w-0 flex-1">
                          <div
                            title={task.title}
                            className={cn(
                              'line-clamp-2 text-sm font-medium transition-all duration-200',
                              justCompletedTaskId === task.id
                                ? 'text-[var(--text-muted)] line-through decoration-[var(--accent-primary)]/70'
                                : 'text-[var(--text-primary)]',
                            )}
                          >
                            {task.title}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5 text-xs text-[var(--text-muted)]">
                          {/* Better priority dot — slightly larger, subtle ring */}
                          <span
                            className={cn(
                              'inline-block h-2 w-2 shrink-0 rounded-full border border-white/60 shadow',
                              task.priority === 'high'
                                ? 'bg-rose-500 ring-1 ring-rose-500/40'
                                : task.priority === 'medium'
                                  ? 'bg-amber-500 ring-1 ring-amber-500/40'
                                  : 'bg-emerald-500 ring-1 ring-emerald-500/40',
                              { [PRIORITY_META[task.priority].color]: true },
                            )}
                            style={{
                              backgroundColor: PRIORITY_META[task.priority].color,
                            }}
                            aria-hidden="true"
                          />
                          <span className="hidden sm:inline">{formatDueLabel(task.due_at)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="glass-card flex h-full flex-col items-center justify-center rounded-locus-md p-8 text-center">
                    <Check className="h-8 w-8 mx-auto mb-2 text-[var(--text-muted)]" aria-hidden="true" />
                    <p className="text-center text-xs text-[var(--text-muted)]">
                      All tasks cleared in{' '}
                      {activeWorkspace ? activeWorkspace.name : 'all workspaces'}.
                    </p>
                  </div>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center gap-2 text-xs">
                  <RotateCcw
                    className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <span className="text-[var(--text-secondary)]">Revision due</span>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {dueRevisionCount}
                  </span>
                </div>
                <Link
                  to="/revision"
                  onClick={() => playThemeSfx(effectiveTheme, 'tap', sfxOn)}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
                >
                  <span>{dueRevisionCount > 0 ? 'Review' : 'Open'}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </section>
          </motion.div>

          {/* Continue Learning — glass card, 3D tilt on hover */}
          <motion.div
            whileHover={{ rotateX: -2, rotateY: 3, scale: 1.006 }}
            whileTap={{ scale: 0.985 }}
            transition={TILT_SPRING}
            className="glass-card"
          >
            <section
              aria-labelledby="cmd-library-heading"
              className="rounded-locus-md p-5 md:col-span-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="cmd-library-heading"
                  className="whitespace-nowrap text-sm font-semibold text-[var(--text-primary)]"
                >
                  Continue Learning
                </h2>
                <Link
                  to="/library"
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
                >
                  <span>Library</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </Link>
              </div>

              {recentLearningItems.length > 0 ? (
                <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
                  {recentLearningItems.map((entry, idx) => (
                    <li key={entry.id} className="py-1.5 first:pt-0 last:pb-0">
                      {/* Entry button — slide-left reveal on hover */}
                      <motion.button
                        type="button"
                        data-testid={
                          entry.kind === 'pdf'
                            ? 'continue-pdf-btn'
                            : idx === 0
                              ? 'continue-primary-btn'
                              : undefined
                        }
                        title={entry.title}
                        whileHover={{ x: -4 }}
                        whileTap={{ scale: 0.99 }}
                        transition={SPRING}
                        onClick={() => handleOpenLearningEntry(entry)}
                        className="group flex w-full items-center justify-between gap-3 rounded-locus-sm px-2 py-2 text-left transition focus:outline-none"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition group-hover:bg-[var(--accent-soft)] group-hover:text-[var(--accent-primary)]">
                            {entry.kind === 'lecture' ? (
                              <Youtube className="h-4 w-4" aria-hidden="true" />
                            ) : entry.kind === 'pdf' ? (
                              <BookOpen className="h-4 w-4" aria-hidden="true" />
                            ) : entry.kind === 'folder' ? (
                              <Camera className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <FileText className="h-4 w-4" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="line-clamp-2 text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                              {entry.title}
                            </div>
                            <div className="truncate text-xs text-[var(--text-muted)]">
                              {entry.subtitle}
                            </div>
                          </div>
                        </div>

                        {/* Action pill — glass bg on right */}
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-locus-sm bg-[var(--bg-pill-track)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap transition group-hover:bg-[var(--accent-soft)] group-hover:text-[var(--accent-primary)] shadow-[var(--glass-rim)]">
                          <span>{entry.actionLabel}</span>
                        </span>
                      </motion.button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="glass-card flex h-full flex-col items-center justify-center rounded-locus-md p-8 text-center">
                  <BookOpen className="h-8 w-8 mx-auto mb-2 text-[var(--text-muted)]" aria-hidden="true" />
                  <p className="text-center text-xs text-[var(--text-muted)]">
                    Import a course or upload notes in your Library to resume here.
                  </p>
                </div>
              )}
            </section>
          </motion.div>

          <div id="exams" className="md:col-span-2">
            <DashboardCountdownStrip />
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4">
          {/* Quick focus — glass card, 3D tilt on hover */}
          <motion.div
            whileHover={{ rotateX: -2, rotateY: 3, scale: 1.006 }}
            whileTap={{ scale: 0.985 }}
            transition={TILT_SPRING}
            className="glass-card"
          >
            <section className="space-y-3 rounded-locus-md p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="whitespace-nowrap text-sm font-semibold text-[var(--text-primary)]">
                    Quick focus
                  </h2>
                  <FocusModeStatusLabel label={pomoMeta.label} durationMins={pomoMeta.durationMins} />
                </div>
                <AppleCompletionRing
                  percent={dailyGoalPct}
                  size={40}
                  strokeWidth={3.5}
                  label="Daily focus goal progress"
                />
              </div>

              <p className="text-xs tabular-nums text-[var(--text-secondary)]">
                {streak.todayMinutes} of {resolvedDailyGoal} min today
              </p>

              {/* Segmented Sprint Presets — segmented pill with active accent fill */}
              <div
                className="inline-flex flex-wrap gap-1 rounded-locus-sm bg-[var(--bg-pill-track)] p-1"
              >
                {DASHBOARD_TIMER_PRESETS.map((preset) => {
                  const active = pomoMode === preset.id;
                  const label = formatSmartDuration(preset.mins);
                  return (
                    <motion.button
                      key={preset.id}
                      aria-pressed={active}
                      type="button"
                      data-testid={`dash-preset-${preset.id}`}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      transition={SPRING}
                      onClick={() => handleQuickStartPreset(preset.id)}
                      className={cn(
                        'rounded-locus-sm py-1.5 px-3 text-xs font-medium tabular-nums transition',
                        active
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-[var(--glass-rim)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]',
                      )}
                    >
                      {label}
                    </motion.button>
                  );
                })}
              </div>
              <AppleDisclosure
                variant="row"
                title="Custom timer"
                badge={pomoMode === 'custom' ? `${customTimerDraft}m` : undefined}
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clamped = clampCustomTimerMins(Number(customTimerDraft));
                    setCustomTimer(clamped);
                    setCustomTimerDraft(String(clamped));
                    playThemeSfx(effectiveTheme, 'tap', sfxOn);
                  }}
                  className="flex flex-wrap items-center gap-1.5 rounded-locus-sm bg-[var(--bg-pill-track)] p-2 ring-1 ring-[var(--border-subtle)] transition hover:ring-[var(--accent-primary)]/40"
                >
                  <label
                    htmlFor="dash-custom-timer-input"
                    className={cn(
                      'text-xs font-medium',
                      pomoMode === 'custom'
                        ? 'text-[var(--accent-primary)]'
                        : 'text-[var(--text-muted)]',
                    )}
                  >
                    Custom
                  </label>
                  <FlowButton
                    type="button"
                    data-testid="dash-custom-timer-minus-btn"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleStepCustomTimer(-5)}
                    aria-label="Decrease custom timer by 5 minutes"
                    className="min-w-[34px] min-h-[34px] p-0"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </FlowButton>
                  <input
                    id="dash-custom-timer-input"
                    data-testid="dash-custom-timer-input"
                    type="number"
                    min={MIN_CUSTOM_TIMER_MINS}
                    max={MAX_CUSTOM_TIMER_MINS}
                    value={customTimerDraft}
                    onChange={(e) => setCustomTimerDraft(e.target.value)}
                    aria-label="Custom timer minutes (1 to 240)"
                    className="h-8 w-12 rounded-locus-sm bg-[var(--bg-input)] px-1 text-center text-xs text-[var(--text-primary)] tabular-nums focus:border-[var(--accent-primary)] focus:outline-none ring-1 ring-transparent focus:ring-[var(--accent-primary)]/50"
                  />
                  <span className="text-xs text-[var(--text-muted)]">m</span>
                  <FlowButton
                    type="submit"
                    data-testid="dash-custom-timer-set-btn"
                    variant="accent"
                    size="sm"
                  >
                    Set
                  </FlowButton>
                </form>
              </AppleDisclosure>
              <div className="flex items-center gap-2">
                {/* Start Focus / Resume Focus — prominent accent button, spring press */}
                <FlowButton
                  variant="accent"
                  size="lg"
                  leadingIcon={<Play className="h-4 w-4 fill-current" aria-hidden="true" />}
                  onClick={() => {
                    playThemeSfx(effectiveTheme, 'tap', sfxOn);
                    navigate({ to: '/study' });
                  }}
                  className="flex-1"
                >
                  {pomoIsRunning ? 'Resume Focus' : 'Start Focus'}
                </FlowButton>
                {/* Focus Studio — glass icon button, better hover */}
                <FlowButton
                  variant="ghost"
                  size="sm"
                  aria-label="Open Focus Timer Studio"
                  title="Focus Studio"
                  leadingIcon={<Film className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => {
                    playThemeSfx(effectiveTheme, 'tap', sfxOn);
                    navigate({ to: '/focus' });
                  }}
                  className="min-w-[46px] min-h-[46px] p-0 hover:shadow-[var(--glass-rim)]"
                />
              </div>
            </section>
          </motion.div>

          <div className="flex-1">
            <TodaysRitualsCard />
          </div>
        </div>
      </div>
      <PinnedStickiesWidget />
      <StudyInsightsAccordion
        minutes={streak.todayMinutes}
        days={retentionStreak}
      />
        </>
      ) : null}
    </div>
  );
}

function StudyInsightsAccordion({ minutes, days }: { minutes: number; days: number }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={SPRING}
      className="glass-card rounded-locus-md px-5 py-3"
    >
      <motion.button
        type="button"
        aria-expanded={open}
        whileTap={{ scale: 0.98 }}
        transition={SPRING}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left text-xs font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
      >
        <span>Study insights</span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={SPRING}
          className="font-mono text-[11px] text-[var(--text-muted)] inline-block"
        >
          {open ? 'Hide' : 'Show'}
        </motion.span>
      </motion.button>
      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING}
            className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3"
          >
            <StudyNudge minutes={minutes} days={days} />
            <WeaknessRadarCard />
            <p className="text-xs text-[var(--text-muted)]">
              {minutes > 0
                ? `Logged ${minutes}m focused today · ${days}d active streak.`
                : 'Complete a focus sprint or practice kit to surface personalized study nudges.'}
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

function FocusModeStatusLabel({
  label,
  durationMins,
}: {
  label: string;
  durationMins: number;
}) {
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const timeLeftSec = usePomodoroStore((s) => s.timeLeftSec);

  return (
    <span
      data-testid="dashboard-focus-mode-label"
      className="text-xs tabular-nums text-[var(--text-muted)]"
    >
      {isRunning
        ? `${label} · ${formatClockTime(timeLeftSec)}`
        : `${label} · ${formatSmartDuration(durationMins)}`}
    </span>
  );
}

function NextSchedule({ workspace }: { workspace: string }) {
  const blocks = useScheduleStore((s) => s.blocks);
  const [clock, tick] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const date = toLocalDayKey(clock);
  const next = blocks
    .filter(
      (b) =>
        (workspace === 'all' || !b.workspaceId || b.workspaceId === workspace) &&
        doesScheduleBlockOccurOnDate(b, date) &&
        b.endTime > clock.toTimeString().slice(0, 5),
    )
    .sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
  return (
    <motion.div
      whileHover={{ rotateX: -2, rotateY: 3, scale: 1.006 }}
      whileTap={{ scale: 0.985 }}
      transition={TILT_SPRING}
      className="glass-card"
    >
      <section className="flex h-full flex-col justify-between space-y-3 rounded-locus-md p-5">
        <div className="space-y-3">
          <h2 className="whitespace-nowrap text-sm font-semibold text-[var(--text-primary)]">
            Next on your planner
          </h2>
          {next ? (
            <>
              <p className="text-xl font-semibold tabular-nums text-[var(--accent-primary)]">
                {next.startTime} – {next.endTime}
              </p>
              <p className="line-clamp-2 break-words text-sm text-[var(--text-primary)]">
                {next.title}
              </p>
            </>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">No more blocks today</p>
          )}
        </div>
        <Link
          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
          to="/planner"
        >
          <span>Open Planner</span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </Link>
      </section>
    </motion.div>
  );
}
