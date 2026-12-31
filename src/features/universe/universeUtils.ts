export type UniverseId = 'studyvibe' | 'batchify';

export type UniverseScope = 'studyvibe' | 'batchify' | 'both';

export type RouteUniverseClass = 'studyvibe' | 'batchify' | 'shared' | 'auth';

export type UniverseAnimationMode =
  | 'curtain'
  | 'blade'
  | 'shutter'
  | 'rrr'
  | 'fast'
  | 'off';

export function normalizeUniverseAnimationMode(
  raw: unknown,
): UniverseAnimationMode {
  if (
    raw === 'curtain' ||
    raw === 'blade' ||
    raw === 'shutter' ||
    raw === 'rrr' ||
    raw === 'fast' ||
    raw === 'off'
  ) {
    return raw;
  }
  if (raw === 'cinematic') return 'curtain';
  return 'curtain';
}

export const UNIVERSE_STORAGE_KEY = 'locus_active_universe';
export const LEGACY_UNIVERSE_STORAGE_KEY = 'locus_active_universe_v1';
export const UNIVERSE_LAST_STUDY_ROUTE_KEY = 'locus_last_studyvibe_route_v1';
export const UNIVERSE_ANIMATION_MODE_KEY = 'locus_universe_animation_mode_v1';

export interface UniversePalette {
  primary: string;
  secondary: string;
  glow: string;
  emberColors: [string, string, string];
}

export interface UniverseWordmarkSpec {
  eyebrow: string;
  before: string;
  hero: string;
  after: string;
  fullLabel: string;
  subtitle: string;
}

export interface UniverseTransitionTimings {
  enabled: boolean;
  reducedMotion: boolean;
  totalMs: number;
  routeSwitchMs: number;
  backdropInMs: number;
  flareAtMs: number;
  exitStartMs: number;
}

/**
 * Returns true if the pathname belongs exclusively to the Batchify courses/player/studio universe.
 */
export function isBatchifyPath(pathname: string): boolean {
  return (
    pathname === '/batches' ||
    pathname.startsWith('/batches/') ||
    pathname === '/batch' ||
    pathname.startsWith('/batch/') ||
    pathname === '/code-studio' ||
    pathname.startsWith('/code-studio/') ||
    pathname === '/code' ||
    pathname.startsWith('/code/')
  );
}

/**
 * Classifies every route in LOCUS into strict 2-universe isolation buckets:
 * - 'auth': authentication screen
 * - 'batchify': Batchify-only courses, roadmap, video player, and Code Studio routes
 * - 'shared': Core modules shared across BOTH universes (Planner, Habits, Revision, Library, Tools, AI Studio, Settings)
 * - 'studyvibe': StudyVibe-only modules (Dashboard, Focus, Study, Tasks, Sticky Walls, Music, Analytics)
 */
export function classifyRouteUniverse(pathname: string): RouteUniverseClass {
  const clean = (pathname || '/').trim() || '/';
  if (
    clean === '/auth' ||
    clean.startsWith('/auth/') ||
    clean === '/welcome' ||
    clean.startsWith('/welcome/')
  ) {
    return 'auth';
  }
  if (isBatchifyPath(clean)) {
    return 'batchify';
  }
  if (
    clean === '/analytics' ||
    clean === '/planner' ||
    clean.startsWith('/planner/') ||
    clean === '/habits' ||
    clean.startsWith('/habits/') ||
    clean === '/revision' ||
    clean.startsWith('/revision/') ||
    clean === '/library' ||
    clean.startsWith('/library/') ||
    clean === '/tools' ||
    clean.startsWith('/tools/') ||
    clean === '/ai-studio' ||
    clean.startsWith('/ai-studio/') ||
    clean === '/ai' ||
    clean.startsWith('/ai/') ||
    clean === '/settings' ||
    clean.startsWith('/settings/') ||
    clean === '/notifications' ||
    clean.startsWith('/notifications/') ||
    clean === '/themes' ||
    clean.startsWith('/themes/') ||
    clean === '/standby' ||
    clean.startsWith('/standby/') ||
    clean === '/desk-display' ||
    clean.startsWith('/desk-display/')
  ) {
    return 'shared';
  }
  return 'studyvibe';
}

/**
 * Strict Route Guard:
 * - In 'studyvibe' mode, hitting any Batchify-only route redirects immediately to StudyVibe Home ('/').
 * - In 'batchify' mode, hitting any StudyVibe-only route redirects immediately to Batchify Home ('/batches').
 * - Shared routes and '/auth' are always allowed.
 */
