import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface AppleCompletionRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  className?: string;
}

/**
 * Animated Apple-style SVG circular progress ring that fills smoothly using
 * GPU-friendly `pathLength` spring physics (`prefers-reduced-motion` aware).
 */
export function AppleCompletionRing({
  percent,
  size = 38,
  strokeWidth = 3.5,
  label,
  className,
}: AppleCompletionRingProps) {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const r = (size - strokeWidth) / 2;
  const center = size / 2;

  return (
    <div
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      aria-label={label ?? `${Math.round(clamped)}% complete`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-[rgba(28,25,23,0.09)] dark:text-white/[0.10]"
        />
        <motion.circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="var(--accent-primary)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: clamped / 100 }}
          transition={
            prefersReduced
              ? { duration: 0.01 }
              : { type: 'spring', stiffness: 180, damping: 24, mass: 0.9 }
          }
        />
      </svg>
      <span className="absolute font-mono text-[9.5px] font-semibold tabular-nums text-[var(--text-primary)]">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}
