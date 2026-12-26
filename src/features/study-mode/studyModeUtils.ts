import type { PomodoroModeId } from '@/lib/musicUtils';
import { parseYouTubeInput } from '@/lib/youtube';

export type StudyModuleId =
  | 'batchify'
  | 'library'
  | 'tools'
  | 'tasks'
  | 'ai-studio'
  | 'music'
  | 'revision'
  | 'analytics';

export interface StudyModuleMeta {
  id: StudyModuleId;
  label: string;
  shortLabel: string;
  description: string;
}

export const STUDY_MODULES: readonly StudyModuleMeta[] = [
  {
    id: 'batchify',
    label: 'Batchify',
    shortLabel: 'Batchify',
    description: 'Courses & Video Player',
  },
  {
    id: 'library',
    label: 'Library',
    shortLabel: 'Library',
    description: 'Notes, PDF Studio & Video Folders',
  },
  {
    id: 'tools',
    label: 'Tools',
    shortLabel: 'Tools',
    description: 'Flashcards, Quizzes, Mind Maps & Formula Sheets',
  },
  {
    id: 'tasks',
    label: 'Tasks & Walls',
    shortLabel: 'Tasks & Walls',
    description: 'Kanban & Sticky Walls',
  },
  {
    id: 'ai-studio',
    label: 'AI Studio',
    shortLabel: 'AI Studio',
    description: 'OpenCode AI Playground & Tutor',
  },
  {
    id: 'music',
    label: 'Music',
    shortLabel: 'Music',
    description: 'Built-in LOCUS Playlists & Soundscapes',
  },
  {
    id: 'revision',
    label: 'Revision',
    shortLabel: 'Revision',
    description: 'Exam Revision Queue',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    shortLabel: 'Analytics',
    description: 'Study Stats',
  },
] as const;

export const STUDY_MODULE_MAP: Record<StudyModuleId, StudyModuleMeta> = {
  batchify: STUDY_MODULES[0],
  library: STUDY_MODULES[1],
  tools: STUDY_MODULES[2],
  tasks: STUDY_MODULES[3],
  'ai-studio': STUDY_MODULES[4],
  music: STUDY_MODULES[5],
  revision: STUDY_MODULES[6],
  analytics: STUDY_MODULES[7],
};

export const DEFAULT_STUDY_ALLOWLIST: StudyModuleId[] = [
  'library',
  'tools',
  'tasks',
  'music',
  'revision',
];

export type ClockStyleId =
  | 'minimal-tabular'
  | 'editorial-serif'
  | 'mechanical-flip'
  | 'orbital-halo';

export interface ClockStyleMeta {
  id: ClockStyleId;
  label: string;
  shortLabel: string;
}

export const CLOCK_STYLES: readonly ClockStyleMeta[] = [
  { id: 'minimal-tabular', label: 'Minimal Tabular', shortLabel: 'Minimal' },
  { id: 'editorial-serif', label: 'Editorial Serif', shortLabel: 'Serif' },
  { id: 'mechanical-flip', label: 'Mechanical Flip-Clock', shortLabel: 'Flip' },
  { id: 'orbital-halo', label: 'Orbital Halo Ring', shortLabel: 'Halo' },
] as const;

export type StudyWorldId =
  | 'canvas'
  | 'starlight-dusk'
  | 'tokyo-rain'
  | 'warm-hearth'
  | 'quiet-horizon'
  | 'custom-upload'
  | 'youtube-loop';

export interface StudyWorldMeta {
  id: Exclude<StudyWorldId, 'custom-upload' | 'youtube-loop'>;
  label: string;
  subtitle: string;
  darkBackground: string;
  lightBackground: string;
  accentTint: string;
}

