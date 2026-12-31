import { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Sparkles, X } from 'lucide-react';
import type { DsaProblem, DsaSheetPreset } from '@/data/dsaSheetsCatalog';
import { buildDsaPacePlan } from '@/lib/dsaPhase2Utils';
import type { ScheduleDayOfWeek } from '@/lib/scheduleUtils';
import { cn } from '@/lib/utils';

interface DsaPlanlyModalProps {
  open: boolean;
  activeSheet: DsaSheetPreset;
  unsolvedProblems: DsaProblem[];
  workspaceId: string | null;
  onClose: () => void;
  onConfirmSync: (blocks: ReturnType<typeof buildDsaPacePlan>['blocks'], estimatedIso: string | null) => void;
}

const DAY_LABELS: Array<{ day: ScheduleDayOfWeek; label: string }> = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
];

export function DsaPlanlyModal({
  open,
  activeSheet,
  unsolvedProblems,
  workspaceId,
  onClose,
  onConfirmSync,
}: DsaPlanlyModalProps) {
  const [problemsPerDay, setProblemsPerDay] = useState<number>(3);
  const [startTime, setStartTime] = useState<string>('20:00');
  const [durationMins, setDurationMins] = useState<number>(60);
  const [studyDays, setStudyDays] = useState<ScheduleDayOfWeek[]>([1, 2, 3, 4, 5, 6]);
  const [alarmChime, setAlarmChime] = useState<boolean>(true);
  const [autoEnterStudyMode, setAutoEnterStudyMode] = useState<boolean>(true);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const plan = useMemo(
    () =>
      buildDsaPacePlan(unsolvedProblems, {
        sheetId: activeSheet.id,
        sheetTitle: activeSheet.shortTitle,
        problemsPerDay,
        startTime,
        durationMins,
        studyDays,
        workspaceId,
        alarmChime,
        autoEnterStudyMode,
        horizonDays: 14,
      }),
    [
      unsolvedProblems,
      activeSheet.id,
      activeSheet.shortTitle,
      problemsPerDay,
      startTime,
      durationMins,
      studyDays,
      workspaceId,
      alarmChime,
      autoEnterStudyMode,
    ],
  );

  if (!open) return null;

  const toggleDay = (day: ScheduleDayOfWeek) => {
    setStudyDays((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return [...prev, day];
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sync DSA pace to LOCUS Study Planner"
      data-testid="dsa-planly-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Calendar className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Sync Pace to Planner
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {activeSheet.title} · {plan.remainingCount} unsolved remaining
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close pace planner"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {plan.remainingCount === 0 ? (
            <div className="rounded-locus-md border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
              <CheckCircle2 className="mx-auto mb-1.5 h-6 w-6 text-emerald-500" aria-hidden="true" />
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Every problem in {activeSheet.shortTitle} is already solved!
              </p>
            </div>
          ) : (
            <>
              {/* Daily Target + Session Time */}
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Problems / Day
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={problemsPerDay}
                    onChange={(e) => setProblemsPerDay(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
                    className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Start Time
                  </span>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Block Length
                  </span>
                  <select
                    value={durationMins}
                    onChange={(e) => setDurationMins(Number(e.target.value))}
                    className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                    <option value={90}>90 min</option>
                    <option value={120}>120 min</option>
                  </select>
                </label>
              </div>

              {/* Study Days vs Rest Days */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Active Study Days (unselected = Rest Day)
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {studyDays.length} days/wk
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAY_LABELS.map(({ day, label }) => {
                    const active = studyDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={cn(
                          'h-8 rounded-locus-xs border text-xs font-semibold transition',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggles */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={autoEnterStudyMode}
                    onChange={(e) => setAutoEnterStudyMode(e.target.checked)}
                    className="rounded border-[var(--border-subtle)] accent-[var(--accent-primary)]"
                  />
                  <span>Auto-enter Study Mode</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={alarmChime}
                    onChange={(e) => setAlarmChime(e.target.checked)}
                    className="rounded border-[var(--border-subtle)] accent-[var(--accent-primary)]"
                  />
                  <span>Session reminder chime</span>
                </label>
              </div>

              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-center">
                <div>
                  <p className="font-mono text-base font-bold text-[var(--text-primary)]">
                    {plan.studyDaysNeeded}
                  </p>
                  <p className="text-[10.5px] text-[var(--text-muted)]">Study Days</p>
                </div>
                <div>
                  <p className="font-mono text-base font-bold text-[var(--accent-primary)]">
                    {plan.blocks.length}
                  </p>
                  <p className="text-[10.5px] text-[var(--text-muted)]">Blocks to Sync</p>
                </div>
                <div>
                  <p className="font-mono text-xs font-bold text-[var(--text-primary)] leading-6">
                    {plan.estimatedCompletionIso ?? '—'}
                  </p>
                  <p className="text-[10.5px] text-[var(--text-muted)]">Est. Finish</p>
                </div>
              </div>

              {/* Upcoming Blocks Preview */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">
                  Next {Math.min(5, plan.blocks.length)} Scheduled Sessions
                </p>
                <div className="space-y-1.5">
                  {plan.blocks.slice(0, 5).map((blk) => (
                    <div
                      key={blk.sourceKey}
                      className="flex items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {blk.title}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10.5px] text-[var(--text-muted)]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {blk.date} · {blk.startTime}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-full border border-[var(--border-subtle)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={plan.blocks.length === 0}
            data-testid="dsa-confirm-planly-sync-btn"
            onClick={() => {
              onConfirmSync(plan.blocks, plan.estimatedCompletionIso);
              onClose();
            }}
            className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sync {plan.blocks.length} Blocks to Planner</span>
          </button>
        </div>
      </div>
    </div>
  );
}
