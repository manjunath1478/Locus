import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import type { AiRunMeta } from '@/lib/local-ai/types';
import { useAiStore } from '@/stores/useAiStore';

export function AiEngineBadge({
  meta,
  offline = false,
  settings = false,
}: {
  meta?: AiRunMeta | null;
  offline?: boolean;
  settings?: boolean;
}) {
  const last = useAiStore((state) => state.lastRunMeta);
  const running = useAiStore((state) => state.running);
  const [open, setOpen] = useState(false);
  const overview = meta === undefined && !offline;
  const run = overview ? last : meta;
  const label = overview && running
    ? 'LOCUS AI · Thinking'
    : offline || run?.source === 'deterministic-engine'
      ? 'Offline Study Rules'
      : 'LOCUS AI · Ready';
  const detail = run
    ? [run.taskName].filter(Boolean).join(' · ')
    : 'Smart study assistant ready.';
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-1 text-xs">
      <button
        type="button"
        className="study-chip inline-flex items-center gap-2"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        title={detail}
      >
        <span className={'size-2 shrink-0 rounded-full ' + (overview && running ? 'animate-pulse bg-sky-500' : 'bg-emerald-500')} />
        {label}
      </button>
      {open && (
        <span className="study-caption">
          {detail}{' '}
          {!settings && <Link className="underline" to="/settings">AI settings</Link>}
        </span>
      )}
    </span>
  );
}
