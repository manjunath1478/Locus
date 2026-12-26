import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowUp,
  AtSign,
  Brain,
  Check,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  Library,
  Mic,
  Plus,
  Sparkles,
  Square,
  X,
  Zap,
} from 'lucide-react';
import type { EphemeralAttachment, LocusContextItem } from '@/features/ai-playground/types';
import type { AiLaneMode } from '@/lib/ai/client';
import { listen } from '@/lib/lumi/voiceEngine';
import { cn } from '@/lib/utils';
import { getVoiceLanguageMeta, useLumiPreferencesStore } from '@/stores/lumiPreferencesStore';

export type StudioLaneId = AiLaneMode;

export interface StudioLaneOption {
  id: StudioLaneId;
  badge: string;
  label: string;
  hint: string;
}

export const STUDIO_LANE_OPTIONS: readonly StudioLaneOption[] = [
  { id: 'standard', badge: '✦', label: 'Smart Vision', hint: 'Best overall · Vision, diagrams & deep study' },
  { id: 'fast', badge: '⚡', label: 'Fast', hint: 'Quick everyday answers & summaries' },
  { id: 'deep', badge: '🧠', label: 'Deep Think', hint: 'Step-by-step proofs & hard problems' },
  { id: 'gemma', badge: '◈', label: 'Concise', hint: 'Crisp summaries & multilingual clarity' },
] as const;

export const SLASH_COMMANDS: ReadonlyArray<{
  command: string;
  label: string;
  description: string;
  prefix: string;
}> = [
  {
    command: '/cheatsheet',
    label: 'Exam Cheat Sheet',
    description: 'Compact formulas & key takeaways',
    prefix: 'Build a compact Exam Cheat Sheet with KaTeX formulas for: ',
  },
  {
    command: '/quiz',
    label: 'Quiz Me',
    description: '4 interactive exam questions',
    prefix: 'Quiz me with 4 challenging exam questions on: ',
  },
  {
    command: '/flashcards',
    label: 'Generate Flashcards',
    description: 'Structured Front / Back study cards',
    prefix: 'Create a structured set of study flashcards for: ',
  },
  {
    command: '/feynman',
    label: 'Feynman Check',
    description: 'Test understanding step by step',
    prefix: 'Guide me with a Feynman check — ask me to explain: ',
  },
  {
    command: '/debug',
    label: 'Debug Code',
    description: 'Trace dry-run & fix bugs',
    prefix: 'Find bugs, trace dry-run, and fix this code: ',
  },
  {
    command: '/summarize',
    label: 'Summarize Notes',
    description: 'Clear structured study summary',
    prefix: 'Summarize the core concepts clearly with bullet points for: ',
  },
];

const STUDY_LENSES: ReadonlyArray<{ label: string; prefix: string }> = [
  { label: 'Explain Simply', prefix: 'Explain simply with intuition and one worked example: ' },
  { label: 'Exam Cheat Sheet', prefix: 'Build a compact Exam Cheat Sheet with KaTeX formulas for: ' },
  { label: 'Quiz Me', prefix: 'Quiz me with 4 challenging exam questions on: ' },
  { label: 'Feynman Check', prefix: 'Guide me with a Feynman check — ask me to explain: ' },
  { label: 'Debug Code', prefix: 'Find bugs, trace dry-run, and fix this code: ' },
  { label: 'Extract Tasks', prefix: 'Turn this into actionable LOCUS study tasks: ' },
];

export interface AIComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop?: () => void;
  sending?: boolean;
  placeholder?: string;
  lane: StudioLaneId;
  onChangeLane: (lane: StudioLaneId) => void;
  attachments?: EphemeralAttachment[];
  activeContextPills?: string[];
  onAddFile?: (file: File) => void | Promise<void>;
  onRemoveAttachment?: (id: string) => void;
  onOpenContextMenu?: () => LocusContextItem[];
  onSelectContextItem?: (item: LocusContextItem) => void;
  className?: string;
}

