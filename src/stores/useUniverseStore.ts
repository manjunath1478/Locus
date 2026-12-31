import { create } from 'zustand';
import {
  classifyRouteUniverse,
  computeTransitionTimings,
  isBatchifyPath,
  LEGACY_UNIVERSE_STORAGE_KEY,
  normalizeUniverseAnimationMode,
  sanitizeStudyVibeRoute,
  UNIVERSE_ANIMATION_MODE_KEY,
  UNIVERSE_LAST_STUDY_ROUTE_KEY,
  UNIVERSE_STORAGE_KEY,
  type UniverseAnimationMode,
  type UniverseId,
} from '@/features/universe/universeUtils';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useThemeStore } from '@/stores/useThemeStore';
import { playThemeSfx } from '@/theme/sfx';

function readStoredUniverse(): UniverseId {
  if (typeof window === 'undefined') return 'studyvibe';
  try {
    if (isBatchifyPath(window.location.pathname)) {
      window.localStorage.setItem(UNIVERSE_STORAGE_KEY, 'batchify');
      return 'batchify';
    }
    const cls = classifyRouteUniverse(window.location.pathname);
    if (cls === 'studyvibe') {
      window.localStorage.setItem(UNIVERSE_STORAGE_KEY, 'studyvibe');
      return 'studyvibe';
    }
    const raw =
      window.localStorage.getItem(UNIVERSE_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_UNIVERSE_STORAGE_KEY);
    if (raw === 'batchify') {
      window.localStorage.setItem(UNIVERSE_STORAGE_KEY, 'batchify');
      return 'batchify';
    }
  } catch {
    // ignore storage errors
  }
  return 'studyvibe';
}

function readStoredStudyRoute(): string {
  if (typeof window === 'undefined') return '/';
  try {
    return sanitizeStudyVibeRoute(
      window.localStorage.getItem(UNIVERSE_LAST_STUDY_ROUTE_KEY),
    );
  } catch {
    return '/';
  }
}

function readStoredAnimationMode(): UniverseAnimationMode {
  if (typeof window === 'undefined') return 'curtain';
  try {
    const raw = window.localStorage.getItem(UNIVERSE_ANIMATION_MODE_KEY);
    if (raw) return normalizeUniverseAnimationMode(raw);
  } catch {
    // ignore
  }
  return 'curtain';
}

function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface UniverseStoreState {
  activeUniverse: UniverseId;
  lastStudyVibeRoute: string;
  animationMode: UniverseAnimationMode;
  activeTransitionStyle: UniverseAnimationMode;
  transitioningTo: UniverseId | null;
  transitionDurationMs: number;
  transitionReducedMotion: boolean;
  transitionKey: number;

  recordStudyVibeRoute: (pathname: string) => void;
  syncUniverseForPath: (pathname: string) => UniverseId;
  setAnimationMode: (mode: UniverseAnimationMode, userId?: string | null) => void;
  hydrateAnimationModeFromProfile: (style: string | null | undefined) => void;
  previewTransition: (style?: UniverseAnimationMode) => void;
  switchUniverse: (params: {
    currentPathname: string;
    navigateTo: (path: string) => void;
    explicitTarget?: UniverseId;
  }) => void;
  skipTransition: () => void;
}

let routeTimer: number | null = null;
let finishTimer: number | null = null;
let pendingNavigateFn: (() => void) | null = null;

function clearTransitionTimers() {
  if (routeTimer !== null) {
    window.clearTimeout(routeTimer);
    routeTimer = null;
  }
  if (finishTimer !== null) {
    window.clearTimeout(finishTimer);
    finishTimer = null;
  }
}

