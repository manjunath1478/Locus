import { TopHudStreakRing } from '@/components/layout/TopHudPopovers';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Clock,
  Download,
  Flame,
  GraduationCap,
  Loader2,
  Minus,
  Sparkles,
} from 'lucide-react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { StudyHeatmap } from '@/components/dashboard/StudyHeatmap';
import { MilestoneBadgesShelf } from '@/components/dashboard/RetentionShowcaseCard';
import { WeeklyStudyWrappedCard } from '@/components/analytics/WeeklyStudyWrappedCard';
import { GlassCard } from '@/components/ui/GlassCard';
import { AppleSegmentedControl } from '@/components/ui/apple';
import { HeaderOverflowMenu } from '@/components/ui/HeaderOverflowMenu';
import { LocusIcon } from '@/components/ui/LocusIcon';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import {
  buildAnalyticsCsv,
  computeExamReadinessPace,
  computeHabitFocusCorrelation,
  computePeakProductivityMatrix,
  computeTimeframeAnalytics,
  type AnalyticsTimeframe,
  type DeltaMetric,
} from '@/lib/analyticsUtils';
import { formatSmartDuration } from '@/lib/durationFormat';
import { buildWorkspaceBreakdown } from '@/lib/phase7Utils';
import { formatSessionBreakdownLabel } from '@/lib/timerSession';
import { cn } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

const LazyAnalyticsCharts = lazy(
  () => import('@/components/analytics/AnalyticsCharts'),
);

const TIMEFRAME_OPTIONS: ReadonlyArray<{
  id: AnalyticsTimeframe;
  label: string;
  longLabel: string;
}> = [
  { id: '7d', label: '7D', longLabel: 'Last 7 days' },
  { id: '30d', label: '30D', longLabel: 'Last 30 days' },
  { id: '90d', label: '90D', longLabel: 'Last 90 days' },
  { id: 'all', label: 'All Time', longLabel: 'All time' },
];

function formatHourShort(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h === 12) return '12 PM';
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

