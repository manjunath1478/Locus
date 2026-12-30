import type { MouseEvent as ReactMouseEvent } from 'react';
import { flushSync } from 'react-dom';
import type { MotionMode } from '@/types/database';

export const SPRING_DOCK = {
  type: 'spring' as const,
  mass: 0.1,
  stiffness: 260,
  damping: 18,
};

export const SPRING_PILL = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 30,
};

export const SPRING_HERO = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
};

export const EASE_SCREENPLAY = [0.22, 1, 0.36, 1] as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface IrisOrigin {
  clientX: number;
  clientY: number;
}

let activeTransition: ViewTransition | null = null;

function applySynchronously(applyChange: () => void): void {
  try {
    flushSync(applyChange);
  } catch {
    applyChange();
  }
}

/**
 * Native View Transitions API circular radial iris wipe expanding from exact click
 * coordinates (x, y) over 520ms cubic-bezier(0.22, 1, 0.36, 1).
 * Gracefully degrades to instant DOM mutation when unsupported or motion is minimal.
 */
export function runIrisTransition(
  applyChange: () => void,
  event?: ReactMouseEvent | MouseEvent | IrisOrigin,
  motionMode: MotionMode = 'full',
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    applyChange();
    return;
  }

  if (
    motionMode === 'minimal' ||
    document.documentElement.dataset.batterySaver === 'true' ||
    prefersReducedMotion() ||
    typeof document.startViewTransition !== 'function'
  ) {
    applyChange();
    return;
  }

  // Cancel any in-flight transition cleanly so rapid theme/surface switches never leave blank snapshots.
  if (activeTransition) {
    try {
      activeTransition.skipTransition();
    } catch {
      // Ignore already-finished transition
    }
    activeTransition = null;
  }

  const x = event ? event.clientX : window.innerWidth / 2;
  const y = event ? event.clientY : window.innerHeight / 2;
  const maxR = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const duration = motionMode === 'subtle' ? 320 : 520;
  const root = document.documentElement;
  root.setAttribute('data-iris-active', 'true');

  try {
    const vt = document.startViewTransition(() => {
      applySynchronously(applyChange);
    });
    activeTransition = vt;

    void vt.ready
      .then(() => {
        if (activeTransition !== vt) {
          return;
        }
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxR}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'both',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => undefined);

    void vt.finished
      .finally(() => {
        if (activeTransition === vt) {
          activeTransition = null;
          root.removeAttribute('data-iris-active');
        }
      })
      .catch(() => undefined);
  } catch {
    root.removeAttribute('data-iris-active');
    applyChange();
  }
}
