import {VoiceDictationButton} from '../VoiceDictationButton'
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { ArrowUp, FileText, Image as ImageIcon, Library, Plus, Square, X } from 'lucide-react';
import type { EphemeralAttachment, LocusContextItem } from '@/features/ai-playground/types';
import { cn } from '@/lib/utils';

export interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop?: () => void;
  sending?: boolean;
  placeholder?: string;
  attachments?: EphemeralAttachment[];
  onAddFile?: (file: File) => void | Promise<void>;
  onRemoveAttachment?: (id: string) => void;
  onOpenContextMenu?: () => LocusContextItem[];
  onSelectContextItem?: (item: LocusContextItem) => void;
  extraToolbar?: ReactNode;
  className?: string;
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  onStop,
  sending = false,
  placeholder = 'Message LOCUS AI',
  attachments = [],
  onAddFile,
  onRemoveAttachment,
  onOpenContextMenu,
  onSelectContextItem,
  extraToolbar,
  className,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [contextItemsOpen, setContextItemsOpen] = useState(false);
  const [contextItems, setContextItems] = useState<LocusContextItem[]>([]);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = '44px';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
  }, [value]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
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

  return (
    <div
      onDragOver={(e) => {
        if (!onAddFile) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={cn(
        'pointer-events-auto relative mx-auto w-full max-w-3xl rounded-locus-lg border bg-[var(--bg-surface)] shadow-[0_12px_48px_rgba(15,23,42,0.10)] transition-colors',
        dragOver
          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]/25'
          : 'border-[var(--border-subtle)] focus-within:border-[var(--border-strong)]',
        className,
      )}
    >
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-3.5 pt-3">
          {attachments.map((item) => (
            <span
              key={item.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1 text-[11px] text-[var(--text-primary)]"
            >
              {item.imageDataUrl ? (
                <img
                  src={item.imageDataUrl}
                  alt={item.name}
                  className="size-5 rounded object-cover"
                />
              ) : item.type === 'image' ? (
                <ImageIcon size={12} />
              ) : (
                <FileText size={12} />
              )}
              <span className="max-w-40 truncate">{item.name}</span>
              {onRemoveAttachment && (
                <button
                  type="button"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => onRemoveAttachment(item.id)}
                  className="rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X size={12} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      <textarea
        ref={textareaRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        rows={1}
        placeholder={placeholder}
        aria-label={placeholder}
        className="block max-h-[200px] min-h-[44px] w-full resize-none bg-transparent px-4 pb-2 pt-3 text-sm leading-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
      />

      <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
        <div className="relative flex items-center gap-1">
          {(onAddFile || onOpenContextMenu) && (
            <>
              <button
                type="button"
                onClick={() => setAttachMenuOpen((prev) => !prev)}
                className="grid size-9 place-items-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
                aria-label="Attach context"
              >
                <Plus size={19} />
              </button>

              {attachMenuOpen && (
                <div className="absolute bottom-full left-0 z-30 mb-2 w-64 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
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
                        className="flex w-full items-center gap-2 rounded-locus-sm px-3 py-2.5 text-left text-xs hover:bg-[var(--bg-pill-track)]"
                      >
                        <ImageIcon size={15} /> Upload image or slide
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
                        className="flex w-full items-center gap-2 rounded-locus-sm px-3 py-2.5 text-left text-xs hover:bg-[var(--bg-pill-track)]"
                      >
                        <FileText size={15} /> Attach PDF
                      </button>
                    </>
                  )}
                  {onOpenContextMenu && (
                    <button
                      type="button"
                      onClick={openContextList}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-3 py-2.5 text-left text-xs hover:bg-[var(--bg-pill-track)]"
                    >
                      <Library size={15} /> Attach Course / Note
                    </button>
                  )}
                </div>
              )}

              {contextItemsOpen && (
                <div className="absolute bottom-full left-0 z-40 mb-2 max-h-72 w-80 max-w-[calc(100vw-24px)] overflow-y-auto rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-xs font-semibold">Attach study context</span>
                    <button
                      type="button"
                      onClick={() => setContextItemsOpen(false)}
                      aria-label="Close context list"
                    >
                      <X size={14} />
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
                      className="block w-full rounded-locus-sm px-3 py-2 text-left hover:bg-[var(--bg-pill-track)]"
                    >
                      <span className="block truncate text-xs font-medium">{item.title}</span>
                      <span className="block truncate text-[10px] text-[var(--text-muted)]">
                        {item.subtitle}
                      </span>
                    </button>
                  ))}
                  {!contextItems.length && (
                    <p className="px-3 py-3 text-xs text-[var(--text-muted)]">
                      No course or library context found in this workspace.
                    </p>
                  )}
                </div>
              )}

              {onAddFile && (
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void onAddFile(file);
                    event.currentTarget.value = '';
                  }}
                />
              )}
            </>
          )}
          {extraToolbar}
          <VoiceDictationButton onText={t=>onChange([value,t].filter(Boolean).join(" "))}/>
        </div>

        <button
          type="button"
          onClick={() => (sending ? onStop?.() : onSend())}
          disabled={!sending && !value.trim()}
          aria-label={sending ? 'Stop generation' : 'Send message'}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--text-primary)] text-[var(--bg-canvas)] transition active:scale-95 disabled:opacity-35"
        >
          {sending ? <Square size={14} fill="currentColor" /> : <ArrowUp size={18} />}
        </button>
      </div>
    </div>
  );
}
