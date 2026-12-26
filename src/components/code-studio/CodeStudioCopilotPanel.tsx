import { useEffect, useRef, useState } from 'react';
import { Bug, Check, Eye, RotateCcw, Sparkles, Table2, Wrench, X } from 'lucide-react';
import { ChatComposer } from '@/components/ai/chat/ChatComposer';
import { StreamingMessage } from '@/components/ai/chat/StreamingMessage';
import { useRafStreamBuffer } from '@/components/ai/chat/useRafStreamBuffer';
import { AITransparencyPill } from '@/components/ai/AITransparencyPill';
import { AiStreamAbortedError, streamAiDetailed, type AiMessage } from '@/lib/ai/client';
import { CODE_COPILOT_PROMPTS } from '@/lib/ai/prompts';
import { cn } from '@/lib/utils';

export function extractFirstCodeBlock(markdown: string): string | null {
  const match = /```[\w+-]*\n([\s\S]*?)```/.exec(markdown);
  return match ? match[1].replace(/\n$/, '') : null;
}

export interface DiffLine {
  kind: 'same' | 'remove' | 'add';
  text: string;
}

export function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const max = Math.max(a.length, b.length);
  const diff: DiffLine[] = [];
  for (let i = 0; i < max; i += 1) {
    const left = a[i];
    const right = b[i];
    if (left === right && left !== undefined) {
      diff.push({ kind: 'same', text: left });
    } else {
      if (left !== undefined) diff.push({ kind: 'remove', text: left });
      if (right !== undefined) diff.push({ kind: 'add', text: right });
    }
  }
  return diff;
}

interface CopilotTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  stopped?: boolean;
  proposedCode?: string | null;
}

export interface CodeStudioCopilotPanelProps {
  filePath: string;
  language: string;
  code: string;
  stderr?: string;
  onApplyCode: (nextCode: string) => void;
  onClose: () => void;
}

