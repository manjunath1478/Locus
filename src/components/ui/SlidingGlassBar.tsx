import {
  useCallback,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import { playThemeSfx } from '@/theme/sfx';

export interface SlidingGlassBarItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon?: ReactNode;
  badge?: string | number;
  ariaLabel?: string;
  testId?: string;
  title?: string;
}

export interface SlidingGlassBarProps {
  layoutId: string;
  items: readonly SlidingGlassBarItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
  role?: 'tablist' | 'radiogroup' | 'navigation';
  variant?: 'segmented' | 'compact';
  className?: string;
  itemClassName?: string;
  showFloatingTooltipOnScrub?: boolean;
  fullWidth?: boolean;
}

const SPRING_PHYSICS = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.75,
};

/**
 * Reusable iOS / macOS Sliding Liquid-Glass Segmented Control & Dock Bar.
 * Supports:
 * - GPU-accelerated shared `layoutId` glass capsule with top specular rim
 * - Pointer drag-to-scrub across adjacent items with squash-and-stretch (`scaleX: 1.08`)
 * - Floating label pill above scrubbed item on touch/icon-only docks
 * - Subtle Web Audio micro-tick on boundary cross
 */
export function SlidingGlassBar({
  layoutId,
  items,
  activeId,
  onSelect,
  ariaLabel,
  role = 'tablist',
  variant = 'segmented',
  className,
  itemClassName,
  showFloatingTooltipOnScrub = false,
  fullWidth = false,
}: SlidingGlassBarProps) {
  const prefersReducedMotion = useReducedMotion();
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerDownRef = useRef<{
    pointerId: number;
    startX: number;
    hasDragged: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const [scrubId, setScrubId] = useState<string | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const focusableId = items.find(item => item.id === activeId)?.id ?? items[0]?.id;
  const visualActiveId = scrubId ?? activeId;

  const hitTestItemAtX = useCallback((clientX: number): string | null => {
    const container = containerRef.current;
    if (!container) return null;
    const nodes = container.querySelectorAll<HTMLElement>('[data-slide-item]');
    let closestId: string | null = null;
    let closestDist = Infinity;

    nodes.forEach((node) => {
      const rect = node.getBoundingClientRect();
      const id = node.dataset.slideItem;
      if (!id) return;
      if (clientX >= rect.left && clientX <= rect.right) {
        closestId = id;
        closestDist = 0;
        return;
      }
      const center = rect.left + rect.width / 2;
      const dist = Math.abs(clientX - center);
      if (dist < closestDist) {
        closestDist = dist;
        closestId = id;
      }
    });

    return closestId;
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    pointerDownRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      hasDragged: false,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const down = pointerDownRef.current;
    if (!down || down.pointerId !== event.pointerId) return;

    const deltaX = Math.abs(event.clientX - down.startX);
    if (!down.hasDragged && deltaX > 7) {
      down.hasDragged = true;
      setIsScrubbing(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
    }

    if (down.hasDragged) {
      const hitId = hitTestItemAtX(event.clientX);
      if (hitId && hitId !== scrubId) {
        setScrubId(hitId);
        playThemeSfx(effectiveTheme, 'tap', sfxOn);
      }
    }
  };

  const finishScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    const down = pointerDownRef.current;
    if (!down || down.pointerId !== event.pointerId) return;

    const wasDragged = down.hasDragged;
    pointerDownRef.current = null;

    if (wasDragged) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore release errors
      }
      const finalId = hitTestItemAtX(event.clientX);
      setIsScrubbing(false);
      setScrubId(null);
      if (finalId && finalId !== activeId) {
        onSelect(finalId);
      }
    } else {
      setIsScrubbing(false);
      setScrubId(null);
    }
  };

  const containerVariantClass =
    variant === 'compact'
          ? 'inline-flex items-center gap-0.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5 select-none'
          : cn(
              'inline-flex items-center gap-0.5 rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-1 select-none',
              fullWidth && 'flex w-full',
            );

  const itemRole =
    role === 'tablist'
      ? 'tab'
      : role === 'radiogroup'
        ? 'radio'
        : undefined;

  return (
    <div
      ref={containerRef}
      role={role}
      aria-label={ariaLabel}
      data-scrubbing={isScrubbing ? 'true' : 'false'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishScrub}
      onPointerCancel={() => {
        pointerDownRef.current = null;
        setIsScrubbing(false);
        setScrubId(null);
      }}
      className={cn('relative', containerVariantClass, className)}
    >
      {items.map((item, index) => {
        const isSelected = visualActiveId === item.id;
        const isActualActive = activeId === item.id;

        return (
          <button
            key={item.id}
            type="button"
            role={itemRole}
            tabIndex={itemRole ? (item.id === focusableId ? 0 : -1) : undefined}
            onKeyDown={(event) => {
              if (!itemRole) return;
              let next: number;
              switch (event.key) {
                case 'Home': next = 0; break;
                case 'End': next = items.length - 1; break;
                case 'ArrowUp':
                case 'ArrowLeft':
                  if (event.key === 'ArrowUp' && role !== 'radiogroup') return;
                  next = (index + items.length - 1) % items.length;
                  break;
                case 'ArrowDown':
                case 'ArrowRight':
                  if (event.key === 'ArrowDown' && role !== 'radiogroup') return;
                  next = (index + 1) % items.length;
                  break;
                default: return;
              }
              event.preventDefault();
              containerRef.current?.querySelectorAll<HTMLButtonElement>('[data-slide-item]')[next]?.focus();
              onSelect(items[next]!.id);
            }}
            aria-selected={role === 'tablist' ? isActualActive : undefined}
            aria-checked={role === 'radiogroup' ? isActualActive : undefined}
            aria-current={
              role === 'navigation' && isActualActive ? 'page' : undefined
            }
            aria-label={item.ariaLabel ?? item.label}
            title={item.title ?? item.label}
            data-slide-item={item.id}
            data-testid={item.testId}
            data-active={isActualActive ? 'true' : 'false'}
            onClick={(e) => {
              if (suppressNextClickRef.current) {
                e.preventDefault();
                return;
              }
              if (item.id !== activeId) {
                playThemeSfx(effectiveTheme, 'tap', sfxOn);
              }
              onSelect(item.id);
            }}
            className={cn(
              'relative z-10 inline-flex items-center justify-center transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
              variant === 'compact' &&
                'h-7 rounded-locus-sm px-2 text-[11px] font-medium whitespace-nowrap',
              variant === 'segmented' &&
                cn(
                  'min-h-[34px] gap-1.5 rounded-locus-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap',
                  fullWidth && 'flex-1',
                ),
              isSelected
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              itemClassName,
            )}
          >
            {/* Shared Sliding Liquid-Glass Pill */}
            {isSelected ? (
              <motion.span
                layoutId={layoutId}
                aria-hidden="true"
                animate={{
                  scaleX: isScrubbing && !prefersReducedMotion ? 1.08 : 1,
                }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.08 }
                    : SPRING_PHYSICS
                }
                style={{
                  boxShadow:
                    'inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 4px 16px color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                }}
                className={cn(
                  'pointer-events-none absolute -z-10 border border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent-primary)_14%,var(--bg-pill-active))] backdrop-blur-md',
                  'rounded-locus-sm',
                )}
              />
            ) : null}

            {/* Floating Scrubbing Tooltip Pill on Icon-Only Mobile Dock */}
            {showFloatingTooltipOnScrub && isScrubbing && isSelected ? (
              <motion.span
                initial={{ opacity: 0, y: 6, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.14 }}
                className="pointer-events-none absolute -top-9 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-[var(--accent-border)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-lg backdrop-blur-xl md:hidden"
              >
                {item.shortLabel ?? item.label}
              </motion.span>
            ) : null}

            {item.icon ? (
              <span className="relative flex shrink-0 items-center justify-center">
                {item.icon}
              </span>
            ) : null}

            <span className="truncate">{item.shortLabel ?? item.label}</span>

            {item.badge !== undefined && item.badge !== '' ? (
              <span className="rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold leading-none text-[var(--accent-primary)]">
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
