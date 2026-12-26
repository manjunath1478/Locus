import type {
  Batch,
  BatchVideo,
  FocusSession,
  Material,
  PdfAnnotation,
  PriorityLevel,
  RevisionQueueItem,
  RevisionSourceType,
  ThemeId,
  Task,
  VideoNote,
} from '@/types/database';

export type TaskFilterTab = 'all' | 'today' | 'high' | 'completed';
export type RevisionRating = 'again' | 'good' | 'mastered';
export type StickyColumnId = 'todo' | 'in_progress' | 'review' | 'mastered';
export type StickyColorToken = 'amber' | 'violet' | 'cyan' | 'emerald' | 'rose';

export interface StickyColumnMeta {
  id: StickyColumnId;
  label: string;
  description: string;
}

export const STICKY_COLUMNS: readonly StickyColumnMeta[] = [
  {
    id: 'todo',
    label: 'To Capture',
    description: 'Fresh concepts, formulas & open questions',
  },
  {
    id: 'in_progress',
    label: 'Active Study',
    description: 'Topics currently being worked through',
  },
  {
    id: 'review',
    label: 'Exam Check',
    description: 'High-yield items queued for recall',
  },
  {
    id: 'mastered',
    label: 'Locked In',
    description: 'Verified and retained cleanly',
  },
] as const;

export interface StickyColorMeta {
  token: StickyColorToken;
  label: string;
  accentHex: string;
  tintBg: string;
  borderHex: string;
}

export const STICKY_COLORS: readonly StickyColorMeta[] = [
  {
    token: 'amber',
    label: 'Amber Gold',
    accentHex: '#F59E0B',
    tintBg: 'rgba(245, 158, 11, 0.10)',
    borderHex: 'rgba(245, 158, 11, 0.34)',
  },
  {
    token: 'violet',
    label: 'Prism Violet',
    accentHex: '#8B5CF6',
    tintBg: 'rgba(139, 92, 246, 0.10)',
    borderHex: 'rgba(139, 92, 246, 0.34)',
  },
  {
    token: 'cyan',
    label: 'Electric Cyan',
    accentHex: '#06B6D4',
    tintBg: 'rgba(6, 182, 212, 0.10)',
    borderHex: 'rgba(6, 182, 212, 0.34)',
  },
  {
    token: 'emerald',
    label: 'Turf Emerald',
    accentHex: '#10B981',
    tintBg: 'rgba(16, 185, 129, 0.10)',
    borderHex: 'rgba(16, 185, 129, 0.34)',
  },
  {
    token: 'rose',
    label: 'Crimson Seam',
    accentHex: '#F43F5E',
    tintBg: 'rgba(244, 63, 94, 0.10)',
    borderHex: 'rgba(244, 63, 94, 0.34)',
  },
] as const;

export const STICKY_COLOR_MAP: Record<StickyColorToken, StickyColorMeta> = {
  amber: STICKY_COLORS[0],
  violet: STICKY_COLORS[1],
  cyan: STICKY_COLORS[2],
  emerald: STICKY_COLORS[3],
  rose: STICKY_COLORS[4],
};

export const PRIORITY_WEIGHT: Record<PriorityLevel, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export const PRIORITY_META: Record<
  PriorityLevel,
  { label: string; color: string; next: PriorityLevel }
> = {
  low: { label: 'Low', color: '#94A3B8', next: 'medium' },
  medium: { label: 'Medium', color: '#38BDF8', next: 'high' },
  high: { label: 'High', color: '#F59E0B', next: 'critical' },
  critical: { label: 'Critical', color: '#EF4444', next: 'low' },
};

export const HEATMAP_OPACITY_BY_LEVEL: Record<0 | 1 | 2 | 3 | 4, number> = {
  0: 0.08,
  1: 0.28,
  2: 0.5,
  3: 0.74,
  4: 1,
};