export function getGuardRedirectPath(
  activeUniverse: UniverseId,
  pathname: string,
): string | null {
  const routeClass = classifyRouteUniverse(pathname);
  if (routeClass === 'auth' || routeClass === 'shared') {
    return null;
  }
  if (activeUniverse === 'studyvibe' && routeClass === 'batchify') {
    return '/';
  }
  if (activeUniverse === 'batchify' && routeClass === 'studyvibe') {
    return '/batches';
  }
  return null;
}

/**
 * Resolves the safe fallback StudyVibe route to return to when switching back
 * from Batchify. Never returns /auth, /batches, or empty strings.
 */
export function sanitizeStudyVibeRoute(route: string | null | undefined): string {
  if (!route || typeof route !== 'string') return '/';
  const trimmed = route.trim();
  if (!trimmed.startsWith('/')) return '/';
  const cls = classifyRouteUniverse(trimmed);
  if (cls === 'auth' || cls === 'batchify') {
    return '/';
  }
  return trimmed;
}

/**
 * Per-item visibility helper for the shared Tools section.
 * Legacy items without `universeScope` default to 'both' so existing user data never disappears.
 */
export function normalizeUniverseScope(
  scope: UniverseScope | undefined | null,
): UniverseScope {
  if (scope === 'studyvibe' || scope === 'batchify' || scope === 'both') {
    return scope;
  }
  return 'both';
}

export function isItemVisibleInUniverse(
  itemScope: UniverseScope | undefined | null,
  activeUniverse: UniverseId,
): boolean {
  const normalized = normalizeUniverseScope(itemScope);
  return normalized === 'both' || normalized === activeUniverse;
}

export function cycleUniverseScope(
  current: UniverseScope | undefined | null,
): UniverseScope {
  const normalized = normalizeUniverseScope(current);
  if (normalized === 'studyvibe') return 'batchify';
  if (normalized === 'batchify') return 'both';
  return 'studyvibe';
}

export function getUniverseScopeLabel(
  scope: UniverseScope | undefined | null,
  compact = false,
): string {
  const normalized = normalizeUniverseScope(scope);
  if (normalized === 'studyvibe') return compact ? 'StudyVibe' : 'StudyVibe Only';
  if (normalized === 'batchify') return compact ? 'Batchify' : 'Batchify Only';
  return 'Both';
}

/**
 * SS Rajamouli *RRR*-inspired anchor-letter wordmark specification:
 * - Batchify:  [B] A T C H I F Y
 * - StudyVibe: S T U D [Y]  V I B E
 */
export function getUniverseWordmarkSpec(
  target: UniverseId,
): UniverseWordmarkSpec {
  if (target === 'batchify') {
    return {
      eyebrow: 'ENTERING BATCHIFY',
      before: '',
      hero: 'B',
      after: 'ATCHIFY',
      fullLabel: 'BATCHIFY',
      subtitle: 'COURSES & LECTURE CINEMA',
    };
  }
  return {
    eyebrow: 'ENTERING STUDYVIBE',
    before: 'STUD',
    hero: 'Y',
    after: ' VIBE',
    fullLabel: 'STUDY VIBE',
    subtitle: 'FOCUS, WORKFLOW & MASTERY',
  };
}

/**
 * Computes exact 950ms / 250ms / Off choreography timings.
 * - 'off': disabled (instant swap)
 * - 'fast' or OS `prefers-reduced-motion`: crisp 250ms fade (still mounts portal visibly)
 * - 'cinematic' (default): full 950ms RRR choreography with 480ms silent swap behind curtain
 */
export function computeTransitionTimings(
  mode: UniverseAnimationMode,
  prefersReducedMotion: boolean,
): UniverseTransitionTimings {
  if (mode === 'off') {
    return {
      enabled: false,
      reducedMotion: prefersReducedMotion,
      totalMs: 0,
      routeSwitchMs: 0,
      backdropInMs: 0,
      flareAtMs: 0,
      exitStartMs: 0,
    };
  }
  if (mode === 'fast' || prefersReducedMotion) {
    return {
      enabled: true,
      reducedMotion: prefersReducedMotion,
      totalMs: 220,
      routeSwitchMs: 70,
      backdropInMs: 35,
      flareAtMs: 65,
      exitStartMs: 150,
    };
  }
  if (mode === 'blade') {
    return {
      enabled: true,
      reducedMotion: false,
      totalMs: 380,
      routeSwitchMs: 110,
      backdropInMs: 70,
      flareAtMs: 120,
      exitStartMs: 270,
    };
  }
  if (mode === 'shutter') {
    return {
      enabled: true,
      reducedMotion: false,
      totalMs: 420,
      routeSwitchMs: 120,
      backdropInMs: 80,
      flareAtMs: 140,
      exitStartMs: 300,
    };
  }
  if (mode === 'rrr') {
    return {
      enabled: true,
      reducedMotion: false,
      totalMs: 520,
      routeSwitchMs: 150,
      backdropInMs: 95,
      flareAtMs: 165,
      exitStartMs: 380,
    };
  }
  // 'curtain' (default): seamless, non-blocking 420ms spatial portal
  return {
    enabled: true,
    reducedMotion: false,
    totalMs: 420,
    routeSwitchMs: 120,
    backdropInMs: 75,
    flareAtMs: 135,
    exitStartMs: 300,
  };
}