export const useUniverseStore = create<UniverseStoreState>((set, get) => ({
  activeUniverse: readStoredUniverse(),
  lastStudyVibeRoute: readStoredStudyRoute(),
  animationMode: readStoredAnimationMode(),
  activeTransitionStyle: readStoredAnimationMode(),
  transitioningTo: null,
  transitionDurationMs: 420,
  transitionReducedMotion: false,
  transitionKey: 0,

  recordStudyVibeRoute: (pathname) => {
    const state = get();
    if (state.activeUniverse !== 'studyvibe' || state.transitioningTo) return;
    const cleanPath = (pathname || '/').trim() || '/';
    if (
      cleanPath === '/study' ||
      cleanPath.startsWith('/study/') ||
      cleanPath === '/study-mode'
    ) {
      return;
    }
    const cls = classifyRouteUniverse(pathname);
    if (cls !== 'studyvibe') return;
    const safeRoute = sanitizeStudyVibeRoute(pathname);
    if (state.lastStudyVibeRoute !== safeRoute) {
      try {
        window.localStorage.setItem(UNIVERSE_LAST_STUDY_ROUTE_KEY, safeRoute);
      } catch {
        // ignore quota errors
      }
      set({ lastStudyVibeRoute: safeRoute });
    }
  },

  syncUniverseForPath: (pathname) => {
    const state = get();
    if (state.transitioningTo) return state.activeUniverse;
    let target: UniverseId | null = null;
    if (isBatchifyPath(pathname)) {
      target = 'batchify';
    } else if (classifyRouteUniverse(pathname) === 'studyvibe') {
      target = 'studyvibe';
    }
    if (!target || target === state.activeUniverse) {
      return state.activeUniverse;
    }
    try {
      window.localStorage.setItem(UNIVERSE_STORAGE_KEY, target);
    } catch {
      // ignore quota errors
    }
    set({ activeUniverse: target });
    return target;
  },

  setAnimationMode: (mode, userId) => {
    const normalized = normalizeUniverseAnimationMode(mode);
    try {
      window.localStorage.setItem(UNIVERSE_ANIMATION_MODE_KEY, normalized);
    } catch {
      // ignore quota errors
    }
    set({ animationMode: normalized, activeTransitionStyle: normalized });

    const uid = userId ?? useThemeStore.getState().syncedUserId;
    if (isSupabaseConfigured && uid) {
      void supabase
        .from('profiles')
        .update({ universe_transition_style: normalized })
        .eq('id', uid);
    }
  },

  hydrateAnimationModeFromProfile: (style) => {
    if (!style) return;
    const normalized = normalizeUniverseAnimationMode(style);
    try {
      window.localStorage.setItem(UNIVERSE_ANIMATION_MODE_KEY, normalized);
    } catch {
      // ignore
    }
    set({ animationMode: normalized, activeTransitionStyle: normalized });
  },

  previewTransition: (styleOverride) => {
    const state = get();
    const chosenStyle = normalizeUniverseAnimationMode(
      styleOverride ?? state.animationMode,
    );
    const previewStyle: UniverseAnimationMode =
      chosenStyle === 'off' ? 'fast' : chosenStyle;
    const timings = computeTransitionTimings(
      previewStyle,
      prefersReducedMotionNow(),
    );
    clearTransitionTimers();
    pendingNavigateFn = null;

    const themeState = useThemeStore.getState();
    playThemeSfx(
      themeState.themeOverride ?? themeState.themeId,
      'switch',
      themeState.sfxOn,
    );

    const previewTarget: UniverseId =
      state.activeUniverse === 'batchify' ? 'studyvibe' : 'batchify';

    set((prev) => ({
      transitioningTo: previewTarget,
      activeTransitionStyle: previewStyle,
      transitionDurationMs: timings.totalMs,
      transitionReducedMotion: timings.reducedMotion,
      transitionKey: prev.transitionKey + 1,
    }));

    finishTimer = window.setTimeout(() => {
      finishTimer = null;
      set({ transitioningTo: null });
    }, timings.totalMs);
  },

  switchUniverse: ({ currentPathname, navigateTo, explicitTarget }) => {
    const state = get();
    const target: UniverseId =
      explicitTarget ??
      (state.activeUniverse === 'batchify' ? 'studyvibe' : 'batchify');

    let targetPath = '/batches';
    if (target === 'batchify') {
      if (
        state.activeUniverse === 'studyvibe' &&
        classifyRouteUniverse(currentPathname) === 'studyvibe'
      ) {
        const safe = sanitizeStudyVibeRoute(currentPathname);
        try {
          window.localStorage.setItem(UNIVERSE_LAST_STUDY_ROUTE_KEY, safe);
        } catch {
          // ignore
        }
        set({ lastStudyVibeRoute: safe });
      }
      targetPath = '/batches';
    } else {
      targetPath = sanitizeStudyVibeRoute(state.lastStudyVibeRoute);
    }

    // Eagerly pre-warm the destination route chunk so Suspense never stalls mid-switch
    if (target === 'batchify') {
      void import('@/pages/Batches').catch(() => {});
    } else {
      void import('@/pages/Dashboard').catch(() => {});
    }

    const timings = computeTransitionTimings(
      state.animationMode,
      prefersReducedMotionNow(),
    );

    clearTransitionTimers();

    const commitUniverseAndNavigate = () => {
      pendingNavigateFn = null;
      try {
        window.localStorage.setItem(UNIVERSE_STORAGE_KEY, target);
      } catch {
        // ignore
      }
      set({ activeUniverse: target });
      navigateTo(targetPath);
    };

    if (!timings.enabled) {
      commitUniverseAndNavigate();
      set({ transitioningTo: null });
      return;
    }

    const themeState = useThemeStore.getState();
    playThemeSfx(
      themeState.themeOverride ?? themeState.themeId,
      'switch',
      themeState.sfxOn,
    );

    pendingNavigateFn = commitUniverseAndNavigate;

    set((prev) => ({
      transitioningTo: target,
      activeTransitionStyle: state.animationMode,
      transitionDurationMs: timings.totalMs,
      transitionReducedMotion: timings.reducedMotion,
      transitionKey: prev.transitionKey + 1,
    }));

    routeTimer = window.setTimeout(() => {
      routeTimer = null;
      if (pendingNavigateFn) {
        pendingNavigateFn();
      }
    }, timings.routeSwitchMs);

    finishTimer = window.setTimeout(() => {
      finishTimer = null;
      if (pendingNavigateFn) {
        pendingNavigateFn();
      }
      set({ transitioningTo: null });
    }, timings.totalMs);
  },

  skipTransition: () => {
    clearTransitionTimers();
    if (pendingNavigateFn) {
      pendingNavigateFn();
    }
    set({ transitioningTo: null });
  },
}));
