import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatSmartDuration } from '@/lib/durationFormat';
import type { WorkspaceHoursRow } from '@/lib/phase7Utils';
import { useThemeStore } from '@/stores/useThemeStore';

interface ChartPalette {
  accentPrimary: string;
  accentSecondary: string;
  textMuted: string;
  borderSubtle: string;
  bgElevated: string;
  textPrimary: string;
}

function readComputedPalette(): ChartPalette {
  if (typeof window === 'undefined') {
    return {
      accentPrimary: '#8B5CF6',
      accentSecondary: '#00F0FF',
      textMuted: '#94A3B8',
      borderSubtle: 'rgba(255,255,255,0.12)',
      bgElevated: '#0C0C0E',
      textPrimary: '#F8FAFC',
    };
  }
  const styles = window.getComputedStyle(document.documentElement);
  return {
    accentPrimary:
      styles.getPropertyValue('--accent-primary').trim() || '#8B5CF6',
    accentSecondary:
      styles.getPropertyValue('--accent-secondary').trim() || '#00F0FF',
    textMuted: styles.getPropertyValue('--text-muted').trim() || '#94A3B8',
    borderSubtle:
      styles.getPropertyValue('--border-subtle').trim() ||
      'rgba(255,255,255,0.12)',
    bgElevated: styles.getPropertyValue('--bg-elevated').trim() || '#0C0C0E',
    textPrimary: styles.getPropertyValue('--text-primary').trim() || '#F8FAFC',
  };
}

function useLiveChartPalette(): ChartPalette {
  const themeId = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const colorMode = useThemeStore((s) => s.colorMode);
  const surfaceFinish = useThemeStore((s) => s.surfaceFinish);
  const primaryHex = useThemeStore((s) => s.primaryHex);
  const secondaryHex = useThemeStore((s) => s.secondaryHex);

  const [palette, setPalette] = useState<ChartPalette>(() =>
    readComputedPalette(),
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setPalette(readComputedPalette());
    });
    return () => window.cancelAnimationFrame(id);
  }, [themeId, colorMode, surfaceFinish, primaryHex, secondaryHex]);

  return palette;
}

export interface AnalyticsChartsProps {
  workspaceBreakdown: WorkspaceHoursRow[];
  weeklySeries: Array<{
    isoDate?: string;
    dayLabel: string;
    minutes: number;
    goalMins: number;
  }>;
  dailyGoalMins: number;
  timeframeLabel?: string;
}

