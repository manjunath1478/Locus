export type CountdownUrgency = 'neutral' | 'accent' | 'urgent' | 'passed';

export type CountdownStickerStyle = 'matte-sticker';

export type CountdownStickerIcon =
  | 'GraduationCap'
  | 'Trophy'
  | 'Flame'
  | 'Rocket'
  | 'BookOpen'
  | 'Calendar'
  | 'Star'
  | 'Target';

export const displayStyles = {
  'deadline-dots': 'Deadline Dots',
  'readiness-ring': 'Readiness Ring',
  'split-flap': 'Split Flap',
  'milestone-bar': 'Milestones',
} as const;
export type CountdownDisplayStyle = keyof typeof displayStyles;
export interface CountdownDisplayMeta {
  displayStyle?: CountdownDisplayStyle;
  totalSpanDays?: number;
  linkedBatchId?: string | null;
  customLabel?: string;
}
export function normalizeDisplay(meta: CountdownDisplayMeta) {
  return {
    displayStyle:
      meta.displayStyle && Object.hasOwn(displayStyles, meta.displayStyle)
        ? meta.displayStyle
        : ('deadline-dots' as const),
    totalSpanDays: Number.isFinite(meta.totalSpanDays)
      ? Math.min(3650, Math.max(1, Math.round(meta.totalSpanDays!)))
      : 30,
    linkedBatchId: typeof meta.linkedBatchId === 'string' ? meta.linkedBatchId : null,
    customLabel: typeof meta.customLabel === 'string' ? meta.customLabel.slice(0, 64) : '',
  };
}
export function resolveCountdownUrgency(daysLeft: number) {
  return daysLeft <= 3 ? 'urgent' : daysLeft <= 14 ? 'steady' : 'calm';
}
export function readinessPercent(completed: number, total: number) {
  return total > 0 ? Math.round(100 * Math.min(1, Math.max(0, completed / total))) : 0;
}
export interface CountdownStickerMeta extends CountdownDisplayMeta {
  style: CountdownStickerStyle;
  icon: CountdownStickerIcon;
}

export interface CountdownStickerStyleOption {
  id: CountdownStickerStyle;
  label: string;
  shortLabel: string;
}

export const COUNTDOWN_STICKER_STYLES: readonly CountdownStickerStyleOption[] = [
  { id: 'matte-sticker', label: 'Square Sticker', shortLabel: 'Sticker' },
] as const;

export function normalizeCountdownStickerStyle(_raw?: string | null): CountdownStickerStyle {
  return 'matte-sticker';
}

export const COUNTDOWN_STICKER_ICONS: readonly CountdownStickerIcon[] = [
  'GraduationCap',
  'Trophy',
  'Flame',
  'Rocket',
  'BookOpen',
  'Calendar',
  'Star',
  'Target',
] as const;

export interface CountdownMatteAccent {
  id: 'amber' | 'rose' | 'sage' | 'indigo' | 'cyan' | 'slate';
  label: string;
  hex: string;
  washLight: string;
  washDark: string;
  borderLight: string;
  borderDark: string;
  inkLight: string;
  inkDark: string;
}

export const COUNTDOWN_MATTE_ACCENTS: readonly CountdownMatteAccent[] = [
  {
    id: 'amber',
    label: 'Amber',
    hex: '#C98A2E',
    washLight: 'rgba(201, 138, 46, 0.11)',
    washDark: 'rgba(201, 138, 46, 0.14)',
    borderLight: 'rgba(201, 138, 46, 0.34)',
    borderDark: 'rgba(217, 159, 73, 0.32)',
    inkLight: '#854D0E',
    inkDark: '#F3C97A',
  },
  {
    id: 'rose',
    label: 'Rose',
    hex: '#C85A6B',
    washLight: 'rgba(200, 90, 107, 0.11)',
    washDark: 'rgba(200, 90, 107, 0.14)',
    borderLight: 'rgba(200, 90, 107, 0.34)',
    borderDark: 'rgba(225, 118, 134, 0.32)',
    inkLight: '#881337',
    inkDark: '#F4A2AE',
  },
  {
    id: 'sage',
    label: 'Sage',
    hex: '#4D8B6F',
    washLight: 'rgba(77, 139, 111, 0.11)',
    washDark: 'rgba(77, 139, 111, 0.14)',
    borderLight: 'rgba(77, 139, 111, 0.34)',
    borderDark: 'rgba(105, 168, 139, 0.32)',
    inkLight: '#14532D',
    inkDark: '#9AD4B7',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    hex: '#6366F1',
    washLight: 'rgba(99, 102, 241, 0.1)',
    washDark: 'rgba(99, 102, 241, 0.15)',
    borderLight: 'rgba(99, 102, 241, 0.32)',
    borderDark: 'rgba(129, 140, 248, 0.34)',
    inkLight: '#3730A3',
    inkDark: '#B5B8FA',
  },
  {
    id: 'cyan',
    label: 'Cyan',
    hex: '#2B8EA8',
    washLight: 'rgba(43, 142, 168, 0.11)',
    washDark: 'rgba(43, 142, 168, 0.15)',
    borderLight: 'rgba(43, 142, 168, 0.34)',
    borderDark: 'rgba(76, 173, 198, 0.32)',
    inkLight: '#155E75',
    inkDark: '#8ED5E8',
  },
  {
    id: 'slate',
    label: 'Slate',
    hex: '#64748B',
    washLight: 'rgba(100, 116, 139, 0.1)',
    washDark: 'rgba(148, 163, 184, 0.12)',
    borderLight: 'rgba(100, 116, 139, 0.3)',
    borderDark: 'rgba(148, 163, 184, 0.28)',
    inkLight: '#334155',
    inkDark: '#CBD5E1',
  },
] as const;

