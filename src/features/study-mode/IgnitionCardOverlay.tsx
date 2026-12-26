import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Play } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import { FlowButton } from '@/components/ui/FlowButton';

export interface IgnitionCardOverlayProps {
  visible: boolean;
  workspaceName: string;
  intentionTitle: string;
  onComplete: () => void;
}

const LETTERS = ['L', 'O', 'C', 'K', 'E', 'D'] as const;

export function IgnitionCardOverlay({
  visible,
  workspaceName,
  intentionTitle,
  onComplete,
}: IgnitionCardOverlayProps) {
  const motionMode = useThemeStore((s) => s.motionMode);
  const reducedMotion =
    motionMode === 'minimal' ||
    (typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const startedRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    if (!startedRef.current) {
      startedRef.current = true;
    }
    return () => {
      startedRef.current = false;
    };
  }, [visible]);

  if (!visible) return null;

  const handleStart = () => {
    onComplete();
  };

  return (
    <motion.div
      data-testid="study-ignition-card"
      initial={{ opacity: 0, scale: 0.9, y: 20 }}
      animate={{
        opacity: 1,
        scale: 1,
        y: 0,
      }}
      exit={{ opacity: 0, scale: 0.95, y: 10 }}
      transition={{
        type: 'spring',
        stiffness: 320,
        damping: 28,
        ...(reducedMotion && { duration: 0.1 }),
      }}
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[color-mix(in_srgb,#000000_92%)] px-6 text-center backdrop-blur-xl"
    >
      <div className="relative flex items-center gap-2 sm:gap-3.5" aria-label="Locked In">
        <div className="absolute inset-0 blur-3xl bg-[var(--accent-primary)]/20 rounded-full -z-10" />
        {LETTERS.map((ch, idx) => {
          const isAnchor = ch === 'K';
          return (
            <motion.span
              key={`${ch}-${idx}`}
              initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.85, rotate: -6 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                rotate: 0,
              }}
              transition={{
                type: 'spring',
                stiffness: 380,
                damping: 30,
                delay: reducedMotion ? 0 : idx * 0.04,
                ...(reducedMotion && { duration: 0.08 }),
              }}
              className={
                isAnchor
                  ? 'font-display inline-flex h-12 w-12 items-center justify-center rounded-locus-md border border-[var(--accent-primary)] bg-[var(--accent-primary)]/90 text-2xl font-bold text-[var(--accent-contrast)] shadow-[0_0_40px_color-mix(in_srgb,var(--accent-primary)_60%)] sm:h-16 sm:w-16 sm:text-4xl'
                  : 'font-display text-3xl font-semibold tracking-[0.22em] text-white/90 drop-shadow-lg sm:text-5xl'
              }
            >
              {ch}
            </motion.span>
          );
        })}
      </div>

      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{
          type: 'spring',
          stiffness: 320,
          damping: 28,
          delay: reducedMotion ? 0 : 0.18,
        }}
        className="mt-6 max-w-md space-y-4"
      >
        <div className="flex items-center justify-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] animate-pulse shadow-[0_0_12px_var(--accent-primary)]" />
          <div className="text-[11px] font-semibold tracking-[0.18em] text-[var(--accent-primary)] uppercase">
            {workspaceName}
          </div>
        </div>
        <p className="truncate text-sm font-medium text-white/85 drop-shadow-sm">
          {intentionTitle || 'Deep Focus Session'}
        </p>

        <FlowButton
          variant="accent"
          size="lg"
          onClick={handleStart}
          data-testid="ignition-start-btn"
          leadingIcon={<Play className="h-4 w-4" aria-hidden="true" />}
          className="mt-4 w-full sm:w-auto shadow-[0_0_30px_color-mix(in_srgb,var(--accent-primary)_40%)]"
        >
          Start Session
        </FlowButton>
      </motion.div>
    </motion.div>
  );
}
