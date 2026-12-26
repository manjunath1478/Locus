import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface AppleSegmentedItem<T extends string = string> {
  id: T;
  label: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
  title?: string;
  testId?: string;
}

export interface AppleSegmentedControlProps<T extends string = string> {
  items: readonly AppleSegmentedItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  layoutId?: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
  testId?: string;
}

/**
 * Spring-animated iOS/macOS segmented tab bar using `motion/react` `layoutId`.
 */
export function AppleSegmentedControl<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  layoutId,
  size = 'md',
  fullWidth = false,
  className,
  testId,
}: AppleSegmentedControlProps<T>) {
  const autoId = useId();
  const resolvedLayoutId = layoutId ?? `apple-seg-${autoId}`;
  const prefersReduced = useReducedMotion();

  const enabledItems = items.filter((item) => !item.disabled);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentId: T) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    if (enabledItems.length <= 1) return;
    e.preventDefault();
    const idx = enabledItems.findIndex((item) => item.id === currentId);
    if (idx < 0) return;
    const nextIdx =
      e.key === 'ArrowRight'
        ? (idx + 1) % enabledItems.length
        : (idx - 1 + enabledItems.length) % enabledItems.length;
    onChange(enabledItems[nextIdx].id);
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-testid={testId}
      className={cn(
        'relative inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-locus-md p-1',
        'border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.05)] dark:border-white/[0.08] dark:bg-white/[0.06]',
        fullWidth && 'w-full',
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            title={item.title}
            data-testid={item.testId}
            aria-selected={isActive}
            disabled={item.disabled}
            onClick={() => {
              if (!item.disabled) onChange(item.id);
            }}
            onKeyDown={(e) => handleKeyDown(e, item.id)}
            className={cn(
              'relative inline-flex items-center justify-center gap-1.5 rounded-locus-sm font-medium select-none',
              'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
              'transition-colors duration-150 active:scale-[0.98]',
              size === 'sm'
                ? 'min-h-[36px] md:min-h-[30px] px-2.5 text-xs'
                : 'min-h-[40px] md:min-h-[34px] px-3 text-xs sm:text-sm',
              fullWidth && 'flex-1 min-w-0',
              item.disabled
                ? 'cursor-not-allowed opacity-45'
                : 'cursor-pointer',
              isActive
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            {isActive && (
              <motion.span
                layoutId={resolvedLayoutId}
                transition={
                  prefersReduced
                    ? { duration: 0.01 }
                    : { type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }
                }
                aria-hidden="true"
                className={cn(
                  'absolute inset-0 rounded-locus-sm',
                  'bg-[#FDFCF8] shadow-[0_1px_4px_rgba(28,25,23,0.08),0_0_0_0.5px_rgba(28,25,23,0.08)]',
                  'dark:bg-[#1C1C22] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_8px_rgba(0,0,0,0.4)]',
                )}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5 truncate">
              {item.icon && (
                <span className="inline-flex shrink-0 items-center">
                  {item.icon}
                </span>
              )}
              <span className="truncate">{item.label}</span>
              {item.badge !== undefined && item.badge !== null && (
                <span className="inline-flex shrink-0 items-center rounded-locus-xs bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--accent-primary)]">
                  {item.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
