import { computeGlobalStreak, toLocalDateKey } from '@/lib/commandUtils';
import type {
  BatchVideo,
  FocusSession,
  Material,
  PdfAnnotation,
  RevisionQueueItem,
  VideoNote,
  Workspace,
} from '@/types/database';

export interface AnalyticsKpis {
  totalFocusHours: number;
  totalFocusMinutes: number;
  currentStreakDays: number;
  longestStreakDays: number;
  lecturesMastered: number;
  totalLectures: number;
  examQueueClearancePct: number;
  resolvedRevisionCount: number;
  totalRevisionCount: number;
}

export interface WorkspaceHoursRow {
  workspaceId: string;
  name: string;
  color: string;
  minutes: number;
  hours: number;
  sessions: number;
  sharePct: number;
}

export interface WeeklyGoalDayPoint {
  dateKey: string;
  dayLabel: string;
  minutes: number;
  goalMins: number;
  metGoal: boolean;
}

export interface CuratedAccentPreset {
  id: string;
  label: string;
  primary: string;
  secondary: string;
}

export const CURATED_ACCENT_PRESETS: readonly CuratedAccentPreset[] = [
  { id: 'locus-prism', label: 'Locus Prism', primary: '#8B5CF6', secondary: '#00F0FF' },
  { id: 'aurora-mint', label: 'Aurora Mint', primary: '#10B981', secondary: '#38BDF8' },
  { id: 'amber-ember', label: 'Amber Ember', primary: '#F59E0B', secondary: '#F43F5E' },
  { id: 'cobalt-pulse', label: 'Cobalt Pulse', primary: '#3B82F6', secondary: '#A855F7' },
  { id: 'rose-quartz', label: 'Rose Quartz', primary: '#EC4899', secondary: '#22D3EE' },
  { id: 'solar-gold', label: 'Solar Gold', primary: '#EAB308', secondary: '#FB923C' },
];

export const SUPABASE_FREE_STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024; // 1,024 MB (1 GB)

export function computeAnalyticsKpis(
  sessions: readonly FocusSession[],
  videosByBatch: Record<string, BatchVideo[]>,
  revisionQueue: readonly RevisionQueueItem[],
  now: Date = new Date(),
): AnalyticsKpis {
  const totalFocusMinutes = sessions.reduce(
    (sum, s) => sum + Math.max(0, Number(s.duration_mins) || 0),
    0,
  );
  const totalFocusHours = Math.round((totalFocusMinutes / 60) * 10) / 10;

  const streak = computeGlobalStreak(sessions, now);

  const allVideos = Object.values(videosByBatch).flat();
  const totalLectures = allVideos.length;
  const lecturesMastered = allVideos.filter((video) => {
    if (video.is_completed) return true;
    if (video.duration_sec > 0) {
      return video.last_watched_sec / video.duration_sec >= 0.9;
    }
    return false;
  }).length;

  const totalRevisionCount = revisionQueue.length;
  const resolvedRevisionCount = revisionQueue.filter((item) => item.is_resolved).length;
  const examQueueClearancePct =
    totalRevisionCount === 0
      ? 100
      : Math.round((resolvedRevisionCount / totalRevisionCount) * 100);

  return {
    totalFocusHours,
    totalFocusMinutes,
    currentStreakDays: streak.currentStreakDays,
    longestStreakDays: streak.longestStreakDays,
    lecturesMastered,
    totalLectures,
    examQueueClearancePct,
    resolvedRevisionCount,
    totalRevisionCount,
  };
}

export function buildWorkspaceBreakdown(
  sessions: readonly FocusSession[],
  workspaces: Record<string, Workspace>,
  workspaceOrder: readonly string[],
): WorkspaceHoursRow[] {
  const minutesByWs = new Map<string, { minutes: number; sessions: number }>();

  for (const session of sessions) {
    const wsId = session.workspace_id ?? 'unassigned';
    const current = minutesByWs.get(wsId) ?? { minutes: 0, sessions: 0 };
    current.minutes += Math.max(0, Number(session.duration_mins) || 0);
    current.sessions += 1;
    minutesByWs.set(wsId, current);
  }

  const orderedIds = workspaceOrder.filter((id) => Boolean(workspaces[id]));
  const totalMinutes = orderedIds.reduce(
    (sum, id) => sum + (minutesByWs.get(id)?.minutes ?? 0),
    0,
  );

  return orderedIds.map((id) => {
    const ws = workspaces[id]!;
    const stats = minutesByWs.get(id) ?? { minutes: 0, sessions: 0 };
    const hours = Math.round((stats.minutes / 60) * 10) / 10;
    const sharePct =
      totalMinutes > 0 ? Math.round((stats.minutes / totalMinutes) * 100) : 0;

    return {
      workspaceId: id,
      name: ws.name,
      color: ws.badge_color || '#8B5CF6',
      minutes: stats.minutes,
      hours,
      sessions: stats.sessions,
      sharePct,
    };
  });
}

