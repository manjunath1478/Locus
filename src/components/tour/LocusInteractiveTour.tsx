import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, Sparkles, X } from 'lucide-react';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import { computeTourTooltipPosition, type RectLike } from '@/components/onboarding/onboardingUtils';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { cn } from '@/lib/utils';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';

export const LOCUS_SPOTLIGHT_TOUR_EVENT = 'locus:open-spotlight-tour';

export interface SpotlightTourStop {
  id: string;
  title: string;
  body: string;
  selectors: readonly string[];
}

export const LOCUS_SPOTLIGHT_STOPS: readonly SpotlightTourStop[] = [
  {
    id: 'lumi-hud',
    title: 'Top HUD & Lumi Companion',
    body: 'Track your evolution stage, live streak, and customize 25 native Lumi forms right from the Top HUD.',
    selectors: ['[data-testid="lumi-top-trigger"]'],
  },
  {
    id: 'focus-sanctuary',
    title: 'Focus Sanctuary',
    body: 'Launch Pomodoro, Flowtime, 90m Exam Sprint, or 5-Min Ignition with living Crystal Bonsai & Constellation artifacts.',
    selectors: ['[data-destination="/focus"]', '[data-testid="tophud-dynamic-islands"]', '[data-testid="mobile-bottom-nav"]'],
  },
  {
    id: 'batchify-courses',
    title: 'Batchify Courses',
    body: 'Switch smoothly into Batchify for compact lecture playback, structured curriculums, and Module Crowns.',
    selectors: ['[data-testid="universe-tab-batchify"]', '[data-destination="/batches"]'],
  },
  {
    id: 'productivity-suite',
    title: 'Productivity Suite',
    body: 'Capture tasks with natural language, drag Sticky Wall notes on the canvas, and fill daily habit streaks.',
    selectors: ['[data-destination="/tasks"]', '[data-destination="/sticky-walls"]', '[data-testid="dashboard-quick-add-btn"]'],
  },
  {
    id: 'ai-studio-drawers',
    title: 'AI Studio & Drawers',
    body: 'Ask LOCUS AI anywhere with clean branching threads, Code Studio exports, and contextual study drawers.',
    selectors: ['[data-destination="/ai-playground"]', '[data-testid="top-hud-search-btn"]'],
  },
  {
    id: 'typography-theme',
    title: 'Typography & Personalization',
    body: 'Pick from 18 curated study fonts and dial in Warm-Alabaster Light or pure #000000 OLED Dark.',
    selectors: ['[data-testid="tophud-control-center-btn"]', '[data-destination="/settings"]'],
  },
] as const;

function measureSpotlightRect(selectors: readonly string[]): RectLike | null {
  if (typeof document === 'undefined') return null;
  for (const sel of selectors) {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      const pad = 8;
      return {
        left: Math.max(4, r.left - pad),
        top: Math.max(4, r.top - pad),
        width: r.width + pad * 2,
        height: r.height + pad * 2,
      };
    }
  }
  return null;
}

export interface LocusInteractiveTourProps {
  open: boolean;
  onClose: () => void;
}