export const BUILTIN_STUDY_WORLDS: readonly StudyWorldMeta[] = [
  {
    id: 'canvas',
    label: 'Pure Theme Canvas',
    subtitle: 'Pure OLED Void / Crisp Light respecting your active LOCUS theme',
    darkBackground: 'transparent',
    lightBackground: 'transparent',
    accentTint: 'var(--accent-primary)',
  },
  {
    id: 'starlight-dusk',
    label: 'Starlight Dusk',
    subtitle: 'Quiet midnight indigo firmament with subtle atmospheric depth',
    darkBackground:
      'radial-gradient(ellipse 80% 60% at 50% 15%, rgba(30, 41, 82, 0.72), transparent 68%), radial-gradient(ellipse 70% 50% at 85% 90%, rgba(17, 24, 39, 0.85), #030408)',
    lightBackground:
      'radial-gradient(ellipse 80% 60% at 50% 15%, rgba(219, 234, 254, 0.75), transparent 68%), linear-gradient(180deg, #F8FAFC 0%, #EEF2FF 100%)',
    accentTint: '#6366F1',
  },
  {
    id: 'tokyo-rain',
    label: 'Rainy Night Desk',
    subtitle: 'Cool slate twilight washed in soft city-sky reflection',
    darkBackground:
      'radial-gradient(ellipse 68% 58% at 22% 20%, rgba(14, 116, 144, 0.34), transparent 65%), radial-gradient(ellipse 65% 55% at 80% 80%, rgba(15, 23, 42, 0.92), #020409)',
    lightBackground:
      'radial-gradient(ellipse 68% 58% at 22% 20%, rgba(207, 250, 254, 0.8), transparent 65%), linear-gradient(180deg, #F8FAFC 0%, #ECFEFF 100%)',
    accentTint: '#06B6D4',
  },
  {
    id: 'warm-hearth',
    label: 'Lantern Study',
    subtitle: 'Warm library ember glow grounded in quiet charcoal',
    darkBackground:
      'radial-gradient(ellipse 64% 52% at 50% 85%, rgba(180, 83, 9, 0.32), transparent 68%), radial-gradient(ellipse 80% 60% at 50% 15%, rgba(24, 18, 14, 0.85), #050302)',
    lightBackground:
      'radial-gradient(ellipse 70% 60% at 50% 85%, rgba(254, 243, 199, 0.78), transparent 68%), linear-gradient(180deg, #FFFBEB 0%, #F8FAFC 100%)',
    accentTint: '#D97706',
  },
  {
    id: 'quiet-horizon',
    label: 'Alpine Mist',
    subtitle: 'Clear monochrome slate gradient built for long reading blocks',
    darkBackground:
      'radial-gradient(ellipse 75% 50% at 50% 0%, rgba(71, 85, 105, 0.34), transparent 72%), linear-gradient(180deg, #06080D 0%, #000000 100%)',
    lightBackground:
      'radial-gradient(ellipse 75% 50% at 50% 0%, rgba(226, 232, 240, 0.75), transparent 72%), linear-gradient(180deg, #FFFFFF 0%, #F1F5F9 100%)',
    accentTint: '#64748B',
  },
] as const;

export type IntentionSourceType = 'custom' | 'task' | 'lecture';

export interface StudyModeConfig {
  workspaceId: string | null;
  intentionTitle: string;
  intentionSource: IntentionSourceType;
  intentionRefId: string | null;
  allowlist: StudyModuleId[];
  strictGuard: boolean;
  clockStyle: ClockStyleId;
  backdropMode: StudyWorldId;
  customBackdropId: string | null;
  youtubeLoopId: string | null;
  backdropDim: number;
  backdropBlur: number;
  backdropGrain: number;
  sidePanelWidth: number;
}

export const SIDE_PANEL_DEFAULT_WIDTH = 390;
export const SIDE_PANEL_MIN_WIDTH = 360;
export const SIDE_PANEL_MAX_WIDTH = 780;
export const SIDE_PANEL_PHONE_PRESET_WIDTH = 390;
export const SIDE_PANEL_TABLET_PRESET_WIDTH = 680;
export const HOLD_TO_EXIT_DURATION_MS = 3500;

export const STUDY_MODE_CONFIG_STORAGE_KEY = 'locus_study_mode_config_v2';

