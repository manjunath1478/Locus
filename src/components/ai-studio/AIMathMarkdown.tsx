import { Children, isValidElement, useState, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { Check, Copy, Play } from 'lucide-react';
import { ArtifactCard } from '@/components/ai/chat/ArtifactCard';
import { VisualArtifactRenderer } from '@/components/ai/VisualArtifactRenderer';
import { chartData, Quiz, quizData } from '@/components/ai/chat/InteractiveBlocks';
import { classifyVisualBlock, splitInlineSvg } from '@/features/ai-playground/playgroundUtils';
import { queueSnippet } from '@/lib/lumi/codeBridge';
import { prepareRoute } from '@/lib/lumi/navigation';
import 'katex/dist/katex.min.css';

const LATEX_CMD_RE =
  /\\(?:overline|bar|underline|hat|tilde|vec|oplus|otimes|odot|cdot|times|div|pm|mp|frac|dfrac|tfrac|sqrt|sum|prod|int|oint|lim|log|ln|sin|cos|tan|alpha|beta|gamma|delta|epsilon|theta|lambda|mu|pi|sigma|omega|Sigma|Delta|Omega|Theta|leq|geq|neq|approx|equiv|propto|to|rightarrow|leftarrow|Rightarrow|Leftrightarrow|in|notin|subset|subseteq|cup|cap|neg|land|lor|forall|exists|text|mathbf|mathrm|mathcal|dots|cdots|ldots)\b|[A-Za-z0-9)]\s*(?:\^|\_)\s*(?:\{[^}]+\}|[A-Za-z0-9])/;

const MATH_SAFE_SCHEMA = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), ['className']],
    span: [...(defaultSchema.attributes?.span ?? []), ['className']],
    div: [...(defaultSchema.attributes?.div ?? []), ['className']],
  },
};

/**
 * Normalizes LaTeX delimiters before remark-math parses:
 * - Preserves fenced code blocks and inline code spans untouched
 * - Converts `\[...\]` -> `$$...$$` and `\(...\)` -> `$...$`
 * - Wraps parenthesized LaTeX expressions like `(Y = \overline{A \oplus B})` -> `$Y = \overline{A \oplus B}$`
 */
export function normalizeLatexDelimiters(markdown: string): string {
  if (!markdown) return '';
  // Split around fenced code blocks and inline code spans
  const segments = markdown.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg; // Code block / inline code untouched

      // Convert \[ ... \] -> $$ ... $$
      let text = seg.replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => {
        return `\n$$\n${inner.trim()}\n$$\n`;
      });

      // Convert \( ... \) -> $ ... $
      text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => {
        return `$${inner.trim()}$`;
      });

      // Auto-wrap parenthesized math with LaTeX commands when not already inside $...$
      // Skip already delimited math segments
      const mathSegments = text.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$)/g);
      return mathSegments
        .map((part, pIdx) => {
          if (pIdx % 2 === 1) return part;
          // Handle standalone `[ ... \cmd ... ]` display math lines
          let updated = part.replace(
            /(^|\n)\[\s*([^\[\]\n]*\\(?:overline|frac|sum|int|sqrt|oplus|rightarrow|Rightarrow|equiv|cdot)[^\[\]\n]*)\s*\](?=\s*(?:\n|$))/g,
            (_m, lead: string, expr: string) => `${lead}$$\n${expr.trim()}\n$$`,
          );
          // Handle `(Y = \overline{A \oplus B} = AB + \bar{A}\bar{B})`
          updated = updated.replace(
            /\(([^()\n]*(?:\([^()\n]*\)[^()\n]*)*)\)/g,
            (full, inner: string) => {
              if (!LATEX_CMD_RE.test(inner)) return full;
              if (inner.includes('$')) return full;
              return `$${inner.trim()}$`;
            },
          );
          return updated;
        })
        .join('');
    })
    .join('');
}

