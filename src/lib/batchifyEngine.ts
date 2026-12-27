import {
  findAvailableStudyWindow,
  type ScheduleBlock,
} from './scheduleUtils';

/** Even chapter boundaries avoid a short final fragment in long one-shot videos. */
export function chapterRanges(durationSec:number){
 const duration=Math.max(1,Math.round(durationSec))
 const count=duration<=1800?1:Math.max(2,Math.round(duration/1500))
 return Array.from({length:count},(_,i)=>{
 const start=Math.floor(duration*i/count)
 return {start,durationSec:Math.floor(duration*(i+1)/count)-start}
 })
}

export type LectureTag = 'core' | 'code-lab' | 'exam-high-yield' | 'optional';

export interface BatchModule {
  id: string;
  title: string;
  summary?: string;
  objective?: string;
  prerequisites?: string[];
  recallPrompts: string[];
  videoIds: string[];
  mastered?: boolean;
}

export interface BatchRankingInput {
  lastAccessedAt?: string | null;
  id: string;
  title: string;
  updatedAt: string;
  inProgressCount: number;
  watchedFraction: number;
  activeCount: number;
  completedCount: number;
  dueRevisionCount: number;
  examDaysRemaining: number | null;
  targetDateIso: string | null;
  weakFlagCount: number;
  isPinnedToWorkspace: boolean;
  isInUpNextQueue: boolean;
}

export interface RankedBatchCatalog {
  heroBatchId: string | null;
  upNextQueueIds: string[];
  examSprintIds: string[];
  catalogIds: string[];
  completedIds: string[];
  scoresById: Record<string, number>;
}

/**
 * Weighted smart course ranking:
 * 0.30 Continuation + 0.25 Revision Urgency + 0.20 Exam Proximity + 0.15 Weak Flags + 0.10 Pinned
 */
export function computeCourseRankScore(input: BatchRankingInput): number {
  const continuation =
    input.inProgressCount > 0 || (input.watchedFraction > 0 && input.watchedFraction < 1)
      ? 0.55 + Math.min(0.45, input.watchedFraction * 0.45)
      : input.activeCount > 0 && input.completedCount < input.activeCount
        ? 0.2
        : 0;

  const revisionUrgency = Math.min(1, input.dueRevisionCount / 4);

  const daysToTarget =
    input.examDaysRemaining !== null
      ? input.examDaysRemaining
      : input.targetDateIso
        ? Math.max(
            0,
            Math.ceil((Date.parse(input.targetDateIso) - Date.now()) / 86_400_000),
          )
        : null;

  const examProximity =
    daysToTarget === null
      ? 0
      : daysToTarget <= 3
        ? 1
        : daysToTarget <= 10
          ? 0.78
          : daysToTarget <= 21
            ? 0.5
            : 0.2;

  const weakFlags = Math.min(1, input.weakFlagCount / 3);
  const pinned = input.isPinnedToWorkspace ? 1 : 0;

  const raw =
    0.3 * continuation +
    0.25 * revisionUrgency +
    0.2 * examProximity +
    0.15 * weakFlags +
    0.1 * pinned;

  return Math.round(raw * 1000) / 1000;
}

export function rankCoursesForCatalog(
  inputs: readonly BatchRankingInput[],
  upNextOrderIds?: readonly string[],
): RankedBatchCatalog {
  if (inputs.length === 0) {
    return {
      heroBatchId: null,
      upNextQueueIds: [],
      examSprintIds: [],
      catalogIds: [],
      completedIds: [],
      scoresById: {},
    };
  }

  const scoresById: Record<string, number> = {};
  for (const item of inputs) {
    scoresById[item.id] = computeCourseRankScore(item);
  }

  const sorted = [...inputs].sort((a, b) => {
    const diff = (scoresById[b.id] ?? 0) - (scoresById[a.id] ?? 0);
    if (Math.abs(diff) > 0.001) return diff;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });

  const completedIds = sorted
    .filter((c) => c.activeCount > 0 && c.completedCount >= c.activeCount)
    .map((c) => c.id);
  const completedSet = new Set(completedIds);

  // Never promote a completed course into "Continue Watching" (B-19).
  const heroCandidate =
    sorted.filter(c=>c.activeCount>0 && !completedSet.has(c.id))
      .sort((a,b)=>(Date.parse(b.lastAccessedAt ?? '')||0)-(Date.parse(a.lastAccessedAt ?? '')||0))[0] ?? null;
  const heroBatchId = heroCandidate?.id ?? null;

  // Exclude heroBatchId from main catalog grid immediately below Hero
  const catalogIds = sorted
    .filter((c) => c.id !== heroBatchId && !completedSet.has(c.id))
    .map((c) => c.id);

  // Preserve explicit user queue ordering for Up Next cards first, then active in-progress courses
  const orderIndex = new Map<string, number>();
  if (upNextOrderIds) {
    upNextOrderIds.forEach((id, idx) => orderIndex.set(id, idx));
  }

  const upNextCandidates = sorted.filter(
    (c) =>
      c.id !== heroBatchId &&
      (c.isInUpNextQueue || c.inProgressCount > 0) &&
      !completedSet.has(c.id),
  );

  upNextCandidates.sort((a, b) => {
    const aQueued = orderIndex.has(a.id);
    const bQueued = orderIndex.has(b.id);
    if (aQueued && bQueued) {
      return (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0);
    }
    if (aQueued) return -1;
    if (bQueued) return 1;
    return 0;
  });

  const upNextQueueIds = upNextCandidates.map((c) => c.id);

  const examSprintIds = sorted
    .filter(
      (c) =>
        c.id !== heroBatchId &&
        (c.dueRevisionCount > 0 ||
          c.weakFlagCount > 0 ||
          (c.examDaysRemaining !== null && c.examDaysRemaining <= 14)) &&
        !completedSet.has(c.id),
    )
    .map((c) => c.id);

  return {
    heroBatchId,
    upNextQueueIds,
    examSprintIds,
    catalogIds,
    completedIds,
    scoresById,
  };
}

export interface CourseCompletionStats {
  totalCount: number;
  activeCount: number;
  completedCount: number;
  skippedCount: number;
  remainingCount: number;
  completionPct: number;
  totalDurationSec: number;
  remainingDurationSec: number;
  unknownDurationCount: number;
  remainingUnknownDurationCount: number;
}

