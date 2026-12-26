import { useEffect, useState } from 'react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface ThinkingAccordionProps {
  thinking: string;
  isThinking: boolean;
  durationMs?: number;
  className?: string;
}

/**
 * Unified Claude / Apple-Intelligence Thinking Accordion:
 * - Collapsed by default (`✦ Thinking… 4.2s` shimmer pill)
 * - Smooth prose reveal only when explicitly clicked
 * - Quiet 1-line `Thought for 7.6s ▾` once final answer begins
 */
export function ThinkingAccordion({
  thinking,
  isThinking,
  durationMs,
  className,
}: ThinkingAccordionProps) {
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!isThinking) return;
    const started = performance.now();
    const id = window.setInterval(() => {
      setElapsedMs(Math.round(performance.now() - started));
    }, 100);
    return () => window.clearInterval(id);
  }, [isThinking]);

  if (!isThinking && !thinking.trim()) return null;

  const shownSeconds = ((isThinking ? elapsedMs : (durationMs ?? elapsedMs)) / 1000).toFixed(1);

  return (
    <div className={cn('mb-2.5', className)}>
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        data-testid="thinking-accordion-toggle"
        className={cn(
          'relative inline-flex items-center gap-1.5 overflow-hidden rounded-full px-2.5 py-1 text-xs font-medium transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
          isThinking
            ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
            : 'text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
        )}
      >
        {isThinking && !reducedMotion && (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent dark:via-white/15"
            animate={{ translateX: ['-100%', '200%'] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
          />
        )}
        <Sparkles
          size={12}
          className={cn(
            'relative z-10 shrink-0',
            isThinking ? 'text-[var(--accent-primary)]' : 'opacity-75',
          )}
          aria-hidden="true"
        />
        <span
          className={cn(
            'relative z-10 tabular-nums',
            isThinking &&
              'bg-gradient-to-r from-[var(--text-primary)] via-[var(--accent-primary)] to-[var(--text-primary)] bg-clip-text',
          )}
        >
          {isThinking ? `Thinking… ${shownSeconds}s` : `Thought for ${shownSeconds}s`}
        </span>
        <ChevronDown
          size={13}
          className={cn(
            'relative z-10 shrink-0 text-[var(--text-muted)] transition-transform duration-150',
            expanded && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div
              data-testid="thinking-accordion-body"
              className="locus-reading-pane mt-2 max-h-[220px] overflow-y-auto rounded-locus-md border border-[var(--border-subtle)] bg-[rgba(28,25,23,0.03)] px-4 py-3 text-[13px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap dark:bg-white/[0.04]"
            >
              {thinking.trim() || 'Synthesizing reasoning…'}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