/**
 * Resolves metallic fire/water/gold/crimson ember palettes per active LOCUS theme pack.
 */
export function resolveUniversePalette(
  themeId: string,
  primaryHex = '#8b5cf6',
  secondaryHex = '#00f0ff',
): UniversePalette {
  const key = (themeId || 'default').toLowerCase();
  if (key === 'rrr') {
    return {
      primary: '#FF5A1F',
      secondary: '#00D4FF',
      glow: 'rgba(255, 90, 31, 0.62)',
      emberColors: ['#FF5A1F', '#FF9F43', '#00D4FF'],
    };
  }
  if (key === 'baahubali') {
    return {
      primary: '#E5A93C',
      secondary: '#F97316',
      glow: 'rgba(229, 169, 60, 0.58)',
      emberColors: ['#E5A93C', '#FDE68A', '#F97316'],
    };
  }
  if (key === 'ramayana') {
    return {
      primary: '#F59E0B',
      secondary: '#EA580C',
      glow: 'rgba(245, 158, 11, 0.58)',
      emberColors: ['#FDE68A', '#F59E0B', '#EA580C'],
    };
  }
  if (key === 'kgf') {
    return {
      primary: '#D4AF37',
      secondary: '#F59E0B',
      glow: 'rgba(212, 175, 55, 0.6)',
      emberColors: ['#FBBF24', '#D4AF37', '#EA580C'],
    };
  }
  if (key === 'cricket') {
    return {
      primary: '#10B981',
      secondary: '#F43F5E',
      glow: 'rgba(16, 185, 129, 0.56)',
      emberColors: ['#34D399', '#F8FAFC', '#F43F5E'],
    };
  }
  if (key === 'spiderman') {
    return {
      primary: '#EF4444',
      secondary: '#2563EB',
      glow: 'rgba(239, 68, 68, 0.58)',
      emberColors: ['#EF4444', '#60A5FA', '#2563EB'],
    };
  }
  if (key === 'avengers') {
    return {
      primary: '#38BDF8',
      secondary: '#F59E0B',
      glow: 'rgba(56, 189, 248, 0.58)',
      emberColors: ['#38BDF8', '#BAE6FD', '#F59E0B'],
    };
  }
  return {
    primary: primaryHex || '#8b5cf6',
    secondary: secondaryHex || '#00f0ff',
    glow: 'var(--icon-glow)',
    emberColors: [
      primaryHex || '#8b5cf6',
      secondaryHex || '#00f0ff',
      primaryHex || '#8b5cf6',
    ],
  };
}

export const UNIVERSE_ANIMATION_OPTIONS: ReadonlyArray<{
  id: UniverseAnimationMode;
  label: string;
  durationLabel: string;
  hint: string;
}> = [
  {
    id: 'curtain',
    label: 'Spatial Liquid Portal',
    durationLabel: '420ms',
    hint: 'Seamless frosted-glass aurora morph with an expanding aperture ring and instant route swap',
  },
  {
    id: 'blade',
    label: 'Diagonal Blade Wipe',
    durationLabel: '380ms',
    hint: 'Sleek 15° diagonal clip-path sweep with a trailing accent light beam',
  },
  {
    id: 'shutter',
    label: 'Cinematic Shutter',
    durationLabel: '420ms',
    hint: 'Top and bottom cinema letterbox shutters close, flash the emblem, and lift open',
  },
  {
    id: 'rrr',
    label: 'RRR Anchor Portal',
    durationLabel: '520ms',
    hint: 'Anchor-letter slam, theme backdrop artwork, embers & anamorphic flare sweep',
  },
  {
    id: 'fast',
    label: 'Minimal Cross-Fade',
    durationLabel: '220ms',
    hint: 'Crisp, lightweight title cross-fade for rapid switching',
  },
  {
    id: 'off',
    label: 'Instant / Off',
    durationLabel: '0ms',
    hint: 'Immediate switch with zero transition overlay',
  },
];