export function computeCourseCompletionStats(
  videos: ReadonlyArray<{
    duration_sec: number;
    last_watched_sec: number;
    is_completed: boolean;
    skipped?: boolean;
  }>,
): CourseCompletionStats {
  const totalCount = videos.length;
  let skippedCount = 0;
  let activeCount = 0;
  let completedCount = 0;
  let totalDurationSec = 0;
  let remainingDurationSec = 0;
  let unknownDurationCount = 0;
  let remainingUnknownDurationCount = 0;

  for (const v of videos) {
    if (v.skipped) {
      skippedCount += 1;
      continue;
    }
    activeCount += 1;
    const dur =
      Number.isFinite(v.duration_sec) && v.duration_sec > 0 ? v.duration_sec : 0;
    if (dur === 0) {
      unknownDurationCount += 1;
    }
    totalDurationSec += dur;
    if (v.is_completed) {
      completedCount += 1;
    } else if (dur === 0) {
      remainingUnknownDurationCount += 1;
    } else {
      const watched = Math.min(dur, Math.max(0, v.last_watched_sec || 0));
      remainingDurationSec += Math.max(0, dur - watched);
    }
  }

  const remainingCount = Math.max(0, activeCount - completedCount);
  const completionPct =
    activeCount === 0
      ? 0
      : Math.round((completedCount / activeCount) * 100);

  return {
    totalCount,
    activeCount,
    completedCount,
    skippedCount,
    remainingCount,
    completionPct,
    totalDurationSec,
    remainingDurationSec,
    unknownDurationCount,
    remainingUnknownDurationCount,
  };
}

/**
 * Honest remaining-time formatter that distinguishes completed courses from untimed lectures (B-15).
 */
export function formatRemainingCourseDuration(
  stats: Pick<
    CourseCompletionStats,
    | 'activeCount'
    | 'remainingCount'
    | 'remainingDurationSec'
    | 'remainingUnknownDurationCount'
  >,
): string {
  if (stats.activeCount === 0) return 'No active lectures';
  if (stats.remainingCount === 0) return 'Done';
  if (stats.remainingDurationSec <= 0) {
    return stats.remainingUnknownDurationCount > 0
      ? 'Duration pending'
      : '0m left';
  }
  const totalMins = Math.max(1, Math.round(stats.remainingDurationSec / 60));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const base =
    hrs === 0
      ? `${mins}m left`
      : mins > 0
        ? `${hrs}h ${mins}m left`
        : `${hrs}h left`;
  if (stats.remainingUnknownDurationCount > 0) {
    return `${base} (+${stats.remainingUnknownDurationCount} untimed)`;
  }
  return base;
}

export type PacingStatus =
  | 'On Track'
  | 'Behind'
  | 'Ahead'
  | 'Not Enough History'
  | 'Completed';

export interface LectureActivitySample {
  is_completed: boolean;
  skipped?: boolean;
  duration_sec?: number;
  last_watched_sec?: number;
  completed_at?: string | null;
  updated_at?: string | null;
}

export interface CompletionVelocitySummary {
  windowDays: 7 | 14;
  completedInWindow: number;
  activeSampleDays: number;
  recentLecturesPerDay: number;
  recentMinsPerDay: number;
  hasEnoughHistory: boolean;
}

/**
 * Computes real completion velocity from recent active study history (last 7 or 14 days) (B-18).
 */
export function computeRecentCompletionVelocity(
  videos: ReadonlyArray<LectureActivitySample>,
  now: Date = new Date(),
): CompletionVelocitySummary {
  const endMs = now.getTime();
  const summarizeWindow = (windowDays: 7 | 14): CompletionVelocitySummary => {
    const startMs = endMs - windowDays * 86_400_000;
    let completedInWindow = 0;
    let watchedSecInWindow = 0;
    const activeDays = new Set<string>();

    for (const v of videos) {
      if (v.skipped) continue;
      const rawTs = v.completed_at ?? v.updated_at ?? null;
      if (!rawTs) continue;
      const parsedMs = Date.parse(rawTs);
      if (!Number.isFinite(parsedMs) || parsedMs < startMs || parsedMs > endMs + 86_400_000) {
        continue;
      }
      const dt = new Date(parsedMs);
      const dayKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

      if (v.is_completed) {
        completedInWindow += 1;
        activeDays.add(dayKey);
        const dur =
          Number.isFinite(v.duration_sec) && (v.duration_sec ?? 0) > 0
            ? v.duration_sec!
            : Math.max(25 * 60, v.last_watched_sec ?? 0);
        watchedSecInWindow += dur;
      } else if ((v.last_watched_sec ?? 0) >= 60) {
        activeDays.add(dayKey);
        watchedSecInWindow += v.last_watched_sec ?? 0;
      }
    }

    const activeSampleDays = activeDays.size;
    const hasEnoughHistory = completedInWindow >= 2 || activeSampleDays >= 2;
    const recentLecturesPerDay =
      Math.round((completedInWindow / windowDays) * 10) / 10;
    const recentMinsPerDay = Math.round(watchedSecInWindow / 60 / windowDays);

    return {
      windowDays,
      completedInWindow,
      activeSampleDays,
      recentLecturesPerDay,
      recentMinsPerDay,
      hasEnoughHistory,
    };
  };

  const sevenDay = summarizeWindow(7);
  if (sevenDay.hasEnoughHistory) return sevenDay;
  return summarizeWindow(14);
}

export interface TargetPacingReport {
  targetDateIso: string;
  daysRemaining: number;
  remainingLectures: number;
  lecturesPerDay: number;
  minsPerDay: number;
  recentLecturesPerDay: number | null;
  recentMinsPerDay: number | null;
  activeSampleDays: number;
  velocityWindowDays: 7 | 14;
  hasEnoughHistory: boolean;
  status: PacingStatus;
}

