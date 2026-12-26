import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface AppleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  testId?: string;
}

/**
 * Authentic iOS-style pill toggle with spring thumb travel (`rounded-full`).
 */
export function AppleSwitch({
  checked,
  onChange,
  ariaLabel,
  label,
  description,
  disabled = false,
  size = 'md',
  className,
  testId,
}: AppleSwitchProps) {
  const prefersReduced = useReducedMotion();

  const toggleButton = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? (typeof label === 'string' ? label : undefined)}
      data-testid={testId}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={cn(
        'relative inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors duration-200',
        'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-1',
        size === 'sm' ? 'h-6 w-10' : 'h-7 w-12',
        checked
          ? 'bg-[var(--accent-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
          : 'bg-slate-900/15 dark:bg-white/15',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer active:scale-[0.96]',
        !label && className,
      )}
    >
      <motion.span
        layout
        transition={
          prefersReduced
            ? { duration: 0.01 }
            : { type: 'spring', stiffness: 520, damping: 32, mass: 0.7 }
        }
        aria-hidden="true"
        className={cn(
          'pointer-events-none block rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.28)]',
          size === 'sm' ? 'h-5 w-5' : 'h-6 w-6',
          checked
            ? size === 'sm'
              ? 'translate-x-4'
              : 'translate-x-5'
            : 'translate-x-0',
        )}
      />
    </button>
  );

  if (!label) {
    return toggleButton;
  }

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3',
        disabled && 'opacity-60',
        className,
      )}
    >
      <div
        className="min-w-0 flex-1 cursor-pointer select-none"
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
      >
        <div className="text-sm font-medium text-[var(--text-primary)]">
          {label}
        </div>
        {description && (
          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
            {description}
          </div>
        )}
      </div>
      {toggleButton}
    </div>
  );
}
