import type { PriorityLevel } from '@/types/database';

export interface ParsedQuickTask {
  title: string;
  priority: PriorityLevel;
  dueAt: string | null;
  dueDateIso: string | null;
  dueTimeHHMM: string | null;
  dueLabel: string | null;
  priorityLabel: string | null;
  hasSmartTokens: boolean;
}

const WEEKDAY_INDEX: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function toLocalDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 18, 0, 0, 0);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Parses natural-language task/planner input such as:
 *   "OS assignment Friday high priority"
 *   "DBMS quiz tomorrow 6pm urgent"
 * Extracts clean title, priority, due date/time ISO, and compact preview labels.
 */
export function parseNaturalLanguageTask(
  rawInput: string,
  now: Date = new Date(),
): ParsedQuickTask {
  let working = rawInput.trim();
  if (!working) {
    return {
      title: '',
      priority: 'medium',
      dueAt: null,
      dueDateIso: null,
      dueTimeHHMM: null,
      dueLabel: null,
      priorityLabel: null,
      hasSmartTokens: false,
    };
  }

  let priority: PriorityLevel = 'medium';
  let priorityLabel: string | null = null;
  let targetDate: Date | null = null;
  let dueLabel: string | null = null;
  let dueTimeHHMM: string | null = null;
  let timeHour = 18;
  let timeMinute = 0;
  let hasExplicitTime = false;

  // 1. Priority tokens
  const priorityMatchers: Array<{ re: RegExp; value: PriorityLevel; label: string }> = [
    { re: /\b(?:urgent|asap|critical|p1)\b/i, value: 'high', label: 'Urgent' },
    { re: /\b(?:high(?:\s+priority)?|priority\s+high|!high)\b/i, value: 'high', label: 'High' },
    { re: /\b(?:low(?:\s+priority)?|priority\s+low|!low|p3)\b/i, value: 'low', label: 'Low' },
    { re: /\b(?:medium(?:\s+priority)?|med(?:\s+priority)?|normal(?:\s+priority)?|p2)\b/i, value: 'medium', label: 'Medium' },
  ];

  for (const pm of priorityMatchers) {
    if (pm.re.test(working)) {
      priority = pm.value;
      priorityLabel = pm.label;
      working = working.replace(pm.re, ' ');
      break;
    }
  }

  // 2. Time tokens (e.g., "6pm", "6:30 pm", "at 18:00")
  const timeMatch = working.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i)
    ?? working.match(/\b(?:at\s+)([01]?\d|2[0-3]):([0-5]\d)\b/i);
  if (timeMatch && timeMatch[1]) {
    let h = Number.parseInt(timeMatch[1], 10);
    const m = timeMatch[2] ? Number.parseInt(timeMatch[2], 10) : 0;
    const mer = timeMatch[3]?.toLowerCase();
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      timeHour = h;
      timeMinute = m;
      dueTimeHHMM = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      hasExplicitTime = true;
      working = working.replace(timeMatch[0], ' ');
    }
  }

  // 3. Date tokens: today, tomorrow, in N days, (next/this) weekday
  if (/\btoday\b/i.test(working)) {
    targetDate = addDays(now, 0);
    dueLabel = 'Today';
    working = working.replace(/\btoday\b/i, ' ');
  } else if (/\btomorrow\b|\btmrw?\b/i.test(working)) {
    targetDate = addDays(now, 1);
    dueLabel = 'Tomorrow';
    working = working.replace(/\btomorrow\b|\btmrw?\b/i, ' ');
  } else {
    const inDaysMatch = working.match(/\bin\s+(\d{1,2})\s+days?\b/i);
    if (inDaysMatch && inDaysMatch[1]) {
      const delta = Math.min(60, Math.max(1, Number.parseInt(inDaysMatch[1], 10)));
      targetDate = addDays(now, delta);
      dueLabel = `In ${delta}d`;
      working = working.replace(inDaysMatch[0], ' ');
    } else {
      const wdMatch = working.match(
        /\b(?:(next|this|on)\s+)?(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)\b/i,
      );
      if (wdMatch && wdMatch[2]) {
        const targetIdx = WEEKDAY_INDEX[wdMatch[2].toLowerCase()];
        if (targetIdx !== undefined) {
          const curIdx = now.getDay();
          let delta = (targetIdx - curIdx + 7) % 7;
          if (delta === 0) {
            delta = wdMatch[1]?.toLowerCase() === 'next' ? 7 : 0;
          } else if (wdMatch[1]?.toLowerCase() === 'next' && delta < 4) {
            delta += 7;
          }
          targetDate = addDays(now, delta);
          dueLabel =
            delta === 0
              ? 'Today'
              : delta === 1
                ? 'Tomorrow'
                : `${WEEKDAY_SHORT[targetDate.getDay()]}`;
          working = working.replace(wdMatch[0], ' ');
        }
      }
    }
  }

  if (!targetDate && hasExplicitTime) {
    targetDate = addDays(now, 0);
    dueLabel = 'Today';
  }

  if (targetDate) {
    targetDate.setHours(timeHour, timeMinute, 0, 0);
    if (hasExplicitTime && dueLabel) {
      const displayHour = timeHour % 12 || 12;
      const suffix = timeHour >= 12 ? 'pm' : 'am';
      const minStr = timeMinute > 0 ? `:${String(timeMinute).padStart(2, '0')}` : '';
      dueLabel = `${dueLabel} ${displayHour}${minStr}${suffix}`;
    }
  }

  const cleanTitle = working
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,–—-]+|[\s,–—-]+$/g, '')
    .trim();

  return {
    title: cleanTitle || rawInput.trim(),
    priority,
    dueAt: targetDate ? targetDate.toISOString() : null,
    dueDateIso: targetDate ? toLocalDateString(targetDate) : null,
    dueTimeHHMM,
    dueLabel,
    priorityLabel,
    hasSmartTokens: Boolean(dueLabel || priorityLabel),
  };
}