export function parseLocalIsoDate(raw:string){
 const iso=/^(\d{4})-(\d{2})-(\d{2})(?:$|T| )/.exec(raw.trim());
 const dmy=/^(\d{2})-(\d{2})-(\d{4})$/.exec(raw.trim());
 if(!iso&&!dmy)return null;
 const [year,month,day]=(iso?iso.slice(1):dmy!.slice(1).reverse()).map(Number);
 const date=new Date(year,month-1,day);
 return date.getMonth()===month-1&&date.getDate()===day?date:null;
}
export function formatMinutes(mins:number){
 const m=Math.ceil(mins);
 return m<60?m+'m':Math.floor(m/60)+'h'+(m%60?' '+m%60+'m':'');
}
export function paceLabel(p:TargetPacingReport){
 return p.lecturesPerDay+' lectures/day · '+formatMinutes(p.minsPerDay)+'/day · '+p.daysRemaining+(p.daysRemaining===1?' day left':' days left');
}
export function computeTargetDatePacing(
  remainingLectures: number,
  remainingDurationSec: number,
  targetDateIso: string,
  now: Date = new Date(),
  recentPaceOrVelocity?: number | CompletionVelocitySummary,
): TargetPacingReport {
  const safeRemaining = Math.max(0, remainingLectures);
  // Count inclusive local calendar days, including 23- and 25-hour DST days.
  const ordinal = (d: Date) => Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());
  const startToday = ordinal(now);
  const target = parseLocalIsoDate(targetDateIso);
  const startTarget = target ? ordinal(target) : startToday + 13 * 86_400_000;
  const daysRemaining = Math.max(1, (startTarget - startToday) / 86_400_000 + 1);

  const velocity: CompletionVelocitySummary | null =
    typeof recentPaceOrVelocity === 'number'
      ? {
          windowDays: 7,
          completedInWindow: Math.max(2, Math.round(recentPaceOrVelocity * 7)),
          activeSampleDays: 2,
          recentLecturesPerDay: Math.max(0, Math.round(recentPaceOrVelocity * 10) / 10),
          recentMinsPerDay: Math.round(recentPaceOrVelocity * 25),
          hasEnoughHistory: Number.isFinite(recentPaceOrVelocity),
        }
      : (recentPaceOrVelocity ?? null);

  if (safeRemaining === 0) {
    return {
      targetDateIso,
      daysRemaining,
      remainingLectures: 0,
      lecturesPerDay: 0,
      minsPerDay: 0,
      recentLecturesPerDay: velocity?.hasEnoughHistory ? velocity.recentLecturesPerDay : null,
      recentMinsPerDay: velocity?.hasEnoughHistory ? velocity.recentMinsPerDay : null,
      activeSampleDays: velocity?.activeSampleDays ?? 0,
      velocityWindowDays: velocity?.windowDays ?? 7,
      hasEnoughHistory: Boolean(velocity?.hasEnoughHistory),
      status: 'Completed',
    };
  }

  const lecturesPerDay = Math.round((safeRemaining / daysRemaining) * 10) / 10;
  const effectiveSec =
    remainingDurationSec > 0 ? remainingDurationSec : safeRemaining * 25 * 60;
  const minsPerDay = Math.max(1, Math.ceil(effectiveSec / 60 / daysRemaining));

  let status: PacingStatus;
  if (startTarget < startToday) {
    status = 'Behind';
  } else if (!velocity || !velocity.hasEnoughHistory) {
    status = 'Not Enough History';
  } else {
    const required = Math.max(0.1, lecturesPerDay);
    const ratio = velocity.recentLecturesPerDay / required;
    if (ratio >= 1.15) {
      status = 'Ahead';
    } else if (ratio >= 0.85) {
      status = 'On Track';
    } else {
      status = 'Behind';
    }
  }

  return {
    targetDateIso,
    daysRemaining,
    remainingLectures: safeRemaining,
    lecturesPerDay,
    minsPerDay,
    recentLecturesPerDay: velocity?.hasEnoughHistory ? velocity.recentLecturesPerDay : null,
    recentMinsPerDay: velocity?.hasEnoughHistory ? velocity.recentMinsPerDay : null,
    activeSampleDays: velocity?.activeSampleDays ?? 0,
    velocityWindowDays: velocity?.windowDays ?? 7,
    hasEnoughHistory: Boolean(velocity?.hasEnoughHistory),
    status,
  };
}

export interface PlannedBatchStudyBlock {
  sourceKey: string;
  title: string;
  dateIso: string;
  startTime: string;
  endTime: string;
  durationMins: number;
}

export function buildPlannerStudyBlocksForBatch(params: {
  batchId?: string;
  courseTitle: string;
  lecturesPerDay: number;
  minsPerDay: number;
  startHour?: number;
  daysCount?: number;
  startDate?: Date;
  existingBlocks?: readonly ScheduleBlock[];
}): PlannedBatchStudyBlock[] {
  const daysCount = Math.max(1, Math.min(7, params.daysCount ?? 5));
  const durationMins = Math.max(20, Math.min(180, Math.round(params.minsPerDay || 45)));
  const startHour = params.startHour ?? 18;
  const preferredStartMins = startHour * 60;

  const base = params.startDate ?? new Date();
  const blocks: PlannedBatchStudyBlock[] = [];
  const batchKey = params.batchId ?? params.courseTitle.toLowerCase().replace(/\s+/g, '-');

  for (let i = 0; i < daysCount; i += 1) {
    const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const dateIso = `${yyyy}-${mm}-${dd}`;

    const slot = findAvailableStudyWindow(
      params.existingBlocks ?? [],
      dateIso,
      durationMins,
      preferredStartMins,
      params.batchId,
    );

    blocks.push({
      sourceKey: `batchify:${batchKey}:${dateIso}`,
      title: `${params.courseTitle} (${Math.max(1, Math.ceil(params.lecturesPerDay))} lec)`,
      dateIso,
      startTime: slot.startTime,
      endTime: slot.endTime,
      durationMins,
    });
  }
  return blocks;
}

export function buildSmartCurriculumAiPrompt(params: {
  courseTitle: string;
  channelTitle?: string | null;
  lectures: ReadonlyArray<{ title: string }>;
}): string {
  const numbered = params.lectures
    .map((l, idx) => `${idx + 1}. ${l.title}`)
    .join('\n');

  return [
    `Organize this study course into structured modules for LOCUS Batchify.`,
    `Course: "${params.courseTitle}"${params.channelTitle ? ` (${params.channelTitle})` : ''}`,
    `Lectures (1-based index):`,
    numbered || '1. Lecture 1',
    ``,
    `Return ONLY valid JSON matching this schema:`,
    `{`,
    `  "objective": "Clear 1-sentence learning outcome for the course",`,
    `  "targetDays": 14,`,
    `  "modules": [`,
    `    {`,
    `      "title": "Module 1: Foundations",`,
    `      "summary": "Brief concept takeaway",`,
    `      "objective": "Clear measurable outcome for this module",`,
    `      "prerequisites": ["Basic algebra"],`,
    `      "recallPrompts": ["Explain concept A in your own words", "Solve edge case B"],`,
    `      "lectureIndices": [1, 2],`,
    `      "tags": { "1": "core", "2": "exam-high-yield" }`,
    `    }`,
    `  ]`,
    `}`,
    `Allowed tag values: "core", "code-lab", "exam-high-yield", "optional".`,
  ].join('\n');
}

