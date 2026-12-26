export type StickyPaperColor =
  | 'yellow'
  | 'pink'
  | 'blue'
  | 'green'
  | 'orange'
  | 'purple';

export type StickyFontId =
  | 'caveat'
  | 'architects'
  | 'kalam'
  | 'patrick'
  | 'lora'
  | 'mono'
  | 'sans';

export type StickyPriority = 'Low' | 'Medium' | 'High';

export type BoardViewMode = 'kanban' | 'sticky-walls';

export interface WallStickyNote {
  id: string;
  text: string;
  color: StickyPaperColor;
  textColor?: string;
  x: number;
  y: number;
  priority: StickyPriority;
  pinned: boolean;
  pinnedToDashboard?: boolean;
  fontFamily: StickyFontId;
  zIndex: number;
  rotation: number;
  createdAt?: number;
}

export type StickyThreadColor = 'red' | 'gold' | 'slate' | 'sage' | 'indigo';

export interface StickyThread {
  id: string;
  workspaceId: string;
  fromNoteId: string;
  toNoteId: string;
  color: StickyThreadColor;
  label?: string;
  createdAt: string;
}

export interface StickyThreadColorMeta {
  id: StickyThreadColor;
  label: string;
  hex: string;
  pillBg: string;
  pillText: string;
}

export const STICKY_THREAD_COLORS: readonly StickyThreadColorMeta[] = [
  {
    id: 'red',
    label: 'Corkboard Red',
    hex: '#C84B4B',
    pillBg: '#2B1616',
    pillText: '#FCA5A5',
  },
  {
    id: 'gold',
    label: 'Warm Gold',
    hex: '#C99A3B',
    pillBg: '#2B2212',
    pillText: '#FDE68A',
  },
  {
    id: 'slate',
    label: 'Charcoal Slate',
    hex: '#64748B',
    pillBg: '#1E242E',
    pillText: '#CBD5E1',
  },
  {
    id: 'sage',
    label: 'Sage Moss',
    hex: '#5B8A72',
    pillBg: '#16261E',
    pillText: '#A7F3D0',
  },
  {
    id: 'indigo',
    label: 'Muted Indigo',
    hex: '#6366F1',
    pillBg: '#1B1C36',
    pillText: '#C7D2FE',
  },
] as const;

export const STICKY_THREAD_COLOR_MAP: Record<
  StickyThreadColor,
  StickyThreadColorMeta
> = {
  red: STICKY_THREAD_COLORS[0],
  gold: STICKY_THREAD_COLORS[1],
  slate: STICKY_THREAD_COLORS[2],
  sage: STICKY_THREAD_COLORS[3],
  indigo: STICKY_THREAD_COLORS[4],
};

export const MAX_THREAD_LABEL_LENGTH = 24;
export const STICKY_WALL_CHANGE_EVENT = 'locus:sticky-wall-change';

export interface WallBackdropConfig {
  id: string;
  name: string;
  type: 'preset' | 'custom';
  imageUrl?: string;
}

export interface StickyFontOption {
  id: StickyFontId;
  label: string;
  familyName: string;
  sample: string;
  className: string;
  textSizeClass: string;
}

/**
 * 7 Curated Writing Font Styles (6 Google Fonts + Clean Sans default)
 */
export const STICKY_FONTS: readonly StickyFontOption[] = [
  {
    id: 'caveat',
    label: 'Handwritten Marker',
    familyName: 'Caveat',
    sample: 'Marker notes',
    className: 'font-sticky-caveat',
    textSizeClass: 'text-[22px] leading-[1.35] font-semibold',
  },
  {
    id: 'architects',
    label: 'Sketchbook Neat',
    familyName: 'Architects Daughter',
    sample: 'Sketch neatly',
    className: 'font-sticky-architects',
    textSizeClass: 'text-[16px] leading-[1.55] font-normal',
  },
  {
    id: 'kalam',
    label: 'Casual Pen',
    familyName: 'Kalam',
    sample: 'Casual ink',
    className: 'font-sticky-kalam',
    textSizeClass: 'text-[17px] leading-[1.5] font-normal',
  },
  {
    id: 'patrick',
    label: 'Note Card Print',
    familyName: 'Patrick Hand',
    sample: 'Clean print',
    className: 'font-sticky-patrick',
    textSizeClass: 'text-[19px] leading-[1.45] font-normal',
  },
  {
    id: 'lora',
    label: 'Editorial Serif',
    familyName: 'Lora',
    sample: 'Editorial note',
    className: 'font-sticky-lora',
    textSizeClass: 'text-[15px] leading-[1.6] font-medium',
  },
  {
    id: 'mono',
    label: 'Code / Typewriter',
    familyName: 'JetBrains Mono',
    sample: 'const idea = 1;',
    className: 'font-sticky-mono',
    textSizeClass: 'text-[13px] leading-[1.6] font-medium',
  },
  {
    id: 'sans',
    label: 'Clean Sans',
    familyName: 'Inter',
    sample: 'Modern crisp',
    className: 'font-sticky-sans',
    textSizeClass: 'text-[14.5px] leading-[1.55] font-medium',
  },
] as const;

