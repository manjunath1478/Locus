import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type AppleCardPadding = 'none' | 'sm' | 'md' | 'lg';
export type AppleCardSurface = 'solid' | 'glass' | 'inset';

export interface AppleCardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: AppleCardPadding;
  surface?: AppleCardSurface;
  interactive?: boolean;
  children: ReactNode;
}

const PADDING_CLASSES: Record<AppleCardPadding, string> = {
  none: 'p-0',
  sm: 'p-3.5',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

const SURFACE_CLASSES: Record<AppleCardSurface, string> = {
  solid:
    'bg-[#FDFCF8] dark:bg-[#0B0B0E] border border-[rgba(28,25,23,0.09)] dark:border-white/[0.08] shadow-[0_2px_10px_rgba(28,25,23,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_8px_24px_rgba(0,0,0,0.42)]',
  glass: 'glass-card border border-[rgba(28,25,23,0.09)] dark:border-white/[0.08]',
  inset:
    'bg-[rgba(28,25,23,0.05)] dark:bg-white/[0.04] border border-[rgba(28,25,23,0.08)] dark:border-white/[0.06]',
};

/**
 * Clean Apple inset surface container respecting dynamic `--locus-r-md` roundness.
 */
export function AppleCard({
  padding = 'md',
  surface = 'solid',
  interactive = false,
  className,
  children,
  ...rest
}: AppleCardProps) {
  return (
    <div
      className={cn(
        'rounded-locus-md transition-[border-color,box-shadow,transform,background-color] duration-150',
        SURFACE_CLASSES[surface],
        PADDING_CLASSES[padding],
        interactive &&
          'cursor-pointer hover:border-slate-300 dark:hover:border-white/[0.15] active:scale-[0.995]',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