export function LocusInteractiveTour({ open, onClose }: LocusInteractiveTourProps) {
  const markTourCompleted = useLumiPresenceStore((s) => s.markTourCompleted);
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<RectLike | null>(null);
  const [viewport, setViewport] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const stop = LOCUS_SPOTLIGHT_STOPS[stepIdx] ?? LOCUS_SPOTLIGHT_STOPS[0]!;
  const isLast = stepIdx >= LOCUS_SPOTLIGHT_STOPS.length - 1;

  const completeTour = useCallback(() => {
    const { awardedXp } = markTourCompleted();
    onClose();
    pushSmartToast(
      awardedXp > 0
        ? `LOCUS Explorer badge unlocked (+${awardedXp} XP)`
        : 'Interactive spotlight tour completed',
      'success',
    );
  }, [markTourCompleted, onClose]);

  const recalc = useCallback(() => {
    if (!open) return;
    setViewport({ width: window.innerWidth, height: window.innerHeight });
    setRect(measureSpotlightRect(stop.selectors));
  }, [open, stop]);

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    recalc();
    const raf = window.requestAnimationFrame(recalc);
    window.addEventListener('resize', recalc);
    window.addEventListener('scroll', recalc, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', recalc);
      window.removeEventListener('scroll', recalc, true);
    };
  }, [open, recalc]);

  // Advance when clicking the spotlighted element directly
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (stop.selectors.some((sel) => target.closest(sel))) {
        if (isLast) completeTour();
        else setStepIdx((i) => Math.min(LOCUS_SPOTLIGHT_STOPS.length - 1, i + 1));
      }
    };
    document.addEventListener('click', onDocClick, true);
    return () => document.removeEventListener('click', onDocClick, true);
  }, [open, stop, isLast, completeTour]);

  if (!open || typeof document === 'undefined') return null;

  const pos = computeTourTooltipPosition(rect, viewport, { width: 340, height: 205 }, 'bottom');

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="LOCUS Interactive Spotlight Tour"
      data-testid="locus-spotlight-tour"
      data-tour-stop={stop.id}
      className="fixed inset-0 z-[1080]"
    >
      {/* Real viewport CSS cutout panels with backdrop-filter: blur(8px) leaving only the live target sharp */}
      {rect ? (
        <div
          aria-hidden="true"
          data-testid="spotlight-cutout-mask"
          onClick={onClose}
          className="fixed inset-0 pointer-events-none"
        >
          <div className="pointer-events-auto fixed inset-x-0 top-0 bg-black/55 backdrop-blur-[8px]" style={{ height: rect.top }} />
          <div className="pointer-events-auto fixed inset-x-0 bottom-0 bg-black/55 backdrop-blur-[8px]" style={{ top: rect.top + rect.height }} />
          <div className="pointer-events-auto fixed left-0 bg-black/55 backdrop-blur-[8px]" style={{ top: rect.top, height: rect.height, width: rect.left }} />
          <div className="pointer-events-auto fixed right-0 bg-black/55 backdrop-blur-[8px]" style={{ top: rect.top, height: rect.height, left: rect.left + rect.width }} />
          <div
            data-testid="spotlight-cutout"
            className="pointer-events-none fixed rounded-locus-md border-2 border-[var(--accent-primary)] transition-all duration-300 ease-out"
            style={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
            }}
          />
        </div>
      ) : (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 bg-black/55 backdrop-blur-[8px]"
        />
      )}

      {/* Compact Liquid Glass Lumi Callout Card */}
      <div
        data-testid="spotlight-callout-card"
        style={{
          top: pos.top,
          left: pos.left,
          width: Math.min(340, viewport.width - 32),
        }}
        className="locus-overlay-safe fixed z-20 rounded-locus-lg border border-[var(--border-strong)] p-4 shadow-2xl transition-all duration-300 ease-out"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <LumiAvatarStage size="sm" interactive={false} eventOverride="morning_greet" />
            <div>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {stepIdx + 1} / {LOCUS_SPOTLIGHT_STOPS.length}
              </span>
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {stop.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip spotlight tour"
            className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          {stop.body}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" aria-hidden="true">
            {LOCUS_SPOTLIGHT_STOPS.map((s, idx) => (
              <span
                key={s.id}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  idx === stepIdx ? 'w-4 bg-[var(--accent-primary)]' : 'w-1.5 bg-[var(--border-strong)]',
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="spotlight-skip-btn"
              onClick={onClose}
              className="rounded-full px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Skip
            </button>
            <button
              type="button"
              data-testid="spotlight-next-btn"
              onClick={() => {
                if (isLast) completeTour();
                else setStepIdx((i) => Math.min(LOCUS_SPOTLIGHT_STOPS.length - 1, i + 1));
              }}
              className="locus-accent-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold"
            >
              <span>{isLast ? 'Finish' : 'Next'}</span>
              {isLast ? (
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
