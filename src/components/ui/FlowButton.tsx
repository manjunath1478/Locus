import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type FlowButtonVariant =
  | 'accent'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'outline'
  | 'glass'
  | 'ink';

export type FlowButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'icon';

export interface FlowButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: FlowButtonVariant;
  size?: FlowButtonSize;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  isLoading?: boolean;
  pressed?: boolean;
}

const SIZE_CLASSES: Record<FlowButtonSize, string> = {
  xs: 'min-h-[34px] px-3 py-1 text-[11px] rounded-locus-xs gap-1',
  sm: 'min-h-[38px] md:min-h-[34px] px-3.5 py-1.5 text-xs rounded-locus-sm gap-1.5',
  md: 'min-h-[42px] px-5 py-2 text-sm rounded-locus-sm gap-2',
  lg: 'min-h-[48px] px-6 py-3 text-sm rounded-locus-md gap-2.5',
  xl: 'min-h-[56px] px-8 py-3.5 text-base rounded-locus-md gap-3',
  icon: 'w-[44px] h-[44px] min-w-[44px] rounded-locus-sm px-0 gap-0',
};

const VARIANT_CLASSES: Record<FlowButtonVariant, string> = {
  accent:
    'locus-accent-btn font-medium hover:brightness-105',
  secondary:
    'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]',
  ghost:
    'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
  danger:
    'border border-rose-500/30 bg-rose-500/10 text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400 font-medium hover:bg-rose-500/18 hover:border-rose-500/50',
  outline:
    'locus-btn-outline border border-[var(--accent-border)] bg-transparent text-[var(--accent-primary)] font-medium hover:bg-[var(--accent-soft)] hover:border-[var(--accent-primary)]',
  glass:
    'locus-btn-glass bg-[var(--bg-glass)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium backdrop-blur-[var(--glass-blur)] hover:bg-[var(--bg-glass-hover)] hover:border-[var(--border-strong)]',
  ink:
    'locus-btn-ink bg-[var(--bg-pill-track)] text-[var(--text-primary)] font-medium hover:bg-[var(--bg-pill-active)]',
};

export function FlowButton({
  variant = 'secondary',
  size = 'md',
  leadingIcon,
  trailingIcon,
  className,
  children,
  type = 'button',
  isLoading = false,
  pressed = false,
  disabled: propDisabled = false,
  ...rest
}: FlowButtonProps) {
  const disabled = isLoading || propDisabled;
  const hasIcon = !!leadingIcon || !!trailingIcon;

  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={isLoading || undefined}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap',
        // Springy micro-interactions: transform 120ms, color/border 150ms, filter 150ms, opacity 150ms
        'transition-transform duration-120 ease-out',
        'transition-[background-color,border-color] duration-150 ease-out',
        'transition-filter duration-150 ease-out',
        'transition-opacity duration-150 ease-out',
        // Focus ring
        'focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2',
        // Disabled state
        'disabled:cursor-not-allowed disabled:opacity-45 disabled:grayscale-[0.5] disabled:shadow-none',
        // Pressed / haptic visual state
        pressed && 'locus-btn-pressed scale-[0.96]',
        SIZE_CLASSES[size],
        VARIANT_CLASSES[variant],
        className,
      )}
      {...rest}
    >
      {isLoading ? (
        <span
          className="locus-btn-loading flex items-center justify-center w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <span className="locus-btn-spinner" />
        </span>
      ) : (
        <>
          {leadingIcon && (
            <span className="locus-btn-leading-icon shrink-0">
              {leadingIcon}
            </span>
          )}
          {!hasIcon || size !== 'icon' ? (
            <span className="locus-btn-label inline-flex min-w-0 items-center justify-center gap-1.5">{children}</span>
          ) : null}
          {trailingIcon && (
            <span className="locus-btn-trailing-icon shrink-0">
              {trailingIcon}
            </span>
          )}
        </>
      )}
    </button>
  );
}
