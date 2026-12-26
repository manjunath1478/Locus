import { Chart } from './InteractiveBlocks';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import DOMPurify from 'dompurify';
import { Check, Code2, Copy, Download, Eye, Maximize2, Send, Table2, X } from 'lucide-react';
import { MermaidBlock } from '@/components/library/MermaidBlock';
import { cn } from '@/lib/utils';

export type ArtifactKind = 'chart' | 'mermaid' | 'svg' | 'code' | 'table' | 'cheatsheet';

export interface ArtifactCardProps {
  kind: ArtifactKind;
  title: string;
  language?: string;
  code: string;
  onSendToLocus?: (target: 'Task' | 'Notes' | 'Flashcards', content: string) => void;
  className?: string;
}

function downloadBlob(filename: string, content: string | Blob, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function extensionFor(kind: ArtifactKind, language?: string): string {
  if (kind === 'chart') return 'json';
  if (kind === 'svg') return 'svg';
  if (kind === 'mermaid') return 'mmd';
  if (kind === 'table' || kind === 'cheatsheet') return 'md';
  const lang = (language ?? '').toLowerCase();
  const map: Record<string, string> = {
    python: 'py',
    py: 'py',
    javascript: 'js',
    js: 'js',
    typescript: 'ts',
    ts: 'ts',
    tsx: 'tsx',
    jsx: 'jsx',
    cpp: 'cpp',
    'c++': 'cpp',
    c: 'c',
    java: 'java',
    sql: 'sql',
    html: 'html',
    css: 'css',
    json: 'json',
    bash: 'sh',
    sh: 'sh',
  };
  return map[lang] ?? 'txt';
}

export function ArtifactCard({
  kind,
  title,
  language,
  code,
  onSendToLocus,
  className,
}: ArtifactCardProps) {
  const isVisual = kind === 'chart' || kind === 'mermaid' || kind === 'svg';
  const [tab, setTab] = useState<'preview' | 'source'>(isVisual ? 'preview' : 'source');
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [locusOpen, setLocusOpen] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  const sanitizedSvg =
    kind === 'svg'
      ? DOMPurify.sanitize(code, {
          USE_PROFILES: { svg: true, svgFilters: true },
          FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
          FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus'],
        })
      : '';

  const handleCopy = async () => {
    const text = kind === 'svg' ? sanitizedSvg : code;
    await navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadSource = () => {
    const ext = extensionFor(kind, language);
    const mime = kind === 'svg' ? 'image/svg+xml' : 'text/plain;charset=utf-8';
    downloadBlob(`locus-${kind}.${ext}`, kind === 'svg' ? sanitizedSvg : code, mime);
  };

  const handleDownloadPng = async () => {
    const svgEl = previewRef.current?.querySelector('svg');
    if (!svgEl) {
      handleDownloadSource();
      return;
    }
    try {
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(svgEl);
      const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(img.width * 2, 800);
        canvas.height = Math.max(img.height * 2, 450);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((pngBlob) => {
            if (pngBlob) downloadBlob(`locus-${kind}.png`, pngBlob);
            URL.revokeObjectURL(url);
          }, 'image/png');
        } else {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        handleDownloadSource();
      };
      img.src = url;
    } catch {
      handleDownloadSource();
    }
  };

  const body = (
    <div ref={previewRef} className="max-w-full overflow-x-auto">
      {isVisual && tab === 'preview' ? (
        <div className="p-3">
          {kind === 'chart' ? (
            <Chart code={code} />
          ) : kind === 'svg' ? (
            <div
              className="flex justify-center"
              dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
            />
          ) : (
            <MermaidBlock code={code} />
          )}
        </div>
      ) : (
        <pre className="max-h-[420px] overflow-auto p-4 font-mono text-[13px] leading-relaxed text-[var(--text-primary)]">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );

  const Icon = kind === 'table' ? Table2 : isVisual ? Eye : Code2;

  return (
    <>
      <div
        data-testid="artifact-card"
        className={cn(
          'my-3.5 overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm',
          className,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid size-6 shrink-0 place-items-center rounded-locus-sm bg-[var(--bg-pill-track)] text-[var(--text-secondary)]">
              <Icon size={13} />
            </span>
            <span className="truncate text-xs font-medium text-[var(--text-primary)]">{title}</span>
            {language && (
              <span className="rounded-locus-xs bg-[var(--bg-pill-track)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                {language}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {isVisual && (
              <div
                role="tablist"
                aria-label="Artifact view"
                className="mr-1 inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'preview'}
                  onClick={() => setTab('preview')}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition',
                    tab === 'preview'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  Preview
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'source'}
                  onClick={() => setTab('source')}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition',
                    tab === 'source'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  Source
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label="Copy artifact"
              title="Copy"
              className="inline-flex items-center gap-1 rounded-locus-sm px-2 py-1 text-[11px] text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
            >
              {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={isVisual ? () => void handleDownloadPng() : handleDownloadSource}
              aria-label="Download artifact"
              title={isVisual ? 'Download PNG' : 'Download file'}
              className="rounded-locus-sm p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
            >
              <Download size={13} />
            </button>

            {isVisual && (
              <button
                type="button"
                onClick={handleDownloadSource}
                aria-label={
                  kind === 'chart' ? 'Download chart JSON' : 'Download SVG or Mermaid source'
                }
                title={
                  kind === 'chart'
                    ? 'Download .json'
                    : kind === 'svg'
                      ? 'Download .svg'
                      : 'Download .mmd'
                }
                className="rounded-locus-sm px-1.5 py-1 font-mono text-[10px] text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                .{extensionFor(kind, language)}
              </button>
            )}

            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Expand artifact fullscreen"
              title="Expand"
              className="rounded-locus-sm p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
            >
              <Maximize2 size={13} />
            </button>

            {onSendToLocus && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setLocusOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-locus-sm px-2 py-1 text-[11px] font-medium text-[var(--accent-primary)] transition hover:bg-[var(--accent-soft)]"
                >
                  <Send size={11} />
                  <span className="hidden sm:inline">LOCUS</span>
                </button>
                {locusOpen && (
                  <div className="absolute right-0 top-full z-30 mt-1 w-32 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 shadow-xl">
                    {(['Notes', 'Flashcards', 'Task'] as const).map((target) => (
                      <button
                        key={target}
                        type="button"
                        onClick={() => {
                          setLocusOpen(false);
                          onSendToLocus(target, isVisual ? `\`\`\`${kind}\n${code}\n\`\`\`` : code);
                        }}
                        className="block w-full rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                      >
                        {target}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {body}
      </div>

      {fullscreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4"
            onClick={() => setFullscreen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-locus-lg"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3">
                <span className="text-sm font-semibold text-[var(--text-primary)]">{title}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="rounded-locus-sm px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)]"
                  >
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullscreen(false)}
                    aria-label="Close fullscreen artifact"
                    className="rounded-locus-sm p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)]"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-auto p-4">{body}</div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
