import { useMemo } from 'react';
import {
  computeDaysUntilIso,
  DESK_STUDY_QUOTES,
} from '@/components/desk-display/deskDisplayUtils';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { doesScheduleBlockOccurOnDate, parseTimeToMinutes, toLocalIsoFromDate } from '@/lib/scheduleUtils';
import { cn } from '@/lib/utils';
import { useCommandStore } from '@/stores/useCommandStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { useThemeStore } from '@/stores/useThemeStore';

export interface EInkPaperFaceProps {
  now: Date;
  nightDim: boolean;
  embedded?: boolean;
}

/**
 * Face 3 — E-Ink Paper Desk Board (Ultra-calm, zero-animation monochrome paper aesthetic).
 */
export function EInkPaperFace({
  now,
  nightDim,
  embedded = false,
}: EInkPaperFaceProps) {
  const colorMode = useThemeStore((s) => s.colorMode);
  const focusSessions = useCommandStore((s) => s.focusSessions);
  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);
  const countdowns = useCountdownStore((s) => s.items);
  const scheduleBlocks = useScheduleStore((s) => s.blocks);

  const isLightPaper = colorMode === 'light' && !nightDim;

  // Build 28-day study consistency heatmap
  const heatmapDays = useMemo(() => {
    const minsByDate = new Map<string, number>();
    for (const s of focusSessions) {
      if (s.duration_mins <= 0) continue;
      const key = toLocalIsoDate(new Date(s.completed_at));
      minsByDate.set(key, (minsByDate.get(key) ?? 0) + s.duration_mins);
    }

    const days: Array<{ key: string; mins: number; level: 0 | 1 | 2 | 3 }> = [];
    for (let offset = 27; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = toLocalIsoDate(d);
      const mins = minsByDate.get(key) ?? 0;
      const level: 0 | 1 | 2 | 3 =
        mins >= 90 ? 3 : mins >= 45 ? 2 : mins > 0 ? 1 : 0;
      days.push({ key, mins, level });
    }
    return days;
  }, [focusSessions, now]);

  const topCountdown = useMemo(() => {
    const sorted = [...countdowns].sort(
      (a, b) => Date.parse(a.target_date) - Date.parse(b.target_date),
    );
    return sorted.find((c) => c.is_pinned) ?? sorted[0] ?? null;
  }, [countdowns]);

  const todaysSchedule = useMemo(() => {
    const todayIso = toLocalIsoFromDate(now);
    return scheduleBlocks
      .filter((b) => doesScheduleBlockOccurOnDate(b, todayIso))
      .sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime))
      .slice(0, 4);
  }, [scheduleBlocks, now]);

  const openTasks = useMemo(() => {
    const list: Array<{ id: string; title: string }> = [];
    for (const id of taskOrder) {
      const t = tasksById[id];
      if (!t || t.is_done) continue;
      list.push({ id: t.id, title: t.title });
      if (list.length >= 5) break;
    }
    return list;
  }, [taskOrder, tasksById]);

  const quote =
    DESK_STUDY_QUOTES[now.getDate() % DESK_STUDY_QUOTES.length] ??
    DESK_STUDY_QUOTES[0];

  const dateLine = now.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const timeLine = now.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });

  const paperStyle = nightDim
    ? { backgroundColor: '#000000', color: '#D9822B', borderColor: 'rgba(217,130,43,0.35)' }
    : isLightPaper
      ? { backgroundColor: '#F4F2EC', color: '#1A1916', borderColor: '#2B2924' }
      : { backgroundColor: '#121212', color: '#EAE6DC', borderColor: '#3A3832' };

  return (
    <div
      data-testid="desk-face-eink"
      className={cn(
        'mx-auto w-full',
        embedded ? 'p-4' : 'max-w-5xl px-4 py-8 sm:px-8',
      )}
    >
      <div
        className="rounded-locus-md border-2 p-6 sm:p-8"
        style={paperStyle}
      >
        {/* Top E-Paper Masthead */}
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-current/25 pb-4">
          <div>
            <p className="font-mono text-[10px] font-bold tracking-[0.22em] uppercase opacity-65">
              LOCUS E-INK DESK EDITION · ZERO GLARE
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              {dateLine}
            </h2>
          </div>
          <span className="font-mono text-2xl font-bold tabular-nums sm:text-3xl">
            {timeLine}
          </span>
        </header>

        {/* Main Editorial 2-Column Paper Grid */}
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-12">
          {/* Left: Top Exam Days + 28-Day Study Consistency Heatmap */}
          <div className="space-y-6 md:col-span-5 md:border-r md:border-current/20 md:pr-6">
            <div>
              <p className="font-mono text-[10px] font-bold tracking-[0.18em] uppercase opacity-60">
                PRIMARY TARGET
              </p>
              {topCountdown ? (
                <div className="mt-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-6xl font-bold leading-none tabular-nums">
                      {computeDaysUntilIso(topCountdown.target_date, now)}
                    </span>
                    <span className="font-mono text-xs uppercase opacity-70">
                      days remaining
                    </span>
                  </div>
                  <p className="mt-2 font-serif text-lg font-medium">
                    {topCountdown.title}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-sm opacity-70">No active countdown set.</p>
              )}
            </div>

            <div className="border-t border-current/20 pt-5">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] font-bold tracking-[0.18em] uppercase opacity-60">
                  28-DAY CONSISTENCY
                </p>
                <span className="font-mono text-[10px] opacity-65">
                  {heatmapDays.filter((d) => d.mins > 0).length}/28 active
                </span>
              </div>
              <div className="mt-3 grid grid-cols-7 gap-1.5">
                {heatmapDays.map((day) => (
                  <div
                    key={day.key}
                    title={`${day.key}: ${day.mins}m`}
                    className="aspect-square rounded-[3px] border border-current/30"
                    style={{
                      backgroundColor:
                        day.level === 0
                          ? 'transparent'
                          : day.level === 1
                            ? 'color-mix(in srgb, currentColor 25%, transparent)'
                            : day.level === 2
                              ? 'color-mix(in srgb, currentColor 55%, transparent)'
                              : 'currentColor',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right: Today's Schedule + Open Tasks */}
          <div className="space-y-6 md:col-span-7">
            <div>
              <p className="font-mono text-[10px] font-bold tracking-[0.18em] uppercase opacity-60">
                TODAY&apos;S STUDY TIMETABLE
              </p>
              {todaysSchedule.length === 0 ? (
                <p className="mt-2 text-sm opacity-70">
                  Open schedule — ideal for unhurried deep work.
                </p>
              ) : (
                <ul className="mt-2.5 divide-y divide-current/15">
                  {todaysSchedule.map((b) => (
                    <li
                      key={b.id}
                      className="flex items-baseline justify-between gap-3 py-2 text-sm"
                    >
                      <span className="font-medium">{b.title}</span>
                      <span className="shrink-0 font-mono text-xs tabular-nums opacity-75">
                        {b.startTime}–{b.endTime}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-current/20 pt-5">
              <p className="font-mono text-[10px] font-bold tracking-[0.18em] uppercase opacity-60">
                OPEN TASKS ({openTasks.length})
              </p>
              {openTasks.length === 0 ? (
                <p className="mt-2 text-sm opacity-70">All tasks completed.</p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {openTasks.map((t) => (
                    <li key={t.id} className="flex items-start gap-2.5 text-sm">
                      <span className="mt-1 inline-block h-3 w-3 shrink-0 border border-current/60" />
                      <span>{t.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Printed Quote Footer */}
        <footer className="mt-6 border-t-2 border-current/25 pt-4">
          <p className="font-serif text-sm italic opacity-85">
            &ldquo;{quote.text}&rdquo;
          </p>
          <p className="mt-1 font-mono text-[10px] tracking-[0.18em] uppercase opacity-55">
            — {quote.author}
          </p>
        </footer>
      </div>
    </div>
  );
}
