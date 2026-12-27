import { useEffect, useRef, useState } from 'react';

interface RollingNumberProps {
  value: number;
  durationMs?: number;
  className?: string;
  suffix?: string;
  prefix?: string;
}

/**
 * Smoothly rolls integer metrics (Readiness, Streak, XP) with ease-out settling
 * while respecting prefers-reduced-motion.
 */
export function RollingNumber({
  value,
  durationMs = 420,
  className,
  suffix = '',
  prefix = '',
}: RollingNumberProps) {
  const [displayed, setDisplayed] = useState<number>(value);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = endVal;

    if (startVal === endVal || typeof window === 'undefined') {
      setDisplayed(endVal);
      return;
    }

    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplayed(endVal);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / Math.max(1, durationMs));
      // Cubic ease-out for natural settling
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayed(Math.round(startVal + (endVal - startVal) * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, durationMs]);

  return (
    <span className={className}>
      {prefix}
      {displayed}
      {suffix}
    </span>
  );
}
