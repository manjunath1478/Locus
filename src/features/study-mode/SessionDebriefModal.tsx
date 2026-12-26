import { useState } from 'react';
import { BookOpen, Check, Coffee, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  buildSessionDebriefMarkdown,
  type SessionDebriefSummary,
} from '@/features/study-mode/studyModeUtils';
import { formatSmartDuration } from '@/lib/durationFormat';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { FlowButton } from '@/components/ui/FlowButton';
import { cn } from '@/lib/utils';
import { motion } from 'motion/react';

export interface SessionDebriefModalProps {
  summary: SessionDebriefSummary | null;
  workspaceId: string | null;
  onStartBreak: () => void;
  onOpenLibraryNote?: (materialId: string) => void;
  onClose: () => void;
}

export function SessionDebriefModal({
  summary,
  workspaceId,
  onStartBreak,
  onOpenLibraryNote,
  onClose,
}: SessionDebriefModalProps) {
  const createMarkdownNote = useLibraryStore((s) => s.createMarkdownNote);
  const [saving, setSaving] = useState(false);
  const [savedMaterialId, setSavedMaterialId] = useState<string | null>(null);

  if (!summary) return null;

  const handleSaveToLibrary = async () => {
    if (saving || savedMaterialId) return;
    setSaving(true);
    try {
      const { title, content } = buildSessionDebriefMarkdown(summary);
      const created = await createMarkdownNote({
        title,
        folderId: null,
        workspaceIds: workspaceId ? [workspaceId] : ['ws-exam'],
        contentMd: content,
      });
      setSavedMaterialId(created.id);
    } finally {
      setSaving(false);
    }
  };

  const isComplete = summary.completedFully !== false;
  const integrity = summary.integrityPercent;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-debrief-title"
      data-testid="session-debrief-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,#000000_70%)] p-4 backdrop-blur-xl"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        className="glass-card locus-overlay-safe relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-locus-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl p-6 sm:p-7"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close session summary"
          className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex flex-col items-center justify-center pt-2">
          <div className="relative flex items-center justify-center mb-3">
            <div className="absolute inset-0 blur-3xl bg-[var(--accent-primary)]/15 rounded-full -z-10" />
            <div className="flex items-center justify-center h-14 w-14 rounded-full border border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent-primary)_12%)] text-[var(--accent-primary)] shadow-[0_0_24px_color-mix(in_srgb,var(--accent-primary)_35%)]">
              <Sparkles className="h-7 w-7" aria-hidden="true" />
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isComplete ? 'Session Complete' : 'Session Ended Early'}
            </span>
          </div>

          <h2
            id="session-debrief-title"
            className="font-display mt-1 text-2xl font-semibold text-[var(--text-primary)]"
          >
            Focus Debrief
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {summary.workspaceName} · {summary.intentionTitle}
          </p>
          {summary.completedFully === false && summary.plannedMinutes ? (
            <p
              data-testid="debrief-ended-early-note"
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-500"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
              {summary.summaryLabel ??
                `${summary.focusedMinutes}m of ${summary.plannedMinutes}m focused — Ended early`}
            </p>
          ) : null}

          {/* Stats Row */}
          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-3.5">
              <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                Focused
              </div>
              <div className="font-mono mt-1 text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {formatSmartDuration(summary.focusedMinutes)}
              </div>
              {summary.completedFully === false && summary.plannedMinutes ? (
                <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                  of {formatSmartDuration(summary.plannedMinutes)}
                </div>
              ) : null}
            </div>

            <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-3.5">
              <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                Integrity
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xl font-semibold tabular-nums">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span className={cn(
                  'text-[var(--text-primary)]',
                  integrity >= 80 ? 'text-emerald-500' : 'text-[var(--text-primary)]',
                )}>
                  {summary.integrityPercent}%
                </span>
              </div>
            </div>

            <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-3.5">
              <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                Mode
              </div>
              <div className="mt-1 truncate text-sm font-semibold text-[var(--text-primary)]">
                {summary.modeLabel}
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-2.5 sm:flex-row sm:max-w-xs sm:mx-auto">
            <FlowButton
              variant="accent"
              size="sm"
              onClick={onStartBreak}
              data-testid="debrief-start-break-btn"
              leadingIcon={<Coffee className="h-4 w-4" aria-hidden="true" />}
              className="flex-1 shadow-[0_0_24px_color-mix(in_srgb,var(--accent-primary)_30%)]"
            >
              Start 5m Break
            </FlowButton>

            {savedMaterialId ? (
              <FlowButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  onOpenLibraryNote?.(savedMaterialId);
                  onClose();
                }}
                data-testid="debrief-open-note-btn"
                className="flex-1 shadow-sm"
                leadingIcon={<Check className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />}
              >
                Open Note
              </FlowButton>
            ) : (
              <FlowButton
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => void handleSaveToLibrary()}
                data-testid="debrief-save-library-btn"
                className="flex-1 shadow-sm"
                leadingIcon={<BookOpen className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />}
              >
                {saving ? 'Saving…' : 'Save Summary to Library'}
              </FlowButton>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
