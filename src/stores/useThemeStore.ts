import type { MouseEvent as ReactMouseEvent } from 'react';
import { create } from 'zustand';
import {
  deleteCustomTheme as deleteDexieCustomTheme,
  deleteThemeTransitionOverride,
  listCustomThemes,
  listThemeTransitionOverrides,
  saveCustomTheme as saveDexieCustomTheme,
  saveThemeTransitionOverride,
  type CustomThemeRecord,
} from '@/lib/dexie';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { debouncedStorage, flushDebouncedStorage } from '@/lib/storage/debouncedStorage';
import {
  getFontById,
  loadFontFamily,
  loadFontPrefsFromDexie,
  resolveTextScaleFactor,
  saveFontPrefsToDexie,
} from '@/lib/theme/fontLibrary';
import {
  clampCalmAccentHex,
  clampPercent,
  computeGlassTokens,
  computeLocusRadiusTokens,
  computePaperWarmthPct,
  computeRadiusTokens,
  DEFAULT_GLASS_LIQUIDITY,
  DEFAULT_RADIUS_PRESET,
  DEFAULT_RADIUS_SCALE,
  LOCUS_RADIUS_PRESETS,
  resolveRadiusPresetFromScale,
  type RadiusPresetId,
} from '@/lib/themeGeometry';
import { safeJsonParse } from '@/lib/utils';
import { usePlayerSettingsStore } from '@/stores/playerSettingsStore';
import type { ThemeIconFileName } from '@/theme/iconRegistry';
import { runIrisTransition, type IrisOrigin } from '@/theme/motion';
import { setActiveCustomRitualCopy } from '@/theme/ritualCopy';
import { playThemeSfx } from '@/theme/sfx';
import type {
  ColorMode,
  FontApplyScope,
  FontPairing,
  MotionMode,
  Profile,
  SurfaceFinish,
  SurfaceMode,
  TextScalePreset,
  ThemeId,
  UiDensity,
} from '@/types/database';

export const THEME_STORAGE_KEY = 'locus_theme_prefs_v1';

interface PersistedThemePrefs {
  colorMode: ColorMode;
  surfaceFinish: SurfaceFinish;
  surfaceMode: SurfaceMode;
  themeId: ThemeId;
  activeCustomThemeId: string | null;
  primaryHex: string;
  secondaryHex: string;
  ritualCopyOn: boolean;
  sfxOn: boolean;
  use3dIcons: boolean;
  dailyGoalMins: number;
  motionMode: MotionMode;
  batterySaverMode: boolean;
  priorPlayerSaver?: boolean;
  wallpaperUrl: string | null;
  wallpaperBlur: number;
  wallpaperDim: number;
  customIconBase: Exclude<ThemeId, 'custom'>;
  radiusScale: number;
  radiusPreset: RadiusPresetId;
  glassLiquidity: number;
  avatarUrl: string | null;
  studyBio: string;
  displayNameOverride: string | null;
  notificationsEnabled: boolean;
  pomodoroAlertsEnabled: boolean;
  dailyReminderTime: string;
  paperWarmth: number;
  fontPairing: FontPairing;
  fontId: string;
  fontScope: FontApplyScope;
  textScale: TextScalePreset;
  uiDensity: UiDensity;
  customAccentOverride: boolean;
  themeUpdatedAt: number;
}

const DEFAULT_PREFS: PersistedThemePrefs = {
  colorMode: 'extra-dark',
  surfaceFinish: 'minimalist',
  surfaceMode: 'minimalist',
  themeId: 'studio-matte',
  activeCustomThemeId: null,
  primaryHex: '#0A84FF',
  secondaryHex: '#64D2FF',
  ritualCopyOn: true,
  sfxOn: false,
  use3dIcons: true,
  dailyGoalMins: 90,
  motionMode: 'subtle',
  batterySaverMode: false,
  wallpaperUrl: null,
  wallpaperBlur: 14,
  wallpaperDim: 0.58,
  customIconBase: 'default',
  radiusScale: DEFAULT_RADIUS_SCALE,
  radiusPreset: DEFAULT_RADIUS_PRESET,
  glassLiquidity: 12,
  avatarUrl: null,
  studyBio: 'Focused on deep work & mastery',
  displayNameOverride: null,
  notificationsEnabled: false,
  pomodoroAlertsEnabled: true,
  dailyReminderTime: '20:00',
  paperWarmth: 0,
  fontPairing: 'clean-sans',
  fontId: 'sf-inter',
  fontScope: 'entire',
  textScale: 'default',
  uiDensity: 'spacious',
  customAccentOverride: false,
  themeUpdatedAt: 0,
};

/** Normalizes any color mode value, auto-mapping legacy 'dark' to 'extra-dark'. */
export function normalizeColorMode(value: unknown): ColorMode {
  if (value === 'light') {
    return 'light';
  }
  // Auto-map saved 'dark', 'extra-dark', or any unknown value to 'extra-dark'
  return 'extra-dark';
}

export function normalizeSurfaceFinish(value: unknown): SurfaceFinish {
  if (
    value === 'liquid-glass' ||
    value === 'frosted-glass' ||
    value === 'minimalist'
  ) {
    return value;
  }
  return 'frosted-glass';
}

export function deriveLegacySurfaceMode(
  colorMode: ColorMode,
  surfaceFinish: SurfaceFinish,
): SurfaceMode {
  return colorMode === 'light' ? 'light' : surfaceFinish;
}

export function resolveModeAndFinishFromLegacy(raw: {
  colorMode?: unknown;
  surfaceFinish?: unknown;
  surfaceMode?: unknown;
}): { colorMode: ColorMode; surfaceFinish: SurfaceFinish } {
  const hasExplicitMode =
    raw.colorMode === 'light' ||
    raw.colorMode === 'extra-dark' ||
    raw.colorMode === 'dark';
  const hasExplicitFinish =
    raw.surfaceFinish === 'liquid-glass' ||
    raw.surfaceFinish === 'frosted-glass' ||
    raw.surfaceFinish === 'minimalist';

  if (hasExplicitMode || hasExplicitFinish) {
    return {
      colorMode: hasExplicitMode
        ? normalizeColorMode(raw.colorMode)
        : raw.surfaceMode === 'light'
          ? 'light'
          : 'extra-dark',
      surfaceFinish: hasExplicitFinish
        ? normalizeSurfaceFinish(raw.surfaceFinish)
        : normalizeSurfaceFinish(raw.surfaceMode),
    };
  }

  switch (raw.surfaceMode) {
    case 'light':
      return { colorMode: 'light', surfaceFinish: 'frosted-glass' };
    case 'liquid-glass':
      return { colorMode: 'extra-dark', surfaceFinish: 'liquid-glass' };
    case 'minimalist':
      return { colorMode: 'extra-dark', surfaceFinish: 'minimalist' };
    case 'dark':
    case 'extra-dark':
    case 'frosted-glass':
    default:
      return { colorMode: 'extra-dark', surfaceFinish: 'frosted-glass' };
  }
}

