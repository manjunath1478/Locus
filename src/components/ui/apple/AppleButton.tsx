import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AppleButtonVariant = 'primary' | 'tonal' | 'ghost' | 'destructive';
export type AppleButtonSize = 'sm' | 'md' | 'lg';

export interface AppleButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AppleButtonVariant;
  size?: AppleButtonSize;
  loading?: boolean;
  iconOnly?: boolean;
  fullWidth?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<AppleButtonVariant, string> = {
  primary:
    'bg-[var(--accent-primary)] text-[var(--accent-contrast,#ffffff)] border border-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_4px_14px_-2px_color-mix(in_srgb,var(--accent-primary)_32%,transparent)] hover:brightness-110',
  tonal:
    'bg-[rgba(28,25,23,0.05)] text-[var(--text-primary)] border border-[rgba(28,25,23,0.09)] hover:bg-[rgba(28,25,23,0.08)] dark:bg-white/[0.08] dark:border-white/[0.08] dark:hover:bg-white/[0.13]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)] hover:bg-[rgba(28,25,23,0.05)] dark:hover:bg-white/[0.07]',
  destructive:
    'bg-rose-500/12 text-rose-700 border border-rose-500/25 hover:bg-rose-500/20 dark:bg-rose-500/16 dark:text-rose-300 dark:border-rose-400/25 dark:hover:bg-rose-500/24',
};

const SIZE_CLASSES: Record<AppleButtonSize, string> = {
  sm: 'min-h-[44px] md:min-h-[34px] px-3 text-xs gap-1.5',
  md: 'min-h-[44px] md:min-h-[38px] px-4 text-sm gap-2',
  lg: 'min-h-[46px] px-5 text-sm font-semibold gap-2',
};

const ICON_ONLY_SIZE_CLASSES: Record<AppleButtonSize, string> = {
  sm: 'h-[44px] w-[44px] md:h-[34px] md:w-[34px] p-0',
  md: 'h-[44px] w-[44px] md:h-[38px] md:w-[38px] p-0',
  lg: 'h-[46px] w-[46px] p-0',
};

/**
 * Apple HIG button primitive with tactile scale press physics,
 * dynamic corner roundness (`rounded-locus-sm`), and 40-44px mobile tap targets.
 */
export const AppleButton = forwardRef<HTMLButtonElement, AppleButtonProps>(
  function AppleButton(
    {
      variant = 'tonal',
      size = 'md',
      loading = false,
      iconOnly = false,
      fullWidth = false,
      leftIcon,
      rightIcon,
      disabled,
      className,
      children,
      type = 'button',
      ...rest
    },
    ref,
  ) {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-locus-sm font-medium select-none',
          'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-0',
          'transition-[transform,background-color,color,border-color,box-shadow,filter,opacity] duration-150 ease-out',
          !isDisabled && 'cursor-pointer active:scale-[0.97]',
          isDisabled && 'cursor-not-allowed opacity-55',
          VARIANT_CLASSES[variant],
          iconOnly ? ICON_ONLY_SIZE_CLASSES[size] : SIZE_CLASSES[size],
          fullWidth && 'w-full',
          className,
        )}
        {...rest}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          leftIcon && <span className="inline-flex shrink-0 items-center">{leftIcon}</span>
        )}
        {children}
        {!loading && rightIcon && (
          <span className="inline-flex shrink-0 items-center">{rightIcon}</span>
        )}
      </button>
    );
  },
);
