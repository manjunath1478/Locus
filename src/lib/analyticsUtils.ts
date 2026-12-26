import { computeGlobalStreak } from '@/lib/commandUtils';
import { getLastNDates, shiftIsoDate, toLocalIsoDate } from '@/lib/habitUtils';
import type {
  Batch,
  BatchVideo,
  FocusSession,
  Task,
  Workspace,
} from '@/types/database';

export type AnalyticsTimeframe = '7d' | '30d' | '90d' | 'all';

export interface DeltaMetric {
  value: number;
  previousValue: number;
  deltaPct: number;
  direction: 'up' | 'down' | 'flat';
}

export interface TimeframeAnalyticsSummary {
  timeframe: AnalyticsTimeframe;
  daySpan: number;
  focusMinutes: DeltaMetric;
  consistencyPct: DeltaMetric;
  completionRatePct: DeltaMetric;
  currentStreakDays: number;
  longestStreakDays: number;
  sessionsInPeriod: FocusSession[];
  periodSeries: Array<{
    isoDate: string;
    dayLabel: string;
    minutes: number;
    goalMins: number;
  }>;
}

export interface TimeOfDayBucket {
  id: 'morning' | 'afternoon' | 'evening' | 'night';
  label: string;
  rangeLabel: string;
  minutes: number;
  sessions: number;
  sharePct: number;
}

export interface PeakProductivityMatrix {
  buckets: TimeOfDayBucket[];
  hourlyMinutes: number[]; // length 24 (index 0..23)
  peakBucket: TimeOfDayBucket | null;
  peakHour: number | null;
}

export interface HabitFocusCorrelation {
  highHabitDays: number;
  lowHabitDays: number;
  avgFocusHighHabitMins: number;
  avgFocusLowHabitMins: number;
  liftMins: number;
  hasEnoughData: boolean;
}

export interface ExamPaceSummary {
  totalLectures: number;
  completedLectures: number;
  remainingLectures: number;
  completionPct: number;
  nearestExamTitle: string | null;
  daysUntilExam: number | null;
  lecturesPerDayNeeded: number | null;
}

function getTimeframeDays(tf: AnalyticsTimeframe): number | null {
  if (tf === '7d') return 7;
  if (tf === '30d') return 30;
  if (tf === '90d') return 90;
  return null;
}

function makeDelta(current: number, previous: number): DeltaMetric {
  if (previous <= 0 && current <= 0) {
    return { value: current, previousValue: previous, deltaPct: 0, direction: 'flat' };
  }
  if (previous <= 0) {
    return { value: current, previousValue: previous, deltaPct: 100, direction: 'up' };
  }
  const diff = current - previous;
  const pct = Math.round((diff / previous) * 100);
  return {
    value: current,
    previousValue: previous,
    deltaPct: pct,
    direction: pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat',
  };
}

