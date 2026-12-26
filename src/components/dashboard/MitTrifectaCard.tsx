import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Crown, Flame, Plus, Sparkles, X } from 'lucide-react';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { hashSubjectToken, SUBJECT_COLOR_PALETTES } from '@/lib/subjectColorDna';
import { cn } from '@/lib/utils';
import { useRetentionStore } from '@/stores/retentionStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { AppleCard } from '@/components/ui/apple';
import { pushSmartToast } from '@/components/ui/SmartToast';

const MIT_STORAGE_PREFIX = 'locus:mit_trifecta_v1_';

interface PersistedMitState {
  ids: string[];
  bonusAwarded: boolean;
}

function readMitState(todayIso: string): PersistedMitState {
  if (typeof window === 'undefined') return { ids: [], bonusAwarded: false };
  try {
    const raw = window.localStorage.getItem(`${MIT_STORAGE_PREFIX}${todayIso}`);
    if (!raw) return { ids: [], bonusAwarded: false };
    const parsed = JSON.parse(raw) as Partial<PersistedMitState>;
    return {
      ids: Array.isArray(parsed.ids) ? parsed.ids.slice(0, 3) : [],
      bonusAwarded: Boolean(parsed.bonusAwarded),
    };
  } catch {
    return { ids: [], bonusAwarded: false };
  }
}

