import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export type AppleSheetModalSize = 'sm' | 'md' | 'lg' | 'xl';

export interface AppleSheetModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  headerAction?: ReactNode;
  footer?: ReactNode;
  size?: AppleSheetModalSize;
  className?: string;
  bodyClassName?: string;
  testId?: string;
  ariaLabel?: string;
  children: ReactNode;
}

const SIZE_MAX_W: Record<AppleSheetModalSize, string> = {
  sm: 'md:max-w-md',
  md: 'md:max-w-lg',
  lg: 'md:max-w-2xl',
  xl: 'md:max-w-4xl',
};

/**
 * Responsive Apple Liquid Glass modal:
 * - Desktop (`md+`): centered dialog (`rounded-locus-lg`) with subtle spring entrance.
 * - Mobile (`< md`): iOS bottom sheet with top grabber pill and swipe-down/tap-backdrop dismiss.
 */
export function AppleSheetModal({
  open,
  onClose,
  title,
  subtitle,
  headerAction,
  footer,
  size = 'md',
  className,
  bodyClassName,
  testId,
  ariaLabel,
  children,
}: AppleSheetModalProps) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[1050] flex items-end justify-center md:items-center md:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            ariaLabel ?? (typeof title === 'string' ? title : 'Dialog')
          }
          data-testid={testId}
        >
          {/* Backdrop */}
          <motion.div
            aria-hidden="true"
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
          />

          {/* Modal / Sheet Surface */}
          <motion.div
            initial={
              prefersReduced ? false : { opacity: 0, y: 24, scale: 0.985 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReduced ? undefined : { opacity: 0, y: 24, scale: 0.985 }
            }
            transition={
              prefersReduced
                ? { duration: 0.01 }
                : { type: 'spring', stiffness: 420, damping: 34, mass: 0.85 }
            }
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 420) {
                onClose();
              }
            }}
            className={cn(
              'relative z-10 flex w-full flex-col overflow-hidden',
              'max-h-[88dvh] md:max-h-[86dvh]',
              'rounded-t-locus-lg md:rounded-locus-lg',
              'border border-[rgba(28,25,23,0.09)] bg-[rgba(253,252,248,0.90)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.85),0_16px_40px_rgba(28,25,23,0.10)] backdrop-blur-[14px] backdrop-saturate-[120%]',
              'dark:border-white/[0.11] dark:bg-[#0B0C10]/95 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_28px_80px_rgba(0,0,0,0.72)] dark:backdrop-blur-2xl',
              SIZE_MAX_W[size],
              className,
            )}
          >
            {/* Mobile iOS grabber */}
            <div className="flex justify-center pt-2.5 pb-1 md:hidden">
              <span
                aria-hidden="true"
                className="h-1 w-10 rounded-full bg-stone-900/20 dark:bg-white/25"
              />
            </div>

            {(title || headerAction) && (
              <div className="flex flex-col gap-2.5 border-b border-[rgba(28,25,23,0.09)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08]">
                <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {title && (
                      <h2 className="font-display text-base font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:truncate sm:text-lg">
                        {title}
                      </h2>
                    )}
                    {subtitle && (
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {subtitle}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close modal"
                    className="inline-flex min-h-[40px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-locus-sm bg-[rgba(28,25,23,0.05)] text-[var(--text-secondary)] transition-colors hover:bg-[rgba(28,25,23,0.08)] hover:text-[var(--text-primary)] sm:hidden dark:bg-white/[0.08] dark:hover:bg-white/[0.14] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {headerAction && (
                    <div className="w-full sm:w-auto">{headerAction}</div>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close modal"
                    className="hidden sm:inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-locus-sm bg-[rgba(28,25,23,0.05)] text-[var(--text-secondary)] transition-colors hover:bg-[rgba(28,25,23,0.08)] hover:text-[var(--text-primary)] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            <div
              className={cn(
                'min-h-0 flex-1 overflow-y-auto px-5 py-4',
                bodyClassName,
              )}
            >
              {children}
            </div>

            {footer && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-white/[0.08]">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
