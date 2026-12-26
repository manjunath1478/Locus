import { widgetPrefs, type WidgetPrefs } from '@/components/widgets/widgetSkins';
import { create } from 'zustand';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { safeJsonParse } from '@/lib/utils';

export type DeskDisplaySpaceId = 'study' | 'bedside' | 'chill' | 'eink-paper';
export type DeskCategoryTab = 'clocks' | 'photo-frame' | 'modular-grid';

/** Legacy face IDs preserved for backward compatibility */
export type DeskDisplayFace = 'hub' | 'flip' | 'eink' | 'splitflap' | 'ticker';

export type FlipClockStyle = 'flip' | 'digital' | 'analog' | 'pomodoro';

export type StandbyColorMode = 'accent' | 'monochrome';

export type DeskNightTint = 'amber' | 'red';
export type DeskHubLayout = 'duo' | 'trio';
export type PhotoFrameLayout = 'duo-2' | 'strip-3' | 'bento-4' | 'slideshow';
export type SeasonalEffectKind = 'off' | 'rain' | 'snow' | 'lanterns' | 'blossoms';
export type ClockFontFamily = 'mono' | 'editorial' | 'geometric' | 'pixel' | 'condensed';

export type DeskModuleType =
  | 'flip-clock'
  | 'minimal-clock'
  | 'photo-frame'
  | 'lumi-visor'
  | 'study-heatmap'
  | 'web-shortcuts'
  | 'daily-concept'
  | 'smart-stack'
  | 'exam-countdown'
  | 'today-tasks'
  | 'next-schedule'
  | 'habit-rings'
  | 'cassette-lyrics'
  | 'weather-moon'
  | 'daily-quote'
  | 'focus-stats'
  | 'routine-macros'
  | 'tally-calculator'
  | 'scratchpad'
  | 'system-year';

export type DeskModuleSize = '1x1' | '2x1' | '2x2' | 'full';

export interface DeskModuleInstance {
  id: string;
  type: DeskModuleType;
  size: DeskModuleSize;
}

export interface DeskSpaceProfile {
  id: DeskDisplaySpaceId;
  label: string;
  activeTab: DeskCategoryTab;
  einkPaperMode: boolean;
  brightnessPct: number;
  modules: DeskModuleInstance[];
}

export type DeskSignaturePresetId =
  | 'command-center'
  | 'vestaboard-splitflap'
  | 'minimal-eink-exam';

export interface DeskDisplayPrefs extends WidgetPrefs {
  /** Legacy activeFace kept in sync with activeTab/einkPaperMode */
  activeFace: DeskDisplayFace;
  activeSpace: DeskDisplaySpaceId;
  activeTab: DeskCategoryTab;
  einkPaperMode: boolean;
  editLayoutMode: boolean;
  customizeDrawerOpen: boolean;

  /** 4 Flagship Clock Styles */
  flipStyle: FlipClockStyle;
  standbyColorMode: StandbyColorMode;
  clockFontFamily: ClockFontFamily;
  clockWeight: number; // 400..800
  clockWidthScale: number; // 0.85..1.25
  clockHeightScale: number; // 0.85..1.25
  clockRoundness: number; // 4..32 (px)
  clockAccentHex: string;

  /** Multi-Photo Smart Frame */
  photoLayout: PhotoFrameLayout;
  photoIntervalSec: 10 | 20 | 30;
  photoShowQuote: boolean;

  /** Edge Complications */
  showTopLeftNextBlock: boolean;
  showTopRightDate: boolean;
  showBottomLeftBattery: boolean;
  showBottomRightYearPct: boolean;

  /** Weather & Seasonal Effects */
  weatherCity: string;
  seasonalEffect: SeasonalEffectKind;

  /** OLED & Wake Lock */
  oledNightMode: boolean;
  nightTint: DeskNightTint;
  dayBrightnessPct: number;
  nightBrightnessPct: number;
  nightScheduleEnabled: boolean;
  nightStartHour: number;
  nightEndHour: number;
  chessboardSubpixelDim: boolean;
  wakeLockEnabled: boolean;

