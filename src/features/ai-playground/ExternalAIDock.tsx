import { useState } from 'react';
import { Check, ClipboardCopy, ExternalLink } from 'lucide-react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { cn } from '@/lib/utils';

export interface ExternalAiLauncherItem {
  id: 'chatgpt' | 'claude' | 'perplexity' | 'notebooklm';
  name: string;
  url: string;
}

export const EXTERNAL_DOCK_TARGETS: ExternalAiLauncherItem[] = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai' },
  { id: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai' },
  { id: 'notebooklm', name: 'NotebookLM', url: 'https://notebooklm.google.com' },
];

interface ExternalAIDockProps {
  buildClipboardPayload: () => string;
}

export function ExternalAIDock({ buildClipboardPayload }: ExternalAIDockProps) {
  const [autoCopyOnOpen, setAutoCopyOnOpen] = useState(true);
  const [recentLaunchedId, setRecentLaunchedId] = useState<string | null>(null);

  const launchExternal = async (target: ExternalAiLauncherItem) => {
    let copied = false;
    if (autoCopyOnOpen) {
      const payload = buildClipboardPayload().trim();
      if (payload) {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(payload);
            copied = true;
          }
        } catch {
          copied = false;
        }
      }
    }

    setRecentLaunchedId(target.id);
    window.setTimeout(() => {
      setRecentLaunchedId((curr) => (curr === target.id ? null : curr));
    }, 2000);

    pushSmartToast(
      copied
        ? `Copied context & opened ${target.name} companion window.`
        : `Opened ${target.name} companion window.`,
      'info',
    );
  };

  return (
    <div
      data-testid="external-ai-dock"
      className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5"
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          AI Tool Hubs
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={autoCopyOnOpen}
          data-testid="external-dock-autocopy-toggle"
          onClick={() => setAutoCopyOnOpen((v) => !v)}
          className={cn(
            'inline-flex min-h-[28px] items-center gap-1 rounded-full px-2.5 text-[11px] font-medium whitespace-nowrap transition',
            autoCopyOnOpen
              ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
          )}
          title="Auto-copy attached context + draft prompt before opening external AI"
        >
          <ClipboardCopy className="h-3 w-3" aria-hidden="true" />
          <span>Auto-copy</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {EXTERNAL_DOCK_TARGETS.map((target) => {
          const isRecent = recentLaunchedId === target.id;
          return (
            <a
              key={target.id}
              href={target.url}
              target="_blank"
              rel="noreferrer"
              data-testid={`external-dock-${target.id}`}
              onClick={() => void launchExternal(target)}
              className={cn(
                'inline-flex min-h-[32px] items-center justify-between gap-1.5 rounded-locus-sm border px-2.5 text-[11px] font-medium whitespace-nowrap transition',
                isRecent
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]',
              )}
            >
              <span>{target.name}</span>
              {isRecent ? (
                <Check className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              ) : (
                <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-60" aria-hidden="true" />
              )}
            </a>
          );
        })}
      </div>
    </div>
  );
}
