import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  BarChart3,
  BookOpen,
  Film,
  ListTodo,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  Music2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { TopHudDynamicIslands } from '@/components/layout/TopHudDynamicIslands';
import { WhisperQuote } from '@/components/quotes/WhisperQuote';
import { BackgroundStudioModal } from '@/features/study-mode/BackgroundStudioModal';
import { IgnitionCardOverlay } from '@/features/study-mode/IgnitionCardOverlay';
import { SessionDebriefModal } from '@/features/study-mode/SessionDebriefModal';
import { SessionLockInModal } from '@/features/study-mode/SessionLockInModal';
import { StrictHoldToExitModal } from '@/features/study-mode/StrictHoldToExitModal';
import { StudyBackdropLayer } from '@/features/study-mode/StudyBackdropLayer';
import { StudyClockStage } from '@/features/study-mode/StudyClockStage';
import { StudyModeSidePanel } from '@/features/study-mode/StudyModeSidePanel';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  clampSidePanelWidth,
  computeFocusIntegrity,
  formatStopwatchClock,
  isModuleAllowed,
  loadStudyModeConfig,
  saveStudyModeConfig,
  STUDY_MODULE_MAP,
  STUDY_MODULES,
  type IntentionSourceType,
  type SessionDebriefSummary,
  type StudyModeConfig,
  type StudyModuleId,
} from '@/features/study-mode/studyModeUtils';
import type {
  StudyPanelBatchTarget,
  StudyPanelLibraryTarget,
} from '@/features/study-mode/StudySidePanelContext';
import { useStudyPipTimer } from '@/features/study-mode/useStudyPipTimer';
import { computeCountdownSnapshot } from '@/lib/countdownUtils';
import {
  clampCustomTimerMins,
  formatClockTime,
  getEffectiveModeMeta,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { THEME_PACKS } from '@/theme/iconRegistry';
import { playThemeSfx } from '@/theme/sfx';

const DOCK_ICONS: Record<StudyModuleId, typeof Film> = {
  batchify: Film,
  library: BookOpen,
  tools: Wrench,
  tasks: ListTodo,
  'ai-studio': Sparkles,
  music: Music2,
  revision: RotateCcw,
  analytics: BarChart3,
};

export default function StudyModePage() {
  const navigate = useNavigate();
  const lastStudyVibeRoute = useUniverseStore((s) => s.lastStudyVibeRoute);

  const mode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const timeLeftSec = usePomodoroStore((s) => s.timeLeftSec);
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const lastMilestoneAt = usePomodoroStore((s) => s.lastMilestoneAt);
  const toggleRun = usePomodoroStore((s) => s.toggleRun);
  const pause = usePomodoroStore((s) => s.pause);
  const setMode = usePomodoroStore((s) => s.setMode);
  const setCustomTimer = usePomodoroStore((s) => s.setCustomTimer);
  const start = usePomodoroStore((s) => s.start);
  const completeCurrentSession = usePomodoroStore(
    (s) => s.completeCurrentSession,
  );

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace);

  const [config, setConfig] = useState<StudyModeConfig>(() => {
    const base = loadStudyModeConfig();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qIntention = params.get('intention')?.trim();
      if (qIntention) {
        return {
          ...base,
          intentionTitle: qIntention,
          intentionSource: 'custom',
        };
      }
    }
    return base;
  });

  const [hasEnteredStage, setHasEnteredStage] = useState(false);
  const [lockInOpen, setLockInOpen] = useState(true);
  const [ignitionVisible, setIgnitionVisible] = useState(false);
  const [bgStudioOpen, setBgStudioOpen] = useState(false);
  const [strictExitOpen, setStrictExitOpen] = useState(false);
  const [debriefSummary, setDebriefSummary] =
    useState<SessionDebriefSummary | null>(null);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Focus Integrity tracking
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [elapsedFocusSec, setElapsedFocusSec] = useState(0);

  // Side Panel state
  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [activeSideModule, setActiveSideModule] =
    useState<StudyModuleId>('library');
  const [batchTarget, setBatchTarget] =
    useState<StudyPanelBatchTarget | null>(null);
  const [libraryTarget, setLibraryTarget] =
    useState<StudyPanelLibraryTarget | null>(null);
  const [tasksSubView] = useState<'tasks' | 'concept-board' | 'sticky-walls'>(
    'tasks',
  );
  const [toolTarget] = useState<string | undefined>(undefined);

  const mountedMilestoneRef = useRef<number | null>(lastMilestoneAt);
  const ignoreNextMilestoneRef = useRef(false);

  const updateConfig = useCallback((patch: Partial<StudyModeConfig>) => {
    setConfig((prev) => {
      const next: StudyModeConfig = {
        ...prev,
        ...patch,
        sidePanelWidth: clampSidePanelWidth(
          patch.sidePanelWidth ?? prev.sidePanelWidth,
          typeof window !== 'undefined' ? window.innerWidth : 1440,
        ),
      };
      saveStudyModeConfig(next);
      return next;
    });
  }, []);

  const resolvedWorkspaceId =
    config.workspaceId && workspaces[config.workspaceId]
      ? config.workspaceId
      : activeWorkspaceId !== 'all'
        ? activeWorkspaceId
        : Object.keys(workspaces)[0] ?? null;

  const workspaceName = resolvedWorkspaceId
    ? workspaces[resolvedWorkspaceId]?.name ?? 'Workspace'
    : 'Study Workspace';

  const { isPipOpen, togglePip } = useStudyPipTimer(config.intentionTitle);

  const activeThemeLabel = useMemo(() => {
    return (
      THEME_PACKS.find((p) => p.id === effectiveTheme)?.label ?? 'Default'
    );
  }, [effectiveTheme]);

  const focusIntegrityPercent = useMemo(
    () => computeFocusIntegrity(tabSwitchCount, elapsedFocusSec),
    [tabSwitchCount, elapsedFocusSec],
  );

  // Track elapsed focus seconds & tab switches while running
  useEffect(() => {
    if (!isRunning) return;
    const interval = window.setInterval(() => {
      setElapsedFocusSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'hidden' &&
        usePomodoroStore.getState().isRunning
      ) {
        setTabSwitchCount((prev) => prev + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Auto-open debrief when a focus timer naturally completes
  useEffect(() => {
    if (
      lastMilestoneAt === null ||
      lastMilestoneAt === mountedMilestoneRef.current
    ) {
      return;
    }
    mountedMilestoneRef.current = lastMilestoneAt;
    if (ignoreNextMilestoneRef.current) {
      ignoreNextMilestoneRef.current = false;
      return;
    }
    const meta = getEffectiveModeMeta(mode, customDurationMins);
    if (meta.isBreak) return;

    const focusedMins = Math.max(
      1,
      Math.round(elapsedFocusSec / 60) || meta.durationMins,
    );
    setDebriefSummary({
      workspaceName,
      intentionTitle: config.intentionTitle,
      modeLabel:
        mode === 'custom' ? `Custom (${meta.durationMins}m)` : meta.label,
      focusedMinutes: focusedMins,
      integrityPercent: computeFocusIntegrity(tabSwitchCount, elapsedFocusSec),
      tabSwitches: tabSwitchCount,
      completedAtIso: new Date(lastMilestoneAt).toISOString(),
      modeId: mode,
    });
  }, [
    lastMilestoneAt,
    mode,
    customDurationMins,
    elapsedFocusSec,
    tabSwitchCount,
    workspaceName,
    config.intentionTitle,
  ]);

  const safeReturnRoute = useMemo(() => {
    if (
      !lastStudyVibeRoute ||
      lastStudyVibeRoute === '/study' ||
      lastStudyVibeRoute.startsWith('/study/') ||
      lastStudyVibeRoute === '/study-mode'
    ) {
      return '/';
    }
    return lastStudyVibeRoute;
  }, [lastStudyVibeRoute]);

  // Pre-fill intention & timer duration when launched from Study Planner (?intention=...&duration=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const intentionParam = params.get('intention')?.trim();
    const durationParam = params.get('duration');
    if (intentionParam) {
      updateConfig({
        intentionTitle: intentionParam,
        intentionSource: 'custom',
      });
    }
    if (durationParam) {
      const mins = Number(durationParam);
      if (Number.isFinite(mins) && mins >= 1) {
        setCustomTimer(clampCustomTimerMins(mins));
      }
    }
  }, [updateConfig, setCustomTimer]);

  const handleExitRequest = useCallback(() => {
    if (isRunning && config.strictGuard) {
      setStrictExitOpen(true);
      return;
    }
    void navigate({ to: safeReturnRoute as '/' });
  }, [
    isRunning,
    config.strictGuard,
    navigate,
    safeReturnRoute,
  ]);

  const handleCloseLockIn = useCallback(() => {
    setLockInOpen(false);
    if (!hasEnteredStage) {
      void navigate({ to: safeReturnRoute as '/' });
    }
  }, [hasEnteredStage, navigate, safeReturnRoute]);

  const handleConfirmStrictExit = useCallback(() => {
    setStrictExitOpen(false);
    pause();
    void navigate({ to: safeReturnRoute as '/' });
  }, [pause, navigate, safeReturnRoute]);

  const handleCancelStrictExit = useCallback(() => {
    setStrictExitOpen(false);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        lockInOpen ||
        bgStudioOpen ||
        strictExitOpen ||
        Boolean(debriefSummary)
      ) {
        return;
      }
      if (event.key === 'Escape') {
        if (sidePanelOpen) {
          return; // Handled by StudyModeSidePanel
        }
        handleExitRequest();
      } else if (event.code === 'Space') {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName;
        if (
          tag !== 'BUTTON' &&
          tag !== 'INPUT' &&
          tag !== 'TEXTAREA' &&
          tag !== 'SELECT' &&
          !target?.isContentEditable
        ) {
          event.preventDefault();
          toggleRun();
        }
      }
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [
    lockInOpen,
    bgStudioOpen,
    strictExitOpen,
    debriefSummary,
    sidePanelOpen,
    handleExitRequest,
    toggleRun,
  ]);

  // Clear locked module toast gently
  useEffect(() => {
    if (!lockedNotice) return;
    const t = window.setTimeout(() => setLockedNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [lockedNotice]);

  const handleConfirmLockIn = (next: {
    workspaceId: string | null;
    intentionTitle: string;
    intentionSource: IntentionSourceType;
    intentionRefId: string | null;
    allowlist: StudyModuleId[];
    strictGuard: boolean;
  }) => {
    updateConfig(next);
    if (next.workspaceId && next.workspaceId !== activeWorkspaceId) {
      setActiveWorkspace(next.workspaceId);
    }
    if (
      sidePanelOpen &&
      !isModuleAllowed(next.allowlist, next.strictGuard, activeSideModule)
    ) {
      setSidePanelOpen(false);
    }
    setLockInOpen(false);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    if (!hasEnteredStage) {
      setIgnitionVisible(true);
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen permission errors inside sandboxed iframes
    }
  };

  const handleDockModuleClick = (moduleId: StudyModuleId) => {
    const allowed = isModuleAllowed(
      config.allowlist,
      config.strictGuard,
      moduleId,
    );
    if (!allowed) {
      playThemeSfx(effectiveTheme, 'tap', sfxOn);
      setLockedNotice(
        `Strict Guard: ${STUDY_MODULE_MAP[moduleId].label} is locked for this session.`,
      );
      return;
    }

    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    if (sidePanelOpen && activeSideModule === moduleId) {
      setSidePanelOpen(false);
      return;
    }

    if (moduleId !== 'batchify') {
      setBatchTarget(null);
    }
    setActiveSideModule(moduleId);
    setSidePanelOpen(true);
  };

  const handleFinishSession = async () => {
    const meta = getEffectiveModeMeta(mode, customDurationMins);
    ignoreNextMilestoneRef.current = true;
    const result = await completeCurrentSession({ manual: true });

    if (!result.logged) {
      // Session was under 1 min or a break — already reset & notified cleanly
      setElapsedFocusSec(0);
      setTabSwitchCount(0);
      return;
    }

    setDebriefSummary({
      workspaceName,
      intentionTitle: config.intentionTitle,
      modeLabel:
        mode === 'custom' ? `Custom (${meta.durationMins}m)` : meta.label,
      focusedMinutes: result.outcome.durationMins,
      plannedMinutes: result.outcome.plannedMins,
      completedFully: result.outcome.completedFully,
      summaryLabel: result.outcome.summaryLabel,
      integrityPercent: computeFocusIntegrity(
        tabSwitchCount,
        result.outcome.actualElapsedSec,
      ),
      tabSwitches: tabSwitchCount,
      completedAtIso: new Date().toISOString(),
      modeId: mode,
    });
    setElapsedFocusSec(0);
    setTabSwitchCount(0);
  };

  const remainingLabel = getEffectiveModeMeta(mode, customDurationMins)
    .isStopwatch
    ? formatStopwatchClock(timeLeftSec)
    : formatClockTime(timeLeftSec);

  const visibleSwitcherModules = useMemo(() => {
    if (!config.strictGuard) {
      return STUDY_MODULES.map((m) => m.id);
    }
    return config.allowlist.length > 0
      ? config.allowlist
      : (['library'] as StudyModuleId[]);
  }, [config.strictGuard, config.allowlist]);

  return (
    <div
      data-testid="cinematic-study-stage"
      className="relative flex h-dvh w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      {/* Left Column: Full-Viewport Focus Stage (Smoothly reflows when Side Panel opens) */}
      <div className="relative flex min-w-0 flex-1 flex-col justify-between overflow-x-hidden overflow-y-auto [container-type:inline-size]">
        <StudyBackdropLayer
          backdropMode={config.backdropMode}
          customBackdropId={config.customBackdropId}
          youtubeLoopId={config.youtubeLoopId}
          backdropDim={config.backdropDim}
          backdropBlur={config.backdropBlur}
          backdropGrain={config.backdropGrain}
        />

        {/* 1. Top Row — Slim macOS Menu Bar with Unified Live Pill (2-row responsive on mobile) */}
        <header
          data-testid="study-top-hud"
          className="relative z-30 flex shrink-0 flex-col border-b border-[var(--border-subtle)] bg-[color-mix(in_srgb,var(--bg-surface)_84%,transparent)] px-3 backdrop-blur-xl sm:px-6 md:grid md:h-12 md:grid-cols-[1fr_auto_1fr] md:items-center md:gap-3"
        >
          {/* Mobile Row 1 / Desktop Left + Right */}
          <div className="flex h-11 w-full items-center justify-between gap-2 md:contents">
            {/* Left: Active Session / Task Title */}
            <div className="flex min-w-0 flex-1 items-center gap-2 justify-self-start md:flex-initial">
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    (resolvedWorkspaceId &&
                      workspaces[resolvedWorkspaceId]?.badge_color) ||
                    'var(--accent-primary)',
                }}
              />
              <span
                title={config.intentionTitle || workspaceName}
                className="min-w-0 truncate text-xs font-semibold tracking-tight text-[var(--text-primary)] md:max-w-[260px]"
              >
                {config.intentionTitle || workspaceName}
              </span>
            </div>

            {/* Center (Desktop only in grid column 2) */}
            <div className="hidden items-center justify-center justify-self-center md:flex">
              <TopHudDynamicIslands />
            </div>

            {/* Right: Compact Backdrop Studio, Fullscreen & Exit Study Mode */}
            <div className="flex shrink-0 items-center gap-1 justify-self-end sm:gap-1.5">
              <FlowButton
                variant="ghost"
                size="sm"
                data-testid="open-background-studio-btn"
                onClick={() => setBgStudioOpen(true)}
                aria-label="Open Theme and Backdrop Studio"
                title="Theme & Backdrop Studio"
                className="h-8 w-8 min-w-[32px] sm:min-w-[36px]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              </FlowButton>

              <FlowButton
                variant="ghost"
                size="sm"
                onClick={() => void handleToggleFullscreen()}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="h-8 w-8 min-w-[32px] sm:min-w-[36px]"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </FlowButton>

              <FlowButton
                variant="ghost"
                size="sm"
                onClick={handleExitRequest}
                data-testid="exit-cinematic-btn"
                aria-label="Exit Study Mode"
                title="Exit Study Mode"
                className="h-8 min-w-[32px] gap-1.5 px-2 sm:px-2.5"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Exit</span>
              </FlowButton>
            </div>
          </div>

          {/* Mobile Row 2: Centered Dynamic Island Focus + Music Pill (Zero Crowding) */}
          <div
            data-testid="study-mobile-islands"
            className="flex w-full items-center justify-center pb-2 md:hidden"
          >
            <TopHudDynamicIslands />
          </div>
        </header>

        {/* 2. Center Stage — Clean Centered Column, Zero Card Boxes */}
        <main className="relative z-10 mx-auto my-auto flex w-full max-w-2xl flex-col items-center gap-6 px-4 py-4 sm:px-8">
          <WhisperQuote variant="focus" hidden={false} />

          <StudyClockStage
            clockStyle={config.clockStyle}
            onFinishSession={() => void handleFinishSession()}
          />

          <StudyModeCountdownBadge />
        </main>

        {/* 3. Bottom Row — Centered Allowed-Tools Dock + Quiet Status */}
        <footer className="relative z-20 px-4 pb-4 sm:px-7 sm:pb-5">
          {lockedNotice ? (
            <div
              role="status"
              data-testid="strict-locked-module-notice"
              className="mx-auto mb-2.5 flex max-w-md items-center justify-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--bg-elevated)] px-4 py-2 text-center text-xs font-medium text-[var(--text-primary)] shadow-lg"
            >
              <Lock
                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>{lockedNotice}</span>
            </div>
          ) : null}

          <div className="relative flex items-center justify-center">
            {visibleSwitcherModules.length > 0 ? (
              <nav
                data-testid="study-allowed-tools-dock"
                aria-label="Study Mode allowed modules"
                className="locus-overlay-safe flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl p-1.5 @[640px]:flex-nowrap @[640px]:rounded-full"
              >
                {STUDY_MODULES.filter((mod) =>
                  visibleSwitcherModules.includes(mod.id),
                ).map((mod) => {
                  const Icon = DOCK_ICONS[mod.id];
                  const isOpen = sidePanelOpen && activeSideModule === mod.id;

                  return (
                    <FlowButton
                      key={mod.id}
                      type="button"
                      data-testid={`study-dock-${mod.id}`}
                      data-locked="false"
                      aria-label={mod.label}
                      aria-pressed={isOpen}
                      variant={isOpen ? 'accent' : 'ghost'}
                      size="sm"
                      onClick={() => handleDockModuleClick(mod.id)}
                      className={cn(
                        'min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap',
                        isOpen
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)] shadow-[0_0_16px_color-mix(in_srgb,var(--accent-primary)_25%)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{mod.shortLabel}</span>
                    </FlowButton>
                  );
                })}
              </nav>
            ) : null}

            {/* Right (Desktop): Quiet Status Text */}
            <div className="pointer-events-none absolute right-0 hidden items-center gap-1.5 text-xs text-[var(--text-muted)] @[980px]:flex">
              <span>{activeThemeLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {focusIntegrityPercent}% Focus
              </span>
            </div>
          </div>
        </footer>
      </div>

      {/* Right Column: Chrome-Style Resizable Full-Height Same-Origin Iframe Panel */}
      <StudyModeSidePanel
        open={sidePanelOpen}
        activeModule={activeSideModule}
        allowedModules={visibleSwitcherModules}
        panelWidth={config.sidePanelWidth}
        batchTarget={batchTarget}
        libraryTarget={libraryTarget}
        tasksSubView={tasksSubView}
        toolTarget={toolTarget}
        onSelectModule={(mod) => {
          setLibraryTarget(null);
          setBatchTarget(null);
          setActiveSideModule(mod);
        }}
        onResizeWidth={(sidePanelWidth) => updateConfig({ sidePanelWidth })}
        onClose={() => setSidePanelOpen(false)}
      />

      {/* Pre-Flight Session Lock-In Modal */}
      <SessionLockInModal
        open={lockInOpen}
        isFirstEntry={!hasEnteredStage}
        config={config}
        onConfirm={handleConfirmLockIn}
        onClose={handleCloseLockIn}
      />

      {/* 600ms RRR-Inspired Ignition Card */}
      <IgnitionCardOverlay
        visible={ignitionVisible}
        workspaceName={workspaceName}
        intentionTitle={config.intentionTitle}
        onComplete={() => {
          setIgnitionVisible(false);
          setHasEnteredStage(true);
        }}
      />

      {/* Theme & Backdrop Studio Modal */}
      <BackgroundStudioModal
        open={bgStudioOpen}
        config={config}
        isPipOpen={isPipOpen}
        onTogglePip={() => void togglePip()}
        onUpdateConfig={updateConfig}
        onClose={() => setBgStudioOpen(false)}
      />

      {/* Strict Guard Hold-to-Break-Focus Modal */}
      <StrictHoldToExitModal
        open={strictExitOpen}
        remainingLabel={remainingLabel}
        intentionTitle={config.intentionTitle}
        onConfirmExit={handleConfirmStrictExit}
        onCancel={handleCancelStrictExit}
      />

      {/* End-of-Session Focus Debrief Modal */}
      <SessionDebriefModal
        summary={debriefSummary}
        workspaceId={resolvedWorkspaceId}
        onStartBreak={() => {
          setDebriefSummary(null);
          setMode('short-break');
          start();
        }}
        onOpenLibraryNote={(materialId) => {
          setLibraryTarget({ materialId });
          setActiveSideModule('library');
          setSidePanelOpen(true);
        }}
        onClose={() => setDebriefSummary(null)}
      />
    </div>
  );
}

const StudyModeCountdownBadge = memo(function StudyModeCountdownBadge() {
  const items = useCountdownStore((s) => s.items);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const pinned = useMemo(() => {
    const sorted = [...items].sort(
      (a, b) => Date.parse(a.target_date) - Date.parse(b.target_date),
    );
    return sorted.find((i) => i.is_pinned) ?? sorted[0] ?? null;
  }, [items]);

  if (!pinned) return null;
  const snap = computeCountdownSnapshot(
    pinned.target_date,
    pinned.created_at,
    nowMs,
  );

  return (
    <div
      data-testid="study-mode-countdown-badge"
      className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)]/85 px-3.5 py-1.5 text-xs text-[var(--text-secondary)]"
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: pinned.color_token }}
      />
      <span className="max-w-[180px] truncate font-medium text-[var(--text-primary)]">
        {pinned.title}
      </span>
      <span aria-hidden="true" className="text-[var(--text-muted)]">
        ·
      </span>
      <span className="font-mono font-semibold text-[var(--accent-primary)] tabular-nums">
        {snap.compactLabel}
      </span>
    </div>
  );
});