export interface StudyHeatmapDay {
  dateKey: string; // YYYY-MM-DD (local date)
  label: string;
  weekday: number; // 0 (Sun) .. 6 (Sat)
  minutes: number;
  sessionCount: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface GlobalStreakSummary {
  currentStreakDays: number;
  longestStreakDays: number;
  totalMinutes90d: number;
  todayMinutes: number;
  activeDaysCount: number;
}

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getHeatmapIntensityLevel(minutes: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0) return 0;
  if (minutes < 25) return 1;
  if (minutes < 60) return 2;
  if (minutes < 120) return 3;
  return 4;
}

/**
 * Aggregates focus_sessions across ALL workspaces into an ordered N-day
 * study activity grid (default 90 days ending today).
 */
export function buildStudyHeatmapDays(
  sessions: readonly FocusSession[],
  days = 90,
  now = new Date(),
): StudyHeatmapDay[] {
  const totalsByDay = new Map<string, { minutes: number; count: number }>();

  for (const session of sessions) {
    const dt = new Date(session.completed_at);
    if (Number.isNaN(dt.getTime())) continue;
    const key = toLocalDateKey(dt);
    const prev = totalsByDay.get(key) ?? { minutes: 0, count: 0 };
    totalsByDay.set(key, {
      minutes: prev.minutes + Math.max(0, Math.round(session.duration_mins)),
      count: prev.count + 1,
    });
  }

  const endMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const result: StudyHeatmapDay[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dayDate = new Date(endMidnight);
    dayDate.setDate(endMidnight.getDate() - offset);
    const dateKey = toLocalDateKey(dayDate);
    const stats = totalsByDay.get(dateKey);
    const minutes = stats?.minutes ?? 0;
    const sessionCount = stats?.count ?? 0;
    const label = dayDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    result.push({
      dateKey,
      label,
      weekday: dayDate.getDay(),
      minutes,
      sessionCount,
      level: getHeatmapIntensityLevel(minutes),
    });
  }

  return result;
}

/**
 * Computes global study streak across ALL workspaces.
 * Counts consecutive active days ending today, or ending yesterday
 * if the user hasn't completed a focus sprint yet today.
 */
export function computeGlobalStreak(
  sessions: readonly FocusSession[],
  now = new Date(),
): GlobalStreakSummary {
  const minutesByDay = new Map<string, number>();

  for (const session of sessions) {
    const dt = new Date(session.completed_at);
    if (Number.isNaN(dt.getTime())) continue;
    const key = toLocalDateKey(dt);
    const prev = minutesByDay.get(key) ?? 0;
    minutesByDay.set(key, prev + Math.max(0, Math.round(session.duration_mins)));
  }

  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const todayKey = toLocalDateKey(todayMidnight);
  const todayMinutes = minutesByDay.get(todayKey) ?? 0;

  // Determine streak anchor: today if active, else yesterday
  const anchor = new Date(todayMidnight);
  if (todayMinutes <= 0) {
    anchor.setDate(anchor.getDate() - 1);
  }

  let currentStreakDays = 0;
  const cursor = new Date(anchor);
  while (true) {
    const key = toLocalDateKey(cursor);
    if ((minutesByDay.get(key) ?? 0) > 0) {
      currentStreakDays += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  // Compute longest streak and 90-day totals
  const grid = buildStudyHeatmapDays(sessions, 90, now);
  let totalMinutes90d = 0;
  let activeDaysCount = 0;
  let longestStreakDays = 0;
  let running = 0;

  for (const day of grid) {
    totalMinutes90d += day.minutes;
    if (day.minutes > 0) {
      activeDaysCount += 1;
      running += 1;
      if (running > longestStreakDays) {
        longestStreakDays = running;
      }
    } else {
      running = 0;
    }
  }

  if (currentStreakDays > longestStreakDays) {
    longestStreakDays = currentStreakDays;
  }

  return {
    currentStreakDays,
    longestStreakDays,
    totalMinutes90d,
    todayMinutes,
    activeDaysCount,
  };
}

export function isDueToday(dueAt: string | null, now = new Date()): boolean {
  if (!dueAt) return false;
  const dt = new Date(dueAt);
  if (Number.isNaN(dt.getTime())) return false;
  return toLocalDateKey(dt) === toLocalDateKey(now);
}

export function isOverdue(
  dueAt: string | null,
  isDone: boolean,
  now = new Date(),
): boolean {
  if (!dueAt || isDone) return false;
  const dt = new Date(dueAt);
  if (Number.isNaN(dt.getTime())) return false;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return dt.getTime() < todayStart.getTime();
}

export function formatDueLabel(dueAt: string | null, now = new Date()): string {
  if (!dueAt) return 'No due date';
  const dt = new Date(dueAt);
  if (Number.isNaN(dt.getTime())) return 'No due date';

  const todayKey = toLocalDateKey(now);
  const targetKey = toLocalDateKey(dt);
  if (targetKey === todayKey) return 'Due today';

  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (targetKey === toLocalDateKey(tomorrow)) return 'Due tomorrow';

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (targetKey === toLocalDateKey(yesterday)) return 'Overdue · Yesterday';

  const formatted = dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return dt.getTime() < todayStart.getTime()
    ? `Overdue · ${formatted}`
    : formatted;
}

export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.is_done !== b.is_done) return a.is_done ? 1 : -1;
    const weightDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    if (weightDiff !== 0) return weightDiff;
    const dueA = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY;
    const dueB = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY;
    if (dueA !== dueB) return dueA - dueB;
    return b.created_at.localeCompare(a.created_at);
  });
}