export function computeTimeframeAnalytics(params: {
  timeframe: AnalyticsTimeframe;
  focusSessions: readonly FocusSession[];
  tasks: readonly Task[];
  habitLogsById: Record<string, string[]>;
  habitCount: number;
  dailyGoalMins: number;
  now?: Date;
}): TimeframeAnalyticsSummary {
  const {
    timeframe,
    focusSessions,
    tasks,
    habitLogsById,
    habitCount,
    dailyGoalMins,
    now = new Date(),
  } = params;

  const todayIso = toLocalIsoDate(now);
  const explicitDays = getTimeframeDays(timeframe);

  const validSessions = focusSessions.filter(
    (s) => s.duration_mins > 0 && !Number.isNaN(Date.parse(s.completed_at)),
  );

  // Determine span for 'all'
  let spanDays = explicitDays ?? 30;
  if (explicitDays === null) {
    if (validSessions.length > 0) {
      const earliestMs = validSessions.reduce(
        (min, s) => Math.min(min, Date.parse(s.completed_at)),
        now.getTime(),
      );
      spanDays = Math.max(
        7,
        Math.ceil((now.getTime() - earliestMs) / (24 * 60 * 60 * 1000)) + 1,
      );
    } else {
      spanDays = 30;
    }
  }

  const currentDates = new Set(getLastNDates(spanDays, todayIso));
  const prevEndIso = shiftIsoDate(todayIso, -spanDays);
  const previousDates = new Set(getLastNDates(spanDays, prevEndIso));

  const minutesByDate = new Map<string, number>();
  const sessionsInPeriod: FocusSession[] = [];
  let currentFocusMins = 0;
  let previousFocusMins = 0;

  for (const s of validSessions) {
    const iso = toLocalIsoDate(new Date(s.completed_at));
    minutesByDate.set(iso, (minutesByDate.get(iso) ?? 0) + s.duration_mins);
    if (explicitDays === null || currentDates.has(iso)) {
      sessionsInPeriod.push(s);
      currentFocusMins += s.duration_mins;
    } else if (previousDates.has(iso)) {
      previousFocusMins += s.duration_mins;
    }
  }

  // Consistency: % of days in window with any logged focus (or meeting >= 50% goal)
  const consistencyThreshold = Math.max(15, Math.round(dailyGoalMins * 0.5));
  let activeCurrentDays = 0;
  for (const d of currentDates) {
    if ((minutesByDate.get(d) ?? 0) >= consistencyThreshold) {
      activeCurrentDays += 1;
    }
  }
  let activePrevDays = 0;
  for (const d of previousDates) {
    if ((minutesByDate.get(d) ?? 0) >= consistencyThreshold) {
      activePrevDays += 1;
    }
  }

  const currConsistencyPct = Math.round(
    (activeCurrentDays / Math.max(1, currentDates.size)) * 100,
  );
  const prevConsistencyPct =
    explicitDays === null
      ? currConsistencyPct
      : Math.round((activePrevDays / Math.max(1, previousDates.size)) * 100);

  // Tasks & Habits Completion Rate %
  const totalTasks = tasks.length;
  const doneTasks = tasks.filter((t) => t.is_done).length;
  const taskRatio = totalTasks > 0 ? doneTasks / totalTasks : null;

  let habitCompletedCurr = 0;
  let habitCompletedPrev = 0;
  const allHabitIds = Object.keys(habitLogsById);
  for (const id of allHabitIds) {
    const logs = habitLogsById[id] ?? [];
    for (const d of logs) {
      if (currentDates.has(d)) habitCompletedCurr += 1;
      else if (previousDates.has(d)) habitCompletedPrev += 1;
    }
  }
  const possibleHabits = Math.max(0, habitCount * currentDates.size);
  const habitRatioCurr =
    possibleHabits > 0 ? Math.min(1, habitCompletedCurr / possibleHabits) : null;
  const habitRatioPrev =
    possibleHabits > 0 ? Math.min(1, habitCompletedPrev / possibleHabits) : null;

  const combinedCurr =
    taskRatio !== null && habitRatioCurr !== null
      ? Math.round(((taskRatio + habitRatioCurr) / 2) * 100)
      : taskRatio !== null
        ? Math.round(taskRatio * 100)
        : habitRatioCurr !== null
          ? Math.round(habitRatioCurr * 100)
          : 0;

  const combinedPrev =
    explicitDays === null
      ? combinedCurr
      : habitRatioPrev !== null
        ? Math.round(habitRatioPrev * 100)
        : combinedCurr;

  // Chart series (cap chart points at 30 evenly spaced / last 30 days for legibility)
  const chartWindowDays =
    timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : Math.min(spanDays, 30);
  const chartDates = getLastNDates(chartWindowDays, todayIso);
  const periodSeries = chartDates.map((iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
    const dayLabel =
      chartWindowDays <= 7
        ? dt.toLocaleDateString('en-US', { weekday: 'short' })
        : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return {
      isoDate: iso,
      dayLabel,
      minutes: minutesByDate.get(iso) ?? 0,
      goalMins: dailyGoalMins,
    };
  });

  const streak = computeGlobalStreak(focusSessions, now);

  return {
    timeframe,
    daySpan: spanDays,
    focusMinutes:
      explicitDays === null
        ? {
            value: currentFocusMins,
            previousValue: currentFocusMins,
            deltaPct: 0,
            direction: 'flat',
          }
        : makeDelta(currentFocusMins, previousFocusMins),
    consistencyPct: makeDelta(currConsistencyPct, prevConsistencyPct),
    completionRatePct: makeDelta(combinedCurr, combinedPrev),
    currentStreakDays: streak.currentStreakDays,
    longestStreakDays: streak.longestStreakDays,
    sessionsInPeriod,
    periodSeries,
  };
}