export interface SmartCurriculumValidationReport {
  totalCourseLectures: number;
  assignedByJsonCount: number;
  duplicateReferences: string[];
  unknownReferences: string[];
  omittedVideoIds: string[];
  omittedTitles: string[];
  ignoredTags: string[];
  preservedOriginalOrder: boolean;
}

export interface ParsedCurriculumResult {
  ok: true;
  objective: string | null;
  targetDays: number | null;
  modules: BatchModule[];
  tagsByVideoId: Record<string, LectureTag>;
  validation: SmartCurriculumValidationReport;
}

export type ParseCurriculumResponse =
  | ParsedCurriculumResult
  | { ok: false; error: string };

const ALLOWED_TAGS = new Set<LectureTag>([
  'core',
  'code-lab',
  'exam-high-yield',
  'optional',
]);

export function parseSmartCurriculumJson(
  rawText: string,
  videos: ReadonlyArray<{ id: string; title: string }>,
): ParseCurriculumResponse {
  const cleaned = rawText
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/,\s*([}\]])/g, '$1')
    .trim();

  if (!cleaned) {
    return { ok: false, error: 'Paste JSON from your AI assistant to build modules.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return {
      ok: false,
      error: 'Could not parse JSON. Ensure the AI response contains only valid JSON.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Curriculum JSON must be an object with a modules array.' };
  }

  const root = parsed as Record<string, unknown>;
  const rawModules = Array.isArray(root.modules) ? root.modules : null;
  if (!rawModules || rawModules.length === 0) {
    return { ok: false, error: 'Curriculum JSON needs at least one module in "modules".' };
  }

  const tagsByVideoId: Record<string, LectureTag> = {};
  const assignedVideoIds = new Set<string>();
  const duplicateReferences: string[] = [];
  const unknownReferences: string[] = [];
  const ignoredTags: string[] = [];
  const modules: BatchModule[] = [];

  for (let mIdx = 0; mIdx < rawModules.length; mIdx += 1) {
    const rawMod = rawModules[mIdx];
    if (!rawMod || typeof rawMod !== 'object') continue;
    const modObj = rawMod as Record<string, unknown>;
    const modTitle =
      typeof modObj.title === 'string' && modObj.title.trim()
        ? modObj.title.trim()
        : `Module ${mIdx + 1}`;
    const summary =
      typeof modObj.summary === 'string' && modObj.summary.trim()
        ? modObj.summary.trim()
        : undefined;
    const modObjective =
      typeof modObj.objective === 'string' && modObj.objective.trim()
        ? modObj.objective.trim()
        : undefined;
    const prerequisites = Array.isArray(modObj.prerequisites)
      ? modObj.prerequisites
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .map((p) => p.trim())
          .slice(0, 6)
      : undefined;
    const recallPrompts = Array.isArray(modObj.recallPrompts)
      ? modObj.recallPrompts
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .slice(0, 3)
      : [];

    const indices = Array.isArray(modObj.lectureIndices)
      ? modObj.lectureIndices
      : Array.isArray(modObj.lectures)
        ? modObj.lectures
        : [];
    const videoIds: string[] = [];

    for (const ref of indices) {
      let targetVid: { id: string; title: string } | undefined;
      if (typeof ref === 'number' && Number.isFinite(ref)) {
        const idx = Math.floor(ref) - 1;
        targetVid = idx >= 0 && idx < videos.length ? videos[idx] : undefined;
      } else if (typeof ref === 'string') {
        const numeric = Number(ref);
        if (
          ref.trim() !== '' &&
          Number.isFinite(numeric) &&
          numeric >= 1 &&
          numeric <= videos.length
        ) {
          targetVid = videos[Math.floor(numeric) - 1];
        } else {
          const lower = ref.trim().toLowerCase();
          targetVid = lower
            ? videos.find(
                (v) => v.id === ref || v.title.toLowerCase().includes(lower),
              )
            : undefined;
        }
      }

      if (!targetVid) {
        unknownReferences.push(String(ref));
      } else if (assignedVideoIds.has(targetVid.id)) {
        duplicateReferences.push(`#${videos.indexOf(targetVid) + 1} ${targetVid.title}`);
      } else {
        assignedVideoIds.add(targetVid.id);
        videoIds.push(targetVid.id);
      }
    }

    if (modObj.tags && typeof modObj.tags === 'object') {
      for (const [k, rawTag] of Object.entries(modObj.tags as Record<string, unknown>)) {
        if (typeof rawTag !== 'string') continue;
        const normalizedTag = rawTag.trim().toLowerCase() as LectureTag;
        if (!ALLOWED_TAGS.has(normalizedTag)) {
          ignoredTags.push(`${k}: "${rawTag}"`);
          continue;
        }
        const idx = Number(k);
        const vid =
          k.trim() !== '' && Number.isFinite(idx) && idx >= 1 && idx <= videos.length
            ? videos[Math.floor(idx) - 1]
            : videos.find((v) => v.id === k);
        if (vid) {
          tagsByVideoId[vid.id] = normalizedTag;
        } else {
          unknownReferences.push(`tag:${k}`);
        }
      }
    }

    modules.push({
      id: `mod-${mIdx + 1}-${Date.now().toString(36)}`,
      title: modTitle,
      summary,
      objective: modObjective,
      prerequisites,
      recallPrompts,
      videoIds,
    });
  }

  const assignedByJsonCount = assignedVideoIds.size;

  // Never silently drop lectures — track omitted lectures explicitly and preserve them in the final module
  const omittedVideos = videos.filter((v) => !assignedVideoIds.has(v.id));
  const omittedVideoIds = omittedVideos.map((v) => v.id);
  const omittedTitles = omittedVideos.map((v) => v.title);
  if (omittedVideoIds.length > 0 && modules.length > 0) {
    const last = modules[modules.length - 1]!;
    last.videoIds.push(...omittedVideoIds);
  }

  if (modules.length === 0) {
    return { ok: false, error: 'No valid modules found in JSON payload.' };
  }

  const objective =
    typeof root.objective === 'string' && root.objective.trim()
      ? root.objective.trim()
      : null;
  const targetDays =
    typeof root.targetDays === 'number' && Number.isFinite(root.targetDays) && root.targetDays > 0
      ? Math.min(365, Math.round(root.targetDays))
      : null;

  return {
    ok: true,
    objective,
    targetDays,
    modules,
    tagsByVideoId,
    validation: {
      totalCourseLectures: videos.length,
      assignedByJsonCount,
      duplicateReferences,
      unknownReferences,
      omittedVideoIds,
      omittedTitles,
      ignoredTags,
      preservedOriginalOrder: true,
    },
  };
}