function CodeBlockCard({
  language,
  code,
  onSendToLocus,
  onExplainNode,
}: {
  language?: string;
  code: string;
  onSendToLocus?: (target: 'Task' | 'Notes' | 'Flashcards', content: string) => void;
  onExplainNode?: (prompt: string) => void;
}) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const visualKind = classifyVisualBlock(language, code);
  if (
    visualKind === 'locus-graph' ||
    visualKind === 'locus-chart' ||
    visualKind === 'locus-interactive' ||
    visualKind === 'mermaid'
  ) {
    return (
      <VisualArtifactRenderer
        kind={visualKind}
        code={code}
        onSendToLocus={onSendToLocus}
        onExplainNode={onExplainNode}
      />
    );
  }
  if (visualKind === 'svg') {
    return (
      <ArtifactCard
        kind="svg"
        title="Vector Diagram"
        language="svg"
        code={code}
        onSendToLocus={onSendToLocus}
      />
    );
  }

  const isJson = !language || language === 'json';
  if (language === 'quiz' || (isJson && quizData(code).length)) return <Quiz code={code} />;
  if (language === 'chart' || (isJson && chartData(code))) {
    return <ArtifactCard kind="chart" title="Chart" language="json" code={code} />;
  }

  const runnable = /^(c|cpp|c\+\+|py|python|js|javascript|ts|typescript|sql|html|java)$/i.test(
    language ?? '',
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-locus-md border border-slate-200/80 bg-[#F5F5F7] dark:border-white/[0.08] dark:bg-[#0B0C10]">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-3 py-1.5 text-[11px] dark:border-white/[0.08]">
        <span className="rounded-locus-xs bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          {language || 'code'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] dark:border-white/[0.08] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {runnable && (
            <button
              type="button"
              onClick={() => {
                queueSnippet(language || 'python', code);
                prepareRoute('/code-studio');
                void navigate({ to: '/code-studio' });
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary)] px-2.5 py-0.5 text-[10.5px] font-semibold text-white transition hover:opacity-90 outline-none focus-visible:ring-1 focus-visible:ring-white"
            >
              <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              <span>Run in Code Studio</span>
            </button>
          )}
        </div>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-[#0F172A] dark:text-[#F5F5F7]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export interface AIMathMarkdownProps {
  content: string;
  isStreaming?: boolean;
  onSendToLocus?: (target: 'Task' | 'Notes' | 'Flashcards', content: string) => void;
  onExplainNode?: (prompt: string) => void;
}

export function AIMathMarkdown({
  content,
  isStreaming = false,
  onSendToLocus,
  onExplainNode,
}: AIMathMarkdownProps) {
  const normalized = normalizeLatexDelimiters(content);
  const chunks = splitInlineSvg(normalized);

  return (
    <div className="min-w-0 text-[14.5px] leading-[1.7] text-[var(--text-primary)] [&_a]:text-[var(--accent-primary)] [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--accent-primary)] [&_blockquote]:pl-4 [&_blockquote]:text-[var(--text-secondary)] [&_code:not(pre_code)]:rounded-locus-xs [&_code:not(pre_code)]:bg-[var(--bg-pill-track)] [&_code:not(pre_code)]:px-1.5 [&_code:not(pre_code)]:py-0.5 [&_code:not(pre_code)]:font-mono [&_code:not(pre_code)]:text-[0.88em] [&_li]:ml-5 [&_ol]:list-decimal [&_p]:my-2.5 [&_ul]:list-disc [&_.katex-display]:my-3 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1">
      {chunks.map((chunk, index) =>
        chunk.kind === 'svg' ? (
          <ArtifactCard
            key={index}
            kind="svg"
            title="Vector Diagram"
            language="svg"
            code={chunk.text}
            onSendToLocus={onSendToLocus}
          />
        ) : (
          <ReactMarkdown
            key={index}
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[
              [rehypeSanitize, MATH_SAFE_SCHEMA],
              [rehypeKatex, { throwOnError: false, strict: false }] as never,
            ]}
            components={{
              pre: ({ children }) => {
                const child = Children.toArray(children)[0];
                if (isValidElement(child) && child.type === 'code') {
                  const props = child.props as { className?: string; children?: ReactNode };
                  const codeText = String(props.children ?? '').replace(/\n$/, '');
                  const language = /language-([\w+-]+)/.exec(props.className ?? '')?.[1]?.toLowerCase();
                  return (
                    <CodeBlockCard
                      language={language}
                      code={codeText}
                      onSendToLocus={onSendToLocus}
                      onExplainNode={onExplainNode}
                    />
                  );
                }
                return <pre>{children}</pre>;
              },
              table: ({ children }) => (
                <div className="my-3 w-full overflow-x-auto rounded-locus-sm border border-slate-200/80 dark:border-white/[0.08]">
                  <table className="w-full border-collapse text-left text-xs sm:text-sm">
                    {children}
                  </table>
                </div>
              ),
              thead: ({ children }) => (
                <thead className="sticky top-0 bg-[#F5F5F7] text-[var(--text-primary)] dark:bg-[#141519]">
                  {children}
                </thead>
              ),
              th: ({ children }) => (
                <th className="border-b border-slate-200/80 px-3 py-2 font-semibold dark:border-white/[0.08]">
                  {children}
                </th>
              ),
              td: ({ children }) => (
                <td className="border-b border-slate-200/60 px-3 py-2 dark:border-white/[0.06]">
                  {children}
                </td>
              ),
              h1: ({ children }) => (
                <h1 className="my-3.5 font-display text-xl font-semibold tracking-tight">{children}</h1>
              ),
              h2: ({ children }) => (
                <h2 className="my-3 font-display text-lg font-semibold tracking-tight">{children}</h2>
              ),
              h3: ({ children }) => (
                <h3 className="my-2.5 font-display text-base font-semibold">{children}</h3>
              ),
            }}
          >
            {chunk.text}
          </ReactMarkdown>
        ),
      )}
      {isStreaming && (
        <span
          aria-hidden="true"
          className="ml-1 inline-block h-[1.05em] w-[2px] animate-pulse bg-amber-400 align-middle"
        />
      )}
    </div>
  );
}
