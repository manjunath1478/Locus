import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utils';

export interface AppleInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
  containerClassName?: string;
}

/**
 * Soft inset filled input field using `--locus-r-sm` roundness and clean focus rings.
 */
export const AppleInput = forwardRef<HTMLInputElement, AppleInputProps>(
  function AppleInput(
    {
      label,
      hint,
      error,
      leftIcon,
      rightSlot,
      containerClassName,
      className,
      id,
      ...rest
    },
    ref,
  ) {
    return (
      <div className={cn('w-full space-y-1.5', containerClassName)}>
        {label && (
          <label
            htmlFor={id}
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            {label}
          </label>
        )}
        <div
          className={cn(
            'flex min-h-[44px] md:min-h-[40px] w-full items-center gap-2 rounded-locus-sm px-3',
            'border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.05)] dark:border-white/[0.08] dark:bg-white/[0.06]',
            'transition-[border-color,box-shadow,background-color] duration-150',
            'focus-within:border-[var(--accent-primary)] focus-within:bg-[#FDFCF8] dark:focus-within:bg-[#111217]',
            'focus-within:ring-1 focus-within:ring-[var(--accent-primary)]/40',
            error && 'border-rose-500/60 focus-within:border-rose-500 focus-within:ring-rose-500/30',
          )}
        >
          {leftIcon && (
            <span className="inline-flex shrink-0 items-center text-[var(--text-muted)]">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={id}
            className={cn(
              'min-w-0 flex-1 bg-transparent py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]',
              'outline-none disabled:cursor-not-allowed disabled:opacity-55',
              className,
            )}
            {...rest}
          />
          {rightSlot && (
            <span className="inline-flex shrink-0 items-center">{rightSlot}</span>
          )}
        </div>
        {error ? (
          <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
        ) : (
          hint && <p className="text-xs text-[var(--text-muted)]">{hint}</p>
        )}
      </div>
    );
  },
);

export interface AppleTextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  containerClassName?: string;
}

export const AppleTextarea = forwardRef<HTMLTextAreaElement, AppleTextareaProps>(
  function AppleTextarea(
    { label, hint, error, containerClassName, className, id, ...rest },
    ref,
  ) {
    return (
      <div className={cn('w-full space-y-1.5', containerClassName)}>
        {label && (
          <label
            htmlFor={id}
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={id}
          className={cn(
            'w-full rounded-locus-sm border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.05)] px-3 py-2.5 text-sm text-[var(--text-primary)]',
            'placeholder:text-[var(--text-muted)] dark:border-white/[0.08] dark:bg-white/[0.06]',
            'outline-none transition-[border-color,box-shadow,background-color] duration-150',
            'focus:border-[var(--accent-primary)] focus:bg-[#FDFCF8] focus:ring-1 focus:ring-[var(--accent-primary)]/40',
            'dark:focus:bg-[#111217] disabled:cursor-not-allowed disabled:opacity-55',
            error && 'border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/30',
            className,
          )}
          {...rest}
        />
        {error ? (
          <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
        ) : (
          hint && <p className="text-xs text-[var(--text-muted)]">{hint}</p>
        )}
      </div>
    );
  },
);