export type ExamCramFilterMode =
  | 'all-priority'
  | 'exam-high-yield'
  | 'flagged-revision'
  | 'core';

export interface ExamCramFilterableVideo {
  id: string;
  tag?: LectureTag | null;
  skipped?: boolean;
  needs_revision?: boolean;
}

/**
 * Non-destructive Exam Cram lecture filter (Stage 5).
 * Never mutates or deletes underlying course lectures.
 */
export function filterVideosForExamCram<T extends ExamCramFilterableVideo>(
  videos: ReadonlyArray<T>,
  mode: ExamCramFilterMode,
  dueVideoIds?: ReadonlySet<string>,
): T[] {
  const active = videos.filter((v) => !v.skipped);
  switch (mode) {
    case 'exam-high-yield':
      return active.filter((v) => v.tag === 'exam-high-yield');
    case 'flagged-revision':
      return active.filter(
        (v) => Boolean(v.needs_revision) || Boolean(dueVideoIds?.has(v.id)),
      );
    case 'core':
      return active.filter((v) => v.tag === 'core' || v.tag === 'code-lab');
    case 'all-priority':
    default:
      return active.filter(
        (v) =>
          v.tag === 'exam-high-yield' ||
          v.tag === 'core' ||
          Boolean(v.needs_revision) ||
          Boolean(dueVideoIds?.has(v.id)) ||
          v.tag !== 'optional',
      );
  }
}

/* =============================================================================
   CANONICAL CURRICULUM ORDERING, SKIP SEMANTICS & AUTO-ADVANCE COORDINATOR
   (B-05, B-10, B-11, B-20)
   ============================================================================= */

export interface OrderableVideo {
  id: string;
  title: string;
  position: number;
  original_position?: number | null;
  last_watched_sec: number;
  is_completed: boolean;
  skipped?: boolean;
  updated_at?: string | null;
}

/**
 * Single canonical lecture sequence selector (B-11).
 * Derives one authoritative linear playback order from batch modules (when present)
 * and falls back to explicit lecture `position`, ensuring Course Timeline, Prev/Next,
 * Auto-Advance, Roadmap, Episodes, and Resume Hero never diverge.
 */
export function getCanonicalOrderedVideos<T extends OrderableVideo>(
  modules: ReadonlyArray<Pick<BatchModule, 'id' | 'videoIds'>> | null | undefined,
  videos: ReadonlyArray<T>,
): T[] {
  if (videos.length === 0) return [];
  const sortedByPosition = [...videos].sort((a, b) => a.position - b.position);
  if (!modules || modules.length === 0) {
    return sortedByPosition;
  }

  const byId = new Map<string, T>();
  for (const v of sortedByPosition) {
    byId.set(v.id, v);
  }

  const ordered: T[] = [];
  const seen = new Set<string>();
  for (const mod of modules) {
    for (const vid of mod.videoIds) {
      if (seen.has(vid)) continue;
      const found = byId.get(vid);
      if (found) {
        seen.add(vid);
        ordered.push(found);
      }
    }
  }

  for (const v of sortedByPosition) {
    if (!seen.has(v.id)) {
      seen.add(v.id);
      ordered.push(v);
    }
  }

  return ordered;
}

/**
 * Selects the default lecture to resume for a course, strictly skipping `skipped` items (B-10).
 */
export function resolveResumeVideo<T extends OrderableVideo>(
  orderedVideos: ReadonlyArray<T>,
): T | null {
  if (orderedVideos.length === 0) return null;
  const active = orderedVideos.filter((v) => !v.skipped);
  const inProgress = active.filter((v) => !v.is_completed && v.last_watched_sec > 0);
  if (inProgress.length > 0) {
    // Pick the most recently watched in-progress lecture; preserve canonical order when timestamps tie or are absent.
    let best = inProgress[0]!;
    let bestTs = best.updated_at ? Date.parse(best.updated_at) || 0 : 0;
    for (let i = 1; i < inProgress.length; i += 1) {
      const candidate = inProgress[i]!;
      const ts = candidate.updated_at ? Date.parse(candidate.updated_at) || 0 : 0;
      if (ts > bestTs) {
        best = candidate;
        bestTs = ts;
      }
    }
    return best;
  }
  return (
    active.find((v) => !v.is_completed) ??
    active[0] ??
    orderedVideos[0] ??
    null
  );
}

/**
 * Resolves previous and next non-skipped lectures relative to `activeVideoId`
 * using the canonical lecture sequence (B-10, B-11).
 */
export function resolveAdjacentActiveVideos<T extends OrderableVideo>(
  orderedVideos: ReadonlyArray<T>,
  activeVideoId: string | null | undefined,
): {
  activeIndex: number;
  prevVideo: T | null;
  nextVideo: T | null;
} {
  if (!activeVideoId || orderedVideos.length === 0) {
    return { activeIndex: -1, prevVideo: null, nextVideo: null };
  }
  const activeIndex = orderedVideos.findIndex((v) => v.id === activeVideoId);
  if (activeIndex === -1) {
    return { activeIndex: -1, prevVideo: null, nextVideo: null };
  }

  let prevVideo: T | null = null;
  for (let i = activeIndex - 1; i >= 0; i -= 1) {
    if (!orderedVideos[i]!.skipped) {
      prevVideo = orderedVideos[i]!;
      break;
    }
  }

  let nextVideo: T | null = null;
  for (let i = activeIndex + 1; i < orderedVideos.length; i += 1) {
    if (!orderedVideos[i]!.skipped) {
      nextVideo = orderedVideos[i]!;
      break;
    }
  }

  return { activeIndex, prevVideo, nextVideo };
}

export type AutoAdvanceResolution<T extends OrderableVideo = OrderableVideo> =
  | {
      kind: 'lecture';
      batchId: string;
      batchTitle: string;
      video: T;
    }
  | {
      kind: 'course';
      batchId: string;
      batchTitle: string;
      video: T;
    }
  | {
      kind: 'course-complete';
      batchId: string;
      batchTitle: string;
    };

/**
 * Queue & Next-Item Coordinator (B-05).
 * Determines what should play next after a lecture ends:
 * 1) Next non-skipped lecture in the current course's canonical order.
 * 2) If at course end and `autoAdvanceUpNext` is ON, first unfinished active lecture
 *    from the next eligible queued course in `upNextBatchIds`.
 * 3) Otherwise `course-complete`.
 */
