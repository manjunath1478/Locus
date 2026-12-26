import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import {
  computeTourTooltipPosition,
  PRODUCT_TOUR_STOPS,
  type ProductTourStop,
  type RectLike,
} from '@/components/onboarding/onboardingUtils';
import { cn } from '@/lib/utils';

interface ProductTourOverlayProps {
  open: boolean;
  onFinish: () => void;
}

const CARD_WIDTH = 328;
const CARD_ESTIMATED_HEIGHT = 188;
const SPOTLIGHT_PADDING = 8;

function measureTourTarget(stop: ProductTourStop): RectLike | null {
  if (typeof document === 'undefined') return null;

  const rects: DOMRect[] = [];
  for (const selector of stop.selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      rects.push(rect);
      if (!stop.unionSelectors) {
        break;
      }
    }
  }

  if (rects.length === 0) return null;

  let minLeft = Infinity;
  let minTop = Infinity;
  let maxRight = -Infinity;
  let maxBottom = -Infinity;

  for (const r of rects) {
    minLeft = Math.min(minLeft, r.left);
    minTop = Math.min(minTop, r.top);
    maxRight = Math.max(maxRight, r.right);
    maxBottom = Math.max(maxBottom, r.bottom);
  }

  return {
    left: Math.max(4, minLeft - SPOTLIGHT_PADDING),
    top: Math.max(4, minTop - SPOTLIGHT_PADDING),
    width: maxRight - minLeft + SPOTLIGHT_PADDING * 2,
    height: maxBottom - minTop + SPOTLIGHT_PADDING * 2,
  };
}

export function ProductTourOverlay({
  open,
  onFinish,
}: ProductTourOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectLike | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const currentStop = PRODUCT_TOUR_STOPS[stepIndex] ?? PRODUCT_TOUR_STOPS[0]!;
  const isLastStep = stepIndex >= PRODUCT_TOUR_STOPS.length - 1;

  // Reset to stop 0 when opened
  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  const recalc = useCallback(() => {
    if (!open) return;
    setViewport({
      width: window.innerWidth,
      height: window.innerHeight,
    });
    setTargetRect(measureTourTarget(currentStop));
  }, [open, currentStop]);

  useEffect(() => {
    if (!open) return;
    recalc();
    const rafId = window.requestAnimationFrame(recalc);
    window.addEventListener('resize', recalc);
    window.addEventListener('scroll', recalc, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', recalc);
      window.removeEventListener('scroll', recalc, true);
    };
  }, [open, recalc]);

  // Keyboard navigation for tour
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onFinish();
      } else if (event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault();
        if (isLastStep) {
          onFinish();
        } else {
          setStepIndex((i) => Math.min(PRODUCT_TOUR_STOPS.length - 1, i + 1));
        }
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isLastStep, onFinish]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const tooltipPos = computeTourTooltipPosition(
    targetRect,
    viewport,
    { width: Math.min(CARD_WIDTH, viewport.width - 32), height: CARD_ESTIMATED_HEIGHT },
    currentStop.preferredPlacement,
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-tour-title"
      data-testid="product-tour-overlay"
      data-tour-stop={currentStop.id}
      className="fixed inset-0 z-[95]"
    >
      {/* Dimming Backdrop / Spotlight Cutout */}
      {targetRect ? (
        <>
          {/* Click-outside scrim */}
          <div
            aria-hidden="true"
            onClick={onFinish}
            className="fixed inset-0"
          />
          <div
            aria-hidden="true"
            data-testid="product-tour-spotlight"
            className="pointer-events-none fixed rounded-locus-md border-2 border-[var(--accent-primary)] transition-all duration-300 ease-out"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.58)',
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          onClick={onFinish}
          className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
        />
      )}

      {/* Anchored .locus-overlay-safe Tooltip Card */}
      <div
        data-testid="product-tour-card"
        className="locus-overlay-safe fixed z-10 rounded-locus-md border border-[var(--border-strong)] p-4 shadow-2xl transition-all duration-300 ease-out"
        style={{
          top: tooltipPos.top,
          left: tooltipPos.left,
          width: Math.min(CARD_WIDTH, viewport.width - 32),
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
            Tour · {stepIndex + 1} of {PRODUCT_TOUR_STOPS.length}
          </span>
          <button
            type="button"
            data-testid="tour-skip-btn"
            onClick={onFinish}
            aria-label="Skip tour"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <h3
          id="product-tour-title"
          className="mt-1.5 font-display text-base font-semibold text-[var(--text-primary)]"
        >
          {currentStop.title}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
          {currentStop.body}
        </p>

        {/* Step Dots + Navigation */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {PRODUCT_TOUR_STOPS.map((stop, idx) => (
              <span
                key={stop.id}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-200',
                  idx === stepIndex
                    ? 'w-5 bg-[var(--accent-primary)]'
                    : 'w-1.5 bg-[var(--border-strong)]',
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIndex > 0 ? (
              <button
                type="button"
                data-testid="tour-back-btn"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                <span>Back</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onFinish}
                className="inline-flex min-h-[34px] items-center rounded-full px-2.5 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
              >
                Skip Tour
              </button>
            )}

            <button
              type="button"
              data-testid="tour-next-btn"
              onClick={() => {
                if (isLastStep) {
                  onFinish();
                } else {
                  setStepIndex((i) => Math.min(PRODUCT_TOUR_STOPS.length - 1, i + 1));
                }
              }}
              className="locus-accent-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition active:scale-[0.98]"
            >
              <span>{isLastStep ? 'Done' : 'Next'}</span>
              {isLastStep ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
