export type ScheduleDayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun .. 6 = Sat

export type ScheduleRecurrenceKind = 'one-time' | 'recurring';

export type ScheduleBlockStatus = 'scheduled' | 'live' | 'paused' | 'ended';

export interface ScheduleBlock {
  id: string;
  title: string;
  workspaceId: string | null;
  subjectTag: string;
  recurrence: ScheduleRecurrenceKind;
  /** YYYY-MM-DD when recurrence === 'one-time' */
  date: string;
  /** Selectable days when recurrence === 'recurring' (1=Mon..6=Sat, 0=Sun) */
  daysOfWeek: ScheduleDayOfWeek[];
  /** HH:MM 24h format */
  startTime: string;
  /** HH:MM 24h format */
  endTime: string;
  linkedCountdownId: string | null;
  alarmChime: boolean;
  autoEnterStudyMode: boolean;
  createdAt: string;
  /** Optional provenance metadata for idempotent generated blocks (B-17) */
  sourceType?: 'batchify';
  sourceBatchId?: string;
  sourceKey?: string;
}

export interface WeekStripDay {
  isoDate: string;
  dayOfWeek: ScheduleDayOfWeek;
  shortLabel: string;
  dayNumber: number;
  isToday: boolean;
}

/** Mon–Sun ordered week days matching Regain Schedule strip */
export const SCHEDULE_WEEK_DAYS: ReadonlyArray<{
  day: ScheduleDayOfWeek;
  short: string;
  label: string;
}> = [
  { day: 1, short: 'Mon', label: 'Monday' },
  { day: 2, short: 'Tue', label: 'Tuesday' },
  { day: 3, short: 'Wed', label: 'Wednesday' },
  { day: 4, short: 'Thu', label: 'Thursday' },
  { day: 5, short: 'Fri', label: 'Friday' },
  { day: 6, short: 'Sat', label: 'Saturday' },
  { day: 0, short: 'Sun', label: 'Sunday' },
] as const;

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 0;
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  return h * 60 + m;
}

export function formatMinutesTo12h(hhmm: string): string {
  const total = parseTimeToMinutes(hhmm);
  const h24 = Math.floor(total / 60);
  const mins = total % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

export function computeScheduleDurationMins(
  startTime: string,
  endTime: string,
): number {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  if (end > start) {
    return end - start;
  }
  // Handle overnight wrap gracefully if end <= start (minimum 15m)
  const wrapped = 24 * 60 - start + end;
  return Math.max(15, Math.min(720, wrapped));
}

export function formatScheduleDuration(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function getDayOfWeekFromIsoDate(isoDate: string): ScheduleDayOfWeek {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y || 2026, (m || 1) - 1, d || 1);
  return date.getDay() as ScheduleDayOfWeek;
}

export function toLocalIsoFromDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Builds the Mon–Sun week strip containing `anchorIsoDate`.
 */
export function buildMonSunWeekStrip(
  anchorIsoDate: string,
  todayIsoDate: string,
): WeekStripDay[] {
  const [y, m, d] = anchorIsoDate.split('-').map(Number);
  const anchor = new Date(y || 2026, (m || 1) - 1, d || 1);
  const dow = anchor.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() + offsetToMonday);

  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const days: WeekStripDay[] = [];
  for (let i = 0; i < 7; i += 1) {
    const current = new Date(monday);
    current.setDate(monday.getDate() + i);
    const iso = toLocalIsoFromDate(current);
    days.push({
      isoDate: iso,
      dayOfWeek: current.getDay() as ScheduleDayOfWeek,
      shortLabel: labels[i] ?? 'Day',
      dayNumber: current.getDate(),
      isToday: iso === todayIsoDate,
    });
  }
  return days;
}

export function doesScheduleBlockOccurOnDate(
  block: ScheduleBlock,
  isoDate: string,
): boolean {
  if (block.recurrence === 'one-time') {
    return block.date === isoDate;
  }
  const dow = getDayOfWeekFromIsoDate(isoDate);
  return block.daysOfWeek.includes(dow);
}

export function makeOccurrenceKey(blockId: string, isoDate: string): string {
  return `${blockId}::${isoDate}`;
}

