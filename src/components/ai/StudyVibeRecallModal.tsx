import {ShareButton} from '@/components/power/StudyShare'
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Sparkles, Target, X } from 'lucide-react';
import { LiquidGlassSurface } from '@/components/ui/LiquidGlassSurface';
import { StreamingMessage } from '@/components/ai/chat/StreamingMessage';
import { useRafStreamBuffer } from '@/components/ai/chat/useRafStreamBuffer';
import { AITransparencyPill } from '@/components/ai/AITransparencyPill';
import { AiStreamAbortedError, streamAiDetailed } from '@/lib/ai/client';
import { saveToLibraryNote, toastSaveToLocusResult } from '@/lib/ai/saveToLocusTools';
import { STUDY_VIBE_PROMPTS } from '@/lib/ai/prompts';

export interface StudyVibeRecallModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  initialMode?: 'drill' | 'cheatsheet';
  weakTopics: string[];
  sourceText?: string;
  sourceTitle?: string;
}

export function StudyVibeRecallModal({
  open,
  onClose,
  workspaceId,
  initialMode = 'drill',
  weakTopics,
  sourceText = '',
  sourceTitle = 'Exam Revision',
}: StudyVibeRecallModalProps) {
  const [mode, setMode] = useState<'drill' | 'cheatsheet'>(initialMode);
  const [topicInput, setTopicInput] = useState(sourceText);
  const [output, setOutput] = useState('');
  const [thinking, setThinking] = useState('');
  const [sending, setSending] = useState(false);
  const [modelUsed, setModelUsed] = useState<string | undefined>(undefined);
  const abortRef = useRef<AbortController | null>(null);
  const { streamingContent, streamingThinking, appendContent, appendThinking, reset } =
    useRafStreamBuffer();

  if (!open) return null;

  const generate = async (selectedMode: 'drill' | 'cheatsheet') => {
    if (sending) return;
    setMode(selectedMode);
    setOutput('');
    setThinking('');
    reset();
    setSending(true);
    setModelUsed(undefined);
    const controller = new AbortController();
    abortRef.current = controller;

    const systemPrompt =
      selectedMode === 'drill'
        ? STUDY_VIBE_PROMPTS.weakSpotDrill
        : STUDY_VIBE_PROMPTS.examCheatSheet;

    const userPrompt =
      selectedMode === 'drill'
        ? `Weak / low-confidence topics:\n${weakTopics.length ? weakTopics.join('\n') : topicInput || sourceTitle}`
        : `Generate an Exam Cheat Sheet for "${sourceTitle}":\n\n${(topicInput || weakTopics.join('\n') || sourceTitle).slice(0, 7000)}`;

    try {
      const res = await streamAiDetailed(
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        {
          signal: controller.signal,
          onModelUsed: (m) => setModelUsed(m),
          onThinkingToken: (t) => appendThinking(t),
          onToken: (t) => appendContent(t),
        },
      );
      setOutput(res.content);
      setThinking(res.thinking);
    } catch (err) {
      if (err instanceof AiStreamAbortedError || controller.signal.aborted) {
        setOutput(err instanceof AiStreamAbortedError ? err.partialContent : streamingContent);
      } else {
        setOutput(err instanceof Error ? err.message : 'Could not generate study material.');
      }
    } finally {
      abortRef.current = null;
      setSending(false);
      reset();
    }
  };

  const saveCheatSheetToNotes = async () => {
    if (!output.trim()) return;
    const res = await saveToLibraryNote({
      workspaceId,
      title: `${sourceTitle} · Cheat Sheet`,
      content: output,
    });
    toastSaveToLocusResult(res);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 p-3"
      onClick={onClose}
    >
      <LiquidGlassSurface
        role="dialog"
        aria-modal="true"
        aria-label="StudyVibe Active Recall"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-locus-lg text-[var(--text-primary)]"
      >
        <header className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-[var(--accent-primary)]" />
            <h2 className="text-sm font-semibold">StudyVibe Active Recall &amp; Exam Mode</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-locus-sm p-1 text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)]"
          >
            <X size={16} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={sending}
              onClick={() => void generate('drill')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-primary)] disabled:opacity-40"
            >
              <Target size={13} /> Weak-Spot Adaptive Drill (5 Qs)
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => void generate('cheatsheet')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium hover:border-[var(--accent-border)] disabled:opacity-40"
            >
              <BookOpen size={13} /> 1-Click Exam Cheat Sheet
            </button>
            {sending && (
              <button
                type="button"
                onClick={() => abortRef.current?.abort('user-stop')}
                className="rounded-full border border-rose-500/30 px-3 py-1.5 text-xs text-rose-500"
              >
                Stop
              </button>
            )}
          </div>

          <textarea
            rows={3}
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            placeholder="Optional: paste module notes, syllabus units, or topics for the Cheat Sheet / Drill..."
            className="w-full rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs outline-none placeholder:text-[var(--text-muted)]"
          />

          {(sending || output) && (
            <div className="space-y-3">
              <AITransparencyPill
                steps={[
                  {
                    label: mode === 'drill' ? 'Reading weak flashcards & misses' : 'Compressing module into cheat sheet',
                    status: sending ? 'running' : 'done',
                  },
                ]}
                contextChips={[
                  ...(weakTopics.length ? [`${weakTopics.length} weak items`] : []),
                  sourceTitle,
                ]}
                executionMode={modelUsed?.includes('gemma') ? 'cloud-fallback-model' : 'cloud'}
                modelLabel={modelUsed}
              />
              <StreamingMessage
                id="studyvibe-recall-output"
                role="assistant"
                content={sending ? streamingContent : output}
                thinking={sending ? streamingThinking : thinking}
                isStreaming={sending}
                isThinking={sending && !streamingContent}
              />
              {!sending&&output&&mode==='cheatsheet'&&<ShareButton title={sourceTitle} content={output} kind="Cheat sheet"/>}
              {!sending && output && mode === 'cheatsheet' && (
                <button
                  type="button"
                  onClick={() => void saveCheatSheetToNotes()}
                  className="rounded-locus-sm bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-semibold text-white transition active:scale-[0.97]"
                >
                  Save Cheat Sheet to Library Notes
                </button>
              )}
            </div>
          )}
        </div>
      </LiquidGlassSurface>
    </div>,
    document.body,
  );
}