function loadPersistedPrefs(): PersistedThemePrefs {
  if (typeof window === 'undefined') {
    return DEFAULT_PREFS;
  }
  try {
    const raw =
      (debouncedStorage.getItem(THEME_STORAGE_KEY) as string | null) ??
      (debouncedStorage.getItem('locus:theme:v2') as string | null);
    const hasSavedRaw = Boolean(raw && raw.trim().length > 2);
    const parsed = safeJsonParse<
      Partial<PersistedThemePrefs> & { colorMode?: unknown; surfaceMode?: unknown }
    >(raw, {});
    const { colorMode, surfaceFinish } = resolveModeAndFinishFromLegacy(parsed);
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      colorMode,
      surfaceFinish,
      surfaceMode: deriveLegacySurfaceMode(colorMode, surfaceFinish),
      batterySaverMode: Boolean(parsed.batterySaverMode),
      radiusScale:
        typeof parsed.radiusScale === 'number'
          ? clampPercent(parsed.radiusScale, DEFAULT_RADIUS_SCALE)
          : DEFAULT_RADIUS_SCALE,
      radiusPreset: resolveRadiusPresetFromScale(
        typeof parsed.radiusScale === 'number'
          ? clampPercent(parsed.radiusScale, DEFAULT_RADIUS_SCALE)
          : DEFAULT_RADIUS_SCALE,
      ),
      activeCustomThemeId:
        typeof parsed.activeCustomThemeId === 'string'
          ? parsed.activeCustomThemeId
          : null,
      themeUpdatedAt:
        typeof parsed.themeUpdatedAt === 'number' && parsed.themeUpdatedAt > 0
          ? parsed.themeUpdatedAt
          : hasSavedRaw
            ? 1
            : 0,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePersistedPrefs(prefs: PersistedThemePrefs): void {
  if (typeof window === 'undefined') {
    return;
  }
  const serialized = JSON.stringify(prefs);
  debouncedStorage.setItem(THEME_STORAGE_KEY, serialized);
  debouncedStorage.setItem('locus:theme:v2', serialized);
}

export function applyThemeAttributesToDom(state: {
  colorMode: ColorMode;
  surfaceFinish: SurfaceFinish;
  themeId: ThemeId;
  themeOverride: ThemeId | null;
  primaryHex: string;
  secondaryHex: string;
  batterySaverMode?: boolean;
  motionMode?: MotionMode;
  wallpaperUrl: string | null;
  wallpaperBlur: number;
  wallpaperDim: number;
  radiusScale?: number;
  radiusPreset?: RadiusPresetId;
  glassLiquidity?: number;
  paperWarmth?: number;
  fontPairing?: FontPairing;
  fontId?: string;
  fontScope?: FontApplyScope;
  textScale?: TextScalePreset;
  uiDensity?: UiDensity;
  customAccentOverride?: boolean;
}): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  const effectiveTheme = state.themeOverride ?? state.themeId;
  const normalizedMode = normalizeColorMode(state.colorMode);
  const effectiveRadiusScale = state.radiusScale ?? DEFAULT_RADIUS_SCALE;
  const radius = computeRadiusTokens(effectiveRadiusScale);
  const locusRadius = computeLocusRadiusTokens(effectiveRadiusScale);
  const glass = computeGlassTokens(
    state.glassLiquidity ?? DEFAULT_GLASS_LIQUIDITY,
    normalizedMode,
  );
  const warmthPct = computePaperWarmthPct(state.paperWarmth ?? 16);
  const fontPairing: FontPairing =
    state.fontPairing === 'editorial-serif' ||
    state.fontPairing === 'technical-mono'
      ? state.fontPairing
      : 'clean-sans';
  const fontDef = getFontById(state.fontId);
  const fontScope: FontApplyScope =
    state.fontScope === 'reading' ? 'reading' : 'entire';
  const textScale: TextScalePreset =
    state.textScale === 'compact' || state.textScale === 'comfortable'
      ? state.textScale
      : 'default';
  const textScaleFactor = resolveTextScaleFactor(textScale);
  const uiDensity: UiDensity =
    state.uiDensity === 'compact' ? 'compact' : 'spacious';

  root.dataset.mode = normalizedMode;
  root.dataset.finish = glass.inferredFinish;
  root.dataset.theme = effectiveTheme;
  if (effectiveTheme === 'custom' && state.wallpaperUrl?.startsWith('blob:'))
    root.dataset.cinemaWallpaper = 'true';
  else delete root.dataset.cinemaWallpaper;
  root.dataset.fontPairing = fontPairing;
  root.dataset.fontId = fontDef.id;
  root.dataset.fontScope = fontScope;
  root.dataset.textScale = textScale;
  root.dataset.density = uiDensity;
  root.dataset.radiusPreset = locusRadius.preset;

  // Lazy-load non-default curated font only when selected/active (0 KB initial bloat)
  if (fontDef.id !== 'sf-inter') {
    loadFontFamily(fontDef.id);
  }
  const defaultSansStack =
    '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif';
  const defaultDisplayStack =
    '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", system-ui, sans-serif';
  const defaultMonoStack =
    '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

  root.style.setProperty('--locus-text-scale', String(textScaleFactor));
  root.style.setProperty('--locus-font-reading', fontDef.cssFamily);
  if (fontScope === 'entire') {
    root.style.setProperty('--locus-font-sans', fontDef.cssFamily);
    root.style.setProperty('--font-sans', fontDef.cssFamily);
    root.style.setProperty(
      '--font-display',
      fontDef.category === 'editorial-serif' ||
        fontDef.category === 'coding-mono' ||
        fontDef.category === 'handwritten' ||
        fontDef.category === 'apple-sans' ||
        fontDef.category === 'ultra-readable'
        ? fontDef.cssFamily
        : defaultDisplayStack,
    );
    root.style.setProperty(
      '--font-mono',
      fontDef.monoCssFamily ?? defaultMonoStack,
    );
  } else {
    root.style.setProperty('--locus-font-sans', defaultSansStack);
    root.style.setProperty('--font-sans', defaultSansStack);
    root.style.setProperty('--font-display', defaultDisplayStack);
    root.style.setProperty('--font-mono', defaultMonoStack);
  }
  if (state.wallpaperUrl) {
    root.dataset.hasWallpaper = 'true';
  } else {
    delete root.dataset.hasWallpaper;
  }
  if (state.customAccentOverride) {
    root.dataset.customAccent = 'true';
  } else {
    delete root.dataset.customAccent;
  }
  root.dataset.motion = state.motionMode ?? 'subtle';
  if (state.batterySaverMode) {
    root.dataset.batterySaver = 'true';
  } else {
    delete root.dataset.batterySaver;
  }
  delete root.dataset.surface;

  root.style.setProperty('--user-primary', state.primaryHex);
  root.style.setProperty('--user-secondary', state.secondaryHex);
  root.style.setProperty('--paper-warmth-pct', `${warmthPct}%`);
  root.style.setProperty('--wallpaper-blur', `${state.wallpaperBlur}px`);
  root.style.setProperty('--wallpaper-dim', String(state.wallpaperDim));
  root.style.setProperty(
    '--wallpaper-url',
    state.wallpaperUrl ? `url("${state.wallpaperUrl}")` : 'none',
  );

  // Global Corner Roundness CSS Variable Engine (O(1) CSS var propagation)
  root.style.setProperty('--radius-scale', String(radius.scale));
  root.style.setProperty('--radius-sm', `${locusRadius.xsPx}px`);
  root.style.setProperty('--radius-md', `${locusRadius.smPx}px`);
  root.style.setProperty('--radius-card', `${locusRadius.mdPx}px`);
  root.style.setProperty('--radius-modal', `${locusRadius.lgPx}px`);
  root.style.setProperty('--radius-dock', `${radius.dockPx}px`);
  if (locusRadius.isExactPreset) {
    root.style.removeProperty('--locus-r-xs');
    root.style.removeProperty('--locus-r-sm');
    root.style.removeProperty('--locus-r-md');
    root.style.removeProperty('--locus-r-lg');
  } else {
    root.style.setProperty('--locus-r-xs', `${locusRadius.xsPx}px`);
    root.style.setProperty('--locus-r-sm', `${locusRadius.smPx}px`);
    root.style.setProperty('--locus-r-md', `${locusRadius.mdPx}px`);
    root.style.setProperty('--locus-r-lg', `${locusRadius.lgPx}px`);
  }

  // Adjustable Glass Liquidity (0% Matte -> 50% Frosted -> 100% Pure Liquid)
  root.style.setProperty('--glass-blur', `${glass.blurPx}px`);
  root.style.setProperty('--glass-saturate', `${glass.saturatePct}%`);
  root.style.setProperty('--glass-opacity', String(glass.opacity));
  root.style.setProperty('--glass-rim-alpha', String(glass.rimAlpha));
  root.style.setProperty('--liquid-sheen-opacity', String(glass.sheenOpacity));

  if (normalizedMode === 'light') {
    const hasWallpaper = Boolean(state.wallpaperUrl);
    const isMinimalist = glass.inferredFinish === 'minimalist';
    // Scale light-mode card surfaces smoothly with glassLiquidity (0.98 matte -> 0.48 pure liquid WCAG clamp)
    const lightGlass = isMinimalist
      ? '#FDFCF8'
      : `rgba(253, 252, 248, ${glass.opacity})`;
    const lightSurface = isMinimalist
      ? '#FDFCF8'
      : `rgba(253, 252, 248, ${glass.opacity})`;
    root.style.setProperty('--bg-glass', lightGlass);
    root.style.setProperty('--bg-card', lightSurface);
    root.style.setProperty('--bg-surface', lightSurface);
    // Keep popups, modals, dropdowns, and option menus opaque and crisp
    root.style.setProperty('--bg-elevated', '#FDFCF8');
    root.style.setProperty('--bg-input', 'rgba(28, 25, 23, 0.05)');
    root.style.setProperty('--bg-pill-track', 'rgba(28, 25, 23, 0.05)');
    root.style.setProperty(
      '--glass-blur',
      isMinimalist ? '0px' : `${glass.blurPx}px`,
    );
    root.style.setProperty(
      '--glass-saturate',
      isMinimalist ? '100%' : `${glass.saturatePct}%`,
    );
    root.style.setProperty(
      '--bg-dock',
      `rgba(253, 252, 248, ${glass.dockOpacity})`,
    );
    root.style.setProperty(
      '--bg-hud',
      `rgba(247, 245, 238, ${glass.hudOpacity})`,
    );
    root.style.setProperty(
      '--glass-rim',
      isMinimalist
        ? 'none'
        : `inset 0 1px 0 0 rgba(255, 255, 255, ${Math.max(hasWallpaper ? 0.55 : 0.45, glass.rimAlpha)})`,
    );
  } else {
    const hasWallpaper = Boolean(state.wallpaperUrl);
    const isMinimalist = glass.inferredFinish === 'minimalist';
    // Scale dark-mode card surfaces smoothly with glassLiquidity (0.96 matte -> 0.10 pure liquid)
    const darkCard = isMinimalist
      ? '#0B0C10'
      : `rgba(11, 12, 16, ${glass.opacity})`;
    root.style.setProperty('--bg-glass', darkCard);
    root.style.setProperty('--bg-card', darkCard);
    root.style.setProperty('--bg-surface', darkCard);
    // Keep popups, modals, dropdowns, and option menus opaque and untouched
    root.style.setProperty(
      '--bg-elevated',
      hasWallpaper ? 'rgba(20, 21, 25, 0.94)' : '#141519',
    );
    root.style.setProperty('--bg-input', '#181A20');
    root.style.setProperty('--bg-pill-track', 'rgba(255, 255, 255, 0.07)');
    root.style.setProperty(
      '--bg-dock',
      `rgba(14, 15, 20, ${glass.dockOpacity})`,
    );
    root.style.setProperty(
      '--bg-hud',
      `rgba(0, 0, 0, ${glass.hudOpacity})`,
    );
    root.style.setProperty(
      '--glass-rim',
      isMinimalist
        ? 'none'
        : `inset 0 1px 0 rgba(255, 255, 255, ${glass.rimAlpha})`,
    );
  }

  // Dedicated Battery Saver / Cool Mode: eliminate all glass blur compositing & translucent layers
  if (state.batterySaverMode) {
    const isLight = normalizedMode === 'light';
    const solidCard = isLight ? '#FDFCF8' : '#0A0B0F';
    const solidElevated = isLight ? '#F7F5EE' : '#12141A';
    root.style.setProperty('--glass-blur', '0px');
    root.style.setProperty('--glass-saturate', '100%');
    root.style.setProperty('--liquid-sheen-opacity', '0');
    root.style.setProperty('--bg-glass', solidCard);
    root.style.setProperty('--bg-card', solidCard);
    root.style.setProperty('--bg-surface', solidCard);
    root.style.setProperty('--bg-elevated', solidElevated);
    root.style.setProperty('--bg-dock', solidCard);
    root.style.setProperty('--bg-hud', isLight ? '#F7F5EE' : '#000000');
    root.style.setProperty('--glass-rim', 'none');
  }
}

async function syncProfileThemeToSupabase(
  userId: string | null,
  patch: Partial<Profile>,
): Promise<void> {
  if (!isSupabaseConfigured || !userId) {
    return;
  }
  try {
    await supabase.from('profiles').update(patch).eq('id', userId);
  } catch {
    // Non-blocking cloud preference sync
  }
}

function buildObjectUrlMap(
  record: CustomThemeRecord,
): {
  icons: Partial<Record<ThemeIconFileName, string>>;
  wallpaperUrl: string | null;
  characterUrl: string | null;
} {
  const icons: Partial<Record<ThemeIconFileName, string>> = {};
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    for (const [key, blob] of Object.entries(record.icons)) {
      if (blob instanceof Blob) {
        icons[key as ThemeIconFileName] = URL.createObjectURL(blob);
      }
    }
    const wallpaperUrl =
      record.wallpaperBlob instanceof Blob
        ? URL.createObjectURL(record.wallpaperBlob)
        : null;
    const characterUrl =
      record.characterBlob instanceof Blob
        ? URL.createObjectURL(record.characterBlob)
        : null;
    return { icons, wallpaperUrl, characterUrl };
  }
  return { icons, wallpaperUrl: null, characterUrl: null };
}