export const STICKY_FONT_MAP: Record<StickyFontId, StickyFontOption> = {
  caveat: STICKY_FONTS[0],
  architects: STICKY_FONTS[1],
  kalam: STICKY_FONTS[2],
  patrick: STICKY_FONTS[3],
  lora: STICKY_FONTS[4],
  mono: STICKY_FONTS[5],
  sans: STICKY_FONTS[6],
};

export interface StickyInkColor {
  id: string;
  name: string;
  hex: string;
}

export const STICKY_INK_COLORS: readonly StickyInkColor[] = [
  { id: 'ink-navy', name: 'Ink Navy', hex: '#0f172a' },
  { id: 'carbon-black', name: 'Carbon Black', hex: '#000000' },
  { id: 'royal-blue', name: 'Royal Blue', hex: '#1d4ed8' },
  { id: 'crimson-scarlet', name: 'Crimson Scarlet', hex: '#b91c1c' },
  { id: 'forest-green', name: 'Forest Green', hex: '#15803d' },
  { id: 'grape-purple', name: 'Grape Purple', hex: '#7e22ce' },
] as const;

export interface StickyPaperTheme {
  id: StickyPaperColor;
  label: string;
  surfaceStyle: string;
  borderColor: string;
  swatchHex: string;
  defaultInkHex: string;
  mutedInkHex: string;
  badgeBg: string;
  badgeText: string;
  shadowIdle: string;
  shadowDrag: string;
}