export function resolveAutoAdvanceTarget<T extends OrderableVideo>(params: {
  currentBatchId: string;
  currentVideoId: string;
  autoAdvanceUpNext: boolean;
  batches: Record<
    string,
    { id: string; title: string; modules?: ReadonlyArray<Pick<BatchModule, 'id' | 'videoIds'>> | null }
  >;
  videosByBatch: Record<string, ReadonlyArray<T>>;
  upNextBatchIds: ReadonlyArray<string>;
}): AutoAdvanceResolution<T> {
  const currentBatch = params.batches[params.currentBatchId];
  const currentTitle = currentBatch?.title ?? 'Course';
  const currentOrdered = getCanonicalOrderedVideos(
    currentBatch?.modules,
    params.videosByBatch[params.currentBatchId] ?? [],
  );
  const activeIndex = currentOrdered.findIndex((v) => v.id === params.currentVideoId);

  // 1) Next unfinished, non-skipped lecture AFTER the current lecture
  let nextUnfinished: T | null = null;
  if (activeIndex >= 0) {
    for (let i = activeIndex + 1; i < currentOrdered.length; i += 1) {
      const candidate = currentOrdered[i]!;
      if (!candidate.skipped && !candidate.is_completed) {
        nextUnfinished = candidate;
        break;
      }
    }
    // 2) If all later lectures are already completed/skipped, pick the first remaining
    //    unfinished, non-skipped lecture earlier in the course
    if (!nextUnfinished) {
      for (let i = 0; i < activeIndex; i += 1) {
        const candidate = currentOrdered[i]!;
        if (!candidate.skipped && !candidate.is_completed) {
          nextUnfinished = candidate;
          break;
        }
      }
    }
  } else {
    nextUnfinished =
      currentOrdered.find((v) => !v.skipped && !v.is_completed) ?? null;
  }

  if (nextUnfinished) {
    return {
      kind: 'lecture',
      batchId: params.currentBatchId,
      batchTitle: currentTitle,
      video: nextUnfinished,
    };
  }

  if (params.autoAdvanceUpNext) {
    for (const queuedId of params.upNextBatchIds) {
      if (queuedId === params.currentBatchId) continue;
      const nextBatch = params.batches[queuedId];
      if (!nextBatch) continue;
      const queuedOrdered = getCanonicalOrderedVideos(
        nextBatch.modules,
        params.videosByBatch[queuedId] ?? [],
      );
      const activeUnfinished = queuedOrdered.filter(
        (v) => !v.skipped && !v.is_completed,
      );
      if (activeUnfinished.length > 0) {
        const resume = resolveResumeVideo(activeUnfinished);
        if (resume) {
          return {
            kind: 'course',
            batchId: nextBatch.id,
            batchTitle: nextBatch.title,
            video: resume,
          };
        }
      }
    }
  }

  return {
    kind: 'course-complete',
    batchId: params.currentBatchId,
    batchTitle: currentTitle,
  };
}

/**
 * Reorders modules safely within bounds (B-20).
 */
export function reorderModulesList(
  modules: ReadonlyArray<BatchModule>,
  fromIndex: number,
  toIndex: number,
): BatchModule[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= modules.length ||
    toIndex >= modules.length ||
    fromIndex === toIndex
  ) {
    return [...modules];
  }
  const next = [...modules];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return [...modules];
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Moves a lecture within or across modules to an exact target index (B-20).
 */
export function reorderVideoAcrossModules(
  modules: ReadonlyArray<BatchModule>,
  videoId: string,
  targetModuleId: string,
  targetIndex?: number,
): BatchModule[] {
  const cleaned = modules.map((m) => ({
    ...m,
    videoIds: m.videoIds.filter((id) => id !== videoId),
  }));
  return cleaned.map((m) => {
    if (m.id !== targetModuleId) return m;
    const ids = [...m.videoIds];
    if (
      targetIndex !== undefined &&
      targetIndex >= 0 &&
      targetIndex <= ids.length
    ) {
      ids.splice(targetIndex, 0, videoId);
    } else {
      ids.push(videoId);
    }
    return { ...m, videoIds: ids };
  });
}

/**
 * Synchronizes each video's linear `position` and `module_id` to match canonical module order (B-11, B-20).
 */
export function applyCanonicalPositionsToVideos<
  T extends OrderableVideo & { module_id?: string | null },
>(
  modules: ReadonlyArray<BatchModule> | null | undefined,
  videos: ReadonlyArray<T>,
): T[] {
  const ordered = getCanonicalOrderedVideos(modules, videos);
  const moduleByVideoId = new Map<string, string>();
  for (const mod of modules ?? []) {
    for (const vid of mod.videoIds) {
      moduleByVideoId.set(vid, mod.id);
    }
  }
  return ordered.map((v, idx) => ({
    ...v,
    original_position:
      v.original_position !== undefined && v.original_position !== null
        ? v.original_position
        : v.position,
    position: idx,
    module_id: moduleByVideoId.get(v.id) ?? v.module_id ?? null,
  }));
}

/* =============================================================================
   PHASE 1 PERSONALIZED LEARNING: LESSON-LEVEL UP NEXT, MODULE MILESTONES &
   HONEST LEARNING ANALYTICS
   ============================================================================= */

export interface LessonUpNextVideo extends OrderableVideo {
  batch_id: string;
  youtube_id?: string | null;
  duration_sec: number;
  tag?: LectureTag | null;
  linked_material_id?: string | null;
}

export interface LessonUpNextBatch {
  id: string;
  title: string;
  thumbnail_url?: string | null;
  modules?: ReadonlyArray<Pick<BatchModule, 'id' | 'title' | 'videoIds'>> | null;
}

export interface LessonUpNextItem<T extends LessonUpNextVideo = LessonUpNextVideo> {
  batchId: string;
  batchTitle: string;
  batchThumbnail: string | null;
  video: T;
  moduleTitle: string | null;
  canonicalIndex: number;
  totalActiveInCourse: number;
  reason: 'next-in-course' | 'resume-other-course';
}

/**
 * Derives 2–4 concrete upcoming unfinished, non-skipped lessons from canonical course order.
 * Works cleanly even when the learner only has a single course (no empty Up Next strip!).
 */
