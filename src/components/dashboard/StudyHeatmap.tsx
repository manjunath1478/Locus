import { useMemo, useState } from 'react';
import {
  buildStudyHeatmapDays,
  computeGlobalStreak,
  HEATMAP_OPACITY_BY_LEVEL,
  type StudyHeatmapDay,
} from '@/lib/commandUtils';
import { formatSmartDuration } from '@/lib/durationFormat';
import { LocusIcon } from '@/components/ui/LocusIcon';
import { useCommandStore } from '@/stores/useCommandStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { getRitualCopy } from '@/theme/ritualCopy';

const WEEKDAY_LABELS = ['Sun', '', 'Tue', '', 'Thu', '', 'Sat'] as const;

export interface StudyHeatmapProps {
  compact?: boolean;
}

export function StudyHeatmap({ compact = false }: StudyHeatmapProps = {}) {
  const focusSessions = useCommandStore((s) => s.focusSessions);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const ritualCopyOn = useThemeStore((s) => s.ritualCopyOn);
  const copy = getRitualCopy(effectiveTheme, ritualCopyOn);

  const days = useMemo(
    () => buildStudyHeatmapDays(focusSessions, compact ? 56 : 90),
    [focusSessions, compact],
  );
  const streak = useMemo(
    () => computeGlobalStreak(focusSessions),
    [focusSessions],
  );

  const [selectedDay, setSelectedDay] = useState<StudyHeatmapDay | null>(null);

  // Organize days into 7-row weekday columns (GitHub-style matrix)
  const columns = useMemo(() => {
    const first = days[0];
    if (!first) return [];
    const padded: Array<StudyHeatmapDay | null> = [
      ...Array.from({ length: first.weekday }, () => null),
      ...days,
    ];
    const cols: Array<Array<StudyHeatmapDay | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      const slice = padded.slice(i, i + 7);
      while (slice.length < 7) slice.push(null);
      cols.push(slice);
    }
    return cols;
  }, [days]);

  const inspected = selectedDay ?? days[days.length - 1] ?? null;
  const totalDurationLabel = formatSmartDuration(streak.totalMinutes90d);

  if (compact) {
    return (
      <div data-testid="study-heatmap" className="flex flex-col gap-2.5">
        <div
          role="grid"
          aria-label="Recent study activity heatmap"
          className="grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, columns.length)}, minmax(0, 1fr))`,
          }}
        >
          {columns.map((col, colIdx) => (
            <div key={colIdx} role="row" className="grid grid-rows-7 gap-1">
              {col.map((day, rowIdx) => {
                if (!day) {
                  return (
                    <span
                      key={`empty-${colIdx}-${rowIdx}`}
                      aria-hidden="true"
                      className="h-3 w-full rounded-[3px] bg-transparent"
                    />
                  );
                }
                const isInspected = inspected?.dateKey === day.dateKey;
                const opacity = HEATMAP_OPACITY_BY_LEVEL[day.level];
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    role="gridcell"
                    onMouseEnter={() => setSelectedDay(day)}
                    onFocus={() => setSelectedDay(day)}
                    onClick={() => setSelectedDay(day)}
                    aria-label={`${day.label}: ${formatSmartDuration(day.minutes, { verbose: true })} across ${day.sessionCount} sessions`}
                    className="h-3 w-full rounded-[3px] transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-primary)]"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      opacity,
                      boxShadow: isInspected
                        ? '0 0 0 1.5px var(--text-primary)'
                        : undefined,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span className="truncate">
            {inspected ? (
              <>
                <span className="font-medium text-[var(--text-secondary)]">
                  {inspected.label}
                </span>{' '}
                ·{' '}
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {formatSmartDuration(inspected.minutes)}
                </span>
              </>
            ) : (
              'Start a session to build your streak'
            )}
          </span>
          <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className="h-2 w-2 rounded-[2px]"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  opacity: HEATMAP_OPACITY_BY_LEVEL[lvl],
                }}
              />
            ))}
          </span>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="heatmap-heading"
      data-testid="study-heatmap"
      className="glass-card flex h-full flex-col justify-between rounded-locus-lg p-5 sm:p-6"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2
            id="heatmap-heading"
            className="font-display text-xl font-semibold text-[var(--text-primary)]"
          >
            90-Day Study Rhythm
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Unified focus minutes across all workspaces ·{' '}
            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
              {totalDurationLabel}
            </span>{' '}
            over{' '}
            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
              {streak.activeDaysCount}
            </span>{' '}
            active days
          </p>
        </div>

        {/* Global Streak Readout */}
        <div
          data-testid="global-streak-readout"
          className="flex items-center gap-3 rounded-locus-md bg-[var(--bg-pill-track)]/75 px-3.5 py-2"
        >
          <LocusIcon name="streak" size={28} />
          <div>
            <div className="font-mono text-lg leading-tight font-semibold tabular-nums text-[var(--text-primary)]">
              {streak.currentStreakDays}d
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {copy.streakLabel} · Best{' '}
              <span className="font-mono tabular-nums">
                {streak.longestStreakDays}d
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Matrix Grid */}
      <div className="mt-5 overflow-x-auto pb-1">
        <div className="inline-flex min-w-full items-start gap-2">
          {/* Weekday Axis */}
          <div
            aria-hidden="true"
            className="grid shrink-0 grid-rows-7 gap-1.5 pt-0.5 text-[10px] text-[var(--text-muted)]"
          >
            {WEEKDAY_LABELS.map((lbl, idx) => (
              <span key={idx} className="flex h-3.5 items-center leading-none">
                {lbl}
              </span>
            ))}
          </div>

          {/* 13–14 Weekly Columns */}
          <div
            role="grid"
            aria-label="90-day study activity heatmap"
            className="grid flex-1 gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, columns.length)}, minmax(0, 1fr))`,
            }}
          >
            {columns.map((col, colIdx) => (
              <div
                key={colIdx}
                role="row"
                className="grid grid-rows-7 gap-1.5"
              >
                {col.map((day, rowIdx) => {
                  if (!day) {
                    return (
                      <span
                        key={`empty-${colIdx}-${rowIdx}`}
                        aria-hidden="true"
                        className="h-3.5 w-full rounded-[4px] bg-transparent"
                      />
                    );
                  }
                  const isInspected = inspected?.dateKey === day.dateKey;
                  const opacity = HEATMAP_OPACITY_BY_LEVEL[day.level];
                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      role="gridcell"
                      onMouseEnter={() => setSelectedDay(day)}
                      onFocus={() => setSelectedDay(day)}
                      onClick={() => setSelectedDay(day)}
                      aria-label={`${day.label}: ${formatSmartDuration(day.minutes, { verbose: true })} across ${day.sessionCount} sessions`}
                      className="h-3.5 w-full min-w-[11px] rounded-[4px] transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-primary)]"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        opacity,
                        boxShadow: isInspected
                          ? '0 0 0 1.5px var(--text-primary)'
                          : undefined,
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Inspection Bar + Legend */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
        <div className="text-[var(--text-secondary)]">
          {inspected ? (
            <>
              <span className="font-medium text-[var(--text-primary)]">
                {inspected.label}
              </span>
              <span aria-hidden="true" className="mx-1.5 text-[var(--text-muted)]">
                ·
              </span>
              <span className="font-mono tabular-nums text-[var(--text-primary)]">
                {formatSmartDuration(inspected.minutes)}
              </span>{' '}
              logged
              <span aria-hidden="true" className="mx-1.5 text-[var(--text-muted)]">
                ·
              </span>
              <span className="font-mono tabular-nums">
                {inspected.sessionCount}
              </span>{' '}
              {inspected.sessionCount === 1 ? 'sprint' : 'sprints'}
            </>
          ) : (
            <span>Complete a Focus sprint to light up your rhythm.</span>
          )}
        </div>

        <div
          aria-label="Heatmap intensity scale"
          className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]"
        >
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              aria-hidden="true"
              className="h-3 w-3 rounded-[3px]"
              style={{
                backgroundColor: 'var(--accent-primary)',
                opacity: HEATMAP_OPACITY_BY_LEVEL[lvl],
              }}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </section>
  );
}