  /** Widget Rotator & Split-Flap */
  widgetRotatorEnabled: boolean;
  widgetRotatorSec: 15 | 30 | 60;
  activePreset: DeskSignaturePresetId | null;
  splitFlapAutoRotate: boolean;
  showMusicTicker: boolean;
  use24HourClock: boolean;
  showClockSeconds: boolean;
  hubLayout: DeskHubLayout;
  slideshowEnabled: boolean;
  slideshowIntervalSec: 30 | 60;
  sleepTimerMins: 0 | 15 | 30 | 60;
  scratchpadText: string;
  eyeRestReminderEnabled: boolean;
  tallyCount: number;

  /** Saved per-Space Modular Profiles */
  spaces: Record<DeskDisplaySpaceId, DeskSpaceProfile>;
}

const STORAGE_KEY = 'locus_desk_display_prefs_v3';

export const DEFAULT_SPACE_PROFILES: Record<DeskDisplaySpaceId, DeskSpaceProfile> = {
  study: {
    id: 'study',
    label: 'Study',
    activeTab: 'modular-grid',
    einkPaperMode: false,
    brightnessPct: 100,
    modules: [
      { id: 'mod-flip', type: 'flip-clock', size: '2x1' },
      { id: 'mod-exam', type: 'exam-countdown', size: '1x1' },
      { id: 'mod-tasks', type: 'today-tasks', size: '2x1' },
      { id: 'mod-heatmap', type: 'study-heatmap', size: '2x1' },
      { id: 'mod-sched', type: 'next-schedule', size: '1x1' },
      { id: 'mod-habits', type: 'habit-rings', size: '1x1' },
      { id: 'mod-cassette', type: 'cassette-lyrics', size: '2x1' },
      { id: 'mod-macros', type: 'routine-macros', size: '2x1' },
    ],
  },
  bedside: {
    id: 'bedside',
    label: 'Bedside',
    activeTab: 'clocks',
    einkPaperMode: false,
    brightnessPct: 62,
    modules: [
      { id: 'bed-clock', type: 'flip-clock', size: '2x2' },
      { id: 'bed-weather', type: 'weather-moon', size: '1x1' },
      { id: 'bed-quote', type: 'daily-quote', size: '1x1' },
      { id: 'bed-sched', type: 'next-schedule', size: '2x1' },
    ],
  },
  chill: {
    id: 'chill',
    label: 'Chill',
    activeTab: 'photo-frame',
    einkPaperMode: false,
    brightnessPct: 92,
    modules: [
      { id: 'chill-photo', type: 'photo-frame', size: '2x2' },
      { id: 'chill-habits', type: 'habit-rings', size: '1x1' },
      { id: 'chill-cassette', type: 'cassette-lyrics', size: '1x1' },
      { id: 'chill-weather', type: 'weather-moon', size: '2x1' },
    ],
  },
  'eink-paper': {
    id: 'eink-paper',
    label: 'E-Ink Paper',
    activeTab: 'modular-grid',
    einkPaperMode: true,
    brightnessPct: 95,
    modules: [
      { id: 'eink-clock', type: 'minimal-clock', size: '2x1' },
      { id: 'eink-exam', type: 'exam-countdown', size: '1x1' },
      { id: 'eink-sys', type: 'system-year', size: '1x1' },
      { id: 'eink-tasks', type: 'today-tasks', size: '2x1' },
      { id: 'eink-heatmap', type: 'study-heatmap', size: '2x1' },
      { id: 'eink-quote', type: 'daily-quote', size: 'full' },
    ],
  },
};

export const SIGNATURE_PRESET_MODULES: Record<
  DeskSignaturePresetId,
  { eink: boolean; modules: DeskModuleInstance[] }
