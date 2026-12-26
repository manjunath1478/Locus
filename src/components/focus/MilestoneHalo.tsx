import { useEffect, useState } from 'react';
import { Flame, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { computeGlobalStreak } from '@/lib/commandUtils';
import { useCommandStore } from '@/stores/useCommandStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { getRitualCopy } from '@/theme/ritualCopy';

interface MilestonePayload {
  id: number;
  kind: 'pomodoro' | 'revision' | 'task';
  headline: string;
  subtitle: string;
  streakDays: number;
}

export function MilestoneHalo() {
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const ritualCopyOn = useThemeStore((s) => s.ritualCopyOn);
  const motionMode = useThemeStore((s) => s.motionMode);
  const [active, setActive] = useState<MilestonePayload | null>(null);

  useEffect(() => {
    let dismissTimer: number | null = null;

    const handleMilestone = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          kind?: 'pomodoro' | 'revision' | 'task';
          durationMins?: number;
          headline?: string;
          subtitle?: string;
          manual?: boolean;
        }>
      ).detail;

      if (detail?.manual) {
        return;
      }

      const sessions = useCommandStore.getState().focusSessions;
      const streak = computeGlobalStreak(sessions);
      const copy = getRitualCopy(effectiveTheme, ritualCopyOn);
      const kind = detail?.kind ?? 'pomodoro';

      const headline =
        detail?.headline ??
        (kind === 'revision'
          ? 'Revision Queue Cleared'
          : `${detail?.durationMins ?? 25}m Focus Sprint Logged`);

      const subtitle = detail?.subtitle ?? copy.milestoneMessage;

      setActive({
        id: Date.now(),
        kind,
        headline,
        subtitle,
        streakDays: Math.max(1, streak.currentStreakDays),
      });

      if (dismissTimer !== null) {
        window.clearTimeout(dismissTimer);
      }
      dismissTimer = window.setTimeout(() => {
        setActive(null);
      }, 3600);
    };

    window.addEventListener('locus:milestone', handleMilestone);
    return () => {
      window.removeEventListener('locus:milestone', handleMilestone);
      if (dismissTimer !== null) {
        window.clearTimeout(dismissTimer);
      }
    };
  }, [effectiveTheme, ritualCopyOn]);

  const reducedMotion = motionMode === 'minimal';

  return (
    <AnimatePresence>
      {active ? (
        <div
          key={active.id}
          role="status"
          aria-live="polite"
          data-testid="milestone-halo"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          {/* GPU-only ceremonial radial halo ring: scale 0.8 -> 1.6, opacity 0.6 -> 0, 650ms */}
          {!reducedMotion ? (
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.8, opacity: 0.6 }}
              animate={{ scale: 1.6, opacity: 0 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute h-72 w-72 rounded-full border-2 will-change-transform"
              style={{
                borderColor: 'var(--accent-primary)',
                boxShadow:
                  '0 0 80px var(--accent-primary), inset 0 0 48px var(--accent-secondary)',
              }}
            />
          ) : null}

          {/* Quiet centered ceremonial payoff card with rolling monospace streak counter */}
          <motion.div
            initial={
              reducedMotion
                ? { opacity: 1 }
                : { opacity: 0, scale: 0.92, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: -8 }
            }
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="glass-card locus-overlay-safe pointer-events-auto relative w-full max-w-md rounded-locus-lg px-6 py-5 text-center"
          >
            <button
              type="button"
              onClick={() => setActive(null)}
              aria-label="Dismiss milestone celebration"
              className="absolute top-3.5 right-3.5 inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-locus-md bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>

            <h2 className="font-display mt-3 text-xl font-semibold text-[var(--text-primary)]">
              {active.headline}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {active.subtitle}
            </p>

            {/* Rolling monospace streak readout */}
            <div className="mt-4 inline-flex items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-1.5 text-xs text-[var(--text-primary)]">
              <Flame
                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>Global Streak</span>
              <motion.span
                key={active.streakDays}
                initial={reducedMotion ? false : { y: 8, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.28 }}
                className="font-mono font-semibold tabular-nums text-[var(--accent-primary)]"
              >
                {active.streakDays}d
              </motion.span>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
