import { useCallback, type HTMLAttributes, type PointerEvent } from 'react';
import { cn } from '@/lib/utils';

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  variant?: 'glass' | 'elevated' | 'inset';
}

const PADDING_MAP = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
} as const;

const VARIANT_MAP = {
  glass: 'glass-card',
  elevated: 'apple-grouped-surface',
  inset:
    'bg-[var(--bg-pill-track)] border border-[var(--border-subtle)]',
} as const;

export function GlassCard({
  interactive = false,
  padding = 'md',
  variant = 'glass',
  className,
  onPointerMove,
  children,
  ...rest
}: GlassCardProps) {
  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const target = event.currentTarget;
      const rect = target.getBoundingClientRect();
      target.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      target.style.setProperty('--my', `${event.clientY - rect.top}px`);
      onPointerMove?.(event);
    },
    [onPointerMove],
  );

  return (
    <div
      onPointerMove={interactive ? handlePointerMove : onPointerMove}
      className={cn(
        'rounded-[var(--radius-card)]',
        VARIANT_MAP[variant],
        PADDING_MAP[padding],
        interactive &&
          'cursor-pointer transition-transform duration-200 ease-out hover:-translate-y-0.5',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