export function buildWeeklyGoalSeries(
  sessions: readonly FocusSession[],
  dailyGoalMins: number,
  now: Date = new Date(),
): WeeklyGoalDayPoint[] {
  const goal = Math.max(15, Math.round(dailyGoalMins || 90));
  const byDay = new Map<string, number>();

  for (const session of sessions) {
    const dt = new Date(session.completed_at);
    if (Number.isNaN(dt.getTime())) continue;
    const key = toLocalDateKey(dt);
    byDay.set(key, (byDay.get(key) ?? 0) + Math.max(0, Number(session.duration_mins) || 0));
  }

  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const series: WeeklyGoalDayPoint[] = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(end);
    d.setDate(end.getDate() - offset);
    const key = toLocalDateKey(d);
    const minutes = byDay.get(key) ?? 0;
    const dayLabel = d.toLocaleDateString(undefined, { weekday: 'short' });
    series.push({
      dateKey: key,
      dayLabel,
      minutes,
      goalMins: goal,
      metGoal: minutes >= goal,
    });
  }

  return series;
}

export interface WorkspaceContextChips {
  lectureNotes: boolean;
  pdfHighlights: boolean;
  revisionQueue: boolean;
}

export interface AssembledAiContext {
  summaryText: string;
  counts: {
    lectureNotes: number;
    pdfHighlights: number;
    revisionItems: number;
  };
}

function extractHighlightTexts(annotation: PdfAnnotation): string[] {
  const results: string[] = [];
  if (Array.isArray(annotation.highlights_json)) {
    for (const entry of annotation.highlights_json) {
      if (entry && typeof entry === 'object' && 'text' in entry) {
        const txt = String((entry as Record<string, unknown>).text ?? '').trim();
        if (txt) results.push(txt);
      }
    }
  }
  if (Array.isArray(annotation.comments_json)) {
    for (const entry of annotation.comments_json) {
      if (entry && typeof entry === 'object' && 'text' in entry) {
        const txt = String((entry as Record<string, unknown>).text ?? '').trim();
        if (txt) results.push(txt);
      }
    }
  }
  return results;
}

