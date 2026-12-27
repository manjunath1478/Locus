import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  BookOpen,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  CornerDownRight,
  FileText,
  GitBranch,
  Layers,
  ListChecks,
  PanelRightOpen,
  Pencil,
  RotateCcw,
  Sparkles,
  Table2,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ThinkingAccordion } from '@/components/ai/chat/ThinkingAccordion';
import { STUDIO_LANE_OPTIONS, type StudioLaneId } from '@/components/ai-studio/AIComposer';
import { AIMathMarkdown } from '@/components/ai-studio/AIMathMarkdown';
import {
  extractMessageArtifact,
  type MessageBranchSiblingInfo,
} from '@/features/ai-playground/playgroundUtils';
import { cancelVoice, sanitizeForSpeech, speakCascade } from '@/lib/lumi/voiceEngine';
import { useLumiPreferencesStore } from '@/stores/lumiPreferencesStore';

export interface AIMessageCardProps {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinking?: string;
  isStreaming?: boolean;
  isThinking?: boolean;
  thinkingDurationMs?: number;
  stopped?: boolean;
  images?: string[];
  attachmentNames?: string[];
  followUpChips?: string[];
  isLatestAssistant?: boolean;
  savingToLocus?: boolean;
  siblingInfo?: MessageBranchSiblingInfo;
  onSelectBranch?: (messageId: string) => void;
  onCopy?: (text: string) => void;
  onRegenerate?: (overrideLane?: StudioLaneId) => void;
  onEditResend?: (newContent: string) => void;
  onOpenInCanvas?: (title: string, content: string) => void;
  onSendToLocus?: (
    target: 'Task' | 'Notes' | 'Flashcards' | 'Revision',
    content?: string,
  ) => void;
  onSelectFollowUp?: (prompt: string) => void;
}