export function getDefaultStudyModeConfig(): StudyModeConfig {
  return {
    workspaceId: null,
    intentionTitle: 'Deep Focus Session',
    intentionSource: 'custom',
    intentionRefId: null,
    allowlist: [...DEFAULT_STUDY_ALLOWLIST],
    strictGuard: true,
    clockStyle: 'minimal-tabular',
    backdropMode: 'canvas',
    customBackdropId: null,
    youtubeLoopId: null,
    backdropDim: 48,
    backdropBlur: 4,
    backdropGrain: 16,
    sidePanelWidth: SIDE_PANEL_DEFAULT_WIDTH,
  };
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function clampSidePanelWidth(
  requestedWidth: number,
  viewportWidth = 1440,
): number {
  // Never let panel exceed viewportWidth - 360px on narrower desktop screens
  const safeMax = Math.max(
    SIDE_PANEL_MIN_WIDTH,
    Math.min(SIDE_PANEL_MAX_WIDTH, Math.floor(viewportWidth - 360)),
  );
  return Math.round(clampNumber(requestedWidth, SIDE_PANEL_MIN_WIDTH, safeMax));
}

export function sanitizeAllowlist(input: unknown): StudyModuleId[] {
  if (!Array.isArray(input)) {
    return [...DEFAULT_STUDY_ALLOWLIST];
  }
  const validIds = new Set<StudyModuleId>(STUDY_MODULES.map((m) => m.id));
  const out: StudyModuleId[] = [];
  for (const raw of input) {
    if (typeof raw === 'string' && validIds.has(raw as StudyModuleId)) {
      const id = raw as StudyModuleId;
      if (!out.includes(id)) {
        out.push(id);
      }
    }
  }
  return out;
}

export function toggleAllowlistModule(
  allowlist: readonly StudyModuleId[],
  moduleId: StudyModuleId,
): StudyModuleId[] {
  if (allowlist.includes(moduleId)) {
    return allowlist.filter((id) => id !== moduleId);
  }
  return [...allowlist, moduleId];
}

export function isModuleAllowed(
  allowlist: readonly StudyModuleId[],
  strictGuard: boolean,
  moduleId: StudyModuleId,
): boolean {
  if (!strictGuard) {
    return true;
  }
  return allowlist.includes(moduleId);
}

export function computeFocusIntegrity(
  tabSwitchCount: number,
  elapsedFocusSec: number,
): number {
  const switches = Math.max(0, Math.floor(tabSwitchCount));
  if (switches === 0) return 100;
  // Longer focus blocks absorb minor context checks more gently than short sprints
  const penaltyPerSwitch = elapsedFocusSec >= 20 * 60 ? 5 : 8;
  return Math.max(20, Math.min(100, Math.round(100 - switches * penaltyPerSwitch)));
}

export function computeHoldProgress(
  elapsedMs: number,
  durationMs = HOLD_TO_EXIT_DURATION_MS,
): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 1;
  return Math.max(0, Math.min(1, elapsedMs / durationMs));
}

export function parseYouTubeAmbientLoop(
  rawUrl: string,
): { ok: true; videoId: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a YouTube video URL or 11-character ID.' };
  }
  const parsed = parseYouTubeInput(trimmed);
  if (parsed.isValid && parsed.videoId) {
    return { ok: true, videoId: parsed.videoId };
  }
  return {
    ok: false,
    error: 'Please enter a valid YouTube watch link or 11-character video ID.',
  };
}