> = {
  'command-center': {
    eink: false,
    modules: [
      { id: 'cc-1', type: 'flip-clock', size: '2x1' },
      { id: 'cc-2', type: 'exam-countdown', size: '1x1' },
      { id: 'cc-3', type: 'weather-moon', size: '1x1' },
      { id: 'cc-4', type: 'today-tasks', size: '2x1' },
      { id: 'cc-5', type: 'next-schedule', size: '1x1' },
      { id: 'cc-6', type: 'habit-rings', size: '1x1' },
      { id: 'cc-7', type: 'study-heatmap', size: '2x1' },
      { id: 'cc-8', type: 'cassette-lyrics', size: '2x1' },
      { id: 'cc-9', type: 'routine-macros', size: '2x1' },
      { id: 'cc-10', type: 'focus-stats', size: '2x1' },
    ],
  },
  'vestaboard-splitflap': {
    eink: false,
    modules: [
      { id: 'vb-1', type: 'flip-clock', size: 'full' },
      { id: 'vb-2', type: 'daily-quote', size: '2x1' },
      { id: 'vb-3', type: 'next-schedule', size: '1x1' },
      { id: 'vb-4', type: 'exam-countdown', size: '1x1' },
    ],
  },
  'minimal-eink-exam': {
    eink: true,
    modules: [
      { id: 'me-1', type: 'minimal-clock', size: '2x1' },
      { id: 'me-2', type: 'exam-countdown', size: '1x1' },
      { id: 'me-3', type: 'system-year', size: '1x1' },
      { id: 'me-4', type: 'today-tasks', size: '2x1' },
      { id: 'me-5', type: 'study-heatmap', size: '2x1' },
      { id: 'me-6', type: 'daily-quote', size: 'full' },
    ],
  },
};

export const VALID_CLOCK_STYLES: readonly FlipClockStyle[] = [
  'flip',
  'digital',
  'analog',
  'pomodoro',
];

const VALID_FACES: readonly DeskDisplayFace[] = ['hub', 'flip', 'splitflap', 'ticker'];

function normalizeFlipStyle(raw: string | undefined): FlipClockStyle {
  if (raw === 'flip' || raw === 'digital' || raw === 'analog' || raw === 'pomodoro') {
    return raw;
  }
  if (raw === 'lcd' || raw === 'full-date' || raw === 'pixel-crop' || raw === 'word') {
    return 'digital';
  }
  if (raw === 'solar' || raw === 'roman' || raw === 'vinyl') {
    return 'analog';
  }
  return 'flip';
}

const DEFAULT_PREFS: DeskDisplayPrefs = {
  ...widgetPrefs(),
  activeFace: 'flip',
  activeSpace: 'study',
  activeTab: 'clocks',
  einkPaperMode: false,
  editLayoutMode: false,
  customizeDrawerOpen: false,

  flipStyle: 'flip',
  standbyColorMode: 'accent',
  clockFontFamily: 'mono',
  clockWeight: 700,
  clockWidthScale: 1,
  clockHeightScale: 1,
  clockRoundness: 18,
  clockAccentHex: '#F5B971',

  photoLayout: 'duo-2',
  photoIntervalSec: 20,
  photoShowQuote: true,

  showTopLeftNextBlock: true,
  showTopRightDate: true,
  showBottomLeftBattery: true,
  showBottomRightYearPct: true,

  weatherCity: 'Tokyo',
  seasonalEffect: 'off',

  oledNightMode: false,
  nightTint: 'red',
  dayBrightnessPct: 100,
  nightBrightnessPct: 68,
  nightScheduleEnabled: false,
  nightStartHour: 22,
  nightEndHour: 6,
  chessboardSubpixelDim: true,
  wakeLockEnabled: true,

  widgetRotatorEnabled: false,
  widgetRotatorSec: 30,
  activePreset: null,
  splitFlapAutoRotate: true,
  showMusicTicker: true,
  use24HourClock: false,
  showClockSeconds: false,
  hubLayout: 'duo',
  slideshowEnabled: false,
  slideshowIntervalSec: 30,
  sleepTimerMins: 0,
  scratchpadText: '',
  eyeRestReminderEnabled: true,
  tallyCount: 0,

  spaces: DEFAULT_SPACE_PROFILES,
};