export interface FilterTasksOptions {
  activeWorkspaceId: string | 'all';
  showAllWorkspacesUrgent?: boolean;
  filter: TaskFilterTab;
  search?: string;
  now?: Date;
}

export function filterTasks(
  tasks: readonly Task[],
  options: FilterTasksOptions,
): Task[] {
  const {
    activeWorkspaceId,
    showAllWorkspacesUrgent = false,
    filter,
    search = '',
    now = new Date(),
  } = options;
  const query = search.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (showAllWorkspacesUrgent) {
      if (task.is_done) return false;
      const isUrgent =
        task.priority === 'critical' ||
        task.priority === 'high' ||
        isDueToday(task.due_at, now) ||
        isOverdue(task.due_at, task.is_done, now);
      if (!isUrgent) return false;
    } else if (
      activeWorkspaceId !== 'all' &&
      task.workspace_id !== activeWorkspaceId
    ) {
      return false;
    }

    if (query) {
      const hay = `${task.title} ${task.notes ?? ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    switch (filter) {
      case 'today':
        return (
          !task.is_done &&
          (isDueToday(task.due_at, now) || isOverdue(task.due_at, task.is_done, now))
        );
      case 'high':
        return (
          !task.is_done &&
          (task.priority === 'high' || task.priority === 'critical')
        );
      case 'completed':
        return task.is_done;
      case 'all':
      default:
        return true;
    }
  });

  return sortTasks(filtered);
}

/**
 * Spaced-repetition next review scheduler for Exam Revision Queue items.
 * Mastery levels span 0..5. Rating 'mastered' resolves the item at level 5.
 */
export function computeNextReview(
  currentMastery: number,
  rating: RevisionRating,
  now = new Date(),
): { masteryLevel: number; nextReviewAt: string; isResolved: boolean; intervalLabel: string } {
  const clamped = Math.max(0, Math.min(5, Math.floor(currentMastery)));

  if (rating === 'again') {
    const next = new Date(now.getTime() + 10 * 60 * 1000);
    return {
      masteryLevel: Math.max(0, clamped - 1),
      nextReviewAt: next.toISOString(),
      isResolved: false,
      intervalLabel: 'Review in 10 min',
    };
  }

  if (rating === 'mastered') {
    const next = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    return {
      masteryLevel: 5,
      nextReviewAt: next.toISOString(),
      isResolved: true,
      intervalLabel: 'Mastered · 30d interval',
    };
  }

  // rating === 'good'
  const nextLevel = Math.min(5, clamped + 1);
  const daysByLevel: Record<number, number> = {
    1: 1,
    2: 3,
    3: 7,
    4: 14,
    5: 30,
  };
  const days = daysByLevel[nextLevel] ?? 1;
  const next = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return {
    masteryLevel: nextLevel,
    nextReviewAt: next.toISOString(),
    isResolved: nextLevel >= 5,
    intervalLabel: nextLevel >= 5 ? 'Mastered · 30d' : `Next review in ${days}d`,
  };
}

export type ParsedRevisionDeepLink =
  | {
      kind: 'batch';
      batchId: string;
      videoId?: string;
      timeSec?: number;
      ctaLabel: string;
    }
  | {
      kind: 'library';
      materialId: string;
      page?: number;
      ctaLabel: string;
    }
  | {
      kind: 'route';
      to: string;
      ctaLabel: string;
    };

export function formatShortTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

/**
 * Safely parses stored deep_link strings into typed TanStack Router targets.
 * Supports:
 * - /batches/$batchId?v=$videoId&t=$sec
 * - /library?materialId=$id&page=$page
 */
export function parseRevisionDeepLink(deepLink: string): ParsedRevisionDeepLink {
  const raw = deepLink.trim();
  if (!raw) {
    return { kind: 'route', to: '/revision', ctaLabel: 'Open Item' };
  }

  try {
    const parsed = new URL(raw, 'https://locus.local');
    const path = parsed.pathname;

    if (path.startsWith('/batches/')) {
      const batchId = decodeURIComponent(path.slice('/batches/'.length)).split('/')[0];
      if (batchId) {
        const videoId = parsed.searchParams.get('v') ?? undefined;
        const rawT = parsed.searchParams.get('t');
        const tNum = rawT !== null && rawT !== '' ? Number(rawT) : NaN;
        const timeSec =
          Number.isFinite(tNum) && tNum >= 0 ? Math.floor(tNum) : undefined;
        const ctaLabel =
          timeSec !== undefined
            ? `Jump to ${formatShortTimestamp(timeSec)}`
            : 'Open Lecture';
        return {
          kind: 'batch',
          batchId,
          videoId,
          timeSec,
          ctaLabel,
        };
      }
    }

    if (path === '/library') {
      const materialId = parsed.searchParams.get('materialId');
      if (materialId) {
        const rawPage = parsed.searchParams.get('page');
        const pageNum = rawPage !== null && rawPage !== '' ? Number(rawPage) : NaN;
        const page =
          Number.isFinite(pageNum) && pageNum >= 1
            ? Math.floor(pageNum)
            : undefined;
        return {
          kind: 'library',
          materialId,
          page,
          ctaLabel: page ? `Open Page ${page}` : 'Open Document',
        };
      }
    }

    const safeTo = path.startsWith('/') ? path : '/';
    return { kind: 'route', to: safeTo, ctaLabel: 'Open Source' };
  } catch {
    return { kind: 'route', to: '/library', ctaLabel: 'Open Library' };
  }
}

export interface FilterRevisionOptions {
  activeWorkspaceId: string | 'all';
  sourceFilter: 'all' | RevisionSourceType;
  statusFilter: 'active' | 'resolved' | 'all';
  priorityFilter: 'all' | PriorityLevel;
  search?: string;
}

export function filterRevisionItems(
  items: readonly RevisionQueueItem[],
  options: FilterRevisionOptions,
): RevisionQueueItem[] {
  const {
    activeWorkspaceId,
    sourceFilter,
    statusFilter,
    priorityFilter,
    search = '',
  } = options;
  const query = search.trim().toLowerCase();

  return [...items]
    .filter((item) => {
      if (
        activeWorkspaceId !== 'all' &&
        !item.workspace_ids.includes(activeWorkspaceId)
      ) {
        return false;
      }
      if (sourceFilter !== 'all' && item.source_type !== sourceFilter) {
        return false;
      }
      if (statusFilter === 'active' && item.is_resolved) {
        return false;
      }
      if (statusFilter === 'resolved' && !item.is_resolved) {
        return false;
      }
      if (priorityFilter !== 'all' && item.priority !== priorityFilter) {
        return false;
      }
      if (query) {
        const hay = `${item.title} ${item.excerpt ?? ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.is_resolved !== b.is_resolved) return a.is_resolved ? 1 : -1;
      const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (pDiff !== 0) return pDiff;
      return b.updated_at.localeCompare(a.updated_at);
    });
}

