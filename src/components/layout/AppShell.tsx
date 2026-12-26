import {StageMounts} from '@/components/stage/GlobalSidePanel';
import {LocusSplitHost} from '@/components/stage/LocusSplitHost';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { Loader2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { MilestoneHalo } from '@/components/focus/MilestoneHalo';
import { AmbientCanvas } from '@/components/layout/AmbientCanvas';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { DesktopSidebar } from '@/components/layout/DesktopSidebar';
import { WorkspaceNavigation } from '@/components/layout/WorkspaceNavigation';
import { TopHud } from '@/components/layout/TopHud';
import { UniverseTransitionOverlay } from '@/components/layout/UniverseTransitionOverlay';
import { GlobalAudioEngine } from '@/components/music/GlobalAudioEngine';
import { NewUserOnboardingModal } from '@/components/onboarding/NewUserOnboardingModal';
import { ProductTourOverlay } from '@/components/onboarding/ProductTourOverlay';
import {
  hasCompletedOnboarding,
  ONBOARDING_REPLAY_EVENT,
} from '@/components/onboarding/onboardingUtils';
import { MiniPlayer } from '@/components/player/MiniPlayer';
import { OfflineIndicator } from '@/components/pwa/OfflineIndicator';
import { SmartToastViewport } from '@/components/ui/SmartToast';
import { SessionDebriefModal } from '@/features/study-mode/SessionDebriefModal';
import { LocusCompanionDrawer } from '@/components/companion/LocusCompanionDrawer';
import { getGuardRedirectPath } from '@/features/universe/universeUtils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useDeskBotStore } from '@/stores/useDeskBotStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePdfWorkbenchStore } from '@/stores/usePdfWorkbenchStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { usePwaUpdateStore } from '@/stores/usePwaUpdateStore';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { THEME_STORAGE_KEY, useThemeStore } from '@/stores/useThemeStore';
import { useToolsStore } from '@/stores/useToolsStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useVideoScreenshotsStore } from '@/stores/useVideoScreenshotsStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { computeScheduleDurationMins } from '@/lib/scheduleUtils';
import { preloadThemeIcons } from '@/theme/iconRegistry';
import { EASE_SCREENPLAY } from '@/theme/motion';

const LazyLandingPage = lazy(() => import('@/pages/Landing'));
const LazyPdfFloatingWindow = lazy(() =>
  import('@/components/pdf/PdfFloatingWindow').then((m) => ({
    default: m.PdfFloatingWindow,
  })),
);

