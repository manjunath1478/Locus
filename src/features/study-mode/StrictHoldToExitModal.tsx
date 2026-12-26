import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  computeHoldProgress,
  HOLD_TO_EXIT_DURATION_MS,
} from '@/features/study-mode/studyModeUtils';
import { FlowButton } from '@/components/ui/FlowButton';
import { motion } from 'motion/react';

export interface StrictHoldToExitModalProps {
  open: boolean;
  remainingLabel: string;
  intentionTitle: string;
  onConfirmExit: () => void;
  onCancel: () => void;
}

export function StrictHoldToExitModal({
  open,
  remainingLabel,
  intentionTitle,
  onConfirmExit,
  onCancel,
}: StrictHoldToExitModalProps) {
  const dialogRef = useDialogFocus(open);
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const onConfirmExitRef = useRef(onConfirmExit);
  const onCancelRef = useRef(onCancel);
  onConfirmExitRef.current = onConfirmExit;
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!open) {
      setHolding(false);
      setProgress(0);
      startedAtRef.current = null;
      completedRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setHolding(false);
        onCancelRef.current();
      }
    };
    const handleWindowBlur = () => {
      setHolding(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [open]);

  useEffect(() => {
    if (!holding || !open) {
      setProgress(0);
      startedAtRef.current = null;
      return;
    }

    startedAtRef.current = performance.now();
    completedRef.current = false;

    let rafId = 0;
    const step = (now: number) => {
      if (startedAtRef.current === null) return;
      const elapsed = now - startedAtRef.current;
      const pct = computeHoldProgress(elapsed, HOLD_TO_EXIT_DURATION_MS);
      setProgress(pct);
      if (pct >= 1 && !completedRef.current) {
        completedRef.current = true;
        setHolding(false);
        onConfirmExitRef.current();
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [holding, open]);

  if (!open) return null;

  const remainingMs = Math.max(0, (1 - progress) * HOLD_TO_EXIT_DURATION_MS);
  const secondsLeft = Math.max(0.1, remainingMs / 1000).toFixed(1);
  const progressPct = Math.round(progress * 100);

  // Radial ring: circumference = 2 * pi * r, r = 42 (viewBox 0 0 100 100, stroke centered)
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="strict-exit-title"
      data-testid="strict-hold-exit-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,#000000_78%)] p-4 backdrop-blur-xl"
    >
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        className="glass-card locus-overlay-safe relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-locus-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl p-6"
      >
        <button
          type="button"
          onClick={onCancel}
          aria-label="Return to study session"
          className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex flex-col items-center justify-center pt-4">
          <div className="relative h-24 w-24">
            <svg
              className="h-24 w-24"
              viewBox="-8 -8 100 100"
              aria-hidden="true"
            >
              <circle
                cx={ringRadius}
                cy={ringRadius}
                r={ringRadius}
                fill="none"
                stroke="color-mix(in_srgb, var(--border-subtle) 30%, transparent)"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <circle
                cx={ringRadius}
                cy={ringRadius}
                r={ringRadius}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] ease-linear drop-shadow-[0_0_16px_color-mix(in_srgb,var(--accent-primary)_60%)]"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                data-testid="hold-progress-text"
                className="font-mono font-bold tabular-nums text-2xl text-[var(--text-primary)] drop-shadow-sm"
              >
                {secondsLeft}s
              </span>
              <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                Hold to Break Focus
              </span>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="mt-6 text-center"
          >
            <span
              id="strict-exit-title"
              className="font-display text-xl font-semibold text-[var(--text-primary)]"
            >
              {remainingLabel} left on {intentionTitle}
            </span>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)] max-w-sm">
              Strict Guard is active. Press and hold the button below to break focus early.
            </p>
          </motion.div>

          <div className="mt-8 w-full space-y-3">
            <motion.button
              type="button"
              data-testid="hold-to-break-focus-btn"
              data-holding={holding ? 'true' : 'false'}
              data-progress={String(progressPct)}
              aria-label="Hold for 3.5 seconds to break focus"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore synthetic pointer events without hardware pointerId
                }
                setHolding(true);
              }}
              onPointerUp={(e) => {
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // ignore
                }
                setHolding(false);
              }}
              onPointerCancel={() => setHolding(false)}
              onLostPointerCapture={() => setHolding(false)}
              onBlur={() => setHolding(false)}
              onKeyDown={(e) => {
                if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                  e.preventDefault();
                  setHolding(true);
                }
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  setHolding(false);
                }
              }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="relative inline-flex min-h-12 w-full items-center justify-center px-4 cursor-pointer touch-none overflow-hidden rounded-full border border-rose-500/45 bg-rose-500/12 select-none transition-colors hover:border-rose-500/70 [[data-mode=extra-dark]_&]:text-rose-300"
            >
              <span
                data-testid="hold-to-break-fill"
                role="progressbar"
                aria-label="Hold progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPct}
                className="pointer-events-none absolute inset-0 origin-left bg-rose-500/32 will-change-transform rounded-full"
                style={{ transform: `scaleX(${progress})` }}
              />
              <span className="relative z-10 flex items-center justify-center w-full">
                <span className="font-mono tabular-nums">
                  {holding ? `Keep holding (${secondsLeft}s)…` : 'Hold to Break Focus'}
                </span>
              </span>
            </motion.button>

            <FlowButton
              variant="accent"
              size="sm"
              onClick={onCancel}
              className="w-full shadow-[0_0_24px_color-mix(in_srgb,var(--accent-primary)_30%)]"
            >
              Stay Locked In
            </FlowButton>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