function revokeThemeUrls(
  icons?: Partial<Record<ThemeIconFileName, string>>,
  wallpaperUrl?: string | null,
  characterUrl?: string | null,
): void {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') {
    return;
  }
  if (icons) {
    for (const url of Object.values(icons)) {
      if (url && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    }
  }
  if (wallpaperUrl && wallpaperUrl.startsWith('blob:')) {
    URL.revokeObjectURL(wallpaperUrl);
  }
  if (characterUrl && characterUrl.startsWith('blob:')) {
    URL.revokeObjectURL(characterUrl);
  }
}

interface ThemeState extends PersistedThemePrefs {
  themeOverride: ThemeId | null;
  syncedUserId: string | null;
  customThemes: CustomThemeRecord[];
  customThemesLoaded: boolean;
  customIconUrls: Record<string, Partial<Record<ThemeIconFileName, string>>>;
  customWallpaperUrls: Record<string, string>;
  customCharacterUrls: Record<string, string>;
  /** Local Dexie WebP blobs for per-theme RRR Universe Switch transition overrides (never uploaded to Supabase) */
  transitionOverrideBlobs: Record<string, Blob>;
  hydrateFromProfile: (profile: Profile | null, userId: string | null) => void;
  syncFromStorage: () => void;
  loadCustomThemes: () => Promise<void>;
  saveAndActivateCustomTheme: (
    record: CustomThemeRecord,
    event?: ReactMouseEvent | MouseEvent | IrisOrigin,
  ) => Promise<void>;
  activateCustomTheme: (
    id: string,
    event?: ReactMouseEvent | MouseEvent | IrisOrigin,
  ) => void;
  deleteCustomThemeById: (id: string) => Promise<void>;
  setThemeTransitionImage: (themeKey: string, blob: Blob) => Promise<void>;
  resetThemeTransitionImage: (themeKey: string) => Promise<void>;
  setColorMode: (
    mode: ColorMode | 'dark',
    event?: ReactMouseEvent | MouseEvent | IrisOrigin,
  ) => void;
  setSurfaceFinish: (
    finish: SurfaceFinish,
    event?: ReactMouseEvent | MouseEvent | IrisOrigin,
  ) => void;
  setSurfaceMode: (
    mode: SurfaceMode | 'dark',
    event?: ReactMouseEvent | MouseEvent | IrisOrigin,
  ) => void;
  switchThemeWithIris: (
    nextTheme: ThemeId,
    event?: ReactMouseEvent | MouseEvent | IrisOrigin,
  ) => void;
  setThemeOverride: (override: ThemeId | null) => void;
  setPrimaryHex: (hex: string) => void;
  setSecondaryHex: (hex: string) => void;
  setRitualCopyOn: (enabled: boolean) => void;
  setSfxOn: (enabled: boolean) => void;
  setUse3dIcons: (enabled: boolean) => void;
  setDailyGoalMins: (mins: number) => void;
  setMotionMode: (mode: MotionMode) => void;
  setBatterySaverMode: (enabled: boolean) => void;
  setWallpaper: (url: string | null, blur?: number, dim?: number) => void;
  setCustomIconBase: (base: Exclude<ThemeId, 'custom'>) => void;
  setRadiusScale: (scale: number) => void;
  setRadiusPreset: (preset: RadiusPresetId) => void;
  setGlassLiquidity: (liquidity: number) => void;
  setAvatarUrl: (url: string | null) => void;
  setStudyBio: (bio: string) => void;
  setDisplayNameOverride: (name: string | null) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setPomodoroAlertsEnabled: (enabled: boolean) => void;
  setDailyReminderTime: (time: string) => void;
  setPaperWarmth: (warmth: number) => void;
  setFontPairing: (pairing: FontPairing) => void;
  setFontId: (fontId: string) => void;
  setFontScope: (scope: FontApplyScope) => void;
  setTextScale: (scale: TextScalePreset) => void;
  setUiDensity: (density: UiDensity) => void;
  setStudyAccentHex: (hex: string) => void;
  clearStudyAccentOverride: () => void;
  getEffectiveTheme: () => ThemeId;
}