function loadPrefs(): DeskDisplayPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const parsed = safeJsonParse<Partial<DeskDisplayPrefs>>(
      window.localStorage.getItem(STORAGE_KEY) ??
        window.localStorage.getItem('locus_desk_display_prefs_v2') ??
        window.localStorage.getItem('locus_desk_display_prefs_v1'),
      {},
    );

    const sanitizeSpace = (
      spaceId: DeskDisplaySpaceId,
      candidate: DeskSpaceProfile | undefined,
    ): DeskSpaceProfile => {
      const def = DEFAULT_SPACE_PROFILES[spaceId];
      const filtered = candidate?.modules?.filter((m) => m.type !== 'lumi-visor') ?? [];
      if (!candidate || filtered.length === 0) return def;
      return { ...candidate, modules: filtered };
    };

    const mergedSpaces: Record<DeskDisplaySpaceId, DeskSpaceProfile> = {
      study: sanitizeSpace('study', parsed.spaces?.study),
      bedside: sanitizeSpace('bedside', parsed.spaces?.bedside),
      chill: sanitizeSpace('chill', parsed.spaces?.chill),
      'eink-paper': sanitizeSpace('eink-paper', parsed.spaces?.['eink-paper']),
    };

    const activeSpace: DeskDisplaySpaceId =
      parsed.activeSpace === 'study' ||
      parsed.activeSpace === 'bedside' ||
      parsed.activeSpace === 'chill'
        ? parsed.activeSpace
        : DEFAULT_PREFS.activeSpace;

    const activeTab: DeskCategoryTab = 'clocks';

    const rawFlipStyle = parsed.flipStyle as string | undefined;
    const flipStyle: FlipClockStyle = normalizeFlipStyle(rawFlipStyle);
    const standbyColorMode: StandbyColorMode =
      parsed.standbyColorMode === 'monochrome' ? 'monochrome' : 'accent';

    const activePreset: DeskSignaturePresetId | null = null;

    return {
      ...DEFAULT_PREFS,
      ...parsed,
      ...widgetPrefs(parsed),
      activeFace: VALID_FACES.includes(parsed.activeFace as DeskDisplayFace)
        ? (parsed.activeFace as DeskDisplayFace)
        : DEFAULT_PREFS.activeFace,
      activeSpace,
      activeTab,
      activePreset,
      standbyColorMode,
      showClockSeconds: Boolean(parsed.showClockSeconds),
      einkPaperMode: false,
      editLayoutMode: false,
      customizeDrawerOpen: false,
      flipStyle,
      nightTint: parsed.nightTint === 'amber' ? 'amber' : 'red',
      dayBrightnessPct:
        typeof parsed.dayBrightnessPct === 'number'
          ? Math.max(40, Math.min(100, Math.round(parsed.dayBrightnessPct)))
          : 100,
      nightBrightnessPct:
        typeof parsed.nightBrightnessPct === 'number' &&
        Number.isFinite(parsed.nightBrightnessPct)
          ? Math.max(35, Math.min(100, Math.round(parsed.nightBrightnessPct)))
          : DEFAULT_PREFS.nightBrightnessPct,
      scratchpadText:
        typeof parsed.scratchpadText === 'string' ? parsed.scratchpadText.slice(0, 600) : '',
      spaces: mergedSpaces,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(prefs: DeskDisplayPrefs): void {
  if (typeof window === 'undefined') return;
  debouncedStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

export interface DeskDisplayStoreState extends DeskDisplayPrefs {
  setWidgetPrefs: (patch: Partial<WidgetPrefs>) => void;
  sleepEndsAtMs: number;
  testFlipSignal: number;
  triggerTestFlip: () => void;
  setActiveFace: (face: DeskDisplayFace) => void;
  cycleFace: () => void;
  setActiveSpace: (space: DeskDisplaySpaceId) => void;
  setActiveTab: (tab: DeskCategoryTab) => void;
  setEinkPaperMode: (enabled: boolean) => void;
  toggleEinkPaperMode: () => void;
  setEditLayoutMode: (enabled: boolean) => void;
  setCustomizeDrawerOpen: (open: boolean) => void;

  /** Modular Widget Canvas Actions */
  addModuleToActiveSpace: (type: DeskModuleType, size?: DeskModuleSize) => void;
  removeModuleFromActiveSpace: (moduleId: string) => void;
  moveModuleInActiveSpace: (moduleId: string, delta: -1 | 1) => void;
  resizeModuleInActiveSpace: (moduleId: string, size: DeskModuleSize) => void;
  applySignaturePreset: (preset: DeskSignaturePresetId) => void;
  resetActiveSpaceModules: () => void;

  /** Clocks & Typography */
  setFlipStyle: (style: FlipClockStyle) => void;
  setStandbyColorMode: (mode: StandbyColorMode) => void;
  setClockFontFamily: (font: ClockFontFamily) => void;
  setClockWeight: (weight: number) => void;
  setClockWidthScale: (scale: number) => void;
  setClockHeightScale: (scale: number) => void;
  setClockRoundness: (px: number) => void;
  setClockAccentHex: (hex: string) => void;

  /** Photo Frame */
  setPhotoLayout: (layout: PhotoFrameLayout) => void;
  setPhotoIntervalSec: (sec: 10 | 20 | 30) => void;
  setPhotoShowQuote: (show: boolean) => void;

  /** Edge Complications, Weather & Seasons */
  setEdgeComplication: (
    key:
      | 'showTopLeftNextBlock'
      | 'showTopRightDate'
      | 'showBottomLeftBattery'
      | 'showBottomRightYearPct',
    enabled: boolean,
  ) => void;
  setWeatherCity: (city: string) => void;
  setSeasonalEffect: (effect: SeasonalEffectKind) => void;

  /** OLED & Wake Lock */
  setOledNightMode: (enabled: boolean) => void;
  toggleOledNightMode: () => void;
  setNightTint: (tint: DeskNightTint) => void;
  setDayBrightnessPct: (pct: number) => void;
  setNightBrightnessPct: (pct: number) => void;
  setNightScheduleEnabled: (enabled: boolean) => void;
  setNightScheduleHours: (startHour: number, endHour: number) => void;
  setChessboardSubpixelDim: (enabled: boolean) => void;
  setWakeLockEnabled: (enabled: boolean) => void;

  /** Rotator & General */
  setWidgetRotatorEnabled: (enabled: boolean) => void;
  setWidgetRotatorSec: (sec: 15 | 30 | 60) => void;
  setSplitFlapAutoRotate: (enabled: boolean) => void;
  setShowMusicTicker: (enabled: boolean) => void;
  setUse24HourClock: (enabled: boolean) => void;
  setShowClockSeconds: (enabled: boolean) => void;
  setHubLayout: (layout: DeskHubLayout) => void;
  setSlideshowEnabled: (enabled: boolean) => void;
  setSlideshowIntervalSec: (sec: 30 | 60) => void;
  setSleepTimerMins: (mins: 0 | 15 | 30 | 60) => void;
  setScratchpadText: (text: string) => void;
  setEyeRestReminderEnabled: (enabled: boolean) => void;
  setTallyCount: (count: number) => void;
}

const initial = loadPrefs();

export const useDeskDisplayStore = create<DeskDisplayStoreState>((set, get) => {
  const persist = () => {
    const s = get();
    savePrefs({
      activeFace: s.activeFace,
      activeSpace: s.activeSpace,
      activeTab: s.activeTab,
      einkPaperMode: s.einkPaperMode,
      editLayoutMode: false,
      customizeDrawerOpen: false,
      flipStyle: s.flipStyle,
      standbyColorMode: s.standbyColorMode,
      clockFontFamily: s.clockFontFamily,
      clockWeight: s.clockWeight,
      clockWidthScale: s.clockWidthScale,
      clockHeightScale: s.clockHeightScale,
      clockRoundness: s.clockRoundness,
      clockAccentHex: s.clockAccentHex,
      photoLayout: s.photoLayout,
      photoIntervalSec: s.photoIntervalSec,
      photoShowQuote: s.photoShowQuote,
      showTopLeftNextBlock: s.showTopLeftNextBlock,
      showTopRightDate: s.showTopRightDate,
      showBottomLeftBattery: s.showBottomLeftBattery,
      showBottomRightYearPct: s.showBottomRightYearPct,
      weatherCity: s.weatherCity,
      seasonalEffect: s.seasonalEffect,
      oledNightMode: s.oledNightMode,
      nightTint: s.nightTint,
      dayBrightnessPct: s.dayBrightnessPct,
      nightBrightnessPct: s.nightBrightnessPct,
      nightScheduleEnabled: s.nightScheduleEnabled,
      nightStartHour: s.nightStartHour,
      nightEndHour: s.nightEndHour,
      chessboardSubpixelDim: s.chessboardSubpixelDim,
      wakeLockEnabled: s.wakeLockEnabled,
      ...widgetPrefs(s),
      widgetRotatorEnabled: s.widgetRotatorEnabled,
      widgetRotatorSec: s.widgetRotatorSec,
      activePreset: s.activePreset,
      splitFlapAutoRotate: s.splitFlapAutoRotate,
      showMusicTicker: s.showMusicTicker,
      use24HourClock: s.use24HourClock,
      showClockSeconds: s.showClockSeconds,
      hubLayout: s.hubLayout,
      slideshowEnabled: s.slideshowEnabled,
      slideshowIntervalSec: s.slideshowIntervalSec,
      sleepTimerMins: s.sleepTimerMins,
      scratchpadText: s.scratchpadText,
      eyeRestReminderEnabled: s.eyeRestReminderEnabled,
      tallyCount: s.tallyCount,
      spaces: s.spaces,
    });
  };

  return {
    ...initial,
    setWidgetPrefs: (patch) => {
      set(widgetPrefs({ ...get(), ...patch }));
      persist();
    },
    sleepEndsAtMs: 0,
    testFlipSignal: 0,
    triggerTestFlip: () => set((s) => ({ testFlipSignal: s.testFlipSignal + 1 })),

    setActiveFace: (activeFace) => {
      const mappedTab: DeskCategoryTab =
        activeFace === 'flip'
          ? 'clocks'
          : activeFace === 'eink'
            ? 'modular-grid'
            : 'modular-grid';
      set({
        activeFace,
        activeTab: mappedTab,
        einkPaperMode: activeFace === 'eink',
      });
      persist();
    },

    cycleFace: () => {
      const tabs: DeskCategoryTab[] = ['clocks', 'photo-frame', 'modular-grid'];
      const idx = tabs.indexOf(get().activeTab);
      const nextTab = tabs[(idx + 1) % tabs.length] ?? 'modular-grid';
      set({ activeTab: nextTab });
      persist();
    },

    setActiveSpace: (activeSpace) => {
      const profile = get().spaces[activeSpace] ?? DEFAULT_SPACE_PROFILES[activeSpace];
      set({
        activeSpace,
        activeTab: profile.activeTab,
        einkPaperMode: profile.einkPaperMode,
      });
      persist();
    },

    setActiveTab: (activeTab) => {
      const s = get();
      const currSpace = s.spaces[s.activeSpace];
      set({
        activeTab,
        spaces: {
          ...s.spaces,
          [s.activeSpace]: {
            ...currSpace,
            activeTab,
          },
        },
      });
      persist();
    },

    setEinkPaperMode: (einkPaperMode) => {
      const s = get();
      const currSpace = s.spaces[s.activeSpace];
      set({
        einkPaperMode,
        spaces: {
          ...s.spaces,
          [s.activeSpace]: {
            ...currSpace,
            einkPaperMode,
          },
        },
      });
      persist();
    },

    toggleEinkPaperMode: () => {
      const next = !get().einkPaperMode;
      get().setEinkPaperMode(next);
    },

    setEditLayoutMode: (editLayoutMode) => set({ editLayoutMode }),
    setCustomizeDrawerOpen: (customizeDrawerOpen) => set({ customizeDrawerOpen }),

    addModuleToActiveSpace: (type, size = '1x1') => {
      const s = get();
      const currSpace = s.spaces[s.activeSpace];
      const newMod: DeskModuleInstance = {
        id: `mod-${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        type,
        size,
      };
      set({
        activeTab: 'modular-grid',
        spaces: {
          ...s.spaces,
          [s.activeSpace]: {
            ...currSpace,
            activeTab: 'modular-grid',
            modules: [...currSpace.modules, newMod],
          },
        },
      });
      persist();
    },

    removeModuleFromActiveSpace: (moduleId) => {
      const s = get();
      const currSpace = s.spaces[s.activeSpace];
      set({
        spaces: {
          ...s.spaces,
          [s.activeSpace]: {
            ...currSpace,
            modules: currSpace.modules.filter((m) => m.id !== moduleId),
          },
        },
      });
      persist();
    },

    moveModuleInActiveSpace: (moduleId, delta) => {
      const s = get();
      const currSpace = s.spaces[s.activeSpace];
      const list = [...currSpace.modules];
      const idx = list.findIndex((m) => m.id === moduleId);
      if (idx < 0) return;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= list.length) return;
      const [item] = list.splice(idx, 1);
      if (!item) return;
      list.splice(targetIdx, 0, item);
      set({
        spaces: {
          ...s.spaces,
          [s.activeSpace]: {
            ...currSpace,
            modules: list,
          },
        },
      });
      persist();
    },

    resizeModuleInActiveSpace: (moduleId, size) => {
      const s = get();
      const currSpace = s.spaces[s.activeSpace];
      set({
        spaces: {
          ...s.spaces,
          [s.activeSpace]: {
            ...currSpace,
            modules: currSpace.modules.map((m) => (m.id === moduleId ? { ...m, size } : m)),
          },
        },
      });
      persist();
    },

    applySignaturePreset: (preset) => {
      const s = get();
      const currSpace = s.spaces[s.activeSpace];
      const spec = SIGNATURE_PRESET_MODULES[preset];
      set({
        activeTab: 'modular-grid',
        activePreset: preset,
        einkPaperMode: spec.eink,
        spaces: {
          ...s.spaces,
          [s.activeSpace]: {
            ...currSpace,
            activeTab: 'modular-grid',
            einkPaperMode: spec.eink,
            modules: spec.modules.map((m) => ({ ...m })),
          },
        },
      });
      persist();
    },

    resetActiveSpaceModules: () => {
      const s = get();
      const def = DEFAULT_SPACE_PROFILES[s.activeSpace];
      set({
        einkPaperMode: def.einkPaperMode,
        spaces: {
          ...s.spaces,
          [s.activeSpace]: {
            ...def,
            modules: def.modules.map((m) => ({ ...m })),
          },
        },
      });
      persist();
    },

    setFlipStyle: (flipStyle) => {
      set({ flipStyle });
      persist();
    },
    setStandbyColorMode: (standbyColorMode) => {
      set({ standbyColorMode });
      persist();
    },
    setClockFontFamily: (clockFontFamily) => {
      set({ clockFontFamily });
      persist();
    },
    setClockWeight: (weight) => {
      set({ clockWeight: Math.max(400, Math.min(800, Math.round(weight / 100) * 100)) });
      persist();
    },
    setClockWidthScale: (scale) => {
      set({ clockWidthScale: Math.max(0.85, Math.min(1.25, Math.round(scale * 100) / 100)) });
      persist();
    },
    setClockHeightScale: (scale) => {
      set({ clockHeightScale: Math.max(0.85, Math.min(1.25, Math.round(scale * 100) / 100)) });
      persist();
    },
    setClockRoundness: (px) => {
      set({ clockRoundness: Math.max(4, Math.min(32, Math.round(px))) });
      persist();
    },
    setClockAccentHex: (clockAccentHex) => {
      if (/^#[0-9a-fA-F]{6}$/.test(clockAccentHex)) {
        set({ clockAccentHex });
        persist();
      }
    },

    setPhotoLayout: (photoLayout) => {
      set({ photoLayout });
      persist();
    },
    setPhotoIntervalSec: (photoIntervalSec) => {
      set({ photoIntervalSec });
      persist();
    },
    setPhotoShowQuote: (photoShowQuote) => {
      set({ photoShowQuote });
      persist();
    },

    setEdgeComplication: (key, enabled) => {
      set({ [key]: enabled } as Partial<DeskDisplayStoreState>);
      persist();
    },
    setWeatherCity: (weatherCity) => {
      set({ weatherCity: weatherCity.trim().slice(0, 36) || 'Tokyo' });
      persist();
    },
    setSeasonalEffect: (seasonalEffect) => {
      set({ seasonalEffect });
      persist();
    },

    setOledNightMode: (oledNightMode) => {
      set({ oledNightMode });
      persist();
    },
    toggleOledNightMode: () => {
      set((s) => ({ oledNightMode: !s.oledNightMode }));
      persist();
    },
    setNightTint: (nightTint) => {
      set({ nightTint });
      persist();
    },
    setDayBrightnessPct: (pct) => {
      set({ dayBrightnessPct: Math.max(40, Math.min(100, Math.round(pct))) });
      persist();
    },
    setNightBrightnessPct: (pct) => {
      const clamped = Math.max(35, Math.min(100, Math.round(pct)));
      set({ nightBrightnessPct: clamped });
      persist();
    },
    setNightScheduleEnabled: (nightScheduleEnabled) => {
      set({ nightScheduleEnabled });
      persist();
    },
    setNightScheduleHours: (nightStartHour, nightEndHour) => {
      set({
        nightStartHour: Math.max(0, Math.min(23, Math.round(nightStartHour))),
        nightEndHour: Math.max(0, Math.min(23, Math.round(nightEndHour))),
      });
      persist();
    },
    setChessboardSubpixelDim: (chessboardSubpixelDim) => {
      set({ chessboardSubpixelDim });
      persist();
    },
    setWakeLockEnabled: (wakeLockEnabled) => {
      set({ wakeLockEnabled });
      persist();
    },

    setWidgetRotatorEnabled: (widgetRotatorEnabled) => {
      set({ widgetRotatorEnabled });
      persist();
    },
    setWidgetRotatorSec: (widgetRotatorSec) => {
      set({ widgetRotatorSec });
      persist();
    },
    setSplitFlapAutoRotate: (splitFlapAutoRotate) => {
      set({ splitFlapAutoRotate });
      persist();
    },
    setShowMusicTicker: (showMusicTicker) => {
      set({ showMusicTicker });
      persist();
    },
    setUse24HourClock: (use24HourClock) => {
      set({ use24HourClock });
      persist();
    },
    setShowClockSeconds: (showClockSeconds) => {
      set({ showClockSeconds });
      persist();
    },
    setHubLayout: (hubLayout) => {
      set({ hubLayout });
      persist();
    },
    setSlideshowEnabled: (slideshowEnabled) => {
      set({ slideshowEnabled });
      persist();
    },
    setSlideshowIntervalSec: (slideshowIntervalSec) => {
      set({ slideshowIntervalSec });
      persist();
    },
    setSleepTimerMins: (sleepTimerMins) => {
      set({
        sleepTimerMins,
        sleepEndsAtMs: sleepTimerMins > 0 ? Date.now() + sleepTimerMins * 60_000 : 0,
      });
      persist();
    },
    setScratchpadText: (scratchpadText) => {
      set({ scratchpadText: scratchpadText.slice(0, 600) });
      persist();
    },
    setEyeRestReminderEnabled: (eyeRestReminderEnabled) => {
      set({ eyeRestReminderEnabled });
      persist();
    },
    setTallyCount: (tallyCount) => {
      set({ tallyCount });
      persist();
    },
  };
});