export function deriveLessonUpNextQueue<T extends LessonUpNextVideo>(params: {
  batches: ReadonlyArray<LessonUpNextBatch>;
  videosByBatch: Record<string, ReadonlyArray<T>>;
  heroBatchId: string | null;
  heroResumeVideoId?: string | null;
  limit?: number;
}): LessonUpNextItem<T>[] {
  const limit = Math.max(1, Math.min(8, params.limit ?? 4));
  const results: LessonUpNextItem<T>[] = [];
  const seenVideoIds = new Set<string>();

  const findModuleTitle = (
    batch: LessonUpNextBatch,
    videoId: string,
  ): string | null => {
    for (const mod of batch.modules ?? []) {
      if (mod.videoIds.includes(videoId)) return mod.title;
    }
    return null;
  };

  // 1. Pull upcoming lessons from the active hero course immediately after the hero resume lecture
  const heroBatch = params.heroBatchId
    ? params.batches.find((b) => b.id === params.heroBatchId)
    : params.batches[0];

  if (heroBatch) {
    const ordered = getCanonicalOrderedVideos(
      heroBatch.modules,
      params.videosByBatch[heroBatch.id] ?? [],
    );
    const active = ordered.filter((v) => !v.skipped);
    const resumeVid = params.heroResumeVideoId
      ? active.find((v) => v.id === params.heroResumeVideoId) ??
        resolveResumeVideo(active)
      : resolveResumeVideo(active);

    const startIdx = resumeVid
      ? active.findIndex((v) => v.id === resumeVid.id) + 1
      : 0;

    for (let i = Math.max(0, startIdx); i < active.length && results.length < limit; i += 1) {
      const vid = active[i]!;
      if (vid.is_completed || seenVideoIds.has(vid.id)) continue;
      seenVideoIds.add(vid.id);
      results.push({
        batchId: heroBatch.id,
        batchTitle: heroBatch.title,
        batchThumbnail: heroBatch.thumbnail_url ?? null,
        video: vid,
        moduleTitle: findModuleTitle(heroBatch, vid.id),
        canonicalIndex: i + 1,
        totalActiveInCourse: active.length,
        reason: 'next-in-course',
      });
    }
  }

  // 2. Fill remaining slots with the resume lecture from other active courses
  if (results.length < limit) {
    for (const batch of params.batches) {
      if (results.length >= limit) break;
      if (heroBatch && batch.id === heroBatch.id) continue;
      const ordered = getCanonicalOrderedVideos(
        batch.modules,
        params.videosByBatch[batch.id] ?? [],
      );
      const active = ordered.filter((v) => !v.skipped);
      const unfinished = active.filter((v) => !v.is_completed);
      if (unfinished.length === 0) continue;
      const resumeVid = resolveResumeVideo(unfinished);
      if (!resumeVid || seenVideoIds.has(resumeVid.id)) continue;
      seenVideoIds.add(resumeVid.id);
      const activeIdx = active.findIndex((v) => v.id === resumeVid.id);
      results.push({
        batchId: batch.id,
        batchTitle: batch.title,
        batchThumbnail: batch.thumbnail_url ?? null,
        video: resumeVid,
        moduleTitle: findModuleTitle(batch, resumeVid.id),
        canonicalIndex: activeIdx >= 0 ? activeIdx + 1 : 1,
        totalActiveInCourse: active.length,
        reason: 'resume-other-course',
      });
    }
  }

  return results;
}

export interface ModuleMilestoneSummary {
  moduleId: string;
  title: string;
  summary?: string;
  objective?: string;
  prerequisites: string[];
  activeCount: number;
  completedCount: number;
  completionPct: number;
  totalDurationSec: number;
  remainingDurationSec: number;
  linkedResourceCount: number;
  codeLabCount: number;
  highYieldCount: number;
  hasRecallSaved: boolean;
  recallConfidence: number | null;
  /** True only when lectures are finished AND recall confidence is strong (>=4 or no recall required). */
  isReadyForMastery: boolean;
  /** Strictly reflects explicit user mastery confirmation — never auto-inflated. */
  mastered: boolean;
}

export interface CourseMilestonesReport {
  modules: ModuleMilestoneSummary[];
  totalModules: number;
  completedModules: number;
  confirmedMasteredModules: number;
  nextMilestone: ModuleMilestoneSummary | null;
}

/**
 * Evaluates structured module milestones and honest mastery readiness.
 * Never marks a module mastered automatically from simply opening or clicking lectures.
 */
export function computeCourseMilestones(params: {
  batchId: string;
  modules: ReadonlyArray<BatchModule> | null | undefined;
  videos: ReadonlyArray<{
    id: string;
    duration_sec: number;
    last_watched_sec: number;
    is_completed: boolean;
    skipped?: boolean;
    tag?: LectureTag | null;
    linked_material_id?: string | null;
  }>;
  microRecallByModule: Record<
    string,
    { answer: string; confidence: number; updatedAt?: string }
  >;
}): CourseMilestonesReport {
  const effectiveModules: BatchModule[] =
    params.modules && params.modules.length > 0
      ? [...params.modules]
      : [
          {
            id: '__default__',
            title: 'Course Syllabus',
            recallPrompts: [],
            videoIds: params.videos.map((v) => v.id),
            mastered: false,
          },
        ];

  const videoById = new Map(params.videos.map((v) => [v.id, v]));
  const summaries: ModuleMilestoneSummary[] = effectiveModules.map((mod) => {
    const modVideos = mod.videoIds
      .map((id) => videoById.get(id))
      .filter((v): v is NonNullable<typeof v> => Boolean(v));
    const stats = computeCourseCompletionStats(modVideos);
    const activeVideos = modVideos.filter((v) => !v.skipped);
    const linkedResourceCount = activeVideos.filter((v) =>
      Boolean(v.linked_material_id),
    ).length;
    const codeLabCount = activeVideos.filter((v) => v.tag === 'code-lab').length;
    const highYieldCount = activeVideos.filter(
      (v) => v.tag === 'exam-high-yield',
    ).length;

    const recall = params.microRecallByModule[`${params.batchId}:${mod.id}`];
    const hasRecallSaved = Boolean(recall && recall.answer.trim().length > 0);
    const recallConfidence = hasRecallSaved ? recall!.confidence : null;

    const allLecturesDone = stats.activeCount > 0 && stats.remainingCount === 0;
    const recallRequirementMet =
      mod.recallPrompts.length === 0
        ? recallConfidence === null || recallConfidence >= 4
        : hasRecallSaved && (recallConfidence ?? 0) >= 4;

    return {
      moduleId: mod.id,
      title: mod.title,
      summary: mod.summary,
      objective: mod.objective,
      prerequisites: mod.prerequisites ?? [],
      activeCount: stats.activeCount,
      completedCount: stats.completedCount,
      completionPct: stats.completionPct,
      totalDurationSec: stats.totalDurationSec,
      remainingDurationSec: stats.remainingDurationSec,
      linkedResourceCount,
      codeLabCount,
      highYieldCount,
      hasRecallSaved,
      recallConfidence,
      isReadyForMastery: allLecturesDone && recallRequirementMet,
      mastered: Boolean(mod.mastered),
    };
  });

  const completedModules = summaries.filter(
    (m) => m.activeCount > 0 && m.completedCount >= m.activeCount,
  ).length;
  const confirmedMasteredModules = summaries.filter((m) => m.mastered).length;
  const nextMilestone =
    summaries.find((m) => !m.mastered) ??
    summaries.find((m) => m.activeCount > 0 && m.completedCount < m.activeCount) ??
    null;

  return {
    modules: summaries,
    totalModules: summaries.length,
    completedModules,
    confirmedMasteredModules,
    nextMilestone,
  };
}