export function AppShell() {
  const navigate = useNavigate();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);
  const notice = useAuthStore((s) => s.notice);
  const clearFeedback = useAuthStore((s) => s.clearFeedback);
  const initializeAuth = useAuthStore((s) => s.initialize);
  const signInAsGuest = useAuthStore((s) => s.signInAsGuest);

  const hydrateFromProfile = useThemeStore((s) => s.hydrateFromProfile);
  const loadCustomThemes = useThemeStore((s) => s.loadCustomThemes);
  const motionMode = useThemeStore((s) => s.motionMode);
  const wallpaperUrl = useThemeStore((s) => s.wallpaperUrl);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const activeCustomThemeId = useThemeStore((s) => s.activeCustomThemeId);
  const customIconUrls = useThemeStore((s) => s.customIconUrls);

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const switchDirection = useWorkspaceStore((s) => s.switchDirection);
  const isSwitchingWorkspace = useWorkspaceStore((s) => s.isSwitching);
  const loadWorkspaces = useWorkspaceStore((s) => s.loadWorkspaces);
  const completeWorkspaceSwitch = useWorkspaceStore(
    (s) => s.completeWorkspaceSwitch,
  );
  const selectWorkspaceByIndex = useWorkspaceStore(
    (s) => s.selectWorkspaceByIndex,
  );
  const cycleWorkspace = useWorkspaceStore((s) => s.cycleWorkspace);
  const resetWorkspaces = useWorkspaceStore((s) => s.resetWorkspaces);

  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('locus_sidebar_collapsed') === 'true'; }
    catch { return false; }
  });
  const [isTablet, setIsTablet] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(min-width: 768px) and (max-width: 1023px)').matches;
  });
  const [overlayOpen, setOverlayOpen] = useState(false);

  const usesSlideOver = isTablet;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
    const onChange = (e: MediaQueryListEvent) => setIsTablet(e.matches);
    setIsTablet(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    setOverlayOpen(false);
  }, [pathname, usesSlideOver]);

  const handleToggleSidebar = useCallback(() => {
    if (usesSlideOver) {
      setOverlayOpen((prev) => !prev);
      return;
    }
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('locus_sidebar_collapsed', String(next));
      } catch {
        // Optional preference
      }
      return next;
    });
  }, [usesSlideOver]);

  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [pathname]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const onboardingCheckedUserRef = useRef<string | null>(null);
  const [isSidebarEmbed] = useState<boolean>(() => {
    if (typeof window === 'undefined') {
      return false;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get('embed') === 'sidebar') {
      try {
        window.name = 'locus-study-sidebar-embed';
      } catch {
        // Ignore restricted window.name writes
      }
      return true;
    }
    return (
      window.self !== window.top &&
      window.name === 'locus-study-sidebar-embed'
    );
  });

  // Boot auth listener & hydrate custom Dexie themes once
  useEffect(() => {
    void loadCustomThemes();
    const unsubscribe = initializeAuth();
    return unsubscribe;
  }, [initializeAuth, loadCustomThemes]);

  // Sync theme changes live across parent Study Mode <-> embedded sidebar iframe
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === THEME_STORAGE_KEY) {
        useThemeStore.getState().syncFromStorage();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const loadBatches = useBatchStore((s) => s.loadBatches);
  const resetBatches = useBatchStore((s) => s.resetBatches);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const resetLibrary = useLibraryStore((s) => s.resetLibrary);
  const activeLibraryMaterialId = useLibraryStore((s) => s.activeMaterialId);
  const activeLibraryMaterialType = useLibraryStore((s) =>
    s.activeMaterialId ? s.materialsById[s.activeMaterialId]?.file_type ?? null : null,
  );
  const immersiveHidden = usePdfWorkbenchStore((s) => s.immersiveHidden);
  const floatingPdfId = usePdfWorkbenchStore((s) => s.popout?.materialId ?? null);
  const loadMusicTracks = useMusicStore((s) => s.loadTracks);
  const loadCommandData = useCommandStore((s) => s.loadCommandData);
  const loadCountdowns = useCountdownStore((s) => s.loadCountdowns);
  const lumiModalOpen = useDeskBotStore((s) => s.modalOpen);
  const setLumiModalOpen = useDeskBotStore((s) => s.setModalOpen);
  const loadHabits = useHabitStore((s) => s.loadHabits);
  const hydrateSchedule = useScheduleStore((s) => s.hydrateForUser);
  const checkDueBlocks = useScheduleStore((s) => s.checkDueBlocks);
  const readyScheduleBlock = useScheduleStore((s) => s.readyBlock);
  const dismissReadyBanner = useScheduleStore((s) => s.dismissReadyBanner);
  const setOccurrenceStatus = useScheduleStore((s) => s.setOccurrenceStatus);
  const pwaNeedRefresh = usePwaUpdateStore((s) => s.needRefresh);
  const pwaDismissed = usePwaUpdateStore((s) => s.dismissed);
  const applyPwaUpdate = usePwaUpdateStore((s) => s.applyUpdate);
  const dismissPwaUpdate = usePwaUpdateStore((s) => s.dismissUpdate);
  const pomodoroAlertsEnabled = useThemeStore((s) => s.pomodoroAlertsEnabled);
  const loadToolsData = useToolsStore((s) => s.loadToolsData);
  const loadVideoScreenshots = useVideoScreenshotsStore((s) => s.loadScreenshots);
  const debriefSummary = usePomodoroStore((s) => s.debriefSummary);
  const clearDebrief = usePomodoroStore((s) => s.clearDebrief);
  const setPomoMode = usePomodoroStore((s) => s.setMode);
  const startPomo = usePomodoroStore((s) => s.start);
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const transitioningTo = useUniverseStore((s) => s.transitioningTo);
  const syncUniverseForPath = useUniverseStore((s) => s.syncUniverseForPath);
  const recordStudyVibeRoute = useUniverseStore((s) => s.recordStudyVibeRoute);
  const hydrateAnimationModeFromProfile = useUniverseStore(
    (s) => s.hydrateAnimationModeFromProfile,
  );

  const hydratedSessionKeyRef = useRef<string | null>(null);
  const autoStartTriggeredRef = useRef(false);

  // Support ?autostart=1 to jump directly into Guest Mode from landing/auth
  useEffect(() => {
    if (!isInitialized || user || autoStartTriggeredRef.current) {
      return;
    }
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      autoStartTriggeredRef.current = true;
      void signInAsGuest();
    }
  }, [isInitialized, user, signInAsGuest]);

  // Remember last StudyVibe route (never flips activeUniverse)
  useEffect(() => {
    if (pathname !== '/standby' && pathname !== '/desk-display') {
      recordStudyVibeRoute(pathname);
    }
  }, [pathname, recordStudyVibeRoute]);

  // Sync theme & universe transition preferences whenever profile updates
  useEffect(() => {
    if (!user) {
      return;
    }
    hydrateFromProfile(profile, isDemoMode ? null : user.id);
    hydrateAnimationModeFromProfile(profile?.universe_transition_style ?? null);
  }, [user, profile, isDemoMode, hydrateFromProfile, hydrateAnimationModeFromProfile]);

  // Eagerly preload all 12 3D WebP icons for the active theme pack on mount and switch
  useEffect(() => {
    const customMap =
      effectiveTheme === 'custom' && activeCustomThemeId
        ? customIconUrls[activeCustomThemeId]
        : undefined;
    preloadThemeIcons(effectiveTheme, customMap);
  }, [effectiveTheme, activeCustomThemeId, customIconUrls]);

  // Hydrate workspaces + batches + library + global music + command center + tools once per user session
  useEffect(() => {
    if (!user) {
      if (hydratedSessionKeyRef.current !== null) {
        hydratedSessionKeyRef.current = null;
        resetWorkspaces();
        resetBatches();
        resetLibrary();
      }
      return;
    }
    const sessionKey = `${user.id}:${isDemoMode ? 'demo' : 'live'}`;
    if (hydratedSessionKeyRef.current === sessionKey) {
      return;
    }
    hydratedSessionKeyRef.current = sessionKey;
    void loadWorkspaces(user.id, isDemoMode, profile?.active_workspace_id ?? null);
    void loadBatches(user.id, isDemoMode);
    void loadLibrary(user.id, isDemoMode);
    void loadMusicTracks(user.id, isDemoMode);
    void loadCommandData(user.id, isDemoMode);
    void loadCountdowns(user.id, isDemoMode);
    void loadHabits(user.id, isDemoMode);
    hydrateSchedule(user.id, isDemoMode);
    void loadToolsData(user.id, isDemoMode);
    void loadVideoScreenshots(user.id);
  }, [
    user,
    profile?.active_workspace_id,
    isDemoMode,
    loadWorkspaces,
    resetWorkspaces,
    resetBatches,
    loadBatches,
    loadLibrary,
    resetLibrary,
    loadMusicTracks,
    loadCommandData,
    loadCountdowns,
    loadHabits,
    hydrateSchedule,
    loadToolsData,
    loadVideoScreenshots,
  ]);

  // Lightweight 15-second client scheduler check for due Regain study blocks
  useEffect(() => {
    if (!user || isSidebarEmbed) return;
    checkDueBlocks(new Date(), pomodoroAlertsEnabled);
    const interval = window.setInterval(() => {
      checkDueBlocks(new Date(), pomodoroAlertsEnabled);
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [user, isSidebarEmbed, pomodoroAlertsEnabled, checkDueBlocks]);

  // Auth protection + Strict 2-Universe Route Guard (Zero Cross-Bleed)
  useEffect(() => {
    if (!isInitialized) {
      return;
    }
    const isPublicRoute =
      pathname === '/' || pathname === '/welcome' || pathname === '/auth';
    if (!user && !isPublicRoute) {
      void navigate({ to: '/auth', replace: true });
      return;
    }
    if (user && pathname === '/auth') {
      void navigate({
        to: activeUniverse === 'batchify' ? '/batches' : '/',
        replace: true,
      });
      return;
    }
    if (user && !transitioningTo && !isSidebarEmbed && pathname !== '/welcome') {
      const syncedUniverse = syncUniverseForPath(pathname);
      const guardTarget = getGuardRedirectPath(syncedUniverse, pathname);
      if (guardTarget && guardTarget !== pathname) {
        void navigate({ to: guardTarget as '/', replace: true });
      }
    }
  }, [
    isInitialized,
    user,
    pathname,
    activeUniverse,
    transitioningTo,
    syncUniverseForPath,
    isSidebarEmbed,
    navigate,
  ]);

  // Global keyboard shortcuts: Ctrl/Cmd+K, Ctrl/Cmd+B & Alt+1..9 workspace switching
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        const target = event.target as HTMLElement | null;
        const isInput =
          target?.tagName === 'INPUT' ||
          target?.tagName === 'TEXTAREA' ||
          target?.isContentEditable;
        if (!isInput) {
          event.preventDefault();
          handleToggleSidebar();
          return;
        }
      }

      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        const target = event.target as HTMLElement | null;
        const isTyping =
          target?.tagName === 'INPUT' ||
          target?.tagName === 'TEXTAREA' ||
          target?.isContentEditable;
        if (!isTyping) {
          if (/^[1-9]$/.test(event.key)) {
            event.preventDefault();
            selectWorkspaceByIndex(Number(event.key) - 1);
          } else if (event.key === '[') {
            event.preventDefault();
            cycleWorkspace(-1);
          } else if (event.key === ']') {
            event.preventDefault();
            cycleWorkspace(1);
          }
        }
      }
    };

    const handleOpenPaletteEvent = () => setPaletteOpen(true);
    const handleReplayOnboarding = () => {
      setTourOpen(false);
      setOnboardingOpen(true);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('locus:open-command-palette', handleOpenPaletteEvent);
    window.addEventListener(ONBOARDING_REPLAY_EVENT, handleReplayOnboarding);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener(
        'locus:open-command-palette',
        handleOpenPaletteEvent,
      );
      window.removeEventListener(
        ONBOARDING_REPLAY_EVENT,
        handleReplayOnboarding,
      );
    };
  }, [selectWorkspaceByIndex, cycleWorkspace, handleToggleSidebar]);

  // Trigger 3-step quick setup once for first-time users (never inside study mode or embeds)
  useEffect(() => {
    if (!isInitialized || !user || isSidebarEmbed) return;
    if (
      pathname === '/auth' ||
      pathname === '/welcome' ||
      pathname === '/study' ||
      pathname === '/study-mode' ||
      pathname === '/standby' ||
      pathname === '/desk-display'
    ) {
      return;
    }
    if (onboardingCheckedUserRef.current === user.id) return;
    onboardingCheckedUserRef.current = user.id;

    const rawMeta = (
      user as unknown as { user_metadata?: Record<string, unknown> }
    ).user_metadata;
    const metaDone = Boolean(rawMeta?.onboarding_completed);
    if (!hasCompletedOnboarding(user.id, metaDone)) {
      setOnboardingOpen(true);
    }
  }, [isInitialized, user, isSidebarEmbed, pathname]);

  if (!isInitialized) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
        <div className="flex items-center gap-3 text-sm">
          <Loader2
            className="h-4 w-4 animate-spin text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <span>Initializing LOCUS...</span>
        </div>
      </div>
    );
  }

  if (pathname === '/auth' || pathname === '/welcome') {
    return <Outlet />;
  }

  if (!user) {
    if (pathname === '/') {
      return (
        <Suspense
          fallback={
            <div className="flex min-h-dvh w-full items-center justify-center bg-[#060609] text-white/60">
              <Loader2 className="h-5 w-5 animate-spin text-[#c9a86a]" aria-hidden="true" />
            </div>
          }
        >
          <LazyLandingPage />
        </Suspense>
      );
    }
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[#060609] text-white/60">
        <Loader2 className="h-5 w-5 animate-spin text-[#c9a86a]" aria-hidden="true" />
      </div>
    );
  }

  const isCinematicStudy = pathname === '/study' || pathname === '/study-mode';
  const isStandByMode = pathname === '/standby' || pathname === '/desk-display';
  const isImmersivePdf =
    immersiveHidden &&
    pathname === '/library' &&
    Boolean(activeLibraryMaterialId) &&
    activeLibraryMaterialType === 'pdf';
  const hideAppChrome =
    isCinematicStudy || isStandByMode || isImmersivePdf || isSidebarEmbed;
  const parallaxShift = motionMode === 'minimal' ? 0 : 20 * switchDirection;
  const parallaxDuration = motionMode === 'minimal' ? 0 : 0.22;

  return (
    <div
      data-sidebar-embed={isSidebarEmbed ? 'true' : undefined}
      data-layout={hideAppChrome ? "immersive" : "workspace"}
      data-collapsed={collapsed}
      data-route={pathname}
      className="relative flex min-h-dvh w-full flex-col overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      {/* Custom Wallpaper Layer (independent background layer behind any active theme) */}
      {wallpaperUrl ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <div
            className="h-full w-full scale-105 bg-cover bg-center"
            style={{
              backgroundImage: 'var(--wallpaper-url)',
              filter: 'blur(var(--wallpaper-blur))',
            }}
          />
          <div
            className="absolute inset-0 bg-black"
            style={{ opacity: 'var(--wallpaper-dim)' }}
          />
        </div>
      ) : null}

      {effectiveTheme !== 'studio-matte' && effectiveTheme !== 'default' && <AmbientCanvas />}
      {!hideAppChrome ? (
        <a href="#workspace-main" className="workspace-skip">
          Skip to workspace
        </a>
      ) : null}

      {/* Foreground Plane: Full-width 48px macOS Menu Bar (Hidden in Cinematic Study or Immersive PDF Mode) */}
      {!hideAppChrome ? (
        <TopHud
          onOpenCommandPalette={() => setPaletteOpen(true)}
          sidebarOpen={usesSlideOver ? overlayOpen : !collapsed}
          onToggleSidebar={handleToggleSidebar}
        />
      ) : null}

      {/* Non-Intrusive Offline Connectivity Banner */}
      {!isImmersivePdf && !isSidebarEmbed ? <OfflineIndicator /> : null}

      {/* Optional Non-Blocking Auth Notice */}
      {notice && !hideAppChrome ? (
        <div
          role="status"
          className="relative z-20 mx-auto mt-3 w-full max-w-6xl px-4 sm:px-6 lg:px-8"
        >
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
            <span className="leading-relaxed">{notice}</span>
            <button
              type="button"
              onClick={clearFeedback}
              aria-label="Dismiss notice"
              className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Shell Body: Desktop/Tablet Collapsible Tree Sidebar + Main Workspace Stage */}
      <div className="relative flex min-h-0 w-full flex-1">
        {!hideAppChrome ? (
          <DesktopSidebar
            collapsed={collapsed}
            usesSlideOver={usesSlideOver}
            overlayOpen={overlayOpen}
            onCloseOverlay={() => setOverlayOpen(false)}
          />
        ) : null}

        {/* Workspace Stage (Stably Mounted — Zero Remount Flicker on Workspace Switch) */}
        <main id="workspace-main" ref={mainRef} tabIndex={-1}
          data-active-universe={activeUniverse}
          data-active-workspace={activeWorkspaceId}
          data-workspace-switching={isSwitchingWorkspace ? 'true' : 'false'}
          className={hideAppChrome ? 'relative flex-1' : 'workspace-main'}
        >
          <motion.div
            key={pathname}
            data-player-ancestor="true"
            initial={{ opacity: 0.92 }}
            animate={{
              opacity: 1,
              x: isImmersivePdf || motionMode === 'minimal' || hideAppChrome
                ? 0
                : isSwitchingWorkspace ? parallaxShift * 0.35 : 0,
            }}
            transition={{
              x: { duration: parallaxDuration, ease: EASE_SCREENPLAY },
              opacity: { duration: 0.14 },
            }}
            onAnimationComplete={completeWorkspaceSwitch}
            className="w-full"
          >
            <LocusSplitHost embed={isSidebarEmbed}><Outlet /></LocusSplitHost>
          </motion.div>
        </main>
      </div>

      {/* Mobile Bottom Nav (< 768px) */}
      {!hideAppChrome ? <WorkspaceNavigation /> : null}

      {/* Headless Global Audio & Pomodoro Engine (Never unmounts on workspace/route switch) */}
      <GlobalAudioEngine />

      {/* Ceremonial Milestone Halo Payoff (Pomodoro sprint & Exam Queue clear) */}
      {!isSidebarEmbed ? <MilestoneHalo /> : null}

      {/* Persistent Floating Mini-Player PiP (Stays active across routes & workspace switches) */}
      {!isSidebarEmbed ? <StageMounts standby={isStandByMode}/> : null}
      {!isSidebarEmbed ? <MiniPlayer /> : null}

      {/* Persistent Global Floating PDF Mini-Window (Lazy-mounted only when popped out) */}
      {!isSidebarEmbed && floatingPdfId !== null ? (
        <Suspense fallback={null}>
          <LazyPdfFloatingWindow />
        </Suspense>
      ) : null}

      {/* Global Ctrl/Cmd + K Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />

      {/* Global Smart Import / Export Confirmation Toasts */}
      <SmartToastViewport />

      {/* Scheduled Focus Ready Floating Banner (1-tap Lock-In Launch) */}
      {readyScheduleBlock && !isCinematicStudy && !isSidebarEmbed ? (
        <div
          role="status"
          data-testid="schedule-ready-banner"
          className="locus-overlay-safe fixed top-[68px] right-4 z-50 flex max-w-sm items-center gap-3 rounded-2xl p-3.5 shadow-xl"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold tracking-wide text-[var(--accent-primary)] uppercase">
              Scheduled Focus Ready
            </p>
            <p className="mt-0.5 truncate text-xs font-semibold text-[var(--text-primary)]">
              {readyScheduleBlock.block.title}
            </p>
            <button
              type="button"
              data-testid="schedule-ready-launch-btn"
              onClick={() => {
                const { block, occurrenceDate } = readyScheduleBlock;
                setOccurrenceStatus(block.id, occurrenceDate, 'live');
                const mins = computeScheduleDurationMins(
                  block.startTime,
                  block.endTime,
                );
                void navigate({
                  to: '/study',
                  search: {
                    intention: block.title,
                    duration: mins,
                  },
                });
              }}
              className="locus-accent-btn mt-2 inline-flex min-h-[30px] items-center rounded-full px-3 text-[11px] font-semibold"
            >
              Start Focus Lock-In
            </button>
          </div>
          <button
            type="button"
            onClick={dismissReadyBanner}
            aria-label="Dismiss schedule alert"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Calm Non-Blocking PWA Update Toast (Only refreshes on explicit user click) */}
      {pwaNeedRefresh && !pwaDismissed && !isSidebarEmbed ? (
        <div
          role="status"
          data-testid="pwa-update-toast"
          className="locus-overlay-safe fixed right-4 bottom-20 z-50 flex max-w-xs items-center gap-3 rounded-2xl p-3.5 shadow-xl md:bottom-5"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              A new version of LOCUS is ready
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                data-testid="pwa-update-refresh-btn"
                onClick={() => void applyPwaUpdate()}
                className="locus-accent-btn inline-flex min-h-[30px] items-center rounded-full px-3 text-[11px] font-semibold"
              >
                Refresh
              </button>
              <button
                type="button"
                data-testid="pwa-update-later-btn"
                onClick={dismissPwaUpdate}
                className="inline-flex min-h-[30px] items-center rounded-full border border-[var(--border-subtle)] px-3 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Global Session Debrief Modal for Stop Session outside Study Mode */}
      {!isCinematicStudy && !isSidebarEmbed ? (
        <SessionDebriefModal
          summary={debriefSummary}
          workspaceId={activeWorkspaceId === 'all' ? null : activeWorkspaceId}
          onStartBreak={() => {
            clearDebrief();
            setPomoMode('short-break');
            startPomo();
          }}
          onOpenLibraryNote={(materialId) => {
            useLibraryStore.getState().setActiveMaterialId(materialId);
            clearDebrief();
            void navigate({ to: '/library' });
          }}
          onClose={clearDebrief}
        />
      ) : null}

      {/* Global Study & Emotional Support Companion Drawer (Dock / More / ⌘K) */}
      {!isSidebarEmbed ? (
        <LocusCompanionDrawer
          open={lumiModalOpen}
          onClose={() => setLumiModalOpen(false)}
        />
      ) : null}

      {/* SS Rajamouli RRR-Inspired StudyVibe <-> Batchify Title-Card Overlay */}
      {!isSidebarEmbed ? <UniverseTransitionOverlay /> : null}

      {/* New User 3-Step Quick Setup Wizard & 4-Stop Interactive Spotlight Tour */}
      {!isSidebarEmbed ? (
        <>
          <NewUserOnboardingModal
            open={onboardingOpen}
            onClose={() => setOnboardingOpen(false)}
            onStartTour={() => {
              setOnboardingOpen(false);
              setTourOpen(true);
            }}
          />
          <ProductTourOverlay
            open={tourOpen}
            onFinish={() => setTourOpen(false)}
          />
        </>
      ) : null}
    </div>
  );
}
