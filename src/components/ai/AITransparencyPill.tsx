import { useState } from 'react';
import { ChevronDown, Cpu, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TransparencyStep {
  label: string;
  durationMs?: number;
  status: 'pending' | 'running' | 'done' | 'fallback';
}

export interface AITransparencyPillProps {
  steps: TransparencyStep[];
  contextChips?: string[];
  executionMode: 'cloud' | 'cloud-fallback-model' | 'offline-fallback';
  modelLabel?: string;
  rationale?: string;
  totalDurationMs?: number;
  className?: string;
}

export function AITransparencyPill({
  steps,
  contextChips = [],
  executionMode,
  modelLabel: _modelLabel,
  rationale,
  totalDurationMs,
  className,
}: AITransparencyPillProps) {
  const [expanded, setExpanded] = useState(false);

  const runningStep = steps.find((s) => s.status === 'running');
  const summaryTrace =
    steps.length > 0
      ? steps.map((s) => s.label).join(' → ')
      : runningStep?.label ?? 'LOCUS AI';

  const durationText =
    typeof totalDurationMs === 'number' && totalDurationMs > 0
      ? `Done in ${(totalDurationMs / 1000).toFixed(totalDurationMs >= 1000 ? 1 : 2)}s`
      : runningStep
        ? 'Live'
        : 'Ready';

  const modeBadge =
    executionMode === 'offline-fallback'
      ? { label: 'Offline Study Mode', icon: Cpu, dot: 'bg-amber-500' }
      : { label: 'LOCUS AI', icon: Sparkles, dot: 'bg-emerald-500' };

  const ModeIcon = modeBadge.icon;

  return (
    <div className={cn('inline-flex max-w-full flex-col gap-1.5 text-xs', className)}>
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        data-testid="ai-transparency-pill"
        className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
      >
        <span className={cn('size-2 shrink-0 rounded-full', modeBadge.dot, runningStep && 'animate-pulse')} />
        <span className="truncate">{summaryTrace}</span>
        <span className="shrink-0 text-[var(--text-muted)]">· {durationText}</span>
        <ChevronDown
          size={13}
          className={cn('shrink-0 text-[var(--text-muted)] transition-transform', expanded && 'rotate-180')}
        />
      </button>

      {expanded && (
        <div
          data-testid="ai-transparency-disclosure"
          className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs shadow-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-pill-track)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]">
              <ModeIcon size={12} />
              {modeBadge.label}
            </span>
            {typeof totalDurationMs === 'number' && (
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {totalDurationMs} ms total
              </span>
            )}
          </div>

          {contextChips.length > 0 && (
            <div className="mb-2">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                What AI read
              </p>
              <div className="flex flex-wrap gap-1.5">
                {contextChips.map((chip, idx) => (
                  <span
                    key={`${chip}-${idx}`}
                    className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>
          )}

          {steps.length > 0 && (
            <div className="mb-2 space-y-1">
              {steps.map((step, idx) => (
                <div key={`${step.label}-${idx}`} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        step.status === 'done'
                          ? 'bg-emerald-500'
                          : step.status === 'running'
                            ? 'animate-pulse bg-sky-500'
                            : step.status === 'fallback'
                              ? 'bg-amber-500'
                              : 'bg-[var(--border-strong)]',
                      )}
                    />
                    {step.label}
                  </span>
                  {typeof step.durationMs === 'number' && (
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {step.durationMs}ms
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {rationale && (
            <p className="border-t border-[var(--border-subtle)] pt-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              <span className="font-medium text-[var(--text-primary)]">Rationale: </span>
              {rationale}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
