import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { SPRING_HERO } from '@/theme/motion';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

export function BottomSheet({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: BottomSheetProps) {
  const dialog = useDialogFocus(open);
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const content = (
    <AnimatePresence>
      {open ? (
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-[75] flex items-end justify-center sm:items-center sm:p-6"
        >
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.985 }}
            transition={SPRING_HERO}
            className={cn(
              'locus-overlay-safe relative z-10 flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-locus-lg pb-[env(safe-area-inset-bottom)] sm:max-w-lg sm:rounded-locus-lg',
              className,
            )}
          >
            <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-[var(--border-strong)] sm:hidden" />

            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">
                  {title}
                </h2>
                {description ? (
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                    {description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-pill-track)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)] focus:outline-none"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {children}
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') {
    return content;
  }
  return createPortal(content, document.body);
}