export const STICKY_PAPER_THEMES: Record<StickyPaperColor, StickyPaperTheme> = {
  yellow: {
    id: 'yellow',
    label: 'Butter Yellow',
    surfaceStyle: 'linear-gradient(160deg, #fefce8 0%, #fef08a 100%)',
    borderColor: '#eab30859',
    swatchHex: '#fef08a',
    defaultInkHex: '#422006',
    mutedInkHex: '#713f12',
    badgeBg: 'rgba(180, 83, 9, 0.14)',
    badgeText: '#78350f',
    shadowIdle: '0 10px 24px -6px rgba(0,0,0,0.22), 0 2px 6px rgba(234,179,8,0.16)',
    shadowDrag: '0 22px 42px -10px rgba(0,0,0,0.38), 0 6px 16px rgba(234,179,8,0.22)',
  },
  pink: {
    id: 'pink',
    label: 'Blush Rose',
    surfaceStyle: 'linear-gradient(160deg, #fdf2f8 0%, #fbcfe8 100%)',
    borderColor: '#ec489959',
    swatchHex: '#fbcfe8',
    defaultInkHex: '#500724',
    mutedInkHex: '#831843',
    badgeBg: 'rgba(190, 24, 93, 0.13)',
    badgeText: '#831843',
    shadowIdle: '0 10px 24px -6px rgba(0,0,0,0.22), 0 2px 6px rgba(236,72,153,0.16)',
    shadowDrag: '0 22px 42px -10px rgba(0,0,0,0.38), 0 6px 16px rgba(236,72,153,0.22)',
  },
  blue: {
    id: 'blue',
    label: 'Sky Mist',
    surfaceStyle: 'linear-gradient(160deg, #f0f9ff 0%, #bae6fd 100%)',
    borderColor: '#0284c759',
    swatchHex: '#bae6fd',
    defaultInkHex: '#082f49',
    mutedInkHex: '#0c4a6e',
    badgeBg: 'rgba(3, 105, 161, 0.13)',
    badgeText: '#0c4a6e',
    shadowIdle: '0 10px 24px -6px rgba(0,0,0,0.22), 0 2px 6px rgba(14,165,233,0.16)',
    shadowDrag: '0 22px 42px -10px rgba(0,0,0,0.38), 0 6px 16px rgba(14,165,233,0.22)',
  },
  green: {
    id: 'green',
    label: 'Mint Sage',
    surfaceStyle: 'linear-gradient(160deg, #f0fdf4 0%, #bbf7d0 100%)',
    borderColor: '#16a34a59',
    swatchHex: '#bbf7d0',
    defaultInkHex: '#052e16',
    mutedInkHex: '#14532d',
    badgeBg: 'rgba(21, 128, 61, 0.13)',
    badgeText: '#14532d',
    shadowIdle: '0 10px 24px -6px rgba(0,0,0,0.22), 0 2px 6px rgba(16,185,129,0.16)',
    shadowDrag: '0 22px 42px -10px rgba(0,0,0,0.38), 0 6px 16px rgba(16,185,129,0.22)',
  },
  orange: {
    id: 'orange',
    label: 'Apricot Peach',
    surfaceStyle: 'linear-gradient(160deg, #fff7ed 0%, #fed7aa 100%)',
    borderColor: '#ea580c59',
    swatchHex: '#fed7aa',
    defaultInkHex: '#431407',
    mutedInkHex: '#7c2d12',
    badgeBg: 'rgba(194, 65, 12, 0.13)',
    badgeText: '#7c2d12',
    shadowIdle: '0 10px 24px -6px rgba(0,0,0,0.22), 0 2px 6px rgba(249,115,22,0.16)',
    shadowDrag: '0 22px 42px -10px rgba(0,0,0,0.38), 0 6px 16px rgba(249,115,22,0.22)',
  },
  purple: {
    id: 'purple',
    label: 'Lavender Note',
    surfaceStyle: 'linear-gradient(160deg, #faf5ff 0%, #e9d5ff 100%)',
    borderColor: '#9333ea59',
    swatchHex: '#e9d5ff',
    defaultInkHex: '#3b0764',
    mutedInkHex: '#581c87',
    badgeBg: 'rgba(126, 34, 206, 0.13)',
    badgeText: '#581c87',
    shadowIdle: '0 10px 24px -6px rgba(0,0,0,0.22), 0 2px 6px rgba(168,85,247,0.16)',
    shadowDrag: '0 22px 42px -10px rgba(0,0,0,0.38), 0 6px 16px rgba(168,85,247,0.22)',
  },
};

export const STICKY_PAPER_COLOR_LIST: readonly StickyPaperColor[] = [
  'yellow',
  'pink',
  'blue',
  'green',
  'orange',
  'purple',
];

export interface WallPresetMeta extends WallBackdropConfig {
  subtitle: string;
  /** CSS classes for dark-toned preset surfaces; 'matte' adapts dynamically to light/extra-dark */
  previewClass: string;
  isThemeAdaptive?: boolean;
  isDarkSurface: boolean;
}

export const WALL_BACKDROP_PRESETS: readonly WallPresetMeta[] = [
  {
    id: 'matte',
    name: 'Minimalist Matte',
    subtitle: 'Adapts to Light & OLED',
    type: 'preset',
    isThemeAdaptive: true,
    isDarkSurface: false,
    previewClass: 'bg-[var(--bg-canvas)]',
  },
  {
    id: 'corkboard',
    name: 'Corkboard Slate',
    subtitle: 'Tactile dark cork grain',
    type: 'preset',
    isDarkSurface: true,
    previewClass: 'bg-[#19120c]',
  },
  {
    id: 'mahogany',
    name: 'Warm Mahogany',
    subtitle: 'Rich study timber desk',
    type: 'preset',
    isDarkSurface: true,
    previewClass: 'bg-[#1a0c06]',
  },
  {
    id: 'blueprint',
    name: 'Aesthetic Blueprint',
    subtitle: 'Architectural grid',
    type: 'preset',
    isDarkSurface: true,
    previewClass: 'bg-[#0a1628]',
  },
  {
    id: 'space',
    name: 'Nebula Space',
    subtitle: 'Subtle ambient cosmos',
    type: 'preset',
    isDarkSurface: true,
    previewClass: 'bg-[#04030c]',
  },
] as const;

