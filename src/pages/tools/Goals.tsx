import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Award, Check, FolderPlus, Plus, Target, Trash2 } from 'lucide-react';
import { ToolCollectionBar } from '@/components/tools/ToolCollectionBar';
import {
  UniverseScopePill,
  UniverseScopeSelector,
} from '@/components/tools/UniverseScopeControl';
import { isItemVisibleInUniverse, type UniverseScope } from '@/features/universe/universeUtils';
import { useToolCollections } from '@/hooks/useToolCollections';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { cn } from '@/lib/utils';
import { useUniverseStore } from '@/stores/useUniverseStore';

type GoalCategory = 'cgpa' | 'coding' | 'exam';

interface GoalItem {
  id: string;
  title: string;
  category: GoalCategory;
  targetLabel: string;
  progressPct: number;
  universeScope?: UniverseScope;
}

interface GoalsPayload {
  goals: GoalItem[];
}

const CATEGORY_META: Array<{ id: GoalCategory; label: string }> = [
  { id: 'cgpa', label: 'Semester CGPA' },
  { id: 'coding', label: 'Coding & Skills' },
  { id: 'exam', label: 'Exam Mastery' },
];

const STARTER_GOALS: GoalsPayload = {
  goals: [
    {
      id: 'goal-1',
      title: 'Achieve 9.2+ Semester CGPA',
      category: 'cgpa',
      targetLabel: '9.2 / 10.0 CGPA',
      progressPct: 76,
    },
    {
      id: 'goal-2',
      title: 'Complete 150 Striver DSA & System Design Patterns',
      category: 'coding',
      targetLabel: '112 / 150 solved',
      progressPct: 74,
    },
    {
      id: 'goal-3',
      title: 'Clear All CIE & Final Revision Queue Traps',
      category: 'exam',
      targetLabel: '100% syllabus coverage',
      progressPct: 62,
    },
  ],
};

const EMPTY_GOALS: GoalsPayload = { goals: [] };

