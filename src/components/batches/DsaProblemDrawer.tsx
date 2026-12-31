import { useEffect, useState } from 'react';
import {
  BookPlus,
  Bookmark,
  CheckCircle2,
  Circle,
  Code2,
  ExternalLink,
  Focus,
  RotateCcw,
  Sparkles,
  X,
  Youtube,
} from 'lucide-react';
import {
  buildLeetCodeUrl,
  buildYouTubeSearchUrl,
  type DsaProblem,
} from '@/data/dsaSheetsCatalog';
import type { SocraticHintLevel } from '@/lib/dsaPhase2Utils';
import { cn } from '@/lib/utils';
import {
  createEmptyNotes,
  type DsaProblemNotes,
  type DsaProblemProgress,
} from '@/stores/useDsaSheetStore';

interface DsaProblemDrawerProps {
  problem: DsaProblem | null;
  progress?: DsaProblemProgress;
  onClose: () => void;
  onToggleSolved: (problemId: string) => void;
  onToggleRevisit: (problem: DsaProblem) => void;
  onIncrementRevision: (problemId: string) => void;
  onSaveNotes: (problemId: string, patch: Partial<DsaProblemNotes>) => void;
  onOpenVideo: (problem: DsaProblem) => void;
  onOpenCodeStudio: (problem: DsaProblem) => void;
  onZenSolve: (problem: DsaProblem) => void;
  onSaveToLibrary: (problem: DsaProblem, notes: DsaProblemNotes, revisionCount: number) => void;
  onRequestAiHint: (problem: DsaProblem, level: SocraticHintLevel, notes: DsaProblemNotes) => void;
}