export function getWallBackdropStyle(
  presetId: string,
): Record<string, string> {
  switch (presetId) {
    case 'corkboard':
      return {
        backgroundColor: '#1b140d',
        backgroundImage:
          'radial-gradient(rgba(180, 126, 72, 0.24) 1px, transparent 1px), radial-gradient(rgba(255, 220, 175, 0.08) 1px, transparent 1px)',
        backgroundSize: '18px 18px, 34px 34px',
        backgroundPosition: '0 0, 9px 9px',
        boxShadow: 'inset 0 0 110px rgba(0, 0, 0, 0.72)',
      };
    case 'mahogany':
      return {
        backgroundColor: '#190b05',
        backgroundImage:
          'linear-gradient(145deg, #2b1308 0%, #170904 52%, #241007 100%)',
        boxShadow: 'inset 0 0 120px rgba(0, 0, 0, 0.8)',
      };
    case 'blueprint':
      return {
        backgroundColor: '#091527',
        backgroundImage:
          'linear-gradient(to right, rgba(56, 189, 248, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.14) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
        boxShadow: 'inset 0 0 90px rgba(0, 0, 0, 0.65)',
      };
    case 'space':
      return {
        backgroundColor: '#05040e',
        backgroundImage:
          'radial-gradient(ellipse at 18% 15%, rgba(139, 92, 246, 0.24), transparent 52%), radial-gradient(ellipse at 82% 85%, rgba(14, 165, 233, 0.2), transparent 52%), radial-gradient(rgba(255, 255, 255, 0.16) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 100% 100%, 48px 48px',
        boxShadow: 'inset 0 0 110px rgba(0, 0, 0, 0.78)',
      };
    case 'matte':
    default:
      return {
        backgroundColor: 'var(--bg-canvas)',
        backgroundImage:
          'radial-gradient(circle, var(--border-strong) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      };
  }
}

export const MIN_ROTATION_DEG = -25;
export const MAX_ROTATION_DEG = 25;
export const MAGNETIC_ZERO_SNAP_DEG = 2;

export const BOARD_VIEW_MODE_STORAGE_KEY = 'locus_board_view_mode_v1';

export function getStickyStorageKeys(
  userId: string,
  activeWorkspaceId: string,
): { notesKey: string; threadsKey: string; bgKey: string } {
  const safeUser = userId.trim() || 'guest_default';
  const safeWs = activeWorkspaceId.trim() || 'all';
  return {
    notesKey: `locus_sticky_notes_${safeUser}_${safeWs}`,
    threadsKey: `locus_sticky_threads_${safeUser}_${safeWs}`,
    bgKey: `locus_sticky_wall_bg_${safeUser}`,
  };
}

export interface Point2D {
  x: number;
  y: number;
}

export interface ThreadCurveGeometry {
  path: string;
  controlX: number;
  controlY: number;
  midX: number;
  midY: number;
  distance: number;
}

/**
 * Computes the top-center pushpin anchor coordinate of a sticky note card,
 * accounting for card tilt rotation around its center when DOM rects are unavailable.
 */
export function getNotePushpinAnchor(
  note: Pick<WallStickyNote, 'x' | 'y'> & { rotation?: number },
  dragDelta?: Point2D,
  noteWidth = 256,
  noteHeight = 272,
): Point2D {
  const baseX = note.x + (dragDelta?.x ?? 0);
  const baseY = note.y + (dragDelta?.y ?? 0);
  const rotation = note.rotation ?? 0;
  if (!rotation) {
    return {
      x: Math.round(baseX + noteWidth / 2),
      y: Math.round(baseY + 4),
    };
  }
  const cx = baseX + noteWidth / 2;
  const cy = baseY + noteHeight / 2;
  const rad = (rotation * Math.PI) / 180;
  const localY = -noteHeight / 2 + 4;
  const rotX = -localY * Math.sin(rad);
  const rotY = localY * Math.cos(rad);
  return {
    x: Math.round(cx + rotX),
    y: Math.round(cy + rotY),
  };
}

/**
 * Computes a quadratic Bézier corkboard thread curve with natural gravity droop
 * and the exact t=0.5 curve midpoint for placing the optional matte label pill.
 */
export function computeThreadCurve(
  from: Point2D,
  to: Point2D,
): ThreadCurveGeometry {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  const sag = Math.max(20, Math.min(95, distance * 0.14));
  const controlX = (from.x + to.x) / 2;
  const controlY = (from.y + to.y) / 2 + sag;

  // Quadratic Bézier at t = 0.5: B(0.5) = 0.25*P0 + 0.5*P1 + 0.25*P2
  const midX = Math.round(0.25 * from.x + 0.5 * controlX + 0.25 * to.x);
  const midY = Math.round(0.25 * from.y + 0.5 * controlY + 0.25 * to.y);

  return {
    path: `M ${from.x} ${from.y} Q ${Math.round(controlX)} ${Math.round(controlY)} ${to.x} ${to.y}`,
    controlX: Math.round(controlX),
    controlY: Math.round(controlY),
    midX,
    midY,
    distance: Math.round(distance),
  };
}

export function sanitizeThreadLabel(raw: string): string {
  return raw.trim().slice(0, MAX_THREAD_LABEL_LENGTH);
}

/**
 * Removes threads that reference deleted notes or link a note to itself.
 */
export function pruneOrphanedThreads(
  threads: readonly StickyThread[],
  validNoteIds: ReadonlySet<string>,
): StickyThread[] {
  return threads.filter(
    (t) =>
      t.fromNoteId !== t.toNoteId &&
      validNoteIds.has(t.fromNoteId) &&
      validNoteIds.has(t.toNoteId),
  );
}

export function dispatchStickyWallChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(STICKY_WALL_CHANGE_EVENT));
}