export function computePeakProductivityMatrix(
  sessions: readonly FocusSession[],
): PeakProductivityMatrix {
  const hourlyMinutes = new Array<number>(24).fill(0);
  const bucketTotals: Record<
    TimeOfDayBucket['id'],
    { minutes: number; sessions: number }
  > = {
    morning: { minutes: 0, sessions: 0 },
    afternoon: { minutes: 0, sessions: 0 },
    evening: { minutes: 0, sessions: 0 },
    night: { minutes: 0, sessions: 0 },
  };

  let totalMins = 0;

  for (const s of sessions) {
    if (s.duration_mins <= 0) continue;
    const dt = new Date(s.completed_at);
    if (Number.isNaN(dt.getTime())) continue;
    const hour = dt.getHours();
    hourlyMinutes[hour] = (hourlyMinutes[hour] ?? 0) + s.duration_mins;
    totalMins += s.duration_mins;

    const bucketId: TimeOfDayBucket['id'] =
      hour >= 5 && hour <= 11
        ? 'morning'
        : hour >= 12 && hour <= 16
          ? 'afternoon'
          : hour >= 17 && hour <= 21
            ? 'evening'
            : 'night';

    bucketTotals[bucketId].minutes += s.duration_mins;
    bucketTotals[bucketId].sessions += 1;
  }

  const defs: Array<{
    id: TimeOfDayBucket['id'];
    label: string;
    rangeLabel: string;
  }> = [
    { id: 'morning', label: 'Morning', rangeLabel: '5 AM – 11 AM' },
    { id: 'afternoon', label: 'Afternoon', rangeLabel: '12 PM – 4 PM' },
    { id: 'evening', label: 'Evening', rangeLabel: '5 PM – 9 PM' },
    { id: 'night', label: 'Late Night', rangeLabel: '10 PM – 4 AM' },
  ];

  const buckets: TimeOfDayBucket[] = defs.map((d) => {
    const mins = bucketTotals[d.id].minutes;
    return {
      ...d,
      minutes: mins,
      sessions: bucketTotals[d.id].sessions,
      sharePct: totalMins > 0 ? Math.round((mins / totalMins) * 100) : 0,
    };
  });

  const sorted = [...buckets].sort((a, b) => b.minutes - a.minutes);
  const peakBucket = sorted[0] && sorted[0].minutes > 0 ? sorted[0] : null;

  let peakHour: number | null = null;
  let bestHourMins = 0;
  for (let h = 0; h < 24; h += 1) {
    if ((hourlyMinutes[h] ?? 0) > bestHourMins) {
      bestHourMins = hourlyMinutes[h] ?? 0;
      peakHour = h;
    }
  }

  return {
    buckets,
    hourlyMinutes,
    peakBucket,
    peakHour,
  };
}

