import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface AppleCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  size?: 'sm' | 'md';
  strikethrough?: boolean;
  className?: string;
  testId?: string;
}

/**
 * Circular animated Apple Reminders-style checkbox with tactile scale feedback.
 */
export function AppleCheckbox({
  checked,
  onChange,
  ariaLabel,
  label,
  description,
  disabled = false,
  size = 'md',
  strikethrough = true,
  className,
  testId,
}: AppleCheckboxProps) {
  const prefersReduced = useReducedMotion();

  const control = (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel ?? (typeof label === 'string' ? label : undefined)}
      data-testid={testId}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={cn(
        'group relative inline-flex shrink-0 items-center justify-center rounded-full p-1.5 transition-colors duration-150',
        'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-1',
        size === 'sm' ? 'h-7 w-7' : 'h-8 w-8',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer active:scale-[0.9]',
        !label && className,
      )}
    >
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full transition-colors duration-150',
          size === 'sm' ? 'h-[18px] w-[18px]' : 'h-[20px] w-[20px]',
          checked
            ? 'border border-transparent bg-[var(--accent-primary)] text-[var(--accent-contrast,#ffffff)] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]'
            : 'border border-slate-300 bg-transparent group-hover:border-[var(--accent-primary)] dark:border-white/25 dark:group-hover:border-[var(--accent-primary)]',
        )}
      >
        {checked && (
          <motion.span
            initial={prefersReduced ? false : { scale: 0.85, opacity: 0 }}
            animate={prefersReduced ? { opacity: 1 } : { scale: [0.85, 1.12, 1], opacity: 1 }}
            transition={
              prefersReduced
                ? { duration: 0.01 }
                : { type: 'spring', stiffness: 520, damping: 24 }
            }
            className="inline-flex items-center justify-center"
          >
            <Check
              className={size === 'sm' ? 'h-3 w-3 stroke-[2.6]' : 'h-3.5 w-3.5 stroke-[2.6]'}
              aria-hidden="true"
            />
          </motion.span>
        )}
      </span>
    </button>
  );

  if (!label) {
    return control;
  }

  return (
    <div
      className={cn(
        'inline-flex items-start gap-2.5',
        disabled && 'opacity-55',
        className,
      )}
    >
      <span className="pt-0.5">{control}</span>
      <span
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
        className={cn('min-w-0 select-none', !disabled && 'cursor-pointer')}
      >
        <span
          className={cn(
            'block text-sm font-medium text-[var(--text-primary)]',
            checked && strikethrough && 'line-through opacity-65',
          )}
        >
          {label}
        </span>
        {description && (
          <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
            {description}
          </span>
        )}
      </span>
    </div>
  );
}
