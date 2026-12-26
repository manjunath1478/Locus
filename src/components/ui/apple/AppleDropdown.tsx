import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface AppleDropdownOption<T extends string = string> {
  value: T;
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface AppleDropdownProps<T extends string = string> {
  options: readonly AppleDropdownOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  placeholder?: string;
  triggerLabel?: ReactNode;
  align?: 'left' | 'right';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
  menuClassName?: string;
  testId?: string;
}

/**
 * Apple Liquid Glass dropdown menu rendered in a portal with keyboard navigation
 * (`ArrowUp/Down`, `Enter`, `Escape`) and viewport clamping.
 */
export function AppleDropdown<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'Select option',
  placeholder = 'Select...',
  triggerLabel,
  align = 'left',
  size = 'md',
  fullWidth = false,
  className,
  menuClassName,
  testId,
}: AppleDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    minWidth: number;
    openUpward: boolean;
    maxHeight: number;
  }>({ top: 0, left: 0, minWidth: 196, openUpward: false, maxHeight: 360 });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();

  const selectedOption = options.find((opt) => opt.value === value);

  const updateCoords = () => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const minWidth = Math.max(rect.width, 200);
    const measuredHeight = menuRef.current?.scrollHeight || Math.min(360, options.length * 44 + 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < measuredHeight + 24 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(
      120,
      Math.min(360, (openUpward ? spaceAbove : spaceBelow) - 18),
    );
    const clampedLeft =
      align === 'right'
        ? Math.max(12, Math.min(rect.right - minWidth, window.innerWidth - minWidth - 12))
        : Math.max(12, Math.min(rect.left, window.innerWidth - minWidth - 12));

    setCoords({
      top: openUpward ? Math.max(12, rect.top - 6) : rect.bottom + 6,
      left: clampedLeft,
      minWidth,
      openUpward,
      maxHeight,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
    const raf = window.requestAnimationFrame(updateCoords);
    return () => window.cancelAnimationFrame(raf);
  }, [open, options.length, align]);

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(idx >= 0 ? idx : options.findIndex((o) => !o.disabled));

    const handleDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleScrollOrResize = () => updateCoords();

    document.addEventListener('mousedown', handleDocMouseDown);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    return () => {
      document.removeEventListener('mousedown', handleDocMouseDown);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, options, value]);

  const moveSelection = (dir: 1 | -1) => {
    const enabledIndices = options
      .map((opt, idx) => (!opt.disabled ? idx : -1))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) return;
    const currentPos = enabledIndices.indexOf(activeIndex);
    const nextPos =
      currentPos < 0
        ? 0
        : (currentPos + dir + enabledIndices.length) % enabledIndices.length;
    setActiveIndex(enabledIndices[nextPos]);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveSelection(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveSelection(-1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = options[activeIndex];
      if (target && !target.disabled) {
        onChange(target.value);
        setOpen(false);
      }
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        data-testid={testId}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={cn(
          'inline-flex cursor-pointer items-center justify-between gap-2 rounded-locus-sm',
          'border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.05)] text-[var(--text-primary)]',
          'hover:bg-[rgba(28,25,23,0.08)] dark:border-white/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.11]',
          'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
          'transition-[background-color,border-color,transform] duration-150 active:scale-[0.98]',
          size === 'sm'
            ? 'min-h-[44px] md:min-h-[34px] px-2.5 text-xs font-medium'
            : 'min-h-[44px] md:min-h-[38px] px-3 text-sm font-medium',
          fullWidth && 'w-full',
          className,
        )}
      >
        <span className="inline-flex min-w-0 items-center gap-2 truncate">
          {selectedOption?.icon && (
            <span className="inline-flex shrink-0 items-center text-[var(--accent-primary)]">
              {selectedOption.icon}
            </span>
          )}
          <span className="truncate">
            {triggerLabel ?? selectedOption?.label ?? placeholder}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150',
            open && 'rotate-180',
          )}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                role="listbox"
                aria-label={ariaLabel}
                initial={
                  prefersReduced
                    ? { opacity: 1 }
                    : { opacity: 0, scale: 0.97, y: coords.openUpward ? 6 : -6 }
                }
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={
                  prefersReduced
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.97, y: coords.openUpward ? 4 : -4 }
                }
                transition={
                  prefersReduced
                    ? { duration: 0.01 }
                    : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }
                }
                style={{
                  position: 'fixed',
                  top: coords.openUpward ? undefined : coords.top,
                  bottom: coords.openUpward
                    ? window.innerHeight - coords.top
                    : undefined,
                  left: coords.left,
                  minWidth: coords.minWidth,
                  maxWidth: 'min(360px, calc(100vw - 24px))',
                  maxHeight: coords.maxHeight,
                  zIndex: 9999,
                }}
                className={cn(
                  'liquid-glass overflow-y-auto rounded-locus-md p-1.5',
                  menuClassName,
                )}
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        if (opt.disabled) return;
                        onChange(opt.value);
                        setOpen(false);
                        triggerRef.current?.focus();
                      }}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-locus-sm px-2.5 py-2 text-left transition-colors duration-100',
                        'outline-none',
                        opt.disabled && 'cursor-not-allowed opacity-45',
                        isHighlighted || isSelected
                          ? 'bg-[rgba(28,25,23,0.08)] dark:bg-white/[0.09]'
                          : 'hover:bg-[rgba(28,25,23,0.05)] dark:hover:bg-white/[0.06]',
                      )}
                    >
                      <span className="flex min-w-0 items-start gap-2.5">
                        {opt.icon && (
                          <span className="mt-0.5 inline-flex shrink-0 items-center text-[var(--accent-primary)]">
                            {opt.icon}
                          </span>
                        )}
                        <span className="min-w-0">
                          <span
                            className={cn(
                              'block truncate text-xs sm:text-sm',
                              isSelected
                                ? 'font-semibold text-[var(--text-primary)]'
                                : 'font-medium text-[var(--text-primary)]',
                            )}
                          >
                            {opt.label}
                          </span>
                          {opt.description && (
                            <span className="mt-0.5 block text-[11px] leading-snug text-[var(--text-muted)]">
                              {opt.description}
                            </span>
                          )}
                        </span>
                      </span>
                      {isSelected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
