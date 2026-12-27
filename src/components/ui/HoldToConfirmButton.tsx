import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  durationMs?: number;
  label: string;
  holdingLabel?: string;
  icon?: ReactNode;
  className?: string;
  ariaLabel?: string;
  title?: string;
  testId?: string;
}

/**
 * Human-native intentional friction button:
 * Requires a brief continuous press-and-hold (default 1.5s) to trigger
 * impulsive-quit actions (like resetting an active Deep Lock focus sprint),
 * filling smoothly with the active Theme Creator accent.
 */
export function HoldToConfirmButton({
  onConfirm,
  durationMs = 1500,
  label,
  holdingLabel = 'Keep holding…',
  icon,
  className,
  ariaLabel,
  title,
  testId,
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const confirmedRef = useRef(false);

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
    confirmedRef.current = false;
  }, []);

  useEffect(() => cancelHold, [cancelHold]);

  const startHold = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    confirmedRef.current = false;
    startRef.current = performance.now();
    setHolding(true);

    const step = (now: number) => {
      const pct = Math.min(1, (now - startRef.current) / Math.max(200, durationMs));
      setProgress(pct);
      if (pct >= 1) {
        rafRef.current = null;
        if (!confirmedRef.current) {
          confirmedRef.current = true;
          setHolding(false);
          setProgress(0);
          onConfirm();
        }
        return;
      }
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [durationMs, onConfirm]);

  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={ariaLabel ?? label}
      title={title ?? label}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          cancelHold();
        }
      }}
      className={cn(
        'relative inline-flex min-h-[46px] select-none items-center justify-center gap-1.5 overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]',
        holding && 'border-[var(--accent-border)] text-[var(--text-primary)]',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--accent-soft)] transition-none"
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {icon}
        <span>{holding ? holdingLabel : label}</span>
      </span>
    </button>
  );
}