export function computeHabitFocusCorrelation(params: {
  focusSessions: readonly FocusSession[];
  habitLogsById: Record<string, string[]>;
  activeHabitIds: readonly string[];
  windowDays?: number;
  now?: Date;
}): HabitFocusCorrelation {
  const {
    focusSessions,
    habitLogsById,
    activeHabitIds,
    windowDays = 30,
    now = new Date(),
  } = params;

  const todayIso = toLocalIsoDate(now);
  const dates = getLastNDates(windowDays, todayIso);
  const focusByDate = new Map<string, number>();

  for (const s of focusSessions) {
    if (s.duration_mins <= 0) continue;
    const dt = new Date(s.completed_at);
    if (Number.isNaN(dt.getTime())) continue;
    const iso = toLocalIsoDate(dt);
    focusByDate.set(iso, (focusByDate.get(iso) ?? 0) + s.duration_mins);
  }

  const totalHabits = activeHabitIds.length;
  if (totalHabits === 0) {
    return {
      highHabitDays: 0,
      lowHabitDays: 0,
      avgFocusHighHabitMins: 0,
      avgFocusLowHabitMins: 0,
      liftMins: 0,
      hasEnoughData: false,
    };
  }

  let highDays = 0;
  let highFocusSum = 0;
  let lowDays = 0;
  let lowFocusSum = 0;

  for (const d of dates) {
    const mins = focusByDate.get(d) ?? 0;
    let doneCount = 0;
    for (const hid of activeHabitIds) {
      if ((habitLogsById[hid] ?? []).includes(d)) {
        doneCount += 1;
      }
    }
    const habitPct = doneCount / totalHabits;
    // Only evaluate days where the student engaged with either focus or habits
    if (mins === 0 && doneCount === 0) continue;

    if (habitPct >= 0.7) {
      highDays += 1;
      highFocusSum += mins;
    } else {
      lowDays += 1;
      lowFocusSum += mins;
    }
  }

  const avgHigh = highDays > 0 ? Math.round(highFocusSum / highDays) : 0;
  const avgLow = lowDays > 0 ? Math.round(lowFocusSum / lowDays) : 0;

  return {
    highHabitDays: highDays,
    lowHabitDays: lowDays,
    avgFocusHighHabitMins: avgHigh,
    avgFocusLowHabitMins: avgLow,
    liftMins: avgHigh - avgLow,
    hasEnoughData: highDays > 0 && lowDays > 0,
  };
}

export function computeExamReadinessPace(params: {
  batches: Record<string, Batch>;
  videosByBatch: Record<string, BatchVideo[]>;
  countdowns: ReadonlyArray<{ title: string; targetDate: string }>;
  now?: Date;
}): ExamPaceSummary {
  const { videosByBatch, countdowns, now = new Date() } = params;

  let totalLectures = 0;
  let completedLectures = 0;
  for (const list of Object.values(videosByBatch)) {
    for (const v of list) {
      totalLectures += 1;
      if (v.is_completed) completedLectures += 1;
    }
  }

  const remainingLectures = Math.max(0, totalLectures - completedLectures);
  const completionPct =
    totalLectures > 0 ? Math.round((completedLectures / totalLectures) * 100) : 0;

  const nowMs = now.getTime();
  const upcoming = countdowns
    .map((c) => ({
      title: c.title,
      ms: Date.parse(c.targetDate),
    }))
    .filter((c) => Number.isFinite(c.ms) && c.ms > nowMs)
    .sort((a, b) => a.ms - b.ms)[0];

  if (!upcoming) {
    return {
      totalLectures,
      completedLectures,
      remainingLectures,
      completionPct,
      nearestExamTitle: null,
      daysUntilExam: null,
      lecturesPerDayNeeded: null,
    };
  }

  const daysUntilExam = Math.max(
    1,
    Math.ceil((upcoming.ms - nowMs) / (24 * 60 * 60 * 1000)),
  );
  const lecturesPerDayNeeded =
    remainingLectures > 0
      ? Number((remainingLectures / daysUntilExam).toFixed(1))
      : 0;

  return {
    totalLectures,
    completedLectures,
    remainingLectures,
    completionPct,
    nearestExamTitle: upcoming.title,
    daysUntilExam,
    lecturesPerDayNeeded,
  };
}

export function buildAnalyticsCsv(
  sessions: readonly FocusSession[],
  workspaces: Record<string, Workspace>,
): string {
  const header = 'date,time,workspace,mode,duration_mins,completed_fully';
  const rows = [...sessions]
    .sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at))
    .map((s) => {
      const dt = new Date(s.completed_at);
      const isoDate = Number.isNaN(dt.getTime()) ? '' : toLocalIsoDate(dt);
      const time = Number.isNaN(dt.getTime())
        ? ''
        : dt.toTimeString().slice(0, 5);
      const wsName = s.workspace_id
        ? workspaces[s.workspace_id]?.name ?? 'Workspace'
        : 'All Workspaces';
      const safeWs = `"${wsName.replace(/"/g, '""')}"`;
      return `${isoDate},${time},${safeWs},${s.mode},${s.duration_mins},${
        s.completed_fully === false ? 'false' : 'true'
      }`;
    });
  return [header, ...rows].join('\n');
}