export function resolveBlockStatusForDate(
  block: ScheduleBlock,
  isoDate: string,
  explicitStatus: ScheduleBlockStatus | undefined,
  nowDate: Date = new Date(),
): ScheduleBlockStatus {
  if (explicitStatus) {
    return explicitStatus;
  }
  const todayIso = toLocalIsoFromDate(nowDate);
  if (isoDate < todayIso) {
    return 'ended';
  }
  if (isoDate > todayIso) {
    return 'scheduled';
  }
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const endMins = parseTimeToMinutes(block.endTime);
  if (nowMins >= endMins && endMins > parseTimeToMinutes(block.startTime)) {
    return 'ended';
  }
  return 'scheduled';
}

export function isBlockReadyToStart(
  block: ScheduleBlock,
  nowDate: Date,
  explicitStatus: ScheduleBlockStatus | undefined,
): boolean {
  const todayIso = toLocalIsoFromDate(nowDate);
  if (!doesScheduleBlockOccurOnDate(block, todayIso)) return false;
  if (explicitStatus && explicitStatus !== 'scheduled') return false;

  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const startMins = parseTimeToMinutes(block.startTime);
  const endMins = parseTimeToMinutes(block.endTime);
  // Ready within [startTime, startTime + 15m) and before endTime
  const windowEnd = Math.min(
    endMins > startMins ? endMins : startMins + 15,
    startMins + 15,
  );
  return nowMins >= startMins && nowMins < windowEnd;
}

export function formatRecurrenceSummary(block: ScheduleBlock): string {
  if (block.recurrence === 'one-time') {
    return 'One-Time';
  }
  if (block.daysOfWeek.length === 7) {
    return 'Every Day';
  }
  const ordered = SCHEDULE_WEEK_DAYS.filter((d) =>
    block.daysOfWeek.includes(d.day),
  ).map((d) => d.short);
  if (
    ordered.length === 5 &&
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].every((d) => ordered.includes(d))
  ) {
    return 'Weekdays';
  }
  return ordered.length > 0 ? ordered.join(' · ') : 'Weekly';
}

export function sumScheduledFocusMinutes(
  blocks: readonly ScheduleBlock[],
  isoDate: string,
): number {
  let total = 0;
  for (const b of blocks) {
    if (!doesScheduleBlockOccurOnDate(b, isoDate)) continue;
    total += computeScheduleDurationMins(b.startTime, b.endTime);
  }
  return total;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Finds the first non-overlapping study window on `isoDate` of `durationMins`,
 * starting with `preferredStartMins` and checking evening/afternoon/morning slots
 * without colliding with user-created or other courses' scheduled blocks (B-17).
 */
export function findAvailableStudyWindow(
  existingBlocks: readonly ScheduleBlock[],
  isoDate: string,
  durationMins: number,
  preferredStartMins = 18 * 60,
  ignoreBatchId?: string,
): { startTime: string; endTime: string } {
  const safeDuration = Math.max(20, Math.min(240, Math.round(durationMins)));
  const occupied: Array<[number, number]> = [];

  for (const block of existingBlocks) {
    if (
      ignoreBatchId &&
      block.sourceType === 'batchify' &&
      block.sourceBatchId === ignoreBatchId
    ) {
      continue;
    }
    if (!doesScheduleBlockOccurOnDate(block, isoDate)) continue;
    const start = parseTimeToMinutes(block.startTime);
    const endRaw = parseTimeToMinutes(block.endTime);
    const end = endRaw > start ? endRaw : Math.min(24 * 60, start + 60);
    occupied.push([start, end]);
  }

  const fits = (candStart: number): boolean => {
    const candEnd = candStart + safeDuration;
    if (candStart < 6 * 60 || candEnd > 23 * 60 + 45) return false;
    return !occupied.some(([s, e]) => candStart < e && candEnd > s);
  };

  const candidates: number[] = [preferredStartMins];
  // Check 30-min offsets radiating forward in evening, then afternoon, then morning
  for (let m = preferredStartMins + 30; m <= 22 * 60 + 30; m += 30) {
    candidates.push(m);
  }
  for (let m = preferredStartMins - 30; m >= 7 * 60; m -= 30) {
    candidates.push(m);
  }

  for (const cand of candidates) {
    if (fits(cand)) {
      return {
        startTime: formatMinutesToHHMM(cand),
        endTime: formatMinutesToHHMM(cand + safeDuration),
      };
    }
  }

  const fallbackEnd = Math.min(23 * 60 + 45, preferredStartMins + safeDuration);
  return {
    startTime: formatMinutesToHHMM(preferredStartMins),
    endTime: formatMinutesToHHMM(fallbackEnd),
  };
}

