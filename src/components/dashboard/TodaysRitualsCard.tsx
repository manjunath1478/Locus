import { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import { Check, ChevronRight, Flame, Sparkles } from 'lucide-react';
import { isItemVisibleInUniverse } from '@/features/universe/universeUtils';
import { computeHabitStreaks, toLocalIsoDate } from '@/lib/habitUtils';
import { cn } from '@/lib/utils';
import { useHabitStore } from '@/stores/useHabitStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { playThemeSfx } from '@/theme/sfx';

export function TodaysRitualsCard() {
  const habits = useHabitStore((s) => s.habits);
  const logsByHabitId = useHabitStore((s) => s.logsByHabitId);
  const toggleHabitDate = useHabitStore((s) => s.toggleHabitDate);

  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const todayIso = useMemo(() => toLocalIsoDate(), []);

  const visibleHabits = useMemo(
    () =>
      habits
        .filter(
          (h) =>
            !h.archived &&
            isItemVisibleInUniverse(h.universe_scope, activeUniverse),
        )
        .slice(0, 5),
    [habits, activeUniverse],
  );

  const doneCount = useMemo(
    () =>
      visibleHabits.filter((h) =>
        (logsByHabitId[h.id] ?? []).includes(todayIso),
      ).length,
    [visibleHabits, logsByHabitId, todayIso],
  );

  const completionPct =
    visibleHabits.length > 0
      ? Math.round((doneCount / visibleHabits.length) * 100)
      : 0;

  return (
    <section
      aria-label="Today's daily rituals"
      data-testid="dashboard-todays-rituals"
      className="apple-grouped-surface flex h-full flex-col justify-between rounded-locus-md p-5"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Sparkles
              className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
              Today&apos;s Rituals
            </h2>
            <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--text-secondary)]">
              {doneCount}/{visibleHabits.length}
            </span>
          </div>

          <Link
            to="/habits"
            onClick={() => playThemeSfx(effectiveTheme, 'tap', sfxOn)}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
          >
            <span>All</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>

        {/* Crisp Daily Completion Progress Hairline */}
        {visibleHabits.length > 0 ? (
          <div className="mt-3 flex items-center gap-2.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${completionPct}%`,
                  backgroundColor:
                    completionPct === 100
                      ? 'var(--semantic-success, #10b981)'
                      : 'var(--accent-primary)',
                }}
              />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {completionPct}%
            </span>
          </div>
        ) : null}

        <div className="mt-3 space-y-2">
          {visibleHabits.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-locus-md border border-dashed border-[var(--border-subtle)] px-4 py-7 text-center">
              <p className="text-xs text-[var(--text-muted)]">
                No rituals set yet. Build your daily study habit loop.
              </p>
              <Link
                to="/habits"
                onClick={() => playThemeSfx(effectiveTheme, 'tap', sfxOn)}
                className="mt-2.5 inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
              >
                <span>Create first habit</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            visibleHabits.map((habit) => {
              const logs = logsByHabitId[habit.id] ?? [];
              const stats = computeHabitStreaks(logs, todayIso);
              return (
                <button
                  key={habit.id}
                  type="button"
                  data-testid={`dashboard-ritual-toggle-${habit.id}`}
                  data-checked={stats.completedToday ? 'true' : 'false'}
                  onClick={async () => {
                    const next = await toggleHabitDate(habit.id, todayIso);
                    playThemeSfx(
                      effectiveTheme,
                      next ? 'complete' : 'tap',
                      sfxOn,
                    );
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-3 rounded-locus-sm border px-3 py-2.5 text-left transition-colors',
                    stats.completedToday
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                        stats.completedToday
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                          : 'border-[var(--border-strong)] bg-transparent text-transparent',
                      )}
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                    <span
                      className={cn(
                        'truncate text-xs font-medium',
                        stats.completedToday
                          ? 'text-[var(--text-primary)] line-through opacity-75'
                          : 'text-[var(--text-primary)]',
                      )}
                    >
                      {habit.title}
                    </span>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                    <Flame
                      className="h-3 w-3"
                      style={{
                        color:
                          stats.currentStreak > 0
                            ? habit.color_token
                            : 'var(--text-muted)',
                      }}
                      aria-hidden="true"
                    />
                    <span>{stats.currentStreak}d</span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
