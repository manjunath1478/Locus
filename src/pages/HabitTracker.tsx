import { weeklyProgress } from '@/lib/qaRules';
import { useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  Check,
  Download,
  Droplets,
  Eye,
  Flame,
  Lock,
  Minus,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  UniverseScopePill,
  UniverseScopeSelector,
} from '@/components/tools/UniverseScopeControl';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { HoldToFillRing } from '@/components/habits/HoldToFillRing';
import {
  AppleCompletionRing,
  AppleDropdown,
  AppleSegmentedControl,
} from '@/components/ui/apple';
import { AIToolsTriggerButton } from '@/components/ai-drawer';
import { HeaderOverflowMenu } from '@/components/ui/HeaderOverflowMenu';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { isItemVisibleInUniverse, type UniverseScope } from '@/features/universe/universeUtils';
import {
  computeHabitStreaks,
  getCurrentWeekMonToSun,
  getLastNDates,
  toLocalIsoDate,
} from '@/lib/habitUtils';
import { cn } from '@/lib/utils';
import { useHabitStore } from '@/stores/useHabitStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';
import type { HabitCategory, HabitFrequencyType, HabitMode } from '@/types/database';

const HABIT_COLORS = [
  '#8B5CF6',
  '#00D4FF',
  '#10B981',
  '#F59E0B',
  '#F43F5E',
  '#3B82F6',
] as const;

type CategoryFilter = 'All' | HabitCategory;

