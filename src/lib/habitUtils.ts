export function toLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const getTodayIsoDate = toLocalIsoDate;

export function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalIsoDate(dt);
}

/**
 * Returns the last `count` local YYYY-MM-DD dates in chronological order (oldest -> today).
 */
export function getLastNDates(
  count: number,
  todayIso: string = toLocalIsoDate(),
): string[] {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    out.push(shiftIsoDate(todayIso, -i));
  }
  return out;
}

/**
 * Returns the Monday..Sunday YYYY-MM-DD dates for the current week containing `todayIso`.
 */
export function getCurrentWeekMonToSun(
  todayIso: string = toLocalIsoDate(),
): string[] {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const mondayIso = shiftIsoDate(todayIso, diffToMonday);
  const out: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    out.push(shiftIsoDate(mondayIso, i));
  }
  return out;
}

export interface HabitStreakStats {
  currentStreak: number;
  bestStreak: number;
  completedToday: boolean;
  frozenToday: boolean;
  freezeAvailableThisWeek: boolean;
  last7Completed: number;
  last30Completed: number;
  last90Completed: number;
}

/**
 * Computes current streak, all-time best streak, and 1-Day Streak Freeze shield status.
 * Frozen dates (`freezeDates`) protect a streak across a missed day without inflating completion count.
 */
export function computeHabitStreaks(
  completedDates: readonly string[],
  todayIso: string = toLocalIsoDate(),
  freezeDates: readonly string[] = [],
): HabitStreakStats {
  const uniqueSet = new Set(
    completedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  );
  const freezeSet = new Set(
    freezeDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  );

  const completedToday = uniqueSet.has(todayIso);
  const frozenToday = freezeSet.has(todayIso);

  const last7 = getLastNDates(7, todayIso);
  const freezesUsedInLast7 = last7.filter((d) => freezeSet.has(d)).length;
  const freezeAvailableThisWeek = freezesUsedInLast7 === 0;

  // Current streak: walk back from today (if done or frozen) else from yesterday
  let currentStreak = 0;
  let cursor =
    completedToday || frozenToday ? todayIso : shiftIsoDate(todayIso, -1);

  while (uniqueSet.has(cursor) || freezeSet.has(cursor)) {
    if (uniqueSet.has(cursor)) {
      currentStreak += 1;
    }
    cursor = shiftIsoDate(cursor, -1);
  }

  // Best streak across sorted union of completed + frozen dates
  const unionDates = Array.from(
    new Set([...Array.from(uniqueSet), ...Array.from(freezeSet)]),
  ).sort();
  let bestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const dateStr of unionDates) {
    const isCompleted = uniqueSet.has(dateStr);
    if (prev && shiftIsoDate(prev, 1) === dateStr) {
      if (isCompleted) run += 1;
    } else {
      run = isCompleted ? 1 : 0;
    }
    if (run > bestStreak) {
      bestStreak = run;
    }
    prev = dateStr;
  }

  const last30 = getLastNDates(30, todayIso);
  const last90 = getLastNDates(90, todayIso);
  const last7Completed = last7.filter((d) => uniqueSet.has(d)).length;
  const last30Completed = last30.filter((d) => uniqueSet.has(d)).length;
  const last90Completed = last90.filter((d) => uniqueSet.has(d)).length;

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    completedToday,
    frozenToday,
    freezeAvailableThisWeek,
    last7Completed,
    last30Completed,
    last90Completed,
  };
}

export const computeHabitStats = computeHabitStreaks;

/**
 * Enforces the strict 1 streak freeze per 7-day rolling window rule.
 * Removing an existing freeze on `targetIsoDate` is always allowed.
 */
export function canApplyStreakFreeze(
  existingFreezeDates: readonly string[],
  targetIsoDate: string = toLocalIsoDate(),
): { allowed: boolean; reason?: string } {
  const unique = new Set(
    existingFreezeDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  );
  if (unique.has(targetIsoDate)) {
    return { allowed: true };
  }
  const windowDates = new Set(getLastNDates(7, targetIsoDate));
  for (const d of unique) {
    if (windowDates.has(d)) {
      return {
        allowed: false,
        reason: '1 streak freeze allowed per 7 days',
      };
    }
  }
  return { allowed: true };
}

