import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface AppleGroupedListProps extends HTMLAttributes<HTMLDivElement> {
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * iOS Settings-style grouped surface with hairline dividers (`divide-y`) and zero nested box clutter.
 */
export function AppleGroupedList({
  header,
  footer,
  className,
  children,
  ...rest
}: AppleGroupedListProps) {
  return (
    <div className={cn('space-y-1.5', className)} {...rest}>
      {header && (
        <div className="px-3 text-xs font-medium text-[var(--text-muted)]">
          {header}
        </div>
      )}
      <div
        className={cn(
          'overflow-hidden rounded-locus-md border border-[rgba(28,25,23,0.09)] bg-[#FDFCF8] dark:border-white/[0.08] dark:bg-[#0B0B0E]',
          'divide-y divide-[rgba(28,25,23,0.08)] dark:divide-white/[0.06]',
          'shadow-[0_2px_10px_rgba(28,25,23,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_8px_24px_rgba(0,0,0,0.42)]',
        )}
      >
        {children}
      </div>
      {footer && (
        <div className="px-3 text-xs text-[var(--text-muted)]">{footer}</div>
      )}
    </div>
  );
}

export interface AppleGroupedRowProps {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  className?: string;
  testId?: string;
}

export function AppleGroupedRow({
  leading,
  title,
  subtitle,
  trailing,
  onClick,
  className,
  testId,
}: AppleGroupedRowProps) {
  const interactive = Boolean(onClick);
  const content = (
    <>
      {leading && (
        <div className="flex shrink-0 items-center text-[var(--text-secondary)]">
          {leading}
        </div>
      )}
      <div className="min-w-0 flex-1 text-left">
        <div className="text-sm font-medium text-[var(--text-primary)]">
          {title}
        </div>
        {subtitle && (
          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
            {subtitle}
          </div>
        )}
      </div>
      {trailing && (
        <div className="flex shrink-0 items-center gap-2">{trailing}</div>
      )}
    </>
  );

  const rowClasses = cn(
    'flex min-h-[48px] w-full items-center gap-3 px-4 py-3 transition-colors duration-150',
    interactive &&
      'cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--accent-primary)] hover:bg-[rgba(28,25,23,0.04)] dark:hover:bg-white/[0.04] active:bg-[rgba(28,25,23,0.08)] dark:active:bg-white/[0.07]',
    className,
  );

  if (onClick) {
    return (
      <button
        type="button"
        data-testid={testId}
        onClick={onClick}
        className={rowClasses}
      >
        {content}
      </button>
    );
  }

  return (
    <div data-testid={testId} className={rowClasses}>
      {content}
    </div>
  );
}