function deriveCanvasTitle(content: string): string {
  const firstHeading = /^#+\s+(.+)$/m.exec(content)?.[1];
  if (firstHeading) return firstHeading.replace(/[*_`]/g, '').trim().slice(0, 60);
  const firstLine = content.split('\n').find((l) => l.trim().length > 0) ?? 'Study Note';
  return firstLine.replace(/[*_`#>-]/g, '').trim().slice(0, 48) || 'Study Note';
}

export function AIMessageCard({
  id,
  role,
  content,
  thinking = '',
  isStreaming = false,
  isThinking = false,
  thinkingDurationMs,
  stopped = false,
  images = [],
  attachmentNames = [],
  followUpChips = [],
  isLatestAssistant = false,
  savingToLocus = false,
  siblingInfo,
  onSelectBranch,
  onCopy,
  onRegenerate,
  onEditResend,
  onOpenInCanvas,
  onSendToLocus,
  onSelectFollowUp,
}: AIMessageCardProps) {
  const reducedMotion = useReducedMotion();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(content);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [retryModelOpen, setRetryModelOpen] = useState(false);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const [streamStageIdx, setStreamStageIdx] = useState(0);

  const STREAM_STAGES = [
    'Reading your study context…',
    'Structuring explanation…',
    'Drafting response…',
  ] as const;

  useEffect(() => {
    if (!(isStreaming && !isThinking && !content)) {
      setStreamStageIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setStreamStageIdx((prev) => (prev + 1) % STREAM_STAGES.length);
    }, 1800);
    return () => window.clearInterval(timer);
  }, [isStreaming, isThinking, content]);

  const detectedArtifact =
    role === 'assistant' && !isStreaming ? extractMessageArtifact(content) : null;

  const branchStepper =
    siblingInfo && siblingInfo.total > 1 && onSelectBranch ? (
      <div
        data-testid="branch-stepper"
        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]"
      >
        <button
          type="button"
          data-testid="branch-prev-btn"
          disabled={!siblingInfo.hasPrev || !siblingInfo.prevId}
          onClick={() => siblingInfo.prevId && onSelectBranch(siblingInfo.prevId)}
          aria-label="Previous version"
          className="inline-flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-[var(--bg-pill-active)] disabled:opacity-35"
        >
          <ChevronLeft size={12} aria-hidden="true" />
        </button>
        <span data-testid="branch-counter" className="px-1">
          {siblingInfo.index + 1} / {siblingInfo.total}
        </span>
        <button
          type="button"
          data-testid="branch-next-btn"
          disabled={!siblingInfo.hasNext || !siblingInfo.nextId}
          onClick={() => siblingInfo.nextId && onSelectBranch(siblingInfo.nextId)}
          aria-label="Next version"
          className="inline-flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-[var(--bg-pill-active)] disabled:opacity-35"
        >
          <ChevronRight size={12} aria-hidden="true" />
        </button>
      </div>
    ) : null;

  const voiceLanguage = useLumiPreferencesStore((s) => s.voiceLanguage);
  const speechRate = useLumiPreferencesStore((s) => s.speechRate);

  const handleCopy = () => {
    onCopy?.(content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleToggleListen = () => {
    if (speaking) {
      cancelVoice(null);
      setSpeaking(false);
      return;
    }
    const clean = sanitizeForSpeech(content);
    if (!clean) return;
    setSpeaking(true);
    void speakCascade({
      displayText: clean,
      langKey: voiceLanguage,
      rate: speechRate,
      cancelExisting: true,
      onEnd: () => setSpeaking(false),
    });
  };

  if (role === 'user') {
    return (
      <motion.article
        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="group mb-6 flex flex-col items-end"
      >
        {editing ? (
          <div className="w-full max-w-[88%] rounded-locus-lg border border-slate-200/80 bg-[#F5F5F7] p-3 dark:border-white/[0.08] dark:bg-[#141519] sm:max-w-[78%]">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              className="w-full resize-none bg-transparent text-sm leading-6 text-[var(--text-primary)] outline-none"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraft(content);
                  setEditing(false);
                }}
                className="rounded-full px-3 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = draft.trim();
                  if (!next) return;
                  setEditing(false);
                  onEditResend?.(next);
                }}
                className="rounded-full bg-[var(--accent-primary)] px-3 py-1 text-xs font-medium text-white"
              >
                Save &amp; Regenerate
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="locus-reading-pane max-w-[88%] rounded-locus-lg border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.045)] px-4 py-3 text-sm leading-6 text-[var(--text-primary)] dark:border-white/[0.08] dark:bg-[#141519] sm:max-w-[78%]">
              <div className="whitespace-pre-wrap">{content}</div>
              {images.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {images.map((url, idx) => (
                    <img
                      key={`${id}-img-${idx}`}
                      src={url}
                      alt="Attached image"
                      className="max-h-36 max-w-40 rounded-locus-sm object-cover"
                    />
                  ))}
                </div>
              )}
              {attachmentNames.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {attachmentNames.map((name, idx) => (
                    <span
                      key={`${name}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                    >
                      <FileText size={11} />
                      {name}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2">
              {branchStepper}
              {onEditResend && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(content);
                    setEditing(true);
                  }}
                  aria-label="Edit and resend"
                  className="inline-flex items-center gap-1 rounded-locus-sm px-2 py-1 text-[11px] text-[var(--text-muted)] opacity-100 sm:opacity-0 transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] sm:group-hover:opacity-100 focus-visible:opacity-100 focus:opacity-100"
                >
                  <Pencil size={12} />
                  Edit
                </button>
              )}
            </div>
          </>
        )}
      </motion.article>
    );
  }

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="group mb-7 w-full"
    >
      <ThinkingAccordion
        thinking={thinking}
        isThinking={isThinking}
        durationMs={thinkingDurationMs}
      />

      {content ? (
        <div className="locus-reading-pane">
          <AIMathMarkdown
            content={content}
            isStreaming={isStreaming}
            onSendToLocus={(target, blockContent) => onSendToLocus?.(target, blockContent)}
            onExplainNode={onSelectFollowUp}
          />
        </div>
      ) : isStreaming && !isThinking ? (
        <div className="space-y-2.5 py-1.5" role="status" aria-live="polite">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <Sparkles size={13} className="animate-pulse text-[var(--accent-primary)]" aria-hidden="true" />
            <span>{STREAM_STAGES[streamStageIdx]}</span>
          </div>
          <div className="space-y-1.5 max-w-md" aria-hidden="true">
            <div className="h-2 w-4/5 animate-pulse rounded-full bg-[var(--border-subtle)]" />
            <div className="h-2 w-3/5 animate-pulse rounded-full bg-[var(--border-subtle)]" />
          </div>
        </div>
      ) : !isStreaming && thinking ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-locus-sm border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-[var(--text-secondary)]">
          <span>The model used its full reasoning budget without outputting a final answer.</span>
          {onRegenerate && (
            <button
              type="button"
              onClick={() => onRegenerate()}
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
            >
              <RotateCcw size={11} aria-hidden="true" />
              Retry
            </button>
          )}
        </div>
      ) : null}

      {/* Claude-Style Clickable Artifact Card */}
      {detectedArtifact && onOpenInCanvas && (
        <button
          type="button"
          data-testid="ai-inline-artifact-card"
          onClick={() => onOpenInCanvas(detectedArtifact.title, detectedArtifact.content)}
          className="mt-3 flex w-full max-w-md items-center gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[rgba(28,25,23,0.035)] px-3.5 py-2.5 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]/50 dark:bg-white/[0.04] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            {detectedArtifact.kind === 'code' ? (
              <Code2 size={16} aria-hidden="true" />
            ) : detectedArtifact.kind === 'table' ? (
              <Table2 size={16} aria-hidden="true" />
            ) : detectedArtifact.kind === 'mermaid' ? (
              <GitBranch size={16} aria-hidden="true" />
            ) : (
              <FileText size={16} aria-hidden="true" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-[var(--text-primary)]">
              {detectedArtifact.title}
            </span>
            <span className="block truncate text-[11px] text-[var(--text-muted)]">
              {detectedArtifact.subtitle}
            </span>
          </span>
          <PanelRightOpen size={15} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        </button>
      )}

      {stopped && (
        <span
          data-testid="stopped-pill"
          className="mt-2 inline-flex items-center rounded-full border border-slate-200/80 bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] dark:border-white/[0.08] dark:bg-[#141519]"
        >
          Stopped
        </span>
      )}

      {/* Clean Gemini-Style Subtle Single-Row Action Bar */}
      {!isStreaming && (content || thinking) && (
        <div
          data-testid="ai-message-actions"
          className="mt-2.5 flex flex-wrap items-center gap-1 text-[11.5px] text-[var(--text-muted)]"
        >
          {branchStepper}

          <button
            type="button"
            onClick={handleCopy}
            title="Copy response"
            className="inline-flex h-7 items-center gap-1.5 rounded-full px-2 font-medium transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
          </button>

          {onRegenerate && (
            <div className="relative inline-flex items-center">
              <button
                type="button"
                onClick={() => onRegenerate()}
                title="Regenerate response"
                className="inline-flex h-7 items-center gap-1 rounded-l-full px-2 font-medium transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              >
                <RotateCcw size={13} />
                <span className="hidden sm:inline">Retry</span>
              </button>
              <button
                type="button"
                aria-label="Switch model and retry"
                title="Switch model & retry"
                onClick={() => {
                  setSaveMenuOpen(false);
                  setRetryModelOpen((p) => !p);
                }}
                className="inline-flex h-7 items-center rounded-r-full px-1 transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              >
                <ChevronDown size={11} />
              </button>
              {retryModelOpen && (
                <div className="liquid-glass absolute bottom-full left-0 z-30 mb-1.5 w-52 rounded-locus-md p-1.5">
                  <div className="px-2 py-1 text-[10px] font-semibold text-[var(--text-muted)]">
                    Switch model &amp; retry
                  </div>
                  {STUDIO_LANE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setRetryModelOpen(false);
                        onRegenerate(opt.id);
                      }}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-2 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                    >
                      <span>{opt.badge}</span>
                      <span className="truncate font-medium">{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleToggleListen}
            title={speaking ? 'Stop reading aloud' : 'Listen to response'}
            className="inline-flex h-7 items-center gap-1.5 rounded-full px-2 font-medium transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            {speaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
            <span className="hidden sm:inline">{speaking ? 'Stop' : 'Listen'}</span>
          </button>

          {onOpenInCanvas && (
            <button
              type="button"
              data-testid="ai-open-canvas-btn"
              onClick={() => onOpenInCanvas(deriveCanvasTitle(content), content)}
              title="Open in Canvas"
              className="inline-flex h-7 items-center gap-1.5 rounded-full px-2 font-medium transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--accent-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            >
              <PanelRightOpen size={13} />
              <span className="hidden sm:inline">Canvas</span>
            </button>
          )}

          {onSendToLocus && (
            <div className="relative inline-flex items-center">
              <button
                type="button"
                data-testid="ai-save-studyvibe-btn"
                aria-expanded={saveMenuOpen}
                disabled={savingToLocus}
                onClick={() => {
                  setRetryModelOpen(false);
                  setSaveMenuOpen((p) => !p);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-full px-2 font-medium transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] disabled:opacity-45 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              >
                <BookmarkPlus size={13} />
                <span>{savingToLocus ? 'Saving…' : 'Save'}</span>
                <ChevronDown size={11} className="opacity-70" />
              </button>
              {saveMenuOpen && (
                <div
                  data-testid="ai-save-studyvibe-menu"
                  className="liquid-glass absolute bottom-full right-0 sm:left-0 z-30 mb-1.5 w-48 rounded-locus-md p-1.5 shadow-xl"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSaveMenuOpen(false);
                      onSendToLocus('Notes');
                    }}
                    className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                  >
                    <BookOpen size={13} className="text-[var(--text-muted)]" />
                    <span>Save to Library</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSaveMenuOpen(false);
                      onSendToLocus('Flashcards');
                    }}
                    className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                  >
                    <Layers size={13} className="text-[var(--text-muted)]" />
                    <span>Make Flashcards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSaveMenuOpen(false);
                      onSendToLocus('Task');
                    }}
                    className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                  >
                    <ListChecks size={13} className="text-[var(--text-muted)]" />
                    <span>Add to Tasks</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSaveMenuOpen(false);
                      onSendToLocus('Revision');
                    }}
                    className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                  >
                    <Target size={13} className="text-[var(--text-muted)]" />
                    <span>Save to Revision</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Gemini-Style Subtle Understated Follow-Up Prompts (Max 2, only on substantive replies) */}
      {isLatestAssistant &&
        !isStreaming &&
        content.trim().length >= 180 &&
        followUpChips.length > 0 &&
        onSelectFollowUp && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            data-testid="ai-followup-suggestions"
            className="mt-3 flex flex-col items-start gap-1 border-t border-[var(--border-subtle)]/60 pt-2.5"
          >
            {followUpChips.slice(0, 2).map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => onSelectFollowUp(chip)}
                className="group inline-flex max-w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[12px] text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              >
                <CornerDownRight
                  size={12}
                  className="shrink-0 text-[var(--text-muted)] transition group-hover:text-[var(--accent-primary)]"
                />
                <span className="truncate">{chip}</span>
              </button>
            ))}
          </motion.div>
        )}
    </motion.article>
  );
}