export interface ContinueLectureSummary {
  batch: Batch;
  video: BatchVideo;
  progressPercent: number;
  noteCount: number;
  resumeLabel: string;
  deepLink: string;
}

export function pickRecentContinueLecture(
  batches: Record<string, Batch>,
  batchOrder: readonly string[],
  videosByBatch: Record<string, BatchVideo[]>,
  notesByVideo: Record<string, VideoNote[]>,
  activeWorkspaceId: string | 'all',
): ContinueLectureSummary | null {
  const candidates: Array<{ batch: Batch; video: BatchVideo; inWorkspace: boolean }> =
    [];

  for (const batchId of batchOrder) {
    const batch = batches[batchId];
    if (!batch) continue;
    const inWorkspace =
      activeWorkspaceId === 'all' ||
      batch.workspace_ids.includes(activeWorkspaceId);
    const videos = videosByBatch[batchId] ?? [];
    for (const video of videos) {
      candidates.push({ batch, video, inWorkspace });
    }
  }

  if (candidates.length === 0) return null;

  const scoped = candidates.filter((c) => c.inWorkspace);
  const pool = scoped.length > 0 ? scoped : candidates;

  // Prefer in-progress watched lectures, then most recently updated
  const sorted = [...pool].sort((a, b) => {
    const aWatched = a.video.last_watched_sec > 0 && !a.video.is_completed ? 2 : a.video.last_watched_sec > 0 ? 1 : 0;
    const bWatched = b.video.last_watched_sec > 0 && !b.video.is_completed ? 2 : b.video.last_watched_sec > 0 ? 1 : 0;
    if (aWatched !== bWatched) return bWatched - aWatched;
    return b.video.updated_at.localeCompare(a.video.updated_at);
  });

  const best = sorted[0];
  if (!best) return null;

  const duration = Math.max(1, best.video.duration_sec);
  const watched = Math.max(0, Math.min(duration, best.video.last_watched_sec));
  const progressPercent = best.video.is_completed
    ? 100
    : Math.min(99, Math.round((watched / duration) * 100));
  const noteCount = (notesByVideo[best.video.id] ?? []).length;
  const resumeLabel =
    watched > 0 ? `Resume ${formatShortTimestamp(watched)}` : 'Start Lecture';

  return {
    batch: best.batch,
    video: best.video,
    progressPercent,
    noteCount,
    resumeLabel,
    deepLink: `/batches/${best.batch.id}?v=${best.video.id}&t=${Math.floor(watched)}`,
  };
}