export interface BatchifyLearningAnalytics {
  totalWatchedVideoMins: number;
  totalCodingPracticeMins: number;
  completedLectures: number;
  totalActiveLectures: number;
  completedRecalls: number;
  avgRecallConfidence: number | null;
  confirmedMasteredModules: number;
  totalModules: number;
  dueRevisionCount: number;
  plannedBatchSessionsCount: number;
  recommendation: {
    batchId: string;
    title: string;
    rationale: string;
  } | null;
}

/**
 * Strictly honest Batchify Learning Analytics.
 * Separates genuine watched video minutes from coding practice minutes, tracks real
 * completed recalls and confirmed masteries, and explains recommendations transparently.
 */
export function computeBatchifyLearningAnalytics(params: {
  batches: ReadonlyArray<{
    id: string;
    title: string;
    target_date?: string | null;
    modules?: ReadonlyArray<BatchModule> | null;
  }>;
  videosByBatch: Record<
    string,
    ReadonlyArray<{
      id: string;
      duration_sec: number;
      last_watched_sec: number;
      watched_seconds?: number;
      is_completed: boolean;
      skipped?: boolean;
      updated_at?: string | null;
    }>
  >;
  microRecallByModule: Record<
    string,
    { answer: string; confidence: number; updatedAt?: string }
  >;
  revisionQueue: ReadonlyArray<{
    deep_link: string;
    is_resolved: boolean;
    next_review_at: string | null;
  }>;
  codingPracticeByBatch: Record<string, number>;
  scheduleBlocks: ReadonlyArray<{
    sourceType?: string;
    sourceBatchId?: string | null;
  }>;
  heroBatchId?: string | null;
}): BatchifyLearningAnalytics {
  let totalWatchedSec = 0;
  let completedLectures = 0;
  let totalActiveLectures = 0;
  let confirmedMasteredModules = 0;
  let totalModules = 0;

  const batchIds = new Set(params.batches.map((b) => b.id));

  for (const batch of params.batches) {
    const videos = params.videosByBatch[batch.id] ?? [];
    for (const v of videos) {
      if (v.skipped) continue;
      totalActiveLectures += 1;
      if (v.is_completed) completedLectures += 1;
      const genuineWatched = Math.max(
        v.watched_seconds ?? 0,
        v.last_watched_sec ?? 0,
      );
      totalWatchedSec += Math.max(0, genuineWatched);
    }

    const mods = batch.modules ?? [];
    totalModules += mods.length;
    confirmedMasteredModules += mods.filter((m) => Boolean(m.mastered)).length;
  }

  let totalCodingSec = 0;
  for (const [bId, secs] of Object.entries(params.codingPracticeByBatch)) {
    if (secs > 0 && (batchIds.has(bId) || bId === 'locus-global-scratchpad')) {
      totalCodingSec += secs;
    }
  }

  const scopedRecalls = Object.entries(params.microRecallByModule).filter(
    ([key, entry]) => {
      const bId = key.split(':')[0] ?? '';
      return batchIds.has(bId) && entry.answer.trim().length > 0;
    },
  );
  const completedRecalls = scopedRecalls.length;
  const avgRecallConfidence =
    completedRecalls > 0
      ? Math.round(
          (scopedRecalls.reduce((acc, [, e]) => acc + e.confidence, 0) /
            completedRecalls) *
            10,
        ) / 10
      : null;

  const nowMs = Date.now();
  const dueRevisionCount = params.revisionQueue.filter((item) => {
    if (item.is_resolved) return false;
    const isForVisibleBatch = Array.from(batchIds).some((bId) =>
      item.deep_link.includes(bId),
    );
    if (!isForVisibleBatch) return false;
    return !item.next_review_at || Date.parse(item.next_review_at) <= nowMs;
  }).length;

  const plannedBatchSessionsCount = params.scheduleBlocks.filter(
    (b) =>
      b.sourceType === 'batchify' &&
      (!b.sourceBatchId || batchIds.has(b.sourceBatchId)),
  ).length;

  let recommendation: BatchifyLearningAnalytics['recommendation'] = null;
  const topBatch =
    (params.heroBatchId
      ? params.batches.find((b) => b.id === params.heroBatchId)
      : null) ?? params.batches[0];

  if (topBatch) {
    const videos = params.videosByBatch[topBatch.id] ?? [];
    const stats = computeCourseCompletionStats(videos);
    const batchDue = params.revisionQueue.filter(
      (r) => !r.is_resolved && r.deep_link.includes(topBatch.id),
    ).length;

    const reasons: string[] = [];
    if (stats.completedCount > 0 && stats.remainingCount > 0) {
      reasons.push(
        `in progress (${stats.completedCount}/${stats.activeCount} lectures done)`,
      );
    } else if (stats.remainingCount > 0) {
      reasons.push(`${stats.remainingCount} active lectures remaining`);
    }
    if (batchDue > 0) {
      reasons.push(`${batchDue} due revision ${batchDue === 1 ? 'item' : 'items'}`);
    }
    if (topBatch.target_date) {
      const daysLeft = Math.max(
        0,
        Math.ceil((Date.parse(topBatch.target_date) - nowMs) / 86_400_000),
      );
      reasons.push(
        daysLeft === 0 ? 'target date is today' : `${daysLeft}d to target date`,
      );
    }

    recommendation = {
      batchId: topBatch.id,
      title: topBatch.title,
      rationale:
        reasons.length > 0
          ? `Prioritized because it is ${reasons.join(' · ')}.`
          : 'Prioritized as your most recently active course.',
    };
  }

  return {
    totalWatchedVideoMins: Math.round(totalWatchedSec / 60),
    totalCodingPracticeMins: Math.round(totalCodingSec / 60),
    completedLectures,
    totalActiveLectures,
    completedRecalls,
    avgRecallConfidence,
    confirmedMasteredModules,
    totalModules,
    dueRevisionCount,
    plannedBatchSessionsCount,
    recommendation,
  };
}