const initialPrefs = loadPersistedPrefs();

export const useThemeStore = create<ThemeState>((set, get) => {
  let themeRevision = 0;
  // Apply initial tokens synchronously so first paint matches saved preferences
  applyThemeAttributesToDom({
    ...initialPrefs,
    themeOverride: null,
  });

  const persistCurrent = (bumpTimestamp = true) => {
    const s = get();
    const nextUpdatedAt = bumpTimestamp
      ? Date.now()
      : s.themeUpdatedAt || Date.now();
    if (bumpTimestamp && s.themeUpdatedAt !== nextUpdatedAt) {
      set({ themeUpdatedAt: nextUpdatedAt });
    }
    savePersistedPrefs({
      colorMode: s.colorMode,
      surfaceFinish: s.surfaceFinish,
      surfaceMode: s.surfaceMode,
      themeId: s.themeId,
      activeCustomThemeId: s.activeCustomThemeId,
      primaryHex: s.primaryHex,
      secondaryHex: s.secondaryHex,
      ritualCopyOn: s.ritualCopyOn,
      sfxOn: s.sfxOn,
      use3dIcons: s.use3dIcons,
      dailyGoalMins: s.dailyGoalMins,
      motionMode: s.motionMode,
      batterySaverMode: s.batterySaverMode,
      priorPlayerSaver: s.priorPlayerSaver,
      // Never persist temporary blob: URLs to localStorage; Dexie rehydrates them on load
      wallpaperUrl:
        s.wallpaperUrl && s.wallpaperUrl.startsWith('blob:')
          ? null
          : s.wallpaperUrl,
      wallpaperBlur: s.wallpaperBlur,
      wallpaperDim: s.wallpaperDim,
      customIconBase: s.customIconBase,
      radiusScale: s.radiusScale,
      radiusPreset: s.radiusPreset,
      glassLiquidity: s.glassLiquidity,
      avatarUrl: s.avatarUrl,
      studyBio: s.studyBio,
      displayNameOverride: s.displayNameOverride,
      notificationsEnabled: s.notificationsEnabled,
      pomodoroAlertsEnabled: s.pomodoroAlertsEnabled,
      dailyReminderTime: s.dailyReminderTime,
      paperWarmth: s.paperWarmth,
      fontPairing: s.fontPairing,
      fontId: s.fontId,
      fontScope: s.fontScope,
      textScale: s.textScale,
      uiDensity: s.uiDensity,
      customAccentOverride: s.customAccentOverride,
      themeUpdatedAt: nextUpdatedAt,
    });
  };

  return {
    ...initialPrefs,
    themeOverride: null,
    syncedUserId: null,
    customThemes: [],
    customThemesLoaded: false,
    customIconUrls: {},
    customWallpaperUrls: {},
    customCharacterUrls: {},
    transitionOverrideBlobs: {},

    getEffectiveTheme: () => get().themeOverride ?? get().themeId,

    loadCustomThemes: async () => {
      if (typeof indexedDB === 'undefined') {
        set({ customThemesLoaded: true });
        return;
      }

      try {
        const revision = ++themeRevision;
        const [records, transitionOverrides, dexieFontPrefs] = await Promise.all([
          listCustomThemes(),
          listThemeTransitionOverrides(),
          loadFontPrefsFromDexie(),
        ]);
        if (themeRevision !== revision) return;
        if (dexieFontPrefs && get().themeUpdatedAt === 0) {
          set({
            fontId: dexieFontPrefs.fontId,
            fontScope: dexieFontPrefs.fontScope,
            textScale: dexieFontPrefs.textScale,
          });
          applyThemeAttributesToDom(get());
        }
        const nextOverrideBlobs: Record<string, Blob> = {};
        for (const ov of transitionOverrides) {
          if (ov.imageBlob instanceof Blob) {
            nextOverrideBlobs[ov.themeId] = ov.imageBlob;
          }
        }
        const prevIcons = get().customIconUrls;
        const prevWallpapers = get().customWallpaperUrls;
        const prevCharacters = get().customCharacterUrls;

        const nextIconUrls: Record<
          string,
          Partial<Record<ThemeIconFileName, string>>
        > = {};
        const nextWallpaperUrls: Record<string, string> = {};
        const nextCharacterUrls: Record<string, string> = {};

        for (const rec of records) {
          const built = buildObjectUrlMap(rec);
          nextIconUrls[rec.id] = built.icons;
          if (built.wallpaperUrl) {
            nextWallpaperUrls[rec.id] = built.wallpaperUrl;
          }
          if (built.characterUrl) {
            nextCharacterUrls[rec.id] = built.characterUrl;
          }
        }

        // Revoke previous URLs after building fresh ones
        for (const [id, urls] of Object.entries(prevIcons)) {
          revokeThemeUrls(urls, prevWallpapers[id], prevCharacters[id]);
        }

        const activeId = get().activeCustomThemeId;
        const activeRecord = activeId
          ? records.find((r) => r.id === activeId) ?? null
          : null;

        if (activeRecord && get().themeId === 'custom') {
          setActiveCustomRitualCopy({
            name: activeRecord.name,
            greeting: activeRecord.greeting,
            focusCta: activeRecord.focusCta,
          });
          set({
            customThemes: records,
            customThemesLoaded: true,
            customIconUrls: nextIconUrls,
            customWallpaperUrls: nextWallpaperUrls,
            customCharacterUrls: nextCharacterUrls,
            transitionOverrideBlobs: nextOverrideBlobs,
            primaryHex: activeRecord.primaryHex,
            secondaryHex: activeRecord.secondaryHex,
            wallpaperUrl: nextWallpaperUrls[activeRecord.id] ?? null,
          });
          applyThemeAttributesToDom(get());
        } else {
          if (activeId && !activeRecord) {
            setActiveCustomRitualCopy(null);
          }
          set({
            customThemes: records,
            customThemesLoaded: true,
            customIconUrls: nextIconUrls,
            customWallpaperUrls: nextWallpaperUrls,
            customCharacterUrls: nextCharacterUrls,
            transitionOverrideBlobs: nextOverrideBlobs,
            activeCustomThemeId: activeRecord ? activeId : null,
          });
        }
      } catch {
        set({ customThemesLoaded: true });
      }
    },

    saveAndActivateCustomTheme: async (record, event) => {
      if (typeof indexedDB !== 'undefined') {
        await saveDexieCustomTheme(record);
      }

      themeRevision++;
      const prevIcons = get().customIconUrls[record.id];
      const prevWp = get().customWallpaperUrls[record.id];
      const prevChar = get().customCharacterUrls[record.id];
      revokeThemeUrls(prevIcons, prevWp, prevChar);

      const built = buildObjectUrlMap(record);
      const existing = get().customThemes.filter((t) => t.id !== record.id);
      const nextThemes = [record, ...existing];
      const nextIconUrls = {
        ...get().customIconUrls,
        [record.id]: built.icons,
      };
      const nextWallpaperUrls = { ...get().customWallpaperUrls };
      if (built.wallpaperUrl) {
        nextWallpaperUrls[record.id] = built.wallpaperUrl;
      } else {
        delete nextWallpaperUrls[record.id];
      }
      const nextCharacterUrls = { ...get().customCharacterUrls };
      if (built.characterUrl) {
        nextCharacterUrls[record.id] = built.characterUrl;
      } else {
        delete nextCharacterUrls[record.id];
      }

      set({
        customThemes: nextThemes,
        customThemesLoaded: true,
        customIconUrls: nextIconUrls,
        customWallpaperUrls: nextWallpaperUrls,
        customCharacterUrls: nextCharacterUrls,
      });

      get().activateCustomTheme(record.id, event);
    },

    activateCustomTheme: (id, event) => {
      const current = get();
      const target = current.customThemes.find((t) => t.id === id);
      if (!target) {
        return;
      }

      const wpUrl = current.customWallpaperUrls[id] ?? null;

      setActiveCustomRitualCopy({
        name: target.name,
        greeting: target.greeting,
        focusCta: target.focusCta,
      });

      runIrisTransition(
        () => {
          if (!get().customThemes.includes(target)) return;
          set({
            themeId: 'custom',
            themeOverride: null,
            activeCustomThemeId: id,
            primaryHex: target.primaryHex,
            secondaryHex: target.secondaryHex,
            wallpaperUrl: wpUrl,
          });
          applyThemeAttributesToDom(get());
          persistCurrent();
        },
        event,
        current.motionMode,
      );

      playThemeSfx('custom', 'switch', current.sfxOn);
      void syncProfileThemeToSupabase(current.syncedUserId, {
        theme_id: 'custom',
        primary_hex: target.primaryHex,
        secondary_hex: target.secondaryHex,
      });
    },

    deleteCustomThemeById: async (id) => {
      if (typeof indexedDB !== 'undefined') {
        await deleteDexieCustomTheme(id);
      }

      themeRevision++;
      const current = get();
      revokeThemeUrls(
        current.customIconUrls[id],
        current.customWallpaperUrls[id],
        current.customCharacterUrls[id],
      );

      const nextIconUrls = { ...current.customIconUrls };
      delete nextIconUrls[id];
      const nextWallpaperUrls = { ...current.customWallpaperUrls };
      delete nextWallpaperUrls[id];
      const nextCharacterUrls = { ...current.customCharacterUrls };
      delete nextCharacterUrls[id];
      const nextThemes = current.customThemes.filter((t) => t.id !== id);

      const wasActive = current.activeCustomThemeId === id;
      if (wasActive) {
        setActiveCustomRitualCopy(null);
      }

      set({
        customThemes: nextThemes,
        customIconUrls: nextIconUrls,
        customWallpaperUrls: nextWallpaperUrls,
        customCharacterUrls: nextCharacterUrls,
        ...(wasActive
          ? {
              activeCustomThemeId: null,
              themeId: 'default' as ThemeId,
              wallpaperUrl: null,
            }
          : {}),
      });

      if (wasActive) {
        applyThemeAttributesToDom(get());
        persistCurrent();
      }
    },

    setThemeTransitionImage: async (themeKey, blob) => {
      if (typeof indexedDB !== 'undefined') {
        await saveThemeTransitionOverride(themeKey, blob);
      }
      set((state) => ({
        transitionOverrideBlobs: {
          ...state.transitionOverrideBlobs,
          [themeKey]: blob,
        },
      }));
    },

    resetThemeTransitionImage: async (themeKey) => {
      if (typeof indexedDB !== 'undefined') {
        await deleteThemeTransitionOverride(themeKey);
      }
      set((state) => {
        const next = { ...state.transitionOverrideBlobs };
        delete next[themeKey];
        return { transitionOverrideBlobs: next };
      });
    },

    syncFromStorage: () => {
      const prevCustomId = get().activeCustomThemeId;
      const nextPrefs = loadPersistedPrefs();
      const customIdChanged = nextPrefs.activeCustomThemeId !== prevCustomId;
      set((state) => ({
        ...nextPrefs,
        themeOverride: null,
        wallpaperUrl:
          nextPrefs.themeId === 'custom' &&
          nextPrefs.activeCustomThemeId &&
          state.customWallpaperUrls[nextPrefs.activeCustomThemeId]
            ? state.customWallpaperUrls[nextPrefs.activeCustomThemeId]
            : nextPrefs.wallpaperUrl,
      }));
      applyThemeAttributesToDom(get());
      if (nextPrefs.themeId === 'custom' && customIdChanged) {
        void get().loadCustomThemes();
      }
    },

    hydrateFromProfile: (profile, userId) => {
      if (!profile || !userId) {
        set({ syncedUserId: userId });
        return;
      }

      const current = get();
      const hasLocalThemeChoice = current.themeUpdatedAt > 0;

      const rawSurface = profile.surface_mode as string | undefined;
      let nextColorMode = current.colorMode;
      let nextSurfaceFinish = current.surfaceFinish;

      if (!hasLocalThemeChoice) {
        if (rawSurface === 'light') {
          nextColorMode = 'light';
        } else if (rawSurface === 'dark' || rawSurface === 'extra-dark') {
          nextColorMode = 'extra-dark';
        } else if (
          rawSurface === 'liquid-glass' ||
          rawSurface === 'frosted-glass' ||
          rawSurface === 'minimalist'
        ) {
          nextSurfaceFinish = rawSurface;
        }
      }

      const nextThemeId = hasLocalThemeChoice
        ? current.themeId
        : (profile.theme_id ?? current.themeId);

      const next: Partial<ThemeState> = {
        syncedUserId: userId,
        themeId: nextThemeId,
        colorMode: nextColorMode,
        surfaceFinish: nextSurfaceFinish,
        surfaceMode: deriveLegacySurfaceMode(nextColorMode, nextSurfaceFinish),
        primaryHex: hasLocalThemeChoice
          ? current.primaryHex
          : (profile.primary_hex ?? current.primaryHex),
        secondaryHex: hasLocalThemeChoice
          ? current.secondaryHex
          : (profile.secondary_hex ?? current.secondaryHex),
        ritualCopyOn: profile.ritual_copy_on ?? current.ritualCopyOn,
        sfxOn: profile.sfx_on ?? current.sfxOn,
        dailyGoalMins: profile.daily_goal_mins ?? current.dailyGoalMins,
        motionMode: hasLocalThemeChoice
          ? current.motionMode
          : (profile.motion_mode ?? current.motionMode),
        radiusScale: hasLocalThemeChoice
          ? current.radiusScale
          : typeof profile.radius_scale === 'number'
            ? clampPercent(profile.radius_scale, current.radiusScale)
            : current.radiusScale,
        radiusPreset: resolveRadiusPresetFromScale(
          hasLocalThemeChoice
            ? current.radiusScale
            : typeof profile.radius_scale === 'number'
              ? clampPercent(profile.radius_scale, current.radiusScale)
              : current.radiusScale,
        ),
        glassLiquidity: hasLocalThemeChoice
          ? current.glassLiquidity
          : typeof profile.glass_liquidity === 'number'
            ? clampPercent(profile.glass_liquidity, current.glassLiquidity)
            : current.glassLiquidity,
        avatarUrl: profile.avatar_url ?? current.avatarUrl,
        studyBio: profile.study_bio ?? current.studyBio,
        displayNameOverride: profile.display_name ?? current.displayNameOverride,
        notificationsEnabled:
          typeof profile.notifications_enabled === 'boolean'
            ? profile.notifications_enabled
            : current.notificationsEnabled,
        dailyReminderTime:
          profile.daily_reminder_time ?? current.dailyReminderTime,
      };

      set(next);
      applyThemeAttributesToDom(get());
      persistCurrent(false);

      if (hasLocalThemeChoice) {
        void syncProfileThemeToSupabase(userId, {
          theme_id: current.themeId,
          surface_mode: deriveLegacySurfaceMode(
            current.colorMode,
            current.surfaceFinish,
          ),
          primary_hex: current.primaryHex,
          secondary_hex: current.secondaryHex,
          radius_scale: current.radiusScale,
          glass_liquidity: current.glassLiquidity,
          motion_mode: current.motionMode,
        });
      }
    },

    setColorMode: (rawMode, event) => {
      const colorMode = normalizeColorMode(rawMode);
      const current = get();
      if (current.colorMode === colorMode) {
        return;
      }

      const surfaceMode = deriveLegacySurfaceMode(
        colorMode,
        current.surfaceFinish,
      );

      runIrisTransition(
        () => {
          set({ colorMode, surfaceMode });
          applyThemeAttributesToDom(get());
          persistCurrent();
        },
        event,
        current.motionMode,
      );

      playThemeSfx(get().getEffectiveTheme(), 'tap', current.sfxOn);
      void syncProfileThemeToSupabase(current.syncedUserId, {
        surface_mode: surfaceMode,
      });
    },

    setSurfaceFinish: (rawFinish, event) => {
      const surfaceFinish = normalizeSurfaceFinish(rawFinish);
      const current = get();
      const targetLiquidity =
        surfaceFinish === 'minimalist'
          ? 0
          : surfaceFinish === 'liquid-glass'
            ? 100
            : 55;
      if (
        current.surfaceFinish === surfaceFinish &&
        current.glassLiquidity === targetLiquidity
      ) {
        return;
      }

      const surfaceMode = deriveLegacySurfaceMode(
        current.colorMode,
        surfaceFinish,
      );

      runIrisTransition(
        () => {
          set({
            surfaceFinish,
            surfaceMode,
            glassLiquidity: targetLiquidity,
          });
          applyThemeAttributesToDom(get());
          persistCurrent();
        },
        event,
        current.motionMode,
      );

      playThemeSfx(get().getEffectiveTheme(), 'tap', current.sfxOn);
      void syncProfileThemeToSupabase(current.syncedUserId, {
        surface_mode: surfaceMode,
        glass_liquidity: targetLiquidity,
      });
    },

    setSurfaceMode: (rawMode, event) => {
      if (rawMode === 'light' || rawMode === 'extra-dark' || rawMode === 'dark') {
        get().setColorMode(rawMode, event);
        return;
      }
      get().setSurfaceFinish(rawMode, event);
    },

    switchThemeWithIris: (nextTheme, event) => {
      const current = get();

      setActiveCustomRitualCopy(null);

      runIrisTransition(
        () => {
          set({
            themeId: nextTheme,
            themeOverride: null,
            activeCustomThemeId: null,
            customAccentOverride: false,
          });
          applyThemeAttributesToDom(get());
          persistCurrent();
        },
        event,
        current.motionMode,
      );

      void syncProfileThemeToSupabase(current.syncedUserId, {
        theme_id: nextTheme,
      });
    },

    setThemeOverride: (override) => {
      const current = get();
      if (current.themeOverride === override) {
        return;
      }
      set({ themeOverride: override });
      applyThemeAttributesToDom(get());
    },

    setPrimaryHex: (primaryHex) => {
      if (!/^#[0-9a-fA-F]{6}$/.test(primaryHex)) {
        return;
      }
      set({ primaryHex });
      applyThemeAttributesToDom(get());
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        primary_hex: primaryHex,
      });
    },

    setSecondaryHex: (secondaryHex) => {
      if (!/^#[0-9a-fA-F]{6}$/.test(secondaryHex)) {
        return;
      }
      set({ secondaryHex });
      applyThemeAttributesToDom(get());
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        secondary_hex: secondaryHex,
      });
    },

    setStudyAccentHex: (rawHex) => {
      const clamped = clampCalmAccentHex(rawHex, 58);
      set({
        primaryHex: clamped,
        customAccentOverride: true,
      });
      applyThemeAttributesToDom(get());
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        primary_hex: clamped,
      });
    },

    clearStudyAccentOverride: () => {
      set({ customAccentOverride: false });
      applyThemeAttributesToDom(get());
      persistCurrent();
    },

    setPaperWarmth: (rawWarmth) => {
      const paperWarmth = clampPercent(rawWarmth, 16);
      set({ paperWarmth });
      applyThemeAttributesToDom(get());
      persistCurrent();
    },

    setFontPairing: (fontPairing) => {
      set({ fontPairing });
      applyThemeAttributesToDom(get());
      persistCurrent();
    },

    setFontId: (rawFontId) => {
      const font = loadFontFamily(rawFontId);
      const nextPairing: FontPairing =
        font.category === 'editorial-serif'
          ? 'editorial-serif'
          : font.category === 'coding-mono'
            ? 'technical-mono'
            : 'clean-sans';
      set({ fontId: font.id, fontPairing: nextPairing });
      applyThemeAttributesToDom(get());
      persistCurrent();
      const s = get();
      void saveFontPrefsToDexie({
        fontId: s.fontId,
        fontScope: s.fontScope,
        textScale: s.textScale,
      });
    },

    setFontScope: (fontScope) => {
      set({ fontScope });
      applyThemeAttributesToDom(get());
      persistCurrent();
      const s = get();
      void saveFontPrefsToDexie({
        fontId: s.fontId,
        fontScope: s.fontScope,
        textScale: s.textScale,
      });
    },

    setTextScale: (textScale) => {
      set({ textScale });
      applyThemeAttributesToDom(get());
      persistCurrent();
      const s = get();
      void saveFontPrefsToDexie({
        fontId: s.fontId,
        fontScope: s.fontScope,
        textScale: s.textScale,
      });
    },

    setUiDensity: (uiDensity) => {
      set({ uiDensity });
      applyThemeAttributesToDom(get());
      persistCurrent();
    },

    setRitualCopyOn: (ritualCopyOn) => {
      set({ ritualCopyOn });
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        ritual_copy_on: ritualCopyOn,
      });
    },

    setSfxOn: (sfxOn) => {
      set({ sfxOn });
      persistCurrent();
      if (sfxOn) {
        playThemeSfx(get().getEffectiveTheme(), 'tap', true);
      }
      void syncProfileThemeToSupabase(get().syncedUserId, {
        sfx_on: sfxOn,
      });
    },

    setUse3dIcons: (use3dIcons) => {
      set({ use3dIcons });
      persistCurrent();
    },

    setDailyGoalMins: (mins) => {
      const clamped = Math.max(15, Math.min(720, Math.round(mins)));
      set({ dailyGoalMins: clamped });
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        daily_goal_mins: clamped,
      });
    },

    setMotionMode: (motionMode) => {
      set({ motionMode });
      applyThemeAttributesToDom(get());
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        motion_mode: motionMode,
      });
    },

    setBatterySaverMode: (batterySaverMode) => {
      if (batterySaverMode === get().batterySaverMode) return;
      const player = usePlayerSettingsStore.getState();
      const previous = get().priorPlayerSaver;
      set({ batterySaverMode, priorPlayerSaver: batterySaverMode ? player.dataSaverMode : undefined });
      applyThemeAttributesToDom(get());
      persistCurrent();
      if (batterySaverMode) player.setDataSaverMode(true);
      else if (previous !== undefined && player.dataSaverMode) player.setDataSaverMode(previous);
      flushDebouncedStorage();
    },

    setWallpaper: (wallpaperUrl, blur, dim) => {
      set((state) => ({
        wallpaperUrl,
        wallpaperBlur: blur ?? state.wallpaperBlur,
        wallpaperDim: dim ?? state.wallpaperDim,
      }));
      applyThemeAttributesToDom(get());
      persistCurrent();
    },

    setCustomIconBase: (customIconBase) => {
      set({ customIconBase });
      persistCurrent();
    },

    setRadiusScale: (rawScale) => {
      const radiusScale = clampPercent(rawScale, DEFAULT_RADIUS_SCALE);
      const radiusPreset = resolveRadiusPresetFromScale(radiusScale);
      set({ radiusScale, radiusPreset });
      applyThemeAttributesToDom(get());
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        radius_scale: radiusScale,
      });
    },

    setRadiusPreset: (preset) => {
      const spec =
        LOCUS_RADIUS_PRESETS.find((p) => p.id === preset) ??
        LOCUS_RADIUS_PRESETS[2];
      set({ radiusScale: spec.scale, radiusPreset: spec.id });
      applyThemeAttributesToDom(get());
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        radius_scale: spec.scale,
      });
    },

    setGlassLiquidity: (rawLiquidity) => {
      const glassLiquidity = clampPercent(rawLiquidity, DEFAULT_GLASS_LIQUIDITY);
      const current = get();
      const glass = computeGlassTokens(glassLiquidity, current.colorMode);
      const surfaceMode = deriveLegacySurfaceMode(
        current.colorMode,
        glass.inferredFinish,
      );
      set({
        glassLiquidity,
        surfaceFinish: glass.inferredFinish,
        surfaceMode,
      });
      applyThemeAttributesToDom(get());
      persistCurrent();
      void syncProfileThemeToSupabase(current.syncedUserId, {
        glass_liquidity: glassLiquidity,
        surface_mode: surfaceMode,
      });
    },

    setAvatarUrl: (avatarUrl) => {
      set({ avatarUrl });
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        avatar_url: avatarUrl,
      });
    },

    setStudyBio: (studyBio) => {
      const clean = studyBio.slice(0, 140);
      set({ studyBio: clean });
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        study_bio: clean,
      });
    },

    setDisplayNameOverride: (name) => {
      const clean = name ? name.trim().slice(0, 60) : null;
      set({ displayNameOverride: clean });
      persistCurrent();
      if (clean) {
        void syncProfileThemeToSupabase(get().syncedUserId, {
          display_name: clean,
        });
      }
    },

    setNotificationsEnabled: (notificationsEnabled) => {
      set({ notificationsEnabled });
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        notifications_enabled: notificationsEnabled,
      });
    },

    setPomodoroAlertsEnabled: (pomodoroAlertsEnabled) => {
      set({ pomodoroAlertsEnabled });
      persistCurrent();
    },

    setDailyReminderTime: (dailyReminderTime) => {
      set({ dailyReminderTime });
      persistCurrent();
      void syncProfileThemeToSupabase(get().syncedUserId, {
        daily_reminder_time: dailyReminderTime,
      });
    },
  };
});