export interface ContinuePdfSummary {
  material: Material;
  currentPage: number;
  totalPages: number;
  highlightCount: number;
  isOfflinePinned: boolean;
  deepLink: string;
}

const KNOWN_SAMPLE_PAGE_COUNTS: Record<string, number> = {
  'mat-linear-algebra-notes': 5,
  'mat-nn-slides': 3,
  'mat-dsa-cheatsheet': 3,
};

export function pickRecentOfflinePdf(
  materialsById: Record<string, Material>,
  materialOrder: readonly string[],
  annotationsByKey: Record<string, PdfAnnotation>,
  activeWorkspaceId: string | 'all',
): ContinuePdfSummary | null {
  const pdfs: Array<{ material: Material; inWorkspace: boolean }> = [];

  for (const id of materialOrder) {
    const mat = materialsById[id];
    if (!mat || mat.file_type !== 'pdf') continue;
    const inWorkspace =
      activeWorkspaceId === 'all' ||
      mat.workspace_ids.includes(activeWorkspaceId);
    pdfs.push({ material: mat, inWorkspace });
  }

  if (pdfs.length === 0) return null;

  const scoped = pdfs.filter((p) => p.inWorkspace);
  const pool = scoped.length > 0 ? scoped : pdfs;

  const sorted = [...pool].sort((a, b) => {
    if (a.material.is_offline_pinned !== b.material.is_offline_pinned) {
      return a.material.is_offline_pinned ? -1 : 1;
    }
    return b.material.updated_at.localeCompare(a.material.updated_at);
  });

  const best = sorted[0]?.material;
  if (!best) return null;

  let highlightCount = 0;
  let highestAnnotatedPage = 1;

  for (const ann of Object.values(annotationsByKey)) {
    if (ann.material_id !== best.id) continue;
    const hCount = Array.isArray(ann.highlights_json)
      ? ann.highlights_json.length
      : 0;
    const sCount = Array.isArray(ann.strokes_json) ? ann.strokes_json.length : 0;
    const cCount = Array.isArray(ann.comments_json)
      ? ann.comments_json.length
      : 0;
    highlightCount += hCount + sCount + cCount;
    if (ann.page_number > highestAnnotatedPage) {
      highestAnnotatedPage = ann.page_number;
    }
  }

  const totalPages = Math.max(
    highestAnnotatedPage,
    KNOWN_SAMPLE_PAGE_COUNTS[best.id] ?? 12,
  );
  const currentPage = Math.min(totalPages, highestAnnotatedPage);

  return {
    material: best,
    currentPage,
    totalPages,
    highlightCount,
    isOfflinePinned: best.is_offline_pinned,
    deepLink: `/library?materialId=${encodeURIComponent(best.id)}&page=${currentPage}`,
  };
}