export function CodeStudioCopilotPanel({
  filePath,
  language,
  code,
  stderr,
  onApplyCode,
  onClose,
}: CodeStudioCopilotPanelProps) {
  const [turns, setTurns] = useState<CopilotTurn[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [modelUsed, setModelUsed] = useState<string | undefined>(undefined);
  const [diffPreviewCode, setDiffPreviewCode] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  const { streamingContent, streamingThinking, appendContent, appendThinking, reset } =
    useRafStreamBuffer();

  const lineCount = code.split('\n').length;

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const raf = window.requestAnimationFrame(() => {
      const node = scrollRef.current;
      if (node && stickToBottomRef.current) node.scrollTop = node.scrollHeight;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [turns.length, streamingContent, streamingThinking, sending]);

  const runAction = async (
    label: string,
    systemPrompt: string,
    userInstruction: string,
    isFix = false,
  ) => {
    if (sending) return;
    const userTurn: CopilotTurn = { id: crypto.randomUUID(), role: 'user', content: label };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setSending(true);
    setDiffPreviewCode(null);
    reset();
    setModelUsed(undefined);
    const controller = new AbortController();
    abortRef.current = controller;

    const codeContext = [
      `File: ${filePath} (${language}, ${lineCount} lines)`,
      stderr?.trim() ? `Compiler / Runtime Error:\n${stderr.trim().slice(0, 1500)}` : '',
      `Code:\n\`\`\`${language}\n${code.slice(0, 8000)}\n\`\`\``,
      userInstruction,
    ]
      .filter(Boolean)
      .join('\n\n');

    const messages: AiMessage[] = [
      { role: 'system', content: systemPrompt },
      ...turns.map((t) => ({ role: t.role, content: t.content })),
      { role: 'user', content: codeContext },
    ];

    try {
      const result = await streamAiDetailed(messages, {
        signal: controller.signal,
        onModelUsed: (m) => setModelUsed(m),
        onThinkingToken: (t) => appendThinking(t),
        onToken: (t) => appendContent(t),
      });
      const proposed = isFix ? extractFirstCodeBlock(result.content) : null;
      if (proposed) setDiffPreviewCode(proposed);
      setTurns((curr) => [
        ...curr,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: result.content,
          thinking: result.thinking || undefined,
          proposedCode: proposed,
        },
      ]);
    } catch (error) {
      if (error instanceof AiStreamAbortedError || controller.signal.aborted) {
        const partial = error instanceof AiStreamAbortedError ? error.partialContent : streamingContent;
        setTurns((curr) => [
          ...curr,
          { id: crypto.randomUUID(), role: 'assistant', content: partial, stopped: true },
        ]);
      } else {
        setTurns((curr) => [
          ...curr,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: error instanceof Error ? error.message : 'Code Copilot could not respond.',
          },
        ]);
      }
    } finally {
      abortRef.current = null;
      setSending(false);
      reset();
    }
  };

  const applyProposedFix = (nextCode: string) => {
    setUndoSnapshot(code);
    onApplyCode(nextCode);
    setDiffPreviewCode(null);
  };

  const undoAppliedFix = () => {
    if (undoSnapshot === null) return;
    onApplyCode(undoSnapshot);
    setUndoSnapshot(null);
  };

  const diffLines = diffPreviewCode ? computeLineDiff(code, diffPreviewCode) : [];

  return (
    <aside
      data-testid="code-studio-copilot-panel"
      className="flex h-full w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] md:w-[380px] lg:w-[420px]"
    >
      <header className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-[var(--accent-primary)]" />
          <span className="text-xs font-semibold">Code Studio Copilot</span>
        </div>
        <div className="flex items-center gap-1.5">
          {undoSnapshot !== null && (
            <button
              type="button"
              onClick={undoAppliedFix}
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-600"
            >
              <RotateCcw size={11} /> Undo Fix
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Code Copilot"
            className="rounded-locus-sm p-1 text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <X size={15} />
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] px-3 py-2">
        <button
          type="button"
          disabled={sending}
          onClick={() =>
            void runAction(
              'Explain Error',
              CODE_COPILOT_PROMPTS.explainError,
              'Diagnose any error or potential bug in this file.',
            )
          }
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--accent-border)] disabled:opacity-40"
        >
          <Bug size={12} /> Explain Error
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() =>
            void runAction(
              'Suggest Fix',
              CODE_COPILOT_PROMPTS.suggestFix,
              'Provide a corrected version of this file inside a fenced code block.',
              true,
            )
          }
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--accent-border)] disabled:opacity-40"
        >
          <Wrench size={12} /> Suggest Fix
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() =>
            void runAction(
              'Dry-Run Trace',
              CODE_COPILOT_PROMPTS.dryRunTrace,
              'Generate an Auto Dry-Run Trace Table with a representative input.',
            )
          }
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--accent-border)] disabled:opacity-40"
        >
          <Table2 size={12} /> Dry-Run Trace
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() =>
            void runAction(
              'Viva & Edge Cases',
              CODE_COPILOT_PROMPTS.vivaAndEdgeCases,
              'Generate 3 tricky edge cases and 3 likely lab viva questions with concise answers.',
            )
          }
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--accent-border)] disabled:opacity-40"
        >
          <Eye size={12} /> Viva &amp; Edge Cases
        </button>
      </div>

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const node = e.currentTarget;
          stickToBottomRef.current =
            node.scrollHeight - node.scrollTop - node.clientHeight < 64;
        }}
        className="min-h-0 flex-1 overflow-y-auto [overflow-anchor:none] px-3.5 py-3"
      >
        {turns.length === 0 && !sending && (
          <p className="py-8 text-center text-xs text-[var(--text-muted)]">
            Pick an action above or ask about <span className="font-mono">{filePath}</span>.
          </p>
        )}

        {turns.map((turn) => (
          <div key={turn.id}>
            <StreamingMessage
              id={turn.id}
              role={turn.role}
              content={turn.content}
              thinking={turn.thinking}
              stopped={turn.stopped}
            />
            {turn.proposedCode && diffPreviewCode === turn.proposedCode && (
              <div
                data-testid="copilot-diff-preview"
                className="mb-4 overflow-hidden rounded-locus-md border border-[var(--accent-border)] bg-[var(--bg-surface)]"
              >
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2 text-xs">
                  <span className="font-semibold">Diff Preview · {filePath}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDiffPreviewCode(null)}
                      className="rounded-locus-sm px-2 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)]"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={() => applyProposedFix(turn.proposedCode!)}
                      className="inline-flex items-center gap-1 rounded-locus-sm bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      <Check size={12} /> Apply Fix
                    </button>
                  </div>
                </div>
                <pre className="max-h-56 overflow-auto p-3 font-mono text-[11px] leading-relaxed">
                  {diffLines.map((line, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        'px-1.5',
                        line.kind === 'add' && 'bg-emerald-500/15 text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300',
                        line.kind === 'remove' && 'bg-rose-500/15 text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300',
                      )}
                    >
                      {line.kind === 'add' ? '+ ' : line.kind === 'remove' ? '- ' : '  '}
                      {line.text}
                    </div>
                  ))}
                </pre>
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div>
            <AITransparencyPill
              className="mb-2"
              steps={[{ label: `Inspecting ${filePath}`, status: 'running' }]}
              contextChips={[`${filePath} lines 1–${lineCount}`, ...(stderr?.trim() ? ['Runtime stderr'] : [])]}
              executionMode={modelUsed?.includes('gemma') ? 'cloud-fallback-model' : 'cloud'}
              modelLabel={modelUsed}
            />
            <StreamingMessage
              id="copilot-streaming"
              role="assistant"
              content={streamingContent}
              thinking={streamingThinking}
              isStreaming={true}
              isThinking={!streamingContent}
            />
          </div>
        )}
      </div>

      <div className="border-t border-[var(--border-subtle)] p-2.5">
        <ChatComposer
          value={input}
          onChange={setInput}
          onSend={() => {
            const q = input.trim();
            if (!q) return;
            setInput('');
            void runAction(q, CODE_COPILOT_PROMPTS.explainError, q, /fix|correct|rewrite/i.test(q));
          }}
          onStop={() => abortRef.current?.abort('user-stop')}
          sending={sending}
          placeholder={`Ask about ${filePath}…`}
        />
      </div>
    </aside>
  );
}
