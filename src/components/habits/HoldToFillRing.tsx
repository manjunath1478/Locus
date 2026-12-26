import { useEffect, useRef, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRetentionStore } from '@/stores/retentionStore';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';

export interface HoldToFillRingProps {
  completed: boolean;
  color: string;
  label: string;
  neverMissTwice?: boolean;
  onToggle: () => Promise<boolean> | boolean;
  testId?: string;
}

const HOLD_MS = 650;

export function HoldToFillRing({
  completed,
  color,
  label,
  neverMissTwice = false,
  onToggle,
  testId,
}: HoldToFillRingProps) {
  const [holdPct, setHoldPct] = useState(0);
  const [justPopped, setJustPopped] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const triggeredByHoldRef = useRef(false);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const triggerComplete = async () => {
    const next = await onToggle();
    if (next) {
      setJustPopped(true);
      window.setTimeout(() => setJustPopped(false), 600);
      useRetentionStore.setState((s) => ({
        xpTotal: s.xpTotal + (neverMissTwice ? 30 : 15),
      }));
      useLumiPresenceStore.getState().emitLumiEvent('habit_complete', 1800);
    }
  };

  const stopHold = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHoldPct(0);
  };

  const startHold = () => {
    if (completed) return;
    triggeredByHoldRef.current = false;
    startRef.current = performance.now();
    useLumiPresenceStore.getState().emitLumiEvent('habit_charging', HOLD_MS + 100);

    const step = (ts: number) => {
      const pct = Math.min(1, (ts - startRef.current) / HOLD_MS);
      setHoldPct(pct);
      if (pct >= 1) {
        triggeredByHoldRef.current = true;
        rafRef.current = null;
        setHoldPct(0);
        void triggerComplete();
        return;
      }
      rafRef.current = window.requestAnimationFrame(step);
    };
    rafRef.current = window.requestAnimationFrame(step);
  };

  const radius = 15;
  const circ = 2 * Math.PI * radius;
  const effectiveRatio = completed ? 1 : holdPct;

  return (
    <div
      className={cn(
        'flex w-full items-center justify-between rounded-locus-md border px-3.5 py-2.5 transition',
        completed
          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
          : neverMissTwice
            ? 'border-amber-500/45 bg-amber-500/8'
            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/80 hover:border-[var(--border-strong)]',
      )}
    >
      <button
        type="button"
        data-testid={testId}
        onPointerDown={startHold}
        onPointerUp={() => {
          stopHold();
          if (!triggeredByHoldRef.current) {
            void triggerComplete();
          }
        }}
        onPointerCancel={stopHold}
        onPointerLeave={stopHold}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            void triggerComplete();
          }
        }}
        aria-pressed={completed}
        aria-label={label}
        className="flex flex-1 items-center gap-3 text-left outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
      >
        <span
          className={cn(
            'relative inline-flex h-10 w-10 shrink-0 items-center justify-center transition-transform',
            holdPct > 0 && 'scale-110',
            justPopped && 'scale-115',
          )}
        >
          <svg viewBox="0 0 36 36" className="h-10 w-10 -rotate-90" aria-hidden="true">
            <circle
              cx="18"
              cy="18"
              r={radius}
              fill={completed ? color : 'transparent'}
              fillOpacity={completed ? 0.18 : 0}
              stroke={neverMissTwice && !completed ? '#F59E0B' : 'var(--border-strong)'}
              strokeWidth="2.5"
            />
            <circle
              cx="18"
              cy="18"
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - effectiveRatio)}
            />
          </svg>
          <Check
            className={cn(
              'absolute h-4 w-4 transition',
              completed ? 'text-[var(--text-primary)] opacity-100' : 'opacity-25',
            )}
            style={completed ? { color } : undefined}
            aria-hidden="true"
          />
        </span>

        <div className="min-w-0">
          <span className="block text-xs font-semibold text-[var(--text-primary)]">
            {completed ? 'Completed Today (+15 XP)' : 'Hold or Tap to Complete'}
          </span>
          {neverMissTwice && !completed ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Never miss twice · 2× Recovery XP
            </span>
          ) : (
            <span className="block text-[10px] text-[var(--text-muted)]">
              Hold 0.6s for 360° charge or tap once
            </span>
          )}
        </div>
      </button>
    </div>
  );
}