export function DsaProblemDrawer({
  problem,
  progress,
  onClose,
  onToggleSolved,
  onToggleRevisit,
  onIncrementRevision,
  onSaveNotes,
  onOpenVideo,
  onOpenCodeStudio,
  onZenSolve,
  onSaveToLibrary,
  onRequestAiHint,
}: DsaProblemDrawerProps) {
  const [draft, setDraft] = useState<DsaProblemNotes>(() => progress?.notes ?? createEmptyNotes());
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!problem) return;
    setDraft(progress?.notes ?? createEmptyNotes());
    setSavedNotice(false);
  }, [problem?.id]);

  useEffect(() => {
    if (!problem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [problem, onClose]);

  if (!problem) return null;

  const solved = Boolean(progress?.solved);
  const revisit = Boolean(progress?.revisit);
  const revCount = progress?.revisionCount ?? 0;

  const patchField = <K extends keyof DsaProblemNotes>(key: K, value: DsaProblemNotes[K]) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    onSaveNotes(problem.id, { [key]: value });
    setSavedNotice(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Problem notes for ${problem.title}`}
      data-testid="dsa-problem-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                  problem.difficulty === 'Easy' &&
                    'bg-emerald-500/15 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-300',
                  problem.difficulty === 'Medium' &&
                    'bg-amber-500/15 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300',
                  problem.difficulty === 'Hard' &&
                    'bg-rose-500/15 text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300',
                )}
              >
                {problem.difficulty}
              </span>
              <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]">
                {problem.pattern}
              </span>
              {revCount > 0 ? (
                <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--accent-primary)]">
                  Rev {revCount}
                </span>
              ) : null}
            </div>
            <h2 className="font-display text-lg font-semibold leading-snug text-[var(--text-primary)]">
              {problem.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close problem drawer"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Action Strip */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-5 py-3">
          <button
            type="button"
            onClick={() => onToggleSolved(problem.id)}
            data-testid="drawer-toggle-solved-btn"
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition',
              solved
                ? 'bg-emerald-500/15 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-300'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]',
            )}
          >
            {solved ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Circle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{solved ? 'Solved' : 'Mark Solved'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleRevisit(problem)}
            data-testid="drawer-toggle-revisit-btn"
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition',
              revisit
                ? 'bg-amber-500/15 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <Bookmark className={cn('h-3.5 w-3.5', revisit && 'fill-current')} aria-hidden="true" />
            <span>{revisit ? 'In Revision Queue' : 'Flag Revisit'}</span>
          </button>

          <button
            type="button"
            onClick={() => onIncrementRevision(problem.id)}
            data-testid="drawer-increment-rev-btn"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>+1 Revision ({revCount})</span>
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {problem.youtubeId ? (
              <button
                type="button"
                onClick={() => onOpenVideo(problem)}
                className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-rose-600 transition hover:border-rose-500/40 [[data-mode=extra-dark]_&]:text-rose-300"
              >
                <Youtube className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Watch</span>
              </button>
            ) : (
              <a
                href={problem.youtubeUrl || buildYouTubeSearchUrl(problem.title)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-rose-600 transition hover:border-rose-500/40 [[data-mode=extra-dark]_&]:text-rose-300"
              >
                <Youtube className="h-3.5 w-3.5" aria-hidden="true" />
                <span>YT</span>
              </a>
            )}

            {problem.leetcodeSlug ? (
              <a
                href={buildLeetCodeUrl(problem.leetcodeSlug)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
              >
                <span>LC</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : null}

            {problem.gfgUrl ? (
              <a
                href={problem.gfgUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-emerald-600 transition hover:border-emerald-500/40 [[data-mode=extra-dark]_&]:text-emerald-300"
              >
                <span>GFG</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : null}

            <button
              type="button"
              onClick={() => onOpenCodeStudio(problem)}
              className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:border-[var(--accent-primary)]"
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Code</span>
            </button>

            <button
              type="button"
              onClick={() => onZenSolve(problem)}
              data-testid="drawer-zen-solve-btn"
              className="locus-accent-btn inline-flex h-8 items-center gap-1 rounded-locus-sm px-2.5 text-[11px] font-semibold transition"
            >
              <Focus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Zen Solve</span>
            </button>
          </div>
        </div>

        {/* Socratic AI Hints + Save to Library Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
              <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>AI Hint:</span>
            </span>
            {(
              [
                { level: 1 as const, label: '1 · Intuition' },
                { level: 2 as const, label: '2 · Pattern' },
                { level: 3 as const, label: '3 · Complexity' },
              ]
            ).map((h) => (
              <button
                key={h.level}
                type="button"
                onClick={() => onRequestAiHint(problem, h.level, draft)}
                data-testid={`drawer-ai-hint-${h.level}-btn`}
                className="inline-flex h-7 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
              >
                {h.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onSaveToLibrary(problem, draft, revCount)}
            data-testid="drawer-save-library-btn"
            className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
          >
            <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save to Library</span>
          </button>
        </div>

        {/* Brute -> Better -> Optimal NoteSpace */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-24 sm:pb-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-[var(--text-muted)] uppercase">
              Brute → Better → Optimal NoteSpace
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              {savedNotice ? 'Saved locally · Syncs automatically' : 'Auto-saves on edit'}
            </span>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Key Intuition / Breakpoint
            </span>
            <textarea
              rows={2}
              value={draft.intuition}
              onChange={(e) => patchField('intuition', e.target.value)}
              placeholder="What insight unlocks this problem? (e.g., monotonic stack invariant, binary search on answer monotonicity...)"
              className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </label>

          {/* Brute Force */}
          <div className="space-y-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                1. Brute Force
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draft.bruteTc}
                  onChange={(e) => patchField('bruteTc', e.target.value)}
                  placeholder="TC: O(N²)"
                  aria-label="Brute force time complexity"
                  className="h-7 w-24 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={draft.bruteSc}
                  onChange={(e) => patchField('bruteSc', e.target.value)}
                  placeholder="SC: O(1)"
                  aria-label="Brute force space complexity"
                  className="h-7 w-24 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>
            <textarea
              rows={2}
              value={draft.brute}
              onChange={(e) => patchField('brute', e.target.value)}
              placeholder="Straightforward approach and why it TLEs..."
              className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {/* Better */}
          <div className="space-y-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                2. Better Approach
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draft.betterTc}
                  onChange={(e) => patchField('betterTc', e.target.value)}
                  placeholder="TC: O(N log N)"
                  aria-label="Better approach time complexity"
                  className="h-7 w-28 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={draft.betterSc}
                  onChange={(e) => patchField('betterSc', e.target.value)}
                  placeholder="SC: O(N)"
                  aria-label="Better approach space complexity"
                  className="h-7 w-24 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>
            <textarea
              rows={2}
              value={draft.better}
              onChange={(e) => patchField('better', e.target.value)}
              placeholder="Sorting / HashMap / Memoization step..."
              className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {/* Optimal */}
          <div className="space-y-2 rounded-locus-md border border-[var(--accent-primary)]/35 bg-[var(--accent-soft)]/25 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--accent-primary)]">
                3. Optimal Solution
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draft.optimalTc}
                  onChange={(e) => patchField('optimalTc', e.target.value)}
                  placeholder="TC: O(N)"
                  aria-label="Optimal time complexity"
                  className="h-7 w-24 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={draft.optimalSc}
                  onChange={(e) => patchField('optimalSc', e.target.value)}
                  placeholder="SC: O(1)"
                  aria-label="Optimal space complexity"
                  className="h-7 w-24 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>
            <textarea
              rows={3}
              value={draft.optimal}
              onChange={(e) => patchField('optimal', e.target.value)}
              placeholder="Final algorithm steps, invariant, or recurrence..."
              className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Edge Cases & Traps
            </span>
            <textarea
              rows={2}
              value={draft.edgeCases}
              onChange={(e) => patchField('edgeCases', e.target.value)}
              placeholder="Integer overflow (use long long), empty input, duplicate values, negative numbers..."
              className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