export function AIComposer({
  value,
  onChange,
  onSend,
  onStop,
  sending = false,
  placeholder = 'Ask LOCUS AI anything, attach slides or notes…',
  lane,
  onChangeLane,
  attachments = [],
  activeContextPills = [],
  onAddFile,
  onRemoveAttachment,
  onOpenContextMenu,
  onSelectContextItem,
  className,
}: AIComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [contextItemsOpen, setContextItemsOpen] = useState(false);
  const [contextItems, setContextItems] = useState<LocusContextItem[]>([]);
  const [lensesOpen, setLensesOpen] = useState(false);
  const [laneOpen, setLaneOpen] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [dictating, setDictating] = useState(false);
  const stopListenRef = useRef<(() => void) | null>(null);

  const slashMatch = /^\/([a-z]*)$/i.exec(value.trim());
  const slashSuggestions = slashMatch
    ? SLASH_COMMANDS.filter((c) =>
        c.command.slice(1).startsWith(slashMatch[1].toLowerCase()),
      )
    : [];
  const slashMenuOpen = slashSuggestions.length > 0 && !sending;

  const voiceLanguage = useLumiPreferencesStore((s) => s.voiceLanguage);
  const langMeta = getVoiceLanguageMeta(voiceLanguage);
  const activeLane = STUDIO_LANE_OPTIONS.find((l) => l.id === lane) ?? STUDIO_LANE_OPTIONS[1];

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = '44px';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
  }, [value]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
        setContextItemsOpen(false);
        setLensesOpen(false);
        setLaneOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    return () => {
      stopListenRef.current?.();
    };
  }, []);

  const applySlashCommand = (prefix: string) => {
    onChange(prefix);
    setSlashIndex(0);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashMenuOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSlashIndex((i) => (i + 1) % slashSuggestions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSlashIndex((i) => (i - 1 + slashSuggestions.length) % slashSuggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        const picked = slashSuggestions[slashIndex % slashSuggestions.length];
        if (picked) applySlashCommand(picked.prefix);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        onChange('');
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!sending && value.trim()) onSend();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onAddFile) return;
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          void onAddFile(file);
          return;
        }
      }
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (!onAddFile) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) void onAddFile(file);
  };

  const openContextList = () => {
    const items = onOpenContextMenu?.() ?? [];
    setContextItems(items);
    setAttachMenuOpen(false);
    setContextItemsOpen(true);
  };

  const toggleDictation = () => {
    if (dictating) {
      stopListenRef.current?.();
      stopListenRef.current = null;
      setDictating(false);
      return;
    }
    const base = value.trim();
    setDictating(true);
    stopListenRef.current = listen(
      langMeta.sttLang,
      (partial) => onChange(base ? `${base} ${partial}` : partial),
      (finalText) => {
        stopListenRef.current = null;
        setDictating(false);
        const combined = base ? `${base} ${finalText}`.trim() : finalText.trim();
        if (combined) onChange(combined);
      },
      () => {
        stopListenRef.current = null;
        setDictating(false);
      },
      () => {},
      undefined,
      1100,
    );
  };

  return (
    <div
      ref={toolbarRef}
      data-testid="ai-composer"
      onDragOver={(e) => {
        if (!onAddFile) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={cn(
        'liquid-glass pointer-events-auto relative mx-auto w-full max-w-[740px] rounded-locus-lg transition-colors',
        dragOver
          ? 'ring-2 ring-[var(--accent-primary)]'
          : 'focus-within:ring-1 focus-within:ring-[var(--accent-border)]',
        className,
      )}
    >
      {/* Upward Slash (/) Command Palette */}
      {slashMenuOpen && (
        <div
          role="listbox"
          aria-label="Slash commands"
          data-testid="ai-slash-menu"
          className="liquid-glass absolute bottom-[calc(100%+8px)] left-0 z-40 w-[min(340px,100%)] rounded-locus-md p-1.5"
        >
          <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
            Study Commands
          </div>
          {slashSuggestions.map((cmd, idx) => {
            const active = idx === slashIndex % slashSuggestions.length;
            return (
              <button
                key={cmd.command}
                type="button"
                role="option"
                aria-selected={active}
                data-testid={`slash-cmd-${cmd.command.slice(1)}`}
                onClick={() => applySlashCommand(cmd.prefix)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs transition',
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]',
                )}
              >
                <span className="font-mono font-semibold">{cmd.command}</span>
                <span className="truncate text-[11px] text-[var(--text-muted)]">
                  {cmd.description}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {/* Attached Context Chips Bar */}
      {(attachments.length > 0 || activeContextPills.length > 0) && (
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200/70 px-3.5 py-2 dark:border-white/[0.06]">
          {activeContextPills.map((pill) => (
            <span
              key={pill}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-primary)]"
            >
              <Sparkles size={10} />
              <span>{pill}</span>
            </span>
          ))}
          {attachments.map((item) => (
            <span
              key={item.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200/80 bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] text-[#0F172A] dark:border-white/[0.08] dark:bg-[#141519] dark:text-[#F5F5F7]"
            >
              {item.imageDataUrl ? (
                <img
                  src={item.imageDataUrl}
                  alt={item.name}
                  className="size-4 rounded object-cover"
                />
              ) : item.type === 'image' ? (
                <ImageIcon size={11} />
              ) : (
                <FileText size={11} />
              )}
              <span className="max-w-40 truncate">{item.name}</span>
              {onRemoveAttachment && (
                <button
                  type="button"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => onRemoveAttachment(item.id)}
                  className="rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X size={11} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      <textarea
        ref={textareaRef}
        data-testid="ai-composer-textarea"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        rows={1}
        placeholder={dictating ? 'Dictating… speak naturally' : placeholder}
        aria-label={placeholder}
        className="block max-h-[200px] min-h-[44px] w-full resize-none bg-transparent px-4 pb-1.5 pt-3 text-sm leading-6 text-[#0F172A] outline-none placeholder:text-[#526071] dark:text-[#F5F5F7] dark:placeholder:text-[#8E8E93]"
      />

      {/* Integrated Bottom Toolbar */}
      <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
        <div className="relative flex flex-wrap items-center gap-1">
          {/* 1. + Attach */}
          {(onAddFile || onOpenContextMenu) && (
            <div className="relative">
              <button
                type="button"
                data-testid="ai-attach-btn"
                onClick={() => {
                  setAttachMenuOpen((p) => !p);
                  setLensesOpen(false);
                  setLaneOpen(false);
                  setContextItemsOpen(false);
                }}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200/80 px-2.5 text-[11.5px] font-medium text-[var(--text-secondary)] transition hover:border-slate-300 hover:text-[var(--text-primary)] dark:border-white/[0.08] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Attach</span>
              </button>

              {attachMenuOpen && (
                <div className="liquid-glass absolute bottom-full left-0 z-30 mb-2 w-60 rounded-locus-md p-1.5">
                  {onAddFile && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (fileRef.current) {
                            fileRef.current.accept = 'image/*';
                            fileRef.current.click();
                          }
                          setAttachMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-locus-sm px-3 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                      >
                        <ImageIcon size={14} />
                        <span>Upload image or slide</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (fileRef.current) {
                            fileRef.current.accept = '.pdf';
                            fileRef.current.click();
                          }
                          setAttachMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-locus-sm px-3 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                      >
                        <FileText size={14} />
                        <span>Attach PDF document</span>
                      </button>
                    </>
                  )}
                  {onOpenContextMenu && (
                    <button
                      type="button"
                      onClick={openContextList}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-3 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                    >
                      <Library size={14} />
                      <span>Course / Note / Tasks</span>
                    </button>
                  )}
                </div>
              )}

              {contextItemsOpen && (
                <div className="liquid-glass absolute bottom-full left-0 z-40 mb-2 max-h-72 w-72 max-w-[calc(100vw-24px)] overflow-y-auto rounded-locus-md p-1.5">
                  <div className="flex items-center justify-between px-2.5 py-1.5">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Attach LOCUS context
                    </span>
                    <button
                      type="button"
                      onClick={() => setContextItemsOpen(false)}
                      aria-label="Close context list"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  {contextItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setContextItemsOpen(false);
                        onSelectContextItem?.(item);
                      }}
                      className="block w-full rounded-locus-sm px-2.5 py-2 text-left hover:bg-[var(--bg-pill-track)]"
                    >
                      <span className="block truncate text-xs font-medium text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      <span className="block truncate text-[10px] text-[var(--text-muted)]">
                        {item.subtitle}
                      </span>
                    </button>
                  ))}
                  {!contextItems.length && (
                    <p className="px-2.5 py-3 text-xs text-[var(--text-muted)]">
                      No course or library context found in this workspace.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. @ Tools / Study Lenses */}
          <div className="relative">
            <button
              type="button"
              data-testid="ai-lenses-btn"
              onClick={() => {
                setLensesOpen((p) => !p);
                setAttachMenuOpen(false);
                setLaneOpen(false);
                setContextItemsOpen(false);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200/80 px-2.5 text-[11.5px] font-medium text-[var(--text-secondary)] transition hover:border-slate-300 hover:text-[var(--text-primary)] dark:border-white/[0.08] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            >
              <AtSign size={13} aria-hidden="true" />
              <span>Plugins</span>
            </button>

            {lensesOpen && (
              <div className="liquid-glass absolute bottom-full left-0 z-30 mb-2 w-56 rounded-locus-md p-1.5">
                {STUDY_LENSES.map((lens) => (
                  <button
                    key={lens.label}
                    type="button"
                    onClick={() => {
                      onChange(`${lens.prefix}${value}`);
                      setLensesOpen(false);
                      textareaRef.current?.focus();
                    }}
                    className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                  >
                    <Sparkles size={12} className="text-[var(--accent-primary)]" />
                    <span>{lens.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3. Explicit Reasoning Lane Picker */}
          <div className="relative">
            <button
              type="button"
              data-testid="ai-lane-picker-btn"
              onClick={() => {
                setLaneOpen((p) => !p);
                setAttachMenuOpen(false);
                setLensesOpen(false);
                setContextItemsOpen(false);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200/80 bg-[#F5F5F7] px-2.5 text-[11.5px] font-semibold text-[#0F172A] transition hover:border-[var(--accent-primary)] dark:border-white/[0.08] dark:bg-[#141519] dark:text-[#F5F5F7] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              title={activeLane.hint}
            >
              <span>{activeLane.badge}</span>
              <span>{activeLane.label}</span>
              <ChevronDown size={12} className="opacity-60" aria-hidden="true" />
            </button>

            {laneOpen && (
              <div
                role="menu"
                data-testid="ai-lane-menu"
                className="liquid-glass absolute bottom-full left-0 z-30 mb-2 w-72 max-w-[calc(100vw-24px)] rounded-locus-md p-1.5"
              >
                {STUDIO_LANE_OPTIONS.map((opt) => {
                  const active = opt.id === lane;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`ai-lane-${opt.id}`}
                      onClick={() => {
                        onChangeLane(opt.id);
                        setLaneOpen(false);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-2 text-left transition',
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <span>{opt.badge}</span>
                          <span>{opt.label}</span>
                        </div>
                        <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                          {opt.hint}
                        </div>
                      </div>
                      {active && <Check size={13} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 4. Inline Dictation Mic + Send / Stop */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            data-testid="ai-composer-mic-btn"
            aria-label={dictating ? 'Stop dictation' : 'Dictate into message'}
            title={dictating ? 'Stop dictation' : 'Dictate into message'}
            onClick={toggleDictation}
            className={cn(
              'grid size-8 place-items-center rounded-full border transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
              dictating
                ? 'border-transparent bg-[var(--accent-primary)] text-white'
                : 'border-slate-200/80 text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:border-white/[0.08]',
            )}
          >
            {dictating ? <Square size={12} className="fill-current" /> : <Mic size={14} />}
          </button>

          {sending ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop response"
              className="grid size-8 place-items-center rounded-full bg-[var(--text-primary)] text-[var(--bg-canvas)] transition hover:opacity-90 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            >
              <Square size={12} className="fill-current" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="ai-composer-send-btn"
              onClick={onSend}
              disabled={!value.trim()}
              aria-label="Send message"
              className="grid size-8 place-items-center rounded-full bg-[var(--accent-primary)] text-white transition hover:opacity-90 disabled:opacity-35 outline-none focus-visible:ring-1 focus-visible:ring-white"
            >
              <ArrowUp size={15} />
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file && onAddFile) void onAddFile(file);
        }}
      />
    </div>
  );
}

// Reference Zap & Brain cleanly so tree-shaking remains tidy
void Zap;
void Brain;