function writeMitState(todayIso: string, state: PersistedMitState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${MIT_STORAGE_PREFIX}${todayIso}`, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function MitTrifectaCard() {
  const todayIso = toLocalIsoDate();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);
  const createTask = useCommandStore((s) => s.createTask);
  const toggleTaskDone = useCommandStore((s) => s.toggleTaskDone);
  const countdowns = useCountdownStore((s) => s.items);
  const batches = useBatchStore((s) => s.batches);

  const [mitState, setMitState] = useState<PersistedMitState>(() => readMitState(todayIso));
  const [quickTitle, setQuickTitle] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  // Sync MIT slots with persisted task list or fall back cleanly to first 3 open tasks
  const pinnedTasks = useMemo(() => {
    const valid = mitState.ids
      .map((id) => tasksById[id])
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    if (valid.length > 0) return valid.slice(0, 3);
    return taskOrder
      .map((id) => tasksById[id])
      .filter((t): t is NonNullable<typeof t> => Boolean(t && !t.is_done))
      .slice(0, 3);
  }, [mitState.ids, tasksById, taskOrder]);

  const unpinnedOpenTasks = useMemo(() => {
    const pinnedSet = new Set(pinnedTasks.map((t) => t.id));
    return taskOrder
      .map((id) => tasksById[id])
      .filter((t): t is NonNullable<typeof t> => Boolean(t && !t.is_done && !pinnedSet.has(t.id)))
      .slice(0, 8);
  }, [pinnedTasks, taskOrder, tasksById]);

  const completedCount = pinnedTasks.filter((t) => t.is_done).length;
  const totalSlots = 3;

  // Upcoming exam within <= 7 days triggers calm exam_lockin cue once
  const nearestExam = useMemo(() => {
    const nowMs = Date.now();
    const candidates: Array<{ title: string; daysLeft: number }> = [];
    for (const c of countdowns) {
      const diff = Math.ceil((Date.parse(c.target_date) - nowMs) / 86_400_000);
      if (diff >= 0 && diff <= 7) candidates.push({ title: c.title, daysLeft: diff });
    }
    for (const b of Object.values(batches)) {
      if (!b.target_date) continue;
      const diff = Math.ceil((Date.parse(b.target_date) - nowMs) / 86_400_000);
      if (diff >= 0 && diff <= 7) candidates.push({ title: b.title, daysLeft: diff });
    }
    candidates.sort((a, b) => a.daysLeft - b.daysLeft);
    return candidates[0] ?? null;
  }, [countdowns, batches]);

  useEffect(() => {
    if (nearestExam) {
      useLumiPresenceStore.getState().emitLumiEvent('exam_lockin', 2400);
    }
  }, [nearestExam]);

  const updateMitIds = (ids: string[], bonusAwarded = mitState.bonusAwarded) => {
    const next = { ids: Array.from(new Set(ids)).slice(0, 3), bonusAwarded };
    setMitState(next);
    writeMitState(todayIso, next);
  };

  const handleToggleSlot = async (taskId: string) => {
    const nowDone = await toggleTaskDone(taskId);
    const updatedPinned = pinnedTasks.map((t) =>
      t.id === taskId ? { ...t, is_done: nowDone } : t,
    );
    const nextDoneCount = updatedPinned.filter((t) => t.is_done).length;
    if (
      nowDone &&
      updatedPinned.length === 3 &&
      nextDoneCount === 3 &&
      !mitState.bonusAwarded
    ) {
      updateMitIds(
        updatedPinned.map((t) => t.id),
        true,
      );
      useRetentionStore.setState((s) => ({ xpTotal: s.xpTotal + 75 }));
      useLumiPresenceStore.getState().emitLumiEvent('trifecta_done', 2400);
      pushSmartToast('Trifecta Complete · +75 XP', 'success');
    }
  };

  const handleQuickAddMit = async (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    const wsId =
      activeWorkspaceId !== 'all'
        ? activeWorkspaceId
        : workspaceOrder[0] || 'ws-exam';
    const created = await createTask({
      workspaceId: wsId,
      title,
      priority: 'high',
      dueAt: new Date().toISOString(),
    });
    if (created) {
      const baseIds = pinnedTasks.map((t) => t.id);
      const replacedIds =
        baseIds.length < 3 ? [...baseIds, created.id] : [created.id, ...baseIds.slice(0, 2)];
      updateMitIds(replacedIds);
    }
    setQuickTitle('');
  };

  // SVG 3-segment ring geometry
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const segmentArc = circumference / 3 - 5;

  return (
    <AppleCard
      surface="glass"
      padding="md"
      data-testid="mit-trifecta-card"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* 3-Segment Trifecta Ring */}
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <svg viewBox="0 0 60 60" className="h-14 w-14 -rotate-90" aria-hidden="true">
              {[0, 1, 2].map((segIdx) => {
                const filled = segIdx < completedCount;
                const rotation = segIdx * 120;
                return (
                  <circle
                    key={segIdx}
                    cx="30"
                    cy="30"
                    r={radius}
                    fill="none"
                    stroke={filled ? (completedCount === 3 ? '#10B981' : 'var(--accent-primary)') : 'var(--border-subtle)'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${segmentArc} ${circumference}`}
                    transform={`rotate(${rotation} 30 30)`}
                    className="transition-all duration-300"
                  />
                );
              })}
            </svg>
            <span className="absolute font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {completedCount}/{totalSlots}
            </span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Today&apos;s Top 3 (MIT Trifecta)
              </h2>
              {completedCount === 3 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300">
                  <Crown className="h-3 w-3" aria-hidden="true" />
                  +75 XP
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Finish your 3 Must-Win priorities today for the Trifecta Ring bonus.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {nearestExam ? (
            <span
              data-testid="dashboard-exam-lockin-pill"
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300"
            >
              <Flame className="h-3 w-3" aria-hidden="true" />
              <span>
                {nearestExam.daysLeft === 0
                  ? `Today: ${nearestExam.title}`
                  : `${nearestExam.daysLeft}d to ${nearestExam.title}`}
              </span>
            </span>
          ) : null}

          {unpinnedOpenTasks.length > 0 && (
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {pickerOpen ? 'Done' : 'Pin Tasks'}
            </button>
          )}
        </div>
      </div>

      {/* Pinned Top 3 Checklist */}
      <div className="space-y-1.5">
        {pinnedTasks.map((task, idx) => {
          const dna = SUBJECT_COLOR_PALETTES[hashSubjectToken(task.title.split(' ')[0] || 'study')];
          return (
            <div
              key={task.id}
              data-testid={`mit-slot-${idx}`}
              className={cn(
                'flex items-center justify-between gap-2 rounded-locus-sm border px-3 py-2 transition',
                task.is_done
                  ? 'border-emerald-500/25 bg-emerald-500/8'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75',
              )}
            >
              <button
                type="button"
                onClick={() => void handleToggleSlot(task.id)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition',
                    task.is_done
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-[var(--border-strong)] bg-transparent',
                  )}
                >
                  {task.is_done ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                </span>
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: dna.dotHex }}
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    'truncate text-xs font-medium',
                    task.is_done ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]',
                  )}
                >
                  {task.title}
                </span>
              </button>

              {mitState.ids.includes(task.id) && (
                <button
                  type="button"
                  aria-label={`Unpin ${task.title}`}
                  onClick={() => updateMitIds(mitState.ids.filter((id) => id !== task.id))}
                  className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}

        {pinnedTasks.length < 3 && (
          <form onSubmit={(e) => void handleQuickAddMit(e)} className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={`Add Must-Win #${pinnedTasks.length + 1}...`}
              className="min-h-[34px] flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!quickTitle.trim()}
              className="locus-accent-btn inline-flex min-h-[34px] items-center gap-1 rounded-locus-sm px-3 text-xs font-semibold disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pin</span>
            </button>
          </form>
        )}
      </div>

      {/* Pin Existing Task Strip */}
      {pickerOpen && unpinnedOpenTasks.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
          {unpinnedOpenTasks.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                const nextIds = [...pinnedTasks.map((x) => x.id), t.id].slice(-3);
                updateMitIds(nextIds);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
            >
              <Sparkles className="h-2.5 w-2.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span className="max-w-[160px] truncate">{t.title}</span>
            </button>
          ))}
        </div>
      )}
    </AppleCard>
  );
}