function DeltaPill({ metric, showDelta }: { metric: DeltaMetric; showDelta: boolean }) {
  if (!showDelta) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
        All-time
      </span>
    );
  }
  const Icon =
    metric.direction === 'up'
      ? ArrowUpRight
      : metric.direction === 'down'
        ? ArrowDownRight
        : Minus;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums',
        metric.direction === 'up'
          ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300'
          : metric.direction === 'down'
            ? 'border-rose-500/30 bg-rose-500/12 text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300'
            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)]',
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span>
        {metric.deltaPct > 0 ? `+${metric.deltaPct}%` : `${metric.deltaPct}%`}
      </span>
    </span>
  );
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AnalyticsPage() {
  const { isEmbeddedInStudyPanel } = useStudySidePanelBridge();
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('30d');
  const [viewTab, setViewTab] = useState<'cadence' | 'velocity'>('cadence');

  const focusSessions = useCommandStore((s) => s.focusSessions);
  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);

  const batches = useBatchStore((s) => s.batches);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);
  const revisionQueue = useBatchStore((s) => s.revisionQueue);

  const habits = useHabitStore((s) => s.habits);
  const habitLogsById = useHabitStore((s) => s.logsByHabitId);

  const countdowns = useCountdownStore((s) => s.items);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const dailyGoalMins = useThemeStore((s) => s.dailyGoalMins);
  const setDailyGoalMins = useThemeStore((s) => s.setDailyGoalMins);

  const allTasks = useMemo(
    () =>
      taskOrder
        .map((id) => tasksById[id])
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [taskOrder, tasksById],
  );

  const activeHabitIds = useMemo(() => habits.map((h) => h.id), [habits]);

  const summary = useMemo(
    () =>
      computeTimeframeAnalytics({
        timeframe,
        focusSessions,
        tasks: allTasks,
        habitLogsById,
        habitCount: activeHabitIds.length,
        dailyGoalMins,
      }),
    [
      timeframe,
      focusSessions,
      allTasks,
      habitLogsById,
      activeHabitIds.length,
      dailyGoalMins,
    ],
  );

  const workspaceBreakdown = useMemo(
    () =>
      buildWorkspaceBreakdown(
        summary.sessionsInPeriod,
        workspaces,
        workspaceOrder,
      ),
    [summary.sessionsInPeriod, workspaces, workspaceOrder],
  );

  const peakMatrix = useMemo(
    () => computePeakProductivityMatrix(summary.sessionsInPeriod),
    [summary.sessionsInPeriod],
  );

  const habitCorrelation = useMemo(
    () =>
      computeHabitFocusCorrelation({
        focusSessions,
        habitLogsById,
        activeHabitIds,
        windowDays: timeframe === '7d' ? 7 : timeframe === '90d' ? 90 : 30,
      }),
    [focusSessions, habitLogsById, activeHabitIds, timeframe],
  );

  const examPace = useMemo(
    () =>
      computeExamReadinessPace({
        batches,
        videosByBatch,
        countdowns: countdowns.map((c) => ({
          title: c.title,
          targetDate: c.target_date,
        })),
      }),
    [batches, videosByBatch, countdowns],
  );

  const resolvedRevisionCount = revisionQueue.filter((r) => r.is_resolved).length;
  const maxHourMins = Math.max(1, ...peakMatrix.hourlyMinutes);
  const timeframeMeta =
    TIMEFRAME_OPTIONS.find((t) => t.id === timeframe) ?? TIMEFRAME_OPTIONS[1];

  const handleExportCsv = () => {
    const csv = buildAnalyticsCsv(summary.sessionsInPeriod, workspaces);
    triggerDownload(
      csv,
      `locus-analytics-${timeframe}.csv`,
      'text/csv;charset=utf-8',
    );
    pushSmartToast(`Exported ${timeframeMeta.label} analytics CSV`, 'success');
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      timeframe,
      dailyGoalMins,
      summary: {
        focusMinutes: summary.focusMinutes.value,
        consistencyPct: summary.consistencyPct.value,
        completionRatePct: summary.completionRatePct.value,
        currentStreakDays: summary.currentStreakDays,
        longestStreakDays: summary.longestStreakDays,
      },
      peakWindow: peakMatrix.peakBucket?.label ?? null,
      habitFocusCorrelation: habitCorrelation,
      examPace,
      workspaceBreakdown,
      sessions: summary.sessionsInPeriod,
    };
    triggerDownload(
      JSON.stringify(payload, null, 2),
      `locus-analytics-${timeframe}.json`,
      'application/json;charset=utf-8',
    );
    pushSmartToast(`Exported ${timeframeMeta.label} analytics JSON`, 'success');
  };

  return (
    <div
      className={cn(
        'mx-auto w-full space-y-6',
        isEmbeddedInStudyPanel
          ? 'px-3.5 pt-4 pb-8'
          : 'workspace-page',
      )}
    >
      {/* Editorial Header + Timeframe Switcher + 1-Click Exports */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <LocusIcon
            name="analytics"
            size={44}
            className="mt-0.5 hidden sm:inline-flex"
          />
          <div>
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <TopHudStreakRing />
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {summary.sessionsInPeriod.length} sessions in {timeframeMeta.label}
              </span>
            </div>
            <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight text-balance text-[var(--text-primary)] sm:text-4xl">
              Study Analytics
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 7D / 30D / 90D / All Time Switcher */}
          <AppleSegmentedControl<AnalyticsTimeframe>
            layoutId="analytics-timeframe"
            size="sm"
            ariaLabel="Analytics timeframe"
            value={timeframe}
            onChange={(id) => setTimeframe(id)}
            items={TIMEFRAME_OPTIONS.map((opt) => ({
              id: opt.id,
              label: opt.label,
              testId: `analytics-tf-${opt.id}`,
            }))}
          />

          <HeaderOverflowMenu
            label="Analytics export & goal settings"
            testId="analytics-overflow-menu"
            headerSlot={
              <label className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                <span className="font-medium whitespace-nowrap">Daily Goal</span>
                <select
                  aria-label="Daily focus goal in minutes"
                  value={dailyGoalMins}
                  onChange={(e) => setDailyGoalMins(Number(e.target.value))}
                  className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {[30, 45, 60, 90, 120, 180, 240].map((mins) => (
                    <option key={mins} value={mins}>
                      {formatSmartDuration(mins)}
                    </option>
                  ))}
                </select>
              </label>
            }
            items={[
              {
                id: 'export-csv',
                label: 'Export Sessions CSV',
                icon: <Download className="h-3.5 w-3.5" />,
                testId: 'analytics-export-csv-btn',
                onSelect: handleExportCsv,
              },
              {
                id: 'export-json',
                label: 'Export Full Report JSON',
                icon: <Download className="h-3.5 w-3.5" />,
                testId: 'analytics-export-json-btn',
                onSelect: handleExportJson,
              },
            ]}
          />
        </div>
      </header>

      {/* Focused 2-Tab View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <AppleSegmentedControl<'cadence' | 'velocity'>
          layoutId="analytics-view-tabs"
          size="sm"
          ariaLabel="Analytics view"
          value={viewTab}
          onChange={(id) => setViewTab(id)}
          items={[
            { id: 'cadence', label: 'Focus Cadence', testId: 'analytics-view-cadence' },
            { id: 'velocity', label: 'Academic Velocity', testId: 'analytics-view-velocity' },
          ]}
        />
        <span className="text-xs text-[var(--text-muted)]">
          {viewTab === 'cadence'
            ? 'Time rhythm, daily goal pace & session log'
            : 'Habit correlation, course pace & workspace distribution'}
        </span>
      </div>

      {/* 4 Delta-Tracked Metrics — Glass Cards */}
      <section
        aria-label="Key study performance metrics"
        className={cn(
          'grid gap-6',
          isEmbeddedInStudyPanel
            ? 'grid-cols-2'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
        )}
      >
        <GlassCard interactive padding="sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Total Focus Time
            </p>
            <DeltaPill metric={summary.focusMinutes} showDelta={timeframe !== 'all'} />
          </div>
          <p
            data-testid="kpi-focus-hours"
            className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]"
          >
            {formatSmartDuration(summary.focusMinutes.value)}
          </p>
          <p className="mt-1.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {summary.sessionsInPeriod.length}{' '}
            {summary.sessionsInPeriod.length === 1 ? 'session' : 'sessions'} ·{' '}
            {timeframeMeta.longLabel}
          </p>
        </GlassCard>

        <GlassCard interactive padding="sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Current vs Best Streak
            </p>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300">
              <Flame className="h-3 w-3" aria-hidden="true" />
              Best {summary.longestStreakDays}d
            </span>
          </div>
          <p
            data-testid="kpi-global-streak"
            className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]"
          >
            {summary.currentStreakDays}d
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            {summary.currentStreakDays >= summary.longestStreakDays &&
            summary.currentStreakDays > 0
              ? 'Personal record active'
              : `${Math.max(0, summary.longestStreakDays - summary.currentStreakDays)}d away from personal best`}
          </p>
        </GlassCard>

        <GlassCard interactive padding="sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Avg Daily Consistency
            </p>
            <DeltaPill metric={summary.consistencyPct} showDelta={timeframe !== 'all'} />
          </div>
          <p
            data-testid="kpi-consistency-pct"
            className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]"
          >
            {summary.consistencyPct.value}%
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Days hitting ≥50% of {formatSmartDuration(dailyGoalMins)} goal
          </p>
        </GlassCard>

        <GlassCard interactive padding="sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Tasks &amp; Habits Rate
            </p>
            <DeltaPill
              metric={summary.completionRatePct}
              showDelta={timeframe !== 'all'}
            />
          </div>
          <p
            data-testid="kpi-completion-rate"
            className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]"
          >
            {summary.completionRatePct.value}%
          </p>
          <p className="mt-1.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {allTasks.filter((t) => t.is_done).length}/{allTasks.length} tasks ·{' '}
            {resolvedRevisionCount}/{revisionQueue.length} revision
          </p>
        </GlassCard>
      </section>

      {viewTab === 'cadence' ? (
        <>
          {/* Interactive Recharts Comparison & Goal Pace Charts */}
          <Suspense
            fallback={
              <div className="flex h-72 items-center justify-center rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-xs text-[var(--text-muted)]">
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span>Loading analytics charts...</span>
              </div>
            }
          >
            <LazyAnalyticsCharts
              workspaceBreakdown={workspaceBreakdown}
              weeklySeries={summary.periodSeries}
              dailyGoalMins={dailyGoalMins}
              timeframeLabel={timeframeMeta.longLabel}
            />
          </Suspense>

          {/* Peak Productivity Hours Matrix + 90-Day Heatmap */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Peak Productivity Hours Matrix */}
            <section
              aria-labelledby="peak-hours-heading"
              data-testid="analytics-peak-hours"
              className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-5 sm:p-6 lg:col-span-5"
            >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2
                id="peak-hours-heading"
                className="font-display text-lg font-semibold text-[var(--text-primary)]"
              >
                Peak Productivity Hours
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                When your deep focus sessions naturally concentrate
              </p>
            </div>
            <Clock className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {peakMatrix.buckets.map((bucket) => {
              const isPeak = peakMatrix.peakBucket?.id === bucket.id;
              return (
                <div
                  key={bucket.id}
                  className={cn(
                    'rounded-locus-md border p-3 transition',
                    isPeak
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65',
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {bucket.label}
                    </span>
                    <span className="font-mono text-[10.5px] font-semibold tabular-nums text-[var(--accent-primary)]">
                      {bucket.sharePct}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                    {bucket.rangeLabel}
                  </p>
                  <p className="mt-2 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatSmartDuration(bucket.minutes)}
                  </p>
                </div>
              );
            })}
          </div>

          {/* 24-Hour Mini Sparkline */}
          <div className="mt-4 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3">
            <div className="mb-2 flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
              <span>24-Hour Focus Rhythm</span>
              <span className="font-mono font-medium text-[var(--text-secondary)]">
                {peakMatrix.peakHour !== null
                  ? `Peak: ${formatHourShort(peakMatrix.peakHour)}`
                  : 'No sessions yet'}
              </span>
            </div>
            <div
              className="flex h-12 items-end gap-[3px]"
              aria-label="Hourly focus minutes sparkline"
            >
              {peakMatrix.hourlyMinutes.map((mins, hour) => {
                const heightPct = mins > 0 ? Math.max(14, Math.round((mins / maxHourMins) * 100)) : 6;
                const isPeakHour = peakMatrix.peakHour === hour && mins > 0;
                return (
                  <div
                    key={hour}
                    title={`${formatHourShort(hour)}: ${formatSmartDuration(mins)}`}
                    className={cn(
                      'flex-1 rounded-t-sm transition-all',
                      isPeakHour
                        ? 'bg-[var(--accent-primary)]'
                        : mins > 0
                          ? 'bg-[var(--accent-primary)]/45'
                          : 'bg-[var(--bg-pill-track)]',
                    )}
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>
            <div className="mt-1 flex justify-between font-mono text-[9px] text-[var(--text-muted)]">
              <span>12a</span>
              <span>6a</span>
              <span>12p</span>
              <span>6p</span>
              <span>11p</span>
            </div>
          </div>
        </section>

            <div className="lg:col-span-7">
              <StudyHeatmap />
            </div>
          </div>

          <section
            aria-label="Weekly Study Wrapped"
            className="mb-2"
          >
            <WeeklyStudyWrappedCard />
          </section>

          <section
            aria-label="Milestone Badges"
            className="border-t border-[var(--border-subtle)] pt-5"
          >
            <MilestoneBadgesShelf />
          </section>

          {/* Recent Focus Sessions Log */}
          {summary.sessionsInPeriod.length > 0 ? (
            <section
              aria-label="Recent focus sessions"
              data-testid="analytics-recent-sessions"
              className="border-t border-[var(--border-subtle)] pt-5"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Recent Focus Sessions
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Exact time logged for completed and ended-early sessions.
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  Latest {Math.min(8, summary.sessionsInPeriod.length)}
                </span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {[...summary.sessionsInPeriod]
                  .sort(
                    (a, b) =>
                      Date.parse(b.completed_at) - Date.parse(a.completed_at),
                  )
                  .slice(0, 8)
                  .map((session) => {
                    const wsName = session.workspace_id
                      ? workspaces[session.workspace_id]?.name ?? 'Workspace'
                      : 'All Workspaces';
                    const endedEarly = session.completed_fully === false;
                    const breakdown = formatSessionBreakdownLabel({
                      mode: session.mode,
                      duration_mins: session.duration_mins,
                      actual_seconds: session.actual_seconds,
                      completed_fully: session.completed_fully,
                    });

                    return (
                      <div
                        key={session.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[var(--text-primary)]">
                              {wsName}
                            </span>
                            {endedEarly ? (
                              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300">
                                Ended early
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {new Date(session.completed_at).toLocaleString(
                              undefined,
                              {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              },
                            )}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                          {breakdown}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <div className="space-y-6">
          {/* Habit-vs-Focus Correlation + Course & Exam Pace */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section
              aria-labelledby="habit-corr-heading"
              data-testid="analytics-habit-correlation"
              className="flex flex-col justify-between rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-5 sm:p-6 lg:col-span-5"
            >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="habit-corr-heading"
                  className="font-display text-lg font-semibold text-[var(--text-primary)]"
                >
                  Habit × Focus
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  How daily rituals impact focus output
                </p>
              </div>
              <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            </div>

            <div className="mt-5 space-y-3">
              <div className="rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)]/70 p-3.5">
                <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Days with ≥70% habits done
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatSmartDuration(habitCorrelation.avgFocusHighHabitMins)}
                  <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
                    / day
                  </span>
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                  Across {habitCorrelation.highHabitDays}{' '}
                  {habitCorrelation.highHabitDays === 1 ? 'day' : 'days'}
                </p>
              </div>

              <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3.5">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  Days with &lt;70% habits done
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-secondary)]">
                  {formatSmartDuration(habitCorrelation.avgFocusLowHabitMins)}
                  <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
                    / day
                  </span>
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                  Across {habitCorrelation.lowHabitDays}{' '}
                  {habitCorrelation.lowHabitDays === 1 ? 'day' : 'days'}
                </p>
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            {habitCorrelation.hasEnoughData
              ? habitCorrelation.liftMins > 0
                ? `Hitting ≥70% of your habits correlates with +${formatSmartDuration(habitCorrelation.liftMins)} extra focus per day.`
                : 'Your focus stays steady regardless of habit completion rate.'
              : 'Check off daily rituals alongside focus sprints to reveal your personal habit-focus lift.'}
          </p>
        </section>

        {/* Batchify Lecture Pace & Exam Readiness Timeline */}
        <section
          aria-labelledby="exam-pace-heading"
          data-testid="analytics-exam-pace"
          className="flex flex-col justify-between rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-5 sm:p-6 lg:col-span-7"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="exam-pace-heading"
                  className="font-display text-lg font-semibold text-[var(--text-primary)]"
                >
                  Course &amp; Exam Pace
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Lecture completion velocity toward your next milestone
                </p>
              </div>
              <GraduationCap
                className="h-4 w-4 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
            </div>

            <div className="mt-5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                  {examPace.completionPct}%
                </span>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {examPace.completedLectures} / {examPace.totalLectures} lectures
                </span>
              </div>

              {/* Smooth Segmented Progress Track */}
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-500"
                  style={{
                    width: `${Math.max(examPace.completedLectures > 0 ? 4 : 0, examPace.completionPct)}%`,
                  }}
                />
              </div>

              <div className="mt-4 space-y-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3.5 text-xs">
                {examPace.nearestExamTitle && examPace.daysUntilExam !== null ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[var(--text-primary)]">
                        {examPace.nearestExamTitle}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--accent-primary)]">
                        {examPace.daysUntilExam}d left
                      </span>
                    </div>
                    <p className="text-[var(--text-secondary)]">
                      {examPace.remainingLectures > 0
                        ? `${examPace.remainingLectures} lectures left · Pace needed: ${examPace.lecturesPerDayNeeded} lectures/day`
                        : 'All queued course lectures completed — focus on spaced revision!'}
                    </p>
                  </>
                ) : (
                  <p className="text-[var(--text-secondary)]">
                    {examPace.remainingLectures > 0
                      ? `${examPace.remainingLectures} lectures remaining. Add an Exam Countdown on Home to compute your daily target pace.`
                      : 'Import a YouTube course playlist in Batchify to track lecture readiness here.'}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <Link
              to="/batches"
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
            >
              <span>Open Courses</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>
            <Link
              to="/study"
              className="locus-accent-btn inline-flex h-8 items-center gap-1 rounded-locus-sm px-3 text-xs font-semibold no-underline transition active:scale-[0.98]"
            >
              <span>Start Sprint</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      {/* Subject & Workspace Breakdown */}
      <section
        aria-labelledby="ws-breakdown-heading"
        className="border-t border-[var(--border-subtle)] pt-6"
      >
          <h2
            id="ws-breakdown-heading"
            className="font-display text-xl font-semibold text-[var(--text-primary)]"
          >
            Subject &amp; Workspace Breakdown
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Focus distribution across your active study spaces ({timeframeMeta.longLabel})
          </p>

          <div className="mt-5 space-y-4">
            {workspaceBreakdown.map((row) => (
              <div key={row.workspaceId} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {row.name}
                    </span>
                  </div>
                  <div className="shrink-0 font-mono tabular-nums text-[var(--text-secondary)]">
                    {row.hours.toFixed(1)}h · {row.sharePct}%
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(row.minutes > 0 ? 4 : 0, row.sharePct)}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
                <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {row.minutes} mins · {row.sessions}{' '}
                  {row.sessions === 1 ? 'sprint' : 'sprints'}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      )}
    </div>
  );
}
