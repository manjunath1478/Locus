import { useEffect, useId, useRef, useState } from 'react';
import { Check, Code2, Copy, Eye, Minus, Plus, RotateCcw } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import DOMPurify from 'dompurify';

/**
 * Auto-sanitizes common LLM Mermaid quirks (stray fences, unquoted parentheses/colons in node labels)
 * so AI-generated flowcharts render reliably without syntax failures.
 */
function sanitizeMermaidCode(rawCode: string): string {
  const stripped = rawCode
    .replace(/^```(?:mermaid)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  // Auto-quote bracket labels containing parentheses, colons, or slashes: A[Step 1 (Init)] -> A["Step 1 (Init)"]
  return stripped.replace(
    /(\b[A-Za-z0-9_-]+)\[([^\]"\n]*[():/][^\]"\n]*)\]/g,
    (_m, id: string, label: string) => `${id}["${label.replace(/"/g, "'")}"]`,
  );
}

export function MermaidBlock({ code }: { code: string }) {
  const theme = useThemeStore((s) =>
    s.colorMode === 'extra-dark' ? 'dark' : 'default',
  );
  const [raw, toggle] = useState(false);
  const [visible, show] = useState(false);
  const [svg, render] = useState('');
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);

  const host = useRef<HTMLDivElement>(null);
  const id = useId().replace(/[^a-z0-9]/gi, '');

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const o = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) show(true);
    });
    o.observe(el);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || raw) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const { default: m } = await import('mermaid');
        if (!live) return;
        const cleanCode = sanitizeMermaidCode(code);
        m.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme,
          htmlLabels: false,
          flowchart: {
            htmlLabels: false,
            curve: 'basis',
          },
          suppressErrorRendering: true,
        } as Parameters<typeof m.initialize>[0]);
        await m.parse(cleanCode);
        const result = await m.render('diagram' + id + Date.now(), cleanCode);
        if (live) {
          render(
            DOMPurify.sanitize(result.svg, {
              USE_PROFILES: { svg: true, svgFilters: true },
              FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
              FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus'],
            }),
          );
          setError('');
        }
      } catch {
        if (live) setError('Diagram syntax incomplete — toggle Code to inspect.');
      }
    }, 120);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [code, theme, visible, raw, id]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      contentEditable={false}
      data-testid="mermaid-flowchart-card"
      className="my-2.5 max-w-full overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80"
      ref={host}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 px-3 py-1.5 text-[11px]">
        <span className="font-mono font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          Flowchart
        </span>
        <div className="flex items-center gap-1">
          {!raw && !error && (
            <>
              <button
                type="button"
                aria-label="Zoom out diagram"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <Minus size={12} />
              </button>
              <span className="min-w-[38px] text-center font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in diagram"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <Plus size={12} />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  aria-label="Reset zoom"
                  onClick={() => setZoom(1)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw size={11} />
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            {copied ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={() => toggle(!raw)}
            className="inline-flex h-6 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-medium text-[var(--accent-primary)] transition hover:border-[var(--accent-border)]"
          >
            {raw ? <Eye size={11} /> : <Code2 size={11} />}
            <span>{raw ? 'Diagram' : 'Code'}</span>
          </button>
        </div>
      </div>

      <div className="max-h-[420px] overflow-auto p-3">
        {raw ? (
          <pre className="font-mono text-xs whitespace-pre-wrap text-[var(--text-secondary)]">{code}</pre>
        ) : error ? (
          <p className="py-2 text-xs text-amber-600 dark:text-amber-300">{error}</p>
        ) : (
          <div
            style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
            className="transition-transform duration-150"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}
      </div>
    </div>
  );
}