export function loadStudyModeConfig(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): StudyModeConfig {
  const defaults = getDefaultStudyModeConfig();
  if (!storage) return defaults;

  try {
    const raw = storage.getItem(STUDY_MODE_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StudyModeConfig>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const validClockIds = new Set<ClockStyleId>(CLOCK_STYLES.map((c) => c.id));
    const validBackdropModes = new Set<StudyWorldId>([
      ...BUILTIN_STUDY_WORLDS.map((w) => w.id),
      'custom-upload',
      'youtube-loop',
    ]);

    return {
      workspaceId:
        typeof parsed.workspaceId === 'string' && parsed.workspaceId.trim()
          ? parsed.workspaceId
          : null,
      intentionTitle:
        typeof parsed.intentionTitle === 'string' && parsed.intentionTitle.trim()
          ? parsed.intentionTitle.trim().slice(0, 140)
          : defaults.intentionTitle,
      intentionSource:
        parsed.intentionSource === 'task' ||
        parsed.intentionSource === 'lecture' ||
        parsed.intentionSource === 'custom'
          ? parsed.intentionSource
          : 'custom',
      intentionRefId:
        typeof parsed.intentionRefId === 'string' ? parsed.intentionRefId : null,
      allowlist: sanitizeAllowlist(parsed.allowlist),
      strictGuard:
        typeof parsed.strictGuard === 'boolean'
          ? parsed.strictGuard
          : defaults.strictGuard,
      clockStyle:
        parsed.clockStyle && validClockIds.has(parsed.clockStyle)
          ? parsed.clockStyle
          : defaults.clockStyle,
      backdropMode:
        parsed.backdropMode && validBackdropModes.has(parsed.backdropMode)
          ? parsed.backdropMode
          : defaults.backdropMode,
      customBackdropId:
        typeof parsed.customBackdropId === 'string'
          ? parsed.customBackdropId
          : null,
      youtubeLoopId:
        typeof parsed.youtubeLoopId === 'string' &&
        /^[a-zA-Z0-9_-]{11}$/.test(parsed.youtubeLoopId)
          ? parsed.youtubeLoopId
          : null,
      backdropDim: clampNumber(
        typeof parsed.backdropDim === 'number'
          ? parsed.backdropDim
          : defaults.backdropDim,
        0,
        92,
      ),
      backdropBlur: clampNumber(
        typeof parsed.backdropBlur === 'number'
          ? parsed.backdropBlur
          : defaults.backdropBlur,
        0,
        20,
      ),
      backdropGrain: clampNumber(
        typeof parsed.backdropGrain === 'number'
          ? parsed.backdropGrain
          : defaults.backdropGrain,
        0,
        80,
      ),
      sidePanelWidth: clampSidePanelWidth(
        typeof parsed.sidePanelWidth === 'number'
          ? parsed.sidePanelWidth
          : defaults.sidePanelWidth,
      ),
    };
  } catch {
    return defaults;
  }
}

export function saveStudyModeConfig(
  config: StudyModeConfig,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(STUDY_MODE_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function formatStopwatchClock(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface SessionDebriefSummary {
  workspaceName: string;
  intentionTitle: string;
  modeLabel: string;
  focusedMinutes: number;
  plannedMinutes?: number;
  completedFully?: boolean;
  summaryLabel?: string;
  integrityPercent: number;
  tabSwitches: number;
  completedAtIso: string;
  modeId: PomodoroModeId;
}

export function buildSessionDebriefMarkdown(
  summary: SessionDebriefSummary,
): { title: string; content: string } {
  const dateLabel = summary.completedAtIso.slice(0, 10);
  const title = `Focus Debrief · ${summary.intentionTitle.slice(0, 56)}`;
  const timeText =
    summary.summaryLabel ??
    (summary.completedFully === false && summary.plannedMinutes
      ? `${summary.focusedMinutes}m of ${summary.plannedMinutes}m focused — Ended early`
      : `${summary.focusedMinutes} min`);
  const content = [
    `# ${summary.intentionTitle}`,
    '',
    `- **Workspace:** ${summary.workspaceName}`,
    `- **Session Mode:** ${summary.modeLabel}`,
    `- **Time Focused:** ${timeText}`,
    `- **Focus Integrity:** ${summary.integrityPercent}% (${summary.tabSwitches} tab ${summary.tabSwitches === 1 ? 'switch' : 'switches'})`,
    `- **Completed:** ${dateLabel}`,
    '',
    '## Key Takeaways',
    '- ',
  ].join('\n');
  return { title, content };
}