export function buildWorkspaceAiContext(input: {
  workspaceName: string;
  activeWorkspaceId: string;
  chips: WorkspaceContextChips;
  notesByVideo: Record<string, VideoNote[]>;
  annotationsByKey: Record<string, PdfAnnotation>;
  materialsById: Record<string, Material>;
  revisionQueue: readonly RevisionQueueItem[];
}): AssembledAiContext {
  const sections: string[] = [];
  let lectureNotesCount = 0;
  let pdfHighlightsCount = 0;
  let revisionItemsCount = 0;

  const isAll = input.activeWorkspaceId === 'all';

  if (input.chips.lectureNotes) {
    const notes = Object.values(input.notesByVideo)
      .flat()
      .filter(
        (n) => isAll || n.workspace_ids.includes(input.activeWorkspaceId),
      )
      .slice(0, 8);
    lectureNotesCount = notes.length;
    if (notes.length > 0) {
      const lines = notes.map((n) => {
        const mins = Math.floor(n.timestamp_sec / 60);
        const secs = String(Math.floor(n.timestamp_sec % 60)).padStart(2, '0');
        return `- [${mins}:${secs}] ${n.content_md.trim()}`;
      });
      sections.push(`### Active Lecture Timestamp Notes (${input.workspaceName})\n${lines.join('\n')}`);
    }
  }

  if (input.chips.pdfHighlights) {
    const excerpts: string[] = [];
    for (const ann of Object.values(input.annotationsByKey)) {
      const mat = input.materialsById[ann.material_id];
      if (
        mat &&
        !isAll &&
        !mat.workspace_ids.includes(input.activeWorkspaceId)
      ) {
        continue;
      }
      const texts = extractHighlightTexts(ann);
      for (const text of texts) {
        const title = mat?.title ?? 'Study PDF';
        excerpts.push(`- ${title} (p. ${ann.page_number}): ${text}`);
      }
    }
    const capped = excerpts.slice(0, 8);
    pdfHighlightsCount = capped.length;
    if (capped.length > 0) {
      sections.push(`### Active PDF Highlights & Notes (${input.workspaceName})\n${capped.join('\n')}`);
    }
  }

  if (input.chips.revisionQueue) {
    const pending = input.revisionQueue
      .filter(
        (item) =>
          !item.is_resolved &&
          (isAll || item.workspace_ids.includes(input.activeWorkspaceId)),
      )
      .slice(0, 8);
    revisionItemsCount = pending.length;
    if (pending.length > 0) {
      const lines = pending.map(
        (item) =>
          `- [${item.priority.toUpperCase()}] ${item.title}${item.excerpt ? ` — ${item.excerpt}` : ''}`,
      );
      sections.push(`### Unresolved Exam Revision Queue (${input.workspaceName})\n${lines.join('\n')}`);
    }
  }

  return {
    summaryText: sections.join('\n\n'),
    counts: {
      lectureNotes: lectureNotesCount,
      pdfHighlights: pdfHighlightsCount,
      revisionItems: revisionItemsCount,
    },
  };
}

export type ExternalAiPlatform = 'chatgpt' | 'claude' | 'notebooklm';

export interface ExternalPlatformMeta {
  id: ExternalAiPlatform;
  name: string;
  tagline: string;
  url: string;
  ctaLabel: string;
}

export const EXTERNAL_AI_PLATFORMS: readonly ExternalPlatformMeta[] = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    tagline: 'Deep step-by-step problem solving & Socratic drills',
    url: 'https://chatgpt.com/',
    ctaLabel: 'Copy & Open ChatGPT',
  },
  {
    id: 'claude',
    name: 'Claude',
    tagline: 'Long-form proof derivations, code review & clean synthesis',
    url: 'https://claude.ai/new',
    ctaLabel: 'Copy & Open Claude',
  },
  {
    id: 'notebooklm',
    name: 'NotebookLM',
    tagline: 'Source-grounded study guides & audio overview prep',
    url: 'https://notebooklm.google.com/',
    ctaLabel: 'Copy & Open NotebookLM',
  },
];

export function buildExternalAiPrompt(input: {
  platform: ExternalAiPlatform;
  workspaceName: string;
  userPrompt: string;
  contextSummary: string;
}): string {
  const objective =
    input.userPrompt.trim() ||
    'Explain the core concepts clearly, identify exam traps, and generate 3 rapid active-recall questions.';
  const platformCue =
    input.platform === 'notebooklm'
      ? 'Organize as a concise source briefing with key definitions and exam checkpoints.'
      : input.platform === 'claude'
        ? 'Provide rigorous derivations, clear structure, and concise takeaways.'
        : 'Walk through step-by-step intuition followed by quick practice questions.';

  const parts = [
    `Workspace: ${input.workspaceName}`,
    `Task: ${objective}`,
    `Style: ${platformCue}`,
  ];

  if (input.contextSummary.trim()) {
    parts.push(`\nStudy Context:\n${input.contextSummary.trim()}`);
  }

  return parts.join('\n');
}

export function formatBytesCompact(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function computeStorageQuota(
  usedBytes: number,
  limitBytes: number = SUPABASE_FREE_STORAGE_LIMIT_BYTES,
): { usedMb: number; limitMb: number; percent: number } {
  const safeUsed = Math.max(0, Number.isFinite(usedBytes) ? usedBytes : 0);
  const safeLimit = Math.max(1, limitBytes);
  const usedMb = Math.round((safeUsed / (1024 * 1024)) * 10) / 10;
  const limitMb = Math.round(safeLimit / (1024 * 1024));
  const percent = Math.min(100, Math.round((safeUsed / safeLimit) * 1000) / 10);
  return { usedMb, limitMb, percent };
}