export function HabitTrackerPage() {
  const habits = useHabitStore((s) => s.habits);
  const logsByHabitId = useHabitStore((s) => s.logsByHabitId);
  const valuesByHabitId = useHabitStore((s) => s.valuesByHabitId);
  const freezeDatesByHabitId = useHabitStore((s) => s.freezeDatesByHabitId);
  const createHabit = useHabitStore((s) => s.createHabit);
  const toggleHabitDate = useHabitStore((s) => s.toggleHabitDate);
  const setHabitDailyValue = useHabitStore((s) => s.setHabitDailyValue);
  const stepHabitDailyValue = useHabitStore((s) => s.stepHabitDailyValue);
  const toggleStreakFreeze = useHabitStore((s) => s.toggleStreakFreeze);
  const updateHabitScope = useHabitStore((s) => s.updateHabitScope);
  const archiveHabit = useHabitStore((s) => s.archiveHabit);

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [showOtherHabits, setShowOtherHabits] = useState(false);
  const [customEntryDrafts, setCustomEntryDrafts] = useState<Record<string, string>>({});

  // New Habit Composer State
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<HabitCategory>('Study');
  const [newMode, setNewMode] = useState<HabitMode>('binary');
  const [newTargetValue, setNewTargetValue] = useState<number>(30);
  const [newUnit, setNewUnit] = useState<string>('min');
  const [newFrequency, setNewFrequency] = useState<HabitFrequencyType>('daily');
  const [newTargetPerWeek, setNewTargetPerWeek] = useState<number>(7);
  const [newReminderTime, setNewReminderTime] = useState<string>('');
  const [newColor, setNewColor] = useState<string>(HABIT_COLORS[0]);
  const [newScope, setNewScope] = useState<UniverseScope>(activeUniverse);

  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const last7Dates = useMemo(() => getLastNDates(7, todayIso), [todayIso]);
  const last90Dates = useMemo(() => getLastNDates(90, todayIso), [todayIso]);
  const [microChecks, setMicroChecks] = useState<{
    posture: boolean;
    hydration: number;
    eyeRest: boolean;
  }>(() => {
    try {
      const raw = localStorage.getItem(`locus_micro_resets_${toLocalIsoDate()}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{
          posture: boolean;
          hydration: number;
          eyeRest: boolean;
        }>;
        return {
          posture: Boolean(parsed.posture),
          hydration: Math.max(0, Math.min(8, Number(parsed.hydration) || 0)),
          eyeRest: Boolean(parsed.eyeRest),
        };
      }
    } catch {
      // ignore storage errors
    }
    return { posture: false, hydration: 0, eyeRest: false };
  });

  const updateMicroChecks = (
    updater: (prev: { posture: boolean; hydration: number; eyeRest: boolean }) => {
      posture: boolean;
      hydration: number;
      eyeRest: boolean;
    },
  ) => {
    setMicroChecks((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(`locus_micro_resets_${todayIso}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };
  const weekMonToSun = useMemo(() => getCurrentWeekMonToSun(todayIso), [todayIso]);
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);

  const visibleInUniverse = useMemo(
    () => activeHabits.filter((h) => isItemVisibleInUniverse(h.universe_scope, activeUniverse)),
    [activeHabits, activeUniverse],
  );

  const hiddenHabitCount = Math.max(0, activeHabits.length - visibleInUniverse.length);
  const universeHabits = showOtherHabits ? activeHabits : visibleInUniverse;
  const [timeGroupFilter, setTimeGroupFilter] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');

  const resolveRitualWindow = (reminderTime?: string | null): 'morning' | 'afternoon' | 'evening' => {
    if (!reminderTime) return 'morning';
    const hour = Number.parseInt(reminderTime.split(':')[0] || '9', 10);
    if (hour < 12) return 'morning';
    if (hour < 17) return 'afternoon';
    return 'evening';
  };

  const displayedHabits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return universeHabits.filter((h) => {
      if (categoryFilter !== 'All' && (h.category ?? 'Study') !== categoryFilter) {
        return false;
      }
      if (timeGroupFilter !== 'all' && resolveRitualWindow(h.reminder_time) !== timeGroupFilter) {
        return false;
      }
      if (q) {
        const titleMatch = h.title.toLowerCase().includes(q);
        const catMatch = (h.category ?? 'Study').toLowerCase().includes(q);
        return titleMatch || catMatch;
      }
      return true;
    });
  }, [universeHabits, categoryFilter, timeGroupFilter, searchQuery]);

  // Top Today's Completion Ring + Mon-Sun Weekly Progress Percentage
  const analyticsOverview = useMemo(() => {
    const totalHabits = universeHabits.length;
    if (totalHabits === 0) {
      return {
        completedToday: 0,
        totalHabits: 0,
        todayPercent: 0,
        weeklyPercent: 0,
        bestActiveStreak: 0,
      };
    }

    let completedToday = 0;
    let weeklyCompletions = 0;
    let weeklyTargetTotal = 0;
    let bestActiveStreak = 0;

    for (const h of universeHabits) {
      const logs = logsByHabitId[h.id] ?? [];
      const freezes = freezeDatesByHabitId[h.id] ?? [];
      const stats = computeHabitStreaks(logs, todayIso, freezes);
      if (stats.completedToday) completedToday += 1;
      if (stats.currentStreak > bestActiveStreak) {
        bestActiveStreak = stats.currentStreak;
      }

      const logSet = new Set(logs);
      const progress = weeklyProgress(
        weekMonToSun,
        todayIso,
        h.created_at,
        h.target_per_week,
        logSet,
      );
      weeklyCompletions += progress.done;
      weeklyTargetTotal += progress.due;
    }

    const todayPercent = Math.round((completedToday / totalHabits) * 100);
    const weeklyPercent =
      weeklyTargetTotal > 0
        ? Math.min(100, Math.round((weeklyCompletions / weeklyTargetTotal) * 100))
        : 0;

    return {
      completedToday,
      totalHabits,
      todayPercent,
      weeklyPercent,
      bestActiveStreak,
    };
  }, [universeHabits, logsByHabitId, freezeDatesByHabitId, todayIso, weekMonToSun]);

  // Aggregate 90-Day Contribution Heatmap across visible habits
  const heatmap90Days = useMemo(() => {
    const total = Math.max(1, universeHabits.length);
    return last90Dates.map((iso) => {
      let count = 0;
      for (const h of universeHabits) {
        if ((logsByHabitId[h.id] ?? []).includes(iso)) {
          count += 1;
        }
      }
      const ratio = count / total;
      return {
        iso,
        count,
        ratio,
      };
    });
  }, [last90Dates, universeHabits, logsByHabitId]);

  const handleCreateHabit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await createHabit({
      title: newTitle.trim(),
      workspaceId: activeWorkspaceId === 'all' ? null : activeWorkspaceId,
      universeScope: newScope,
      colorToken: newColor,
      targetPerWeek: newTargetPerWeek,
      category: newCategory,
      habitMode: newMode,
      targetValue: newMode === 'quantitative' ? newTargetValue : 1,
      unit: newMode === 'quantitative' ? newUnit : 'check',
      frequencyType: newFrequency,
      reminderTime: newReminderTime || null,
    });
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    setNewTitle('');
    setComposerOpen(false);
    pushSmartToast('Daily ritual created', 'success');
  };

  const handleScopeChange = async (
    habitId: string,
    habitTitle: string,
    prevScope: UniverseScope,
    nextScope: UniverseScope,
  ) => {
    await updateHabitScope(habitId, nextScope);
    if (!isItemVisibleInUniverse(nextScope, activeUniverse)) {
      const dest = nextScope === 'batchify' ? 'Batchify' : 'StudyVibe';
      pushSmartToast(`Moved "${habitTitle}" to ${dest}`, 'info', {
        durationMs: 5000,
        actionLabel: 'Undo',
        onAction: () => {
          void updateHabitScope(habitId, prevScope);
        },
      });
    }
  };

  const handleExportHabits = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      habits: universeHabits,
      logsByHabitId,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `locus-habits-${todayIso}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushSmartToast('Exported habits backup (.json)', 'success');
  };

  // Ring SVG geometry
  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - analyticsOverview.todayPercent / 100);

  return (
    <div data-testid="habit-tracker-page" className="workspace-page space-y-6">
      {/* Top Calm Analytics Header: Completion Ring + Weekly Progress Bar + Actions */}
      <header className="grid grid-cols-1 gap-5 border-b border-[var(--border-subtle)] pb-6 lg:grid-cols-12 lg:items-center">
        {/* Left: Today's Completion Ring & Title */}
        <div className="flex items-center gap-4 lg:col-span-5">
          <div
            data-testid="habits-today-completion-ring"
            className="relative flex h-16 w-16 shrink-0 items-center justify-center"
          >
            <svg
              width={68}
              height={68}
              viewBox="0 0 68 68"
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx={34}
                cy={34}
                r={ringRadius}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth={5}
                opacity={0.35}
              />
              <circle
                cx={34}
                cy={34}
                r={ringRadius}
                fill="none"
                stroke="var(--habit-accent, var(--accent-primary))"
                strokeWidth={5}
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-out"
              />
            </svg>
            <span className="absolute font-mono text-xs font-bold tabular-nums text-[var(--text-primary)]">
              {analyticsOverview.todayPercent}%
            </span>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Habit Tracker
              </h1>
              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--accent-primary)]">
                {analyticsOverview.completedToday}/{analyticsOverview.totalHabits} today
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Track daily progress and review the last 90 days.
            </p>
          </div>
        </div>

        {/* Center: Mon–Sun Weekly Progress Bar */}
        <div
          data-testid="habits-weekly-progress-bar"
          className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 p-3.5 lg:col-span-4"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Mon–Sun Weekly Consistency
            </span>
            <span className="font-mono font-bold tabular-nums text-[var(--accent-primary)]">
              {analyticsOverview.weeklyPercent}%
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(3, analyticsOverview.weeklyPercent)}%`,
                backgroundColor: 'var(--accent-primary)',
              }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Active Streak Peak</span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--text-primary)]">
              <Flame className="h-3 w-3 text-[var(--accent-primary)]" />
              <span>{analyticsOverview.bestActiveStreak}d</span>
            </span>
          </div>
        </div>

        {/* Right: Unified 3-Control Cluster: [Search] · [⋯ Overflow] · [+ New Ritual] */}
        <div className="flex flex-wrap items-center justify-end gap-2 lg:col-span-4">
          <div className="relative min-w-0 flex-1 basis-40 sm:max-w-[220px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="habit-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rituals..."
              aria-label="Search rituals"
              className={cn(
                'h-10 sm:h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none',
                searchQuery ? 'pr-8' : 'pr-3',
              )}
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear ritual search"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <AIToolsTriggerButton
            toolId="task-study-plan"
            testId="habits-ai-tools-btn"
          />

          <HeaderOverflowMenu
            label="Habit actions"
            testId="habit-overflow-menu"
            items={[
              {
                id: 'export-habits',
                label: 'Export Backup (.json)',
                icon: <Download className="h-3.5 w-3.5" />,
                testId: 'habit-export-btn',
                onSelect: handleExportHabits,
              },
              ...(hiddenHabitCount > 0
                ? [
                    {
                      id: 'toggle-other-universe',
                      label: showOtherHabits
                        ? `Hide Other Universe (+${hiddenHabitCount})`
                        : `Show Other Universe (+${hiddenHabitCount})`,
                      active: showOtherHabits,
                      onSelect: () => setShowOtherHabits((v) => !v),
                    },
                  ]
                : []),
            ]}
          />

          <FlowButton
            variant="accent"
            size="sm"
            data-testid="habit-open-composer-btn"
            onClick={() => setComposerOpen((v) => !v)}
            className="min-h-[40px] sm:min-h-[36px]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Ritual</span>
          </FlowButton>
        </div>
      </header>

      {/* Category Filter Bar (AppleSegmentedControl: All | Study | Health | Focus | Skills) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar max-w-full overflow-x-auto">
          <AppleSegmentedControl<CategoryFilter>
            layoutId="habits-category-filter"
            size="sm"
            ariaLabel="Filter habits by category"
            value={categoryFilter}
            onChange={(id) => {
              setCategoryFilter(id);
              playThemeSfx(effectiveTheme, 'tap', sfxOn);
            }}
            items={[
              { id: 'All', label: 'All Rituals', testId: 'habit-cat-all' },
              { id: 'Study', label: 'Study', testId: 'habit-cat-study' },
              { id: 'Health', label: 'Health', testId: 'habit-cat-health' },
              { id: 'Focus', label: 'Focus', testId: 'habit-cat-focus' },
              { id: 'Skills', label: 'Skills', testId: 'habit-cat-skills' },
            ]}
          />
        </div>

        {/* Time-of-Day Ritual Grouping Filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'morning', 'afternoon', 'evening'] as const).map((slot) => (
            <button
              key={slot}
              type="button"
              data-testid={`habit-timegroup-${slot}`}
              onClick={() => setTimeGroupFilter(slot)}
              className={cn(
                'rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize transition',
                timeGroupFilter === slot
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {slot === 'all' ? 'All Day' : slot}
            </button>
          ))}
        </div>

        {hiddenHabitCount > 0 ? (
          <button
            type="button"
            onClick={() => setShowOtherHabits((v) => !v)}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
          >
            {showOtherHabits
              ? `Showing Other Universe (+${hiddenHabitCount})`
              : `Show Other Universe (+${hiddenHabitCount})`}
          </button>
        ) : null}
      </div>

      {/* Daily Wellness Micro-Resets Container Cards */}
      <section aria-label="Daily focus micro-resets" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Micro-Resets
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => updateMicroChecks((p) => ({ ...p, posture: !p.posture }))}
            aria-pressed={microChecks.posture}
            className={cn(
              'glass-card rounded-[var(--radius-card)] transition-transform focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] flex items-center justify-between gap-3 border p-4 text-left hover:-translate-y-1 hover:shadow-[0_20px_40px_-12px_rgba(0,0,0,0.25)]',
              microChecks.posture
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/50'
                : 'border-[var(--border-subtle)]',
            )}
          >
            <span className="flex items-center gap-3 min-w-0">
              <span
                className={cn(
                  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm',
                  microChecks.posture
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                    : 'bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                )}
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-[var(--text-primary)]">
                  Posture reset
                </span>
                <span className="block text-xs text-[var(--text-muted)]">
                  {microChecks.posture ? 'Completed today' : 'Tap to check in'}
                </span>
              </span>
            </span>
            {microChecks.posture ? (
              <Check className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            ) : null}
          </button>

          <button
            type="button"
            onClick={() =>
              updateMicroChecks((p) => ({
                ...p,
                hydration: p.hydration >= 8 ? 0 : p.hydration + 1,
              }))
            }
            className={cn(
              'glass-card rounded-[var(--radius-card)] transition-transform focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] flex items-center justify-between gap-3 border p-4 text-left hover:-translate-y-1 hover:shadow-[0_20px_40px_-12px_rgba(0,0,0,0.25)]',
              microChecks.hydration > 0
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/50'
                : 'border-[var(--border-subtle)]',
            )}
          >
            <span className="flex items-center gap-3 min-w-0">
              <span
                className={cn(
                  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm',
                  microChecks.hydration > 0
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                    : 'bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                )}
              >
                <Droplets className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-[var(--text-primary)]">
                  Hydration
                </span>
                <span className="block font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {microChecks.hydration}/8 glasses
                </span>
              </span>
            </span>
            <span className="rounded-locus-sm bg-[var(--bg-pill-track)] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {microChecks.hydration >= 8 ? 'Reset' : '+1'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateMicroChecks((p) => ({ ...p, eyeRest: !p.eyeRest }))}
            aria-pressed={microChecks.eyeRest}
            className={cn(
              'glass-card rounded-[var(--radius-card)] transition-transform focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] flex items-center justify-between gap-3 border p-4 text-left hover:-translate-y-1 hover:shadow-[0_20px_40px_-12px_rgba(0,0,0,0.25)]',
              microChecks.eyeRest
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/50'
                : 'border-[var(--border-subtle)]',
            )}
          >
            <span className="flex items-center gap-3 min-w-0">
              <span
                className={cn(
                  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm',
                  microChecks.eyeRest
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                    : 'bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                )}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-[var(--text-primary)]">
                  20-20-20 eye rest
                </span>
                <span className="block text-xs text-[var(--text-muted)]">
                  {microChecks.eyeRest ? 'Rested eyes' : 'Look 20ft away'}
                </span>
              </span>
            </span>
            {microChecks.eyeRest ? (
              <Check className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            ) : null}
          </button>
        </div>
      </section>

      {/* Expandable New Ritual Composer (Binary Yes/No or Quantitative Measurable) */}
      {composerOpen ? (
        <section
          aria-labelledby="new-habit-heading"
          data-testid="habit-composer-card"
          className="glass-card rounded-locus-lg border border-[var(--accent-border)] p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <h2
                id="new-habit-heading"
                className="font-display text-lg font-semibold text-[var(--text-primary)]"
              >
                Create Daily Ritual
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              aria-label="Close ritual composer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[var(--text-muted)] mr-1">
              Quick Ritual Presets:
            </span>
            {[
              { label: 'Daily LeetCode', title: 'Daily LeetCode (2 problems)', cat: 'Skills' as HabitCategory, mode: 'boolean' as HabitMode, val: 1, unit: 'check' },
              { label: '30m Revision', title: '30m Active Revision', cat: 'Study' as HabitCategory, mode: 'quantitative' as HabitMode, val: 30, unit: 'mins' },
              { label: 'Zero Distraction Block', title: 'Zero Distraction Deep Block', cat: 'Focus' as HabitCategory, mode: 'boolean' as HabitMode, val: 1, unit: 'check' },
              { label: '25m Active Recall', title: '25m Active Recall Sprint', cat: 'Study' as HabitCategory, mode: 'quantitative' as HabitMode, val: 25, unit: 'mins' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setNewTitle(preset.title);
                  setNewCategory(preset.cat);
                  setNewMode(preset.mode);
                  if (preset.mode === 'quantitative') {
                    setNewTargetValue(preset.val);
                    setNewUnit(preset.unit);
                  }
                }}
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
              >
                + {preset.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => void handleCreateHabit(e)}
            className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12"
          >
            <div className="md:col-span-5">
              <label
                htmlFor="habit-create-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Ritual Title
              </label>
              <input
                id="habit-create-input"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., 60 min DSA, 5 PYQs, No phone before 9 AM..."
                data-testid="habit-create-input"
                className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Category
              </span>
              <div className="mt-1.5">
                <AppleDropdown<HabitCategory>
                  size="md"
                  fullWidth
                  ariaLabel="Habit category"
                  testId="habit-category-select"
                  value={newCategory}
                  onChange={setNewCategory}
                  options={[
                    { value: 'Study', label: 'Study' },
                    { value: 'Health', label: 'Health' },
                    { value: 'Focus', label: 'Focus' },
                    { value: 'Skills', label: 'Skills' },
                  ]}
                />
              </div>
            </div>

            <div className="md:col-span-4">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Habit Tracking Mode
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="habit-mode-binary"
                  aria-pressed={newMode === 'binary'}
                  onClick={() => setNewMode('binary')}
                  className={cn(
                    'min-h-[42px] rounded-locus-sm border px-3 text-xs font-semibold transition',
                    newMode === 'binary'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                  )}
                >
                  Yes / No Ritual
                </button>
                <button
                  type="button"
                  data-testid="habit-mode-quantitative"
                  aria-pressed={newMode === 'quantitative'}
                  onClick={() => setNewMode('quantitative')}
                  className={cn(
                    'min-h-[42px] rounded-locus-sm border px-3 text-xs font-semibold transition',
                    newMode === 'quantitative'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                  )}
                >
                  Quantitative Target
                </button>
              </div>
            </div>

            {newMode === 'quantitative' ? (
              <>
                <div className="md:col-span-3">
                  <label
                    htmlFor="habit-target-value"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Daily Target Number
                  </label>
                  <input
                    id="habit-target-value"
                    data-testid="habit-target-value-input"
                    type="number"
                    min={1}
                    max={1000}
                    value={newTargetValue}
                    onChange={(e) => setNewTargetValue(Math.max(1, Number(e.target.value)))}
                    className="mt-1.5 min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div className="md:col-span-3">
                  <label
                    htmlFor="habit-unit-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Unit Label
                  </label>
                  <input
                    id="habit-unit-input"
                    data-testid="habit-unit-input"
                    type="text"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    placeholder="min, PYQs, pages, glasses..."
                    className="mt-1.5 min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </>
            ) : null}

            <div className="md:col-span-3">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Weekly Frequency Goal
              </span>
              <div className="mt-1.5">
                <AppleDropdown<string>
                  size="md"
                  fullWidth
                  ariaLabel="Weekly frequency goal"
                  value={String(newTargetPerWeek)}
                  onChange={(val) => {
                    const days = Number(val);
                    setNewTargetPerWeek(days);
                    setNewFrequency(days === 7 ? 'daily' : 'weekly_target');
                  }}
                  options={[3, 4, 5, 6, 7].map((d) => ({
                    value: String(d),
                    label: d === 7 ? 'Every Day (7d/wk)' : `${d} days / week`,
                  }))}
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="habit-reminder-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Reminder Time (optional)
              </label>
              <input
                id="habit-reminder-input"
                type="time"
                value={newReminderTime}
                onChange={(e) => setNewReminderTime(e.target.value)}
                className="mt-1.5 min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-12">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Accent:
                </span>
                {HABIT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={newColor === c}
                    aria-label={`Habit color ${c}`}
                    onClick={() => setNewColor(c)}
                    className={cn(
                      'h-6 w-6 rounded-full border-2 transition focus:outline-none',
                      newColor === c
                        ? 'scale-110 border-[var(--text-primary)]'
                        : 'border-transparent opacity-70 hover:opacity-100',
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <UniverseScopeSelector
                value={newScope}
                onChange={setNewScope}
                compact
                label="Universe"
              />

              <FlowButton
                variant="accent"
                type="submit"
                disabled={!newTitle.trim()}
                data-testid="habit-create-submit"
                className="min-h-[40px] min-w-fit"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Ritual</span>
              </FlowButton>
            </div>
          </form>
        </section>
      ) : null}

      {/* Calm Hairline-Separated Daily Rhythm Rows */}
      {displayedHabits.length === 0 && searchQuery.trim() ? (
        <div className="my-6 text-center text-sm" role="status">
          No rituals match "{searchQuery.trim()}"{' '}
          <FlowButton
            variant="ghost"
            size="sm"
            onClick={() => setSearchQuery('')}
            className="ml-3 min-w-fit"
          >
            Clear search
          </FlowButton>
        </div>
      ) : displayedHabits.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-locus-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/20 p-10 text-center backdrop-blur-sm">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            No rituals in this category yet
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Create a binary daily habit or a measurable target (like 60 min DSA or 5 PYQs).
          </p>
          <FlowButton
            variant="accent"
            size="sm"
            onClick={() => setComposerOpen(true)}
            className="mt-4 min-w-fit"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create First Ritual</span>
          </FlowButton>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
          <AnimatePresence initial={false}>
          {displayedHabits.map((habit) => {
            const logs = logsByHabitId[habit.id] ?? [];
            const freezes = freezeDatesByHabitId[habit.id] ?? [];
            const stats = computeHabitStreaks(logs, todayIso, freezes);
            const logSet = new Set(logs);
            const progress = weeklyProgress(
              weekMonToSun,
              todayIso,
              habit.created_at,
              habit.target_per_week,
              logSet,
            );
            const freezeSet = new Set(freezes);

            const isQuant = habit.habit_mode === 'quantitative';
            const targetVal = Math.max(1, habit.target_value ?? 1);
            const unitLabel = habit.unit ?? 'units';
            const currentVal =
              valuesByHabitId[habit.id]?.[todayIso] ?? (stats.completedToday ? targetVal : 0);
            const quantPercent = Math.min(100, Math.round((currentVal / targetVal) * 100));
            const stepDelta = targetVal >= 30 ? 10 : targetVal >= 10 ? 2 : 1;

            return (
              <motion.article
                key={habit.id}
                layout="position"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                data-testid={`habit-card-${habit.id}`}
                data-lumi-id={habit.id}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                className="flex flex-col justify-between space-y-4 py-6"
              >
                {/* Header: Category Pill, Title, Streak Badges, Streak Freeze Shield & Scope */}
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: habit.color_token }}
                      />
                      <span className="rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                        {habit.category ?? 'Study'}
                      </span>
                      {isQuant ? (
                        <span className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-primary)]">
                          <Target className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>
                            {targetVal} {unitLabel}/day
                          </span>
                        </span>
                      ) : null}
                      {habit.reminder_time ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                          <Bell className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>{habit.reminder_time}</span>
                        </span>
                      ) : null}
                    </div>

                    <h3 className="mt-1.5 truncate text-base font-semibold text-[var(--text-primary)]">
                      {habit.title}
                    </h3>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-0.5 font-mono font-semibold text-[var(--text-primary)]">
                        <Flame
                          className="h-3 w-3"
                          style={{ color: habit.color_token }}
                          aria-hidden="true"
                        />
                        <span>{stats.currentStreak}d streak</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-0.5 font-mono text-[var(--text-secondary)]">
                        <Trophy className="h-3 w-3 text-amber-400" aria-hidden="true" />
                        <span>Best {stats.bestStreak}d</span>
                      </span>
                      <span className="font-mono">
                        {progress.done}/{progress.due} this wk
                      </span>
                    </div>
                  </div>

                  {/* Right Actions: Weekly Completion Ring, Streak Freeze Shield, Scope Pill & Archive */}
                  <div className="flex items-center gap-2">
                    <AppleCompletionRing
                      percent={Math.min(100, Math.round((progress.done / Math.max(1, progress.due)) * 100))}
                      size={36}
                      strokeWidth={3}
                      label={`${habit.title} weekly progress`}
                    />
                    <button
                      type="button"
                      data-testid={`habit-freeze-shield-${habit.id}`}
                      onClick={() => {
                        const active = toggleStreakFreeze(habit.id, todayIso);
                        playThemeSfx(effectiveTheme, 'tap', sfxOn);
                        pushSmartToast(
                          active
                            ? '1-Day Streak Freeze shield activated for today'
                            : 'Streak Freeze shield removed',
                          'info',
                        );
                      }}
                      title={
                        stats.frozenToday
                          ? 'Streak Freeze Shield Active Today (click to remove)'
                          : 'Activate 1-Day Streak Freeze Shield (protects streak on exam/sick days)'
                      }
                      className={cn(
                        'inline-flex h-8 items-center gap-1 rounded-locus-sm border px-2.5 text-[11px] font-semibold transition',
                        stats.frozenToday
                          ? 'border-sky-400/50 bg-sky-500/15 text-sky-400'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {stats.frozenToday ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <Shield className="h-3.5 w-3.5" />
                      )}
                      <span>{stats.frozenToday ? 'Frozen' : 'Freeze'}</span>
                    </button>

                    <UniverseScopePill
                      scope={habit.universe_scope}
                      onChange={(nextScope) =>
                        void handleScopeChange(
                          habit.id,
                          habit.title,
                          habit.universe_scope,
                          nextScope,
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        requestDelete({
                          title: 'Remove ritual?',
                          description: `Archive "${habit.title}" from your active daily rituals? Your completed history remains saved.`,
                          confirmLabel: 'Archive Ritual',
                          onConfirm: async () => {
                            try {
                              await archiveHabit(habit.id);
                              pushSmartToast(`Archived "${habit.title}"`, 'info');
                            } catch {
                              pushSmartToast('Could not archive ritual.', 'info');
                            }
                          },
                        })
                      }
                      aria-label={`Archive ${habit.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Today's Execution Control: Quantitative Stepper OR Binary Single-Tap */}
                {isQuant ? (
                  <div
                    data-testid={`habit-quant-controls-${habit.id}`}
                    className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/80 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Today&apos;s Progress
                        </span>
                        <p className="font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
                          {currentVal} / {targetVal} {unitLabel}{' '}
                          <span className="text-xs font-normal text-[var(--text-muted)]">
                            ({quantPercent}%)
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`habit-step-minus-${habit.id}`}
                          aria-label={`Decrease ${habit.title}`}
                          onClick={async () => {
                            await stepHabitDailyValue(habit.id, -stepDelta, todayIso);
                            playThemeSfx(effectiveTheme, 'tap', sfxOn);
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          data-testid={`habit-step-plus-${habit.id}`}
                          aria-label={`Increase ${habit.title}`}
                          onClick={async () => {
                            const done = await stepHabitDailyValue(
                              habit.id,
                              stepDelta,
                              todayIso,
                            );
                            playThemeSfx(effectiveTheme, done ? 'complete' : 'tap', sfxOn);
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 font-mono text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>
                            +{stepDelta} {unitLabel}
                          </span>
                        </button>

                        {/* Quick Custom Numeric Entry + Explicit Touch-Friendly Set Button */}
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            aria-label={`Custom value for ${habit.title}`}
                            data-testid={`habit-custom-input-${habit.id}`}
                            placeholder="Target"
                            value={customEntryDrafts[habit.id] ?? ''}
                            onChange={(e) =>
                              setCustomEntryDrafts((prev) => ({
                                ...prev,
                                [habit.id]: e.target.value,
                              }))
                            }
                            onKeyDown={async (e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const val = Number(customEntryDrafts[habit.id]);
                                if (Number.isFinite(val) && val >= 0) {
                                  const done = await setHabitDailyValue(habit.id, val, todayIso);
                                  setCustomEntryDrafts((prev) => ({
                                    ...prev,
                                    [habit.id]: '',
                                  }));
                                  playThemeSfx(effectiveTheme, done ? 'complete' : 'tap', sfxOn);
                                }
                              }
                            }}
                            className="h-8 w-20 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                          {customEntryDrafts[habit.id]?.trim() ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const val = Number(customEntryDrafts[habit.id]);
                                if (Number.isFinite(val) && val >= 0) {
                                  const done = await setHabitDailyValue(habit.id, val, todayIso);
                                  setCustomEntryDrafts((prev) => ({
                                    ...prev,
                                    [habit.id]: '',
                                  }));
                                  playThemeSfx(effectiveTheme, done ? 'complete' : 'tap', sfxOn);
                                }
                              }}
                              className="inline-flex h-8 items-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-105"
                            >
                              Set
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Live Linear Progress Fill */}
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${quantPercent}%`,
                          backgroundColor: habit.color_token,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <HoldToFillRing
                    testId={`habit-binary-toggle-${habit.id}`}
                    completed={stats.completedToday}
                    color={habit.color_token}
                    label={
                      stats.completedToday
                        ? `${habit.title} completed today`
                        : `Complete ${habit.title} for today`
                    }
                    neverMissTwice={!stats.completedToday && stats.bestStreak >= 2 && !logSet.has(last7Dates[last7Dates.length - 2] ?? '')}
                    onToggle={() => toggleHabitDate(habit.id, todayIso)}
                  />
                )}

                {/* 7-Day Check Strip (Past Days Locked to Protect Streak Integrity) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Last 7 Days
                    </p>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      Today active · past days locked
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {last7Dates.map((iso) => {
                      const checked = logSet.has(iso);
                      const frozen = freezeSet.has(iso);
                      const isToday = iso === todayIso;
                      const dayShort = new Date(`${iso}T12:00:00`).toLocaleDateString(
                        undefined,
                        { weekday: 'short' },
                      );
                      return (
                        <button
                          key={iso}
                          type="button"
                          disabled={!isToday}
                          data-testid={`habit-day-cell-${habit.id}-${iso}`}
                          title={
                            isToday
                              ? `Toggle ${habit.title} for today (${iso})`
                              : 'Past days are locked to protect streak integrity'
                          }
                          aria-label={`${habit.title} on ${iso}${checked ? ' completed' : ''}${!isToday ? ' (locked)' : ''}`}
                          onClick={async () => {
                            if (!isToday) return;
                            const next = await toggleHabitDate(habit.id, iso);
                            playThemeSfx(effectiveTheme, next ? 'complete' : 'tap', sfxOn);
                          }}
                          className={cn(
                            'flex flex-col items-center gap-1 rounded-locus-sm border py-2 text-[10px] font-medium transition',
                            isToday
                              ? 'cursor-pointer ring-1 ring-[var(--accent-primary)]/50'
                              : 'cursor-default opacity-80',
                            checked
                              ? 'border-transparent text-white shadow-sm'
                              : frozen
                                ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                                : isToday
                                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)]',
                          )}
                          style={checked ? { backgroundColor: habit.color_token } : undefined}
                        >
                          <span>{dayShort.slice(0, 2)}</span>
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/15">
                            {checked ? (
                              <Check className="h-2.5 w-2.5" />
                            ) : frozen ? (
                              <Shield className="h-2.5 w-2.5" />
                            ) : !isToday ? (
                              <Lock className="h-2.5 w-2.5 opacity-65" aria-hidden="true" />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.article>
            );
          })}
          </AnimatePresence>
        </div>
      )}

      {/* Interactive 90-Day Contribution Heatmap */}
      <section
        aria-label="90-day ritual contribution heatmap"
        data-testid="habits-90day-heatmap"
        className="pt-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              90-Day Consistency Heatmap
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Daily ritual density across the last 90 days in your active universe.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <span>Less</span>
            {[0.15, 0.4, 0.7, 1].map((lvl) => (
              <span
                key={lvl}
                className="h-3 w-3 rounded-[3px]"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  opacity: lvl,
                }}
              />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-15 gap-1.5 sm:grid-cols-30">
          {heatmap90Days.map((cell) => (
            <div
              key={cell.iso}
              title={`${cell.iso}: ${cell.count} rituals completed`}
              data-testid={`heatmap-cell-${cell.iso}`}
              className="h-3.5 rounded-[4px] border border-[var(--border-subtle)] transition-transform hover:scale-125"
              style={{
                backgroundColor:
                  cell.count > 0 ? 'var(--accent-primary)' : 'var(--bg-pill-track)',
                opacity: cell.count > 0 ? Math.max(0.28, cell.ratio) : 0.55,
              }}
            />
          ))}
        </div>
      </section>
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}

export default HabitTrackerPage;