export interface CinematicQuote {
  text: string;
  author: string;
  theme?: ThemeId;
}

export const CINEMATIC_QUOTES: readonly CinematicQuote[] = [
  {
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    author: 'Will Durant · on Aristotle',
    theme: 'default',
  },
  {
    text: 'Stand firm in discipline today, and tomorrow’s exam becomes a coronation.',
    author: 'LOCUS Study Chronicle',
    theme: 'baahubali',
  },
  {
    text: 'Fire gives you velocity; water gives you stillness. Master both to hold deep focus.',
    author: 'LOCUS Study Chronicle',
    theme: 'rrr',
  },
  {
    text: 'Quiet hours spent on hard derivations outlast every burst of noisy motivation.',
    author: 'LOCUS Study Chronicle',
    theme: 'kgf',
  },
  {
    text: 'When the mind is steady like an unflickering lamp, understanding arrives without force.',
    author: 'Bhagavad Gita · VI.19',
    theme: 'ramayana',
  },
  {
    text: 'Play each over on merit. Build the innings ball by ball until the century is inevitable.',
    author: 'LOCUS Study Chronicle',
    theme: 'cricket',
  },
  {
    text: 'With great focus comes quiet mastery—lock onto one problem and see it all the way through.',
    author: 'LOCUS Study Chronicle',
    theme: 'spiderman',
  },
  {
    text: 'Precision engineering begins with disciplined systems. Assemble your knowledge piece by piece.',
    author: 'LOCUS Study Chronicle',
    theme: 'avengers',
  },
  {
    text: 'The ability to perform deep work is becoming increasingly rare—and increasingly valuable.',
    author: 'Cal Newport',
  },
  {
    text: 'What we know is a drop, what we do not know is an ocean. Study with quiet wonder.',
    author: 'Isaac Newton',
  },
] as const;

export function getCinematicQuote(
  themeId: ThemeId,
  indexOffset = 0,
): CinematicQuote {
  const themeMatchIdx = CINEMATIC_QUOTES.findIndex((q) => q.theme === themeId);
  const baseIdx = themeMatchIdx >= 0 ? themeMatchIdx : 0;
  const resolved =
    ((baseIdx + indexOffset) % CINEMATIC_QUOTES.length + CINEMATIC_QUOTES.length) %
    CINEMATIC_QUOTES.length;
  return CINEMATIC_QUOTES[resolved] ?? CINEMATIC_QUOTES[0];
}