export interface DashboardPinnedStickyRecord {
  note: WallStickyNote;
  storageKey: string;
}

/**
 * Reads sticky notes marked `pinnedToDashboard: true` from localStorage for
 * the active workspace (or across all workspaces when activeWorkspaceId is 'all').
 */
export function readPinnedDashboardStickies(
  userId: string,
  activeWorkspaceId: string,
): DashboardPinnedStickyRecord[] {
  if (typeof window === 'undefined') return [];
  const safeUser = userId.trim() || 'guest_default';
  const safeWs = activeWorkspaceId.trim() || 'all';
  const prefix = `locus_sticky_notes_${safeUser}_`;

  const keysToInspect: string[] = [];
  if (safeWs === 'all') {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        keysToInspect.push(k);
      }
    }
  } else {
    keysToInspect.push(`${prefix}${safeWs}`);
    keysToInspect.push(`${prefix}all`);
  }

  const seenIds = new Set<string>();
  const pinned: DashboardPinnedStickyRecord[] = [];

  for (const key of keysToInspect) {
    const raw = window.localStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) continue;
      for (const item of parsed) {
        if (
          item &&
          typeof item === 'object' &&
          'id' in item &&
          (item as WallStickyNote).pinnedToDashboard === true &&
          !seenIds.has((item as WallStickyNote).id)
        ) {
          seenIds.add((item as WallStickyNote).id);
          pinned.push({ note: item as WallStickyNote, storageKey: key });
        }
      }
    } catch {
      // ignore malformed entries
    }
  }

  return pinned;
}

export function unpinDashboardSticky(storageKey: string, noteId: string): void {
  if (typeof window === 'undefined') return;
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as WallStickyNote[];
    if (!Array.isArray(parsed)) return;
    const next = parsed.map((n) =>
      n.id === noteId ? { ...n, pinnedToDashboard: false } : n,
    );
    window.localStorage.setItem(storageKey, JSON.stringify(next));
    dispatchStickyWallChange();
  } catch {
    // ignore
  }
}

/**
 * Clamps a sticky note rotation angle to [-25, +25] degrees and
 * applies gentle magnetic snapping to 0° when within ±2°.
 */
export function clampAndSnapRotation(
  rawDegrees: number,
  enableSnap = true,
): number {
  if (!Number.isFinite(rawDegrees)) return 0;
  const clamped = Math.max(
    MIN_ROTATION_DEG,
    Math.min(MAX_ROTATION_DEG, rawDegrees),
  );
  if (enableSnap && Math.abs(clamped) <= MAGNETIC_ZERO_SNAP_DEG) {
    return 0;
  }
  return Math.round(clamped * 10) / 10;
}