export default function AnalyticsCharts({
  workspaceBreakdown,
  weeklySeries,
  dailyGoalMins,
  timeframeLabel = 'Last 7 days',
}: AnalyticsChartsProps) {
  const palette = useLiveChartPalette();
  const totalWorkspaceMinutes = workspaceBreakdown.reduce(
    (sum, entry) => sum + entry.minutes,
    0,
  );
  const totalDurationLabel = formatSmartDuration(totalWorkspaceMinutes);
  const donutData = workspaceBreakdown.filter(entry => entry.minutes > 0);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Per-Workspace Focus Hours Donut Chart */}
      <section
        aria-labelledby="ws-chart-heading"
        className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-5 sm:p-6 lg:col-span-6"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2
              id="ws-chart-heading"
              className="font-display text-xl font-semibold text-[var(--text-primary)]"
            >
              Focus time by workspace
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Time invested across your active study spaces
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
            {totalDurationLabel} total
          </span>
        </div>

        <div
          className="mt-5 grid min-h-[16rem] grid-cols-1 items-center gap-4 sm:grid-cols-12"
          data-testid="recharts-workspace-bar"
        >
          {donutData.length === 0 ? (
            <div className="col-span-full flex h-64 items-center justify-center text-xs text-[var(--text-muted)]">
              Complete a focus sprint to chart per-workspace hours.
            </div>
          ) : (
            <>
              <div className="relative h-56 w-full sm:col-span-6">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart accessibilityLayer>
                    <Pie
                      data={donutData}
                      dataKey="hours"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius="56%"
                      outerRadius="82%"
                      paddingAngle={3}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {donutData.map((entry) => (
                        <Cell
                          key={entry.workspaceId}
                          fill={entry.color || palette.accentPrimary}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      wrapperClassName="locus-overlay-safe rounded-locus-sm"
                      contentStyle={{
                        backgroundColor: palette.bgElevated,
                        border: `1px solid ${palette.borderSubtle}`,
                        borderRadius: '12px',
                        color: palette.textPrimary,
                        fontSize: '12px',
                        boxShadow: '0 10px 28px rgba(0,0,0,0.22)',
                      }}
                      formatter={(_value, _name, item) => {
                        const row = item?.payload as WorkspaceHoursRow | undefined;
                        if (!row) return ['0m', 'Focus Time'];
                        return [`${formatSmartDuration(row.minutes)} (${row.sharePct}%)`, row.name];
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                    {totalDurationLabel}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Logged
                  </span>
                </div>
              </div>

              <ul className="space-y-2.5 sm:col-span-6">
                {workspaceBreakdown.map((entry) => (
                  <li
                    key={entry.workspaceId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.color || palette.accentPrimary }}
                      />
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {entry.name}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-[var(--text-secondary)]">
                      {formatSmartDuration(entry.minutes)} · {entry.sharePct}%
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>

      {/* Daily-Goal Pace Area Chart with Interactive Crosshair */}
      <section
        aria-labelledby="weekly-goal-heading"
        className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-5 sm:p-6 lg:col-span-6"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2
              id="weekly-goal-heading"
              className="font-display text-xl font-semibold text-[var(--text-primary)]"
            >
              Daily-Goal Pace
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {timeframeLabel} focus time compared against your{' '}
              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                {formatSmartDuration(dailyGoalMins)}
              </span>{' '}
              daily target
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[var(--accent-primary)]">
            Target {formatSmartDuration(dailyGoalMins)}/d
          </span>
        </div>

        <div className="mt-5 h-64 w-full" data-testid="recharts-weekly-goal-bar">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart accessibilityLayer
              data={weeklySeries}
              margin={{ top: 10, right: 12, left: -14, bottom: 4 }}
            >
              <defs>
                <linearGradient id="weeklyFocusAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={palette.accentPrimary} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={palette.accentPrimary} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={palette.borderSubtle}
              />
              <XAxis
                dataKey="dayLabel"
                tick={{ fill: palette.textMuted, fontSize: 11 }}
                axisLine={{ stroke: palette.borderSubtle }}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                unit="m"
                domain={[
                  0,
                  (dataMax: number) => Math.max(dataMax, dailyGoalMins + 10),
                ]}
                tick={{ fill: palette.textMuted, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{
                  stroke: palette.accentPrimary,
                  strokeWidth: 1.25,
                  strokeDasharray: '4 4',
                }}
                wrapperClassName="locus-overlay-safe rounded-locus-sm"
                contentStyle={{
                  backgroundColor: palette.bgElevated,
                  border: `1px solid ${palette.borderSubtle}`,
                  borderRadius: '12px',
                  color: palette.textPrimary,
                  fontSize: '12px',
                  boxShadow: '0 10px 28px rgba(0,0,0,0.22)',
                }}
                formatter={(value) => [formatSmartDuration(Number(value ?? 0)), 'Focus Logged']}
              />
              <ReferenceLine
                y={dailyGoalMins}
                stroke={palette.accentSecondary}
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
              <Area
                type="monotone"
                dataKey="minutes"
                stroke={palette.accentPrimary}
                strokeWidth={2.25}
                fillOpacity={1}
                fill="url(#weeklyFocusAreaFill)"
                isAnimationActive={false}
                activeDot={{ r: 5, fill: palette.accentPrimary, strokeWidth: 0 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