export function resolveCountdownAccent(colorToken?: string | null): CountdownMatteAccent {
  const normalized = (colorToken ?? '').trim().toLowerCase();
  const exact = COUNTDOWN_MATTE_ACCENTS.find(
    (a) => a.hex.toLowerCase() === normalized || a.id === normalized,
  );
  if (exact) return exact;

  // Map legacy hex swatches gracefully to calm matte equivalents
  if (normalized === '#8b5cf6') return COUNTDOWN_MATTE_ACCENTS[3]; // Indigo
  if (normalized === '#00d4ff') return COUNTDOWN_MATTE_ACCENTS[4]; // Cyan
  if (normalized === '#f43f5e') return COUNTDOWN_MATTE_ACCENTS[1]; // Rose
  if (normalized === '#10b981') return COUNTDOWN_MATTE_ACCENTS[2]; // Sage
  if (normalized === '#f59e0b') return COUNTDOWN_MATTE_ACCENTS[0]; // Amber
  return COUNTDOWN_MATTE_ACCENTS[3];
}

export function getDefaultStickerMetaForIndex(index: number): CountdownStickerMeta {
  const icons: readonly CountdownStickerIcon[] = [
    'GraduationCap',
    'BookOpen',
    'Flame',
    'Trophy',
  ];
  const safeIdx = Math.abs(index);
  return {
    style: 'matte-sticker',
    icon: icons[safeIdx % icons.length]!,
  };
}

export interface CountdownSnapshot {
  days: number;
  hours: number;
  minutes: number;
  totalMs: number;
  isPast: boolean;
  urgency: CountdownUrgency;
  progressPct: number;
  compactLabel: string;
  paddedDays: string;
  paddedHours: string;
  paddedMinutes: string;
}

export interface CountdownLike {
  id: string;
  workspace_id: string | null;
  title: string;
  target_date: string;
  is_pinned: boolean;
  created_at: string;
}

const MS_MINUTE = 60 * 1000;
const MS_HOUR = 60 * MS_MINUTE;
const MS_DAY = 24 * MS_HOUR;

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function computeCountdownSnapshot(
  targetIso: string,
  createdIso: string | null | undefined,
  nowMs: number = Date.now(),
): CountdownSnapshot {
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      totalMs: 0,
      isPast: true,
      urgency: 'passed',
      progressPct: 100,
      compactLabel: 'Done',
      paddedDays: '00',
      paddedHours: '00',
      paddedMinutes: '00',
    };
  }

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      totalMs: 0,
      isPast: true,
      urgency: 'passed',
      progressPct: 100,
      compactLabel: 'Now',
      paddedDays: '00',
      paddedHours: '00',
      paddedMinutes: '00',
    };
  }

  const days = Math.floor(diffMs / MS_DAY);
  const hours = Math.floor((diffMs % MS_DAY) / MS_HOUR);
  const minutes = Math.floor((diffMs % MS_HOUR) / MS_MINUTE);

  let urgency: CountdownUrgency = 'neutral';
  if (diffMs < 72 * MS_HOUR) {
    urgency = 'urgent';
  } else if (diffMs <= 14 * MS_DAY) {
    urgency = 'accent';
  }

  // Progress bar from created date to target date (fallback window: 30 days)
  const parsedCreated = createdIso ? Date.parse(createdIso) : NaN;
  const startMs =
    Number.isFinite(parsedCreated) && parsedCreated < targetMs
      ? parsedCreated
      : targetMs - 30 * MS_DAY;
  const totalSpan = Math.max(MS_HOUR, targetMs - startMs);
  const elapsed = Math.max(0, nowMs - startMs);
  const progressPct = Math.max(4, Math.min(100, Math.round((elapsed / totalSpan) * 100)));

  let compactLabel: string;
  if (days > 0) {
    compactLabel = hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  } else if (hours > 0) {
    compactLabel = minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  } else {
    compactLabel = `${Math.max(1, minutes)}m`;
  }

  return {
    days,
    hours,
    minutes,
    totalMs: diffMs,
    isPast: false,
    urgency,
    progressPct,
    compactLabel,
    paddedDays: pad2(days),
    paddedHours: pad2(hours),
    paddedMinutes: pad2(minutes),
  };
}

export function pickPrimaryCountdown<T extends CountdownLike>(
  items: readonly T[],
  activeWorkspaceId: string,
  nowMs: number = Date.now(),
): T | null {
  if (items.length === 0) return null;

  const scoped =
    activeWorkspaceId === 'all'
      ? [...items]
      : items.filter((item) => !item.workspace_id || item.workspace_id === activeWorkspaceId);

  const pool = scoped.length > 0 ? scoped : [...items];
  const upcoming = pool.filter((item) => {
    const t = Date.parse(item.target_date);
    return Number.isFinite(t) && t > nowMs;
  });

  const candidates = upcoming.length > 0 ? upcoming : pool;
  const pinned = candidates.filter((item) => item.is_pinned);
  const list = pinned.length > 0 ? pinned : candidates;

  return (
    [...list].sort((a, b) => Date.parse(a.target_date) - Date.parse(b.target_date))[0] ?? null
  );
}