/**
 * Computes the next rotation angle during a corner handle pointer drag around the card center.
 */
export function computePointerRotationAngle(params: {
  centerX: number;
  centerY: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  initialRotation: number;
}): number {
  const {
    centerX,
    centerY,
    startX,
    startY,
    currentX,
    currentY,
    initialRotation,
  } = params;
  const startAngle = Math.atan2(startY - centerY, startX - centerX);
  const currentAngle = Math.atan2(currentY - centerY, currentX - centerX);
  let deltaRad = currentAngle - startAngle;
  // Normalize shortest angular delta across the -PI / PI seam
  if (deltaRad > Math.PI) deltaRad -= 2 * Math.PI;
  if (deltaRad < -Math.PI) deltaRad += 2 * Math.PI;
  const deltaDeg = (deltaRad * 180) / Math.PI;
  return clampAndSnapRotation(initialRotation + deltaDeg, true);
}

/**
 * Generates a natural playful non-zero tilt angle between -9° and +9° (avoiding flat 0°).
 */
export function pickNaturalRandomTilt(randomFn: () => number = Math.random): number {
  const sign = randomFn() < 0.5 ? -1 : 1;
  const magnitude = 2.5 + randomFn() * 6.5; // 2.5° .. 9.0°
  return Math.round(sign * magnitude * 10) / 10;
}

export function clampNoteCoordinates(
  x: number,
  y: number,
  boardWidth: number,
  boardHeight: number,
  noteWidth = 256,
  noteHeight = 272,
  minX = 20,
  minY = 88,
): { x: number; y: number } {
  const maxX = Math.max(minX, boardWidth - noteWidth - 20);
  const maxY = Math.max(minY, boardHeight - noteHeight - 24);
  return {
    x: Math.round(Math.max(minX, Math.min(x, maxX))),
    y: Math.round(Math.max(minY, Math.min(y, maxY))),
  };
}

function rectsOverlap(
  x1: number,
  y1: number,
  w1: number,
  h1: number,
  x2: number,
  y2: number,
  w2: number,
  h2: number,
): boolean {
  return !(x1 + w1 <= x2 || x1 >= x2 + w2 || y1 + h1 <= y2 || y1 >= y2 + h2);
}

/**
 * Finds the first collision-free grid slot for a newly added sticky note.
 * Scans row by row, left to right with 16px clearance padding, and opens
 * a clean new row below the lowest existing note when current rows are occupied.
 */
export function findOpenStickySlot(
  existingNotes: ReadonlyArray<Pick<WallStickyNote, 'x' | 'y'>>,
  boardWidth: number,
  noteWidth = 256,
  noteHeight = 272,
): Point2D {
  const marginX = 28;
  const marginY = 28;
  const gapX = 24;
  const gapY = 24;
  const stepX = noteWidth + gapX;
  const stepY = noteHeight + gapY;
  const clearance = 16;

  const usableWidth = Math.max(stepX, boardWidth - marginX * 2);
  const cols = Math.max(1, Math.floor((usableWidth + gapX) / stepX));

  const maxBottom =
    existingNotes.length > 0
      ? Math.max(...existingNotes.map((n) => n.y + noteHeight))
      : 0;
  const rowsToScan = Math.max(
    4,
    Math.ceil(Math.max(0, maxBottom - marginY) / stepY) + 1,
  );

  for (let row = 0; row < rowsToScan; row++) {
    for (let col = 0; col < cols; col++) {
      const candX = marginX + col * stepX;
      const candY = marginY + row * stepY;

      const collides = existingNotes.some((obs) =>
        rectsOverlap(
          candX - clearance,
          candY - clearance,
          noteWidth + clearance * 2,
          noteHeight + clearance * 2,
          obs.x,
          obs.y,
          noteWidth,
          noteHeight,
        ),
      );

      if (!collides) {
        return { x: candX, y: candY };
      }
    }
  }

  return {
    x: marginX,
    y: Math.round((maxBottom > 0 ? maxBottom : marginY) + 24),
  };
}

