import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface AppleDisclosureProps {
  title: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  variant?: 'row' | 'pill' | 'card';
  className?: string;
  contentClassName?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * Smooth collapsible disclosure section (`motion/react` height + chevron rotation)
 * for tucking secondary or advanced controls out of primary toolbars.
 */
export function AppleDisclosure({
  title,
  subtitle,
  badge,
  icon,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  variant = 'card',
  className,
  contentClassName,
  testId,
  children,
}: AppleDisclosureProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen;
  const prefersReduced = useReducedMotion();

  const toggle = () => {
    const next = !isOpen;
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  return (
    <div
      data-open={isOpen ? 'true' : 'false'}
      className={cn(
        variant === 'card' &&
          'w-full overflow-hidden rounded-locus-md border border-[rgba(28,25,23,0.09)] bg-[#FDFCF8] shadow-[0_2px_10px_rgba(28,25,23,0.04)] dark:border-white/[0.08] dark:bg-[#0B0B0E] dark:shadow-none',
        variant === 'pill' && 'flex w-full max-w-full min-w-0 flex-col items-stretch',
        className,
      )}
    >
      <button
        type="button"
        data-testid={testId}
        data-open={isOpen ? 'true' : 'false'}
        aria-expanded={isOpen}
        onClick={toggle}
        className={cn(
          'flex w-full cursor-pointer items-center justify-between gap-2.5 text-left transition-colors duration-150',
          'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
          variant === 'pill'
            ? 'min-h-[44px] md:min-h-[36px] rounded-locus-sm border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.05)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[rgba(28,25,23,0.08)] hover:text-[var(--text-primary)] dark:border-white/[0.08] dark:bg-white/[0.07]'
            : 'min-h-[44px] px-4 py-3 hover:bg-[rgba(28,25,23,0.04)] dark:hover:bg-white/[0.04]',
          variant === 'row' && 'rounded-locus-sm',
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && (
            <span className="inline-flex shrink-0 items-center text-[var(--accent-primary)]">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
              <span className="truncate">{title}</span>
              {badge !== undefined && badge !== null && (
                <span className="inline-flex shrink-0 items-center rounded-locus-xs bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--accent-primary)]">
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <div className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                {subtitle}
              </div>
            )}
          </div>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-out',
            isOpen && 'rotate-180 text-[var(--accent-primary)]',
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="disclosure-content"
            initial={prefersReduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={prefersReduced ? undefined : { height: 0, opacity: 0 }}
            transition={
              prefersReduced
                ? { duration: 0.01 }
                : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
            className="overflow-hidden"
          >
            <div
              className={cn(
                variant === 'card' &&
                  'border-t border-slate-200/70 px-4 py-3.5 dark:border-white/[0.06]',
                variant === 'pill' && 'mt-2',
                variant === 'row' && 'px-2 pt-1 pb-2',
                contentClassName,
              )}
            >
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