export default function GoalsTool() {
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);

  const {
    collections,
    activeCollection,
    activePayload,
    isLoading,
    selectCollection,
    createCollection,
    renameCollection,
    duplicateCollection,
    deleteCollection,
    updateCollectionScope,
    saveActivePayload,
    hiddenCount,
    showOtherUniverse,
    setShowOtherUniverse,
  } = useToolCollections<GoalsPayload>({
    toolType: 'goals',
    starterPayload: STARTER_GOALS,
    emptyPayload: EMPTY_GOALS,
  });

  const goals = Array.isArray(activePayload?.goals) ? activePayload.goals : [];
  const universeGoals = goals.filter((g) =>
    isItemVisibleInUniverse(g.universeScope, activeUniverse),
  );

  const [filterCategory, setFilterCategory] = useState<'all' | GoalCategory>('all');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GoalCategory>('exam');
  const [targetLabel, setTargetLabel] = useState('');
  const [initialPct, setInitialPct] = useState(0);
  const [newScope, setNewScope] = useState<UniverseScope>(activeUniverse);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  useEffect(() => {
    setNewScope(activeUniverse);
  }, [activeUniverse]);

  useEffect(() => {
    setFilterCategory('all');
  }, [activeCollection?.id]);

  const persist = (nextGoals: GoalItem[]) => {
    void saveActivePayload({ goals: nextGoals });
  };

  const handleProgressChange = (id: string, progressPct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(progressPct)));
    persist(goals.map((g) => (g.id === id ? { ...g, progressPct: clamped } : g)));
  };

  const handleCompleteGoal = (id: string) => {
    handleProgressChange(id, 100);
  };

  const handleAddGoal = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setFormError('Enter a clear goal title.');
      return;
    }
    setFormError(null);
    const created: GoalItem = {
      id: `goal-${Date.now().toString(36)}`,
      title: title.trim(),
      category,
      targetLabel: targetLabel.trim() || '100% target',
      progressPct: Math.max(0, Math.min(100, Math.round(initialPct))),
      universeScope: newScope,
    };
    persist([created, ...goals]);
    setTitle('');
    setTargetLabel('');
    setInitialPct(0);
  };

  const handleScopeChange = (id: string, nextScope: UniverseScope) => {
    persist(goals.map((g) => (g.id === id ? { ...g, universeScope: nextScope } : g)));
  };

  const handleDeleteGoal = (id: string) => {
    const target = goals.find((g) => g.id === id);
    requestDelete({
      title: 'Delete goal?',
      description: target
        ? `Remove "${target.title}" and its progress tracker?`
        : 'Remove this goal from your list?',
      confirmLabel: 'Delete Goal',
      onConfirm: () => {
        persist(goals.filter((g) => g.id !== id));
      },
    });
  };

  const visibleGoals =
    filterCategory === 'all'
      ? universeGoals
      : universeGoals.filter((g) => g.category === filterCategory);

  const avgProgress =
    universeGoals.length > 0
      ? Math.round(
          universeGoals.reduce((sum, g) => sum + g.progressPct, 0) / universeGoals.length,
        )
      : 0;

  return (
    <div className="space-y-4">
      <ToolCollectionBar
        toolType="goals"
        collections={collections}
        activeCollection={activeCollection}
        activePayload={activePayload}
        onSelect={selectCollection}
        onCreate={(name) => createCollection(name, EMPTY_GOALS, activeUniverse)}
        onRename={renameCollection}
        onDuplicate={duplicateCollection}
        onDelete={deleteCollection}
        onScopeChange={updateCollectionScope}
        hiddenCount={hiddenCount}
        showOtherUniverse={showOtherUniverse}
        onToggleShowOtherUniverse={() => setShowOtherUniverse((v) => !v)}
      />

      {!isLoading && !activeCollection ? (
        <div className="glass-card flex flex-col items-center justify-center rounded-locus-lg p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            No goal boards in this view yet
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Create a new goal board to track semester milestones separately.
          </p>
          <FlowButton
            variant="accent"
            size="md"
            onClick={() => void createCollection('New Goal Board', EMPTY_GOALS, activeUniverse)}
            className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>Create Goal Board</span>
          </FlowButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT: Live Progress Sliders */}
          <section
            aria-label="Goals tracker"
            className="glass-card rounded-locus-lg p-5 sm:p-6 lg:col-span-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                  {activeCollection?.name ?? 'Semester & Career Milestones'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Drag sliders to update live completion across CGPA, coding, and exam targets.
                </p>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[var(--accent-primary)]">
                <Award className="h-4 w-4" aria-hidden="true" />
                <span>{avgProgress}% avg progress</span>
              </div>
            </div>

            {/* Category filter tabs — segmented glass pill */}
            <div className="mt-4 inline-flex flex-wrap rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] overflow-hidden">
              <motion.button
                type="button"
                onClick={() => setFilterCategory('all')}
                whileTap={{ scale: 0.95 }}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium whitespace-nowrap transition',
                  filterCategory === 'all'
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--border-subtle)]/40 hover:text-[var(--text-primary)]',
                )}
              >
                All ({universeGoals.length})
              </motion.button>
              {CATEGORY_META.map((cat) => (
                <motion.button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilterCategory(cat.id)}
                  whileTap={{ scale: 0.95 }}
                  className={cn(
                    'px-3 py-1.5 text-xs font-medium whitespace-nowrap transition',
                    filterCategory === cat.id
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--border-subtle)]/40 hover:text-[var(--text-primary)]',
                  )}
                >
                  {cat.label}
                </motion.button>
              ))}
            </div>

            {/* Goal rows */}
            <div className="mt-4 divide-y divide-[var(--border-subtle)]">
              {visibleGoals.length === 0 ? (
                <div className="rounded-locus-md border border-dashed border-[var(--border-subtle)] py-10 text-center text-xs text-[var(--text-muted)]">
                  No goals in this category yet. Add one on the right.
                </div>
              ) : (
                visibleGoals.map((goal) => {
                  const catLabel =
                    CATEGORY_META.find((c) => c.id === goal.category)?.label ?? goal.category;

                  return (
                    <motion.div
                      key={goal.id}
                      whileHover={{ y: -4 }}
                      whileTap={{ scale: 0.98 }}
                      className="glass-card p-4 mb-3 relative overflow-hidden border-[var(--border-subtle)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-[var(--text-muted)]">
                            {catLabel} · {goal.targetLabel}
                          </p>
                          <h3 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                            {goal.title}
                          </h3>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <UniverseScopePill
                            scope={goal.universeScope}
                            onChange={(nextScope) => handleScopeChange(goal.id, nextScope)}
                          />
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold tabular-nums text-[var(--accent-primary)]">
                              {goal.progressPct}%
                            </span>
                            <FlowButton
                              variant="accent"
                              size="sm"
                              onClick={() => handleCompleteGoal(goal.id)}
                              disabled={goal.progressPct >= 100}
                              leadingIcon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
                              className="h-8 min-h-[32px] w-8 shrink-0 rounded-locus-sm px-0 text-xs"
                            />
                            <FlowButton
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteGoal(goal.id)}
                              aria-label={`Delete goal '${goal.title}'`}
                              leadingIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                              className="h-8 min-h-[32px] w-8 shrink-0 rounded-locus-sm px-0 text-[var(--text-muted)] hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Progress ring */}
                      <div className="mt-5 flex items-center gap-3">
                        <div className="relative w-11 h-11 shrink-0">
                          <svg
                            viewBox="0 0 100 100"
                            className="w-full h-full transform -rotate-90"
                            aria-label={`Goal progress: ${goal.progressPct}%`}
                            aria-hidden="true"
                          >
                            <circle
                              cx="50"
                              cy="50"
                              r="40"
                              stroke="var(--border-subtle)"
                              strokeWidth="6"
                              fill="none"
                              className="text-[var(--border-subtle)]"
                            />
                            <circle
                              cx="50"
                              cy="50"
                              r="40"
                              stroke="var(--accent-primary)"
                              strokeWidth="6"
                              fill="none"
                              strokeDasharray={`${(goal.progressPct / 100) * 251}, 251`}
                              strokeDashoffset="0"
                              strokeLinecap="round"
                              className="transition-all duration-500 ease-out text-[var(--accent-primary)]"
                            />
                          </svg>
                          <span className="absolute flex items-center justify-center w-full h-full text-[10px] font-semibold text-[var(--text-secondary)]">
                            {goal.progressPct}%
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-[var(--text-secondary)]">{catLabel}</p>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={goal.progressPct}
                            aria-label={`Progress for ${goal.title}`}
                            onChange={(e) =>
                              handleProgressChange(goal.id, Number(e.target.value))
                            }
                            className="w-full cursor-pointer accent-[var(--accent-primary)]"
                          />
                        </div>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </div>
          </section>

          {/* RIGHT: Create Goal Form */}
          <section
            aria-labelledby="add-goal-heading"
            className="glass-card rounded-locus-lg p-5 sm:p-6 lg:col-span-4"
          >
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <h2
                id="add-goal-heading"
                className="font-display text-xl font-semibold text-[var(--text-primary)]"
              >
                New Goal
              </h2>
            </div>

            <form onSubmit={handleAddGoal} noValidate className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="goal-title-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Goal Title
                </label>
                <input
                  id="goal-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g., Master 50 Graph Theory Problems"
                  className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="goal-category-select"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Category
                </label>
                <select
                  id="goal-category-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GoalCategory)}
                  className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {CATEGORY_META.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <button
                  type="button"
                  aria-expanded={showAdvanced}
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="text-xs font-medium text-[var(--text-secondary)] underline-offset-4 transition hover:text-[var(--text-primary)] hover:underline"
                >
                  {showAdvanced ? 'Hide more options' : 'More options'} · Starting at{' '}
                  {initialPct}%
                </button>

                {showAdvanced ? (
                  <div className="mt-3 space-y-3.5 border-t border-[var(--border-subtle)] pt-3">
                    <div>
                      <label
                        htmlFor="goal-target-input"
                        className="block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Target Metric (optional)
                      </label>
                      <input
                        id="goal-target-input"
                        type="text"
                        value={targetLabel}
                        onChange={(e) => setTargetLabel(e.target.value)}
                        placeholder="e.g., 9.5 CGPA or 50/50 problems"
                        className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <label htmlFor="goal-initial-pct">Starting Progress</label>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          {initialPct}%
                        </span>
                      </div>
                      <input
                        id="goal-initial-pct"
                        type="range"
                        min={0}
                        max={100}
                        value={initialPct}
                        onChange={(e) => setInitialPct(Number(e.target.value))}
                        className="mt-1.5 w-full accent-[var(--accent-primary)]"
                      />
                    </div>

                    <UniverseScopeSelector
                      value={newScope}
                      onChange={setNewScope}
                      compact
                      label="Visible in Universe"
                    />
                  </div>
                ) : null}
              </div>

              {formError ? (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400"
                >
                  {formError}
                </p>
              ) : null}

              <FlowButton
                variant="accent"
                size="md"
                type="submit"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-locus-md px-4 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Save Goal</span>
              </FlowButton>
            </form>
          </section>
        </div>
      )}
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