/**
 * Arranges all unpinned notes into a clean non-overlapping grid while leaving
 * every pinned note untouched and avoiding bounding-box collisions with them.
 */
export function computeOrganizedGridPositions(
  notes: readonly WallStickyNote[],
  boardWidth: number,
  options?: {
    minX?: number;
    startY?: number;
    noteWidth?: number;
    noteHeight?: number;
    gapX?: number;
    gapY?: number;
  },
): WallStickyNote[] {
  if (notes.length === 0) return [];

  const minX = options?.minX ?? 28;
  const startY = options?.startY ?? 28;
  const noteWidth = options?.noteWidth ?? 256;
  const noteHeight = options?.noteHeight ?? 272;
  const gapX = options?.gapX ?? 24;
  const gapY = options?.gapY ?? 24;

  const cellW = noteWidth + gapX;
  const cellH = noteHeight + gapY;
  const usableWidth = Math.max(cellW, boardWidth - minX * 2);
  const cols = Math.max(1, Math.floor((usableWidth + gapX) / cellW));

  // Seed placed obstacle rects with every pinned note's exact footprint
  const obstacles: Array<{ x: number; y: number }> = notes
    .filter((n) => n.pinned)
    .map((n) => ({ x: n.x, y: n.y }));

  let slotIndex = 0;

  return notes.map((note) => {
    if (note.pinned) {
      return note;
    }

    let placedX = note.x;
    let placedY = note.y;

    for (let guard = 0; guard < 500; guard++) {
      const col = slotIndex % cols;
      const row = Math.floor(slotIndex / cols);
      const candX = minX + col * cellW;
      const candY = startY + row * cellH;
      slotIndex += 1;

      const collides = obstacles.some((obs) =>
        rectsOverlap(
          candX,
          candY,
          noteWidth,
          noteHeight,
          obs.x,
          obs.y,
          noteWidth,
          noteHeight,
        ),
      );

      if (!collides) {
        placedX = candX;
        placedY = candY;
        obstacles.push({ x: candX, y: candY });
        break;
      }
    }

    return {
      ...note,
      x: placedX,
      y: placedY,
    };
  });
}

/**
 * Validates user-supplied custom backdrop URLs (allows https://, http://, and data:image/*).
 */
export function isSafeBackdropUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function cycleStickyPriority(current: StickyPriority): StickyPriority {
  if (current === 'Low') return 'Medium';
  if (current === 'Medium') return 'High';
  return 'Low';
}

export function createGuestSeedStickyNotes(): WallStickyNote[] {
  return [
    {
      id: 'seed-sticky-1',
      text: 'Drag me anywhere on the wall!\n\nDouble-click empty canvas space to drop a fresh note right under your cursor.',
      color: 'yellow',
      x: 36,
      y: 44,
      priority: 'Medium',
      pinned: false,
      pinnedToDashboard: false,
      fontFamily: 'caveat',
      zIndex: 11,
      rotation: -2.5,
      createdAt: 1,
    },
    {
      id: 'seed-sticky-2',
      text: 'Pinned notes lock in place.\n\nUse "Connect Thread" above to link concepts across the corkboard or pin a note straight to your Dashboard.',
      color: 'pink',
      x: 380,
      y: 84,
      priority: 'Low',
      pinned: true,
      pinnedToDashboard: true,
      fontFamily: 'architects',
      zIndex: 12,
      rotation: 0,
      createdAt: 2,
    },
    {
      id: 'seed-sticky-3',
      text: 'Grab my bottom-right rotate handle or tap it for 1-click smooth tilts.\n\nTry switching across all 7 writing fonts & 6 ink colors!',
      color: 'blue',
      textColor: '#1d4ed8',
      x: 704,
      y: 48,
      priority: 'High',
      pinned: false,
      pinnedToDashboard: false,
      fontFamily: 'kalam',
      zIndex: 13,
      rotation: 4.5,
      createdAt: 3,
    },
  ];
}

export function createGuestSeedStickyThreads(
  workspaceId: string,
): StickyThread[] {
  return [
    {
      id: 'seed-thread-1',
      workspaceId,
      fromNoteId: 'seed-sticky-1',
      toNoteId: 'seed-sticky-2',
      color: 'red',
      label: 'Linked idea',
      createdAt: new Date().toISOString(),
    },
  ];
}
