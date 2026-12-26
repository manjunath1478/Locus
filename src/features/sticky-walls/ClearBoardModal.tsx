import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FlowButton } from '@/components/ui/FlowButton';

export interface ClearBoardModalProps {
  open: boolean;
  noteCount: number;
  workspaceName: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function ClearBoardModal({
  open,
  noteCount,
  workspaceName,
  onConfirm,
  onClose,
}: ClearBoardModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="clear-board-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
        >
          <motion.div
            key="clear-board-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-board-title"
            data-testid="clear-board-modal"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-card max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-locus-lg border border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--bg-canvas)_95%,transparent)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-md border border-rose-500/35 bg-rose-500/12 text-rose-500">
                  <Trash2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="clear-board-title"
                    className="font-display text-base font-semibold text-[var(--text-primary)]"
                  >
                    Clear Sticky Wall?
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {workspaceName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cancel clear board"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
              This removes all{' '}
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {noteCount}
              </span>{' '}
              sticky {noteCount === 1 ? 'note' : 'notes'} from this workspace wall.
              Your Kanban Board cards remain untouched.
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <FlowButton variant="ghost" size="sm" onClick={onClose}>
                Keep Notes
              </FlowButton>
              <FlowButton
                variant="danger"
                size="sm"
                data-testid="confirm-clear-board-btn"
                onClick={() => {
                  onConfirm();
                  onClose();
                }}
              >
                Clear All
              </FlowButton>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
