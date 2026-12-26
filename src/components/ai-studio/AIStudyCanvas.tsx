import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  Check,
  Code2,
  Copy,
  Download,
  Edit3,
  Eye,
  FolderPlus,
  Layers,
  ListChecks,
  X,
} from 'lucide-react';
import { AIMathMarkdown } from '@/components/ai-studio/AIMathMarkdown';
import {
  saveToFlashcards,
  saveToLibraryNote,
  saveToTasks,
  toastSaveToLocusResult,
} from '@/lib/ai/saveToLocusTools';
import { queueSnippet } from '@/lib/lumi/codeBridge';
import { prepareRoute } from '@/lib/lumi/navigation';
import { cn } from '@/lib/utils';
import { useLibraryStore } from '@/stores/useLibraryStore';

export interface AIStudyCanvasProps {
  open: boolean;
  title: string;
  content: string;
  workspaceId: string;
  onChangeTitle: (title: string) => void;
  onChangeContent: (content: string) => void;
  onClose: () => void;
}

export function AIStudyCanvas({
  open,
  title,
  content,
  workspaceId,
  onChangeTitle,
  onChangeContent,
  onClose,
}: AIStudyCanvasProps) {
  const navigate = useNavigate();
  const foldersById = useLibraryStore((s) => s.foldersById);

  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const folders = Object.values(foldersById).filter(
    (f) => workspaceId === 'all' || f.workspace_ids.includes(workspaceId),
  );

  const codeMatch = /```([\w+-]*)\n([\s\S]*?)```/.exec(content);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore
    }
  };

  const handleExportMd = () => {
    const slug = (title || 'study-canvas')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'study-canvas'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveToLibrary = async () => {
    if (!content.trim() || saving) return;
    setSaving(true);
    try {
      const targetWs =
        workspaceId !== 'all'
          ? workspaceId
          : folders.find((f) => f.id === selectedFolderId)?.workspace_ids[0] ?? 'ws-exam';
      const result = await saveToLibraryNote({
        title: title.trim() || 'AI Study Canvas Note',
        content,
        folderId: selectedFolderId || null,
        workspaceId: targetWs,
      });
      toastSaveToLocusResult(result, (href) => {
        void navigate({ href });
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFlashcards = async () => {
    if (!content.trim() || saving) return;
    setSaving(true);
    try {
      const targetWs = workspaceId !== 'all' ? workspaceId : 'ws-exam';
      const result = await saveToFlashcards({
        workspaceId: targetWs,
        deckTitle: title.trim() || 'AI Canvas Deck',
        rawMarkdown: content,
      });
      toastSaveToLocusResult(result, (href) => {
        void navigate({ href });
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddTasks = async () => {
    if (!content.trim() || saving) return;
    setSaving(true);
    try {
      const targetWs = workspaceId !== 'all' ? workspaceId : 'ws-exam';
      const result = await saveToTasks({
        workspaceId: targetWs,
        rawMarkdown: content,
        fallbackTitle: title.trim() || 'Review AI Study Artifact',
      });
      toastSaveToLocusResult(result, (href) => {
        void navigate({ href });
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendCode = () => {
    const lang = codeMatch?.[1] || 'python';
    const snippet = codeMatch?.[2] || content;
    queueSnippet(lang, snippet);
    prepareRoute('/code-studio');
    void navigate({ to: '/code-studio' });
  };

  return (
    <aside
      data-testid="ai-study-canvas"
      aria-label="Study Canvas"
      className="absolute inset-0 z-30 flex h-full w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:relative lg:inset-auto lg:z-auto lg:w-[400px] lg:max-w-[46%] lg:shrink-0 xl:w-[460px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2.5">
        <input
          type="text"
          aria-label="Canvas title"
          value={title}
          onChange={(e) => onChangeTitle(e.target.value)}
          placeholder="Study Canvas Title"
          className="min-w-0 flex-1 bg-transparent font-display text-sm font-semibold text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />

        <div className="flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
          <button
            type="button"
            data-testid="canvas-preview-btn"
            onClick={() => setMode('preview')}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
              mode === 'preview'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            data-testid="canvas-edit-btn"
            onClick={() => setMode('edit')}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
              mode === 'edit'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <Edit3 className="h-3 w-3" aria-hidden="true" />
            <span>Code / Markdown</span>
          </button>
        </div>

        <button
          type="button"
          aria-label="Close Study Canvas"
          data-testid="canvas-close-btn"
          onClick={onClose}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Canvas Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {mode === 'preview' ? (
          <AIMathMarkdown content={content} />
        ) : (
          <textarea
            aria-label="Edit canvas markdown"
            value={content}
            onChange={(e) => onChangeContent(e.target.value)}
            className="h-full min-h-[360px] w-full resize-none rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 font-mono text-xs leading-relaxed text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
          />
        )}
      </div>

      {/* Canvas Toolbar */}
      <div className="space-y-2 border-t border-[var(--border-subtle)] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportMd}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>Download .md</span>
          </button>

          {codeMatch && (
            <button
              type="button"
              onClick={handleSendCode}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            >
              <Code2 className="h-3 w-3" aria-hidden="true" />
              <span>Run in Code Studio</span>
            </button>
          )}

          <button
            type="button"
            disabled={saving || !content.trim()}
            onClick={() => void handleSaveFlashcards()}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)] disabled:opacity-50 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            <Layers className="h-3 w-3" aria-hidden="true" />
            <span>Flashcards</span>
          </button>

          <button
            type="button"
            disabled={saving || !content.trim()}
            onClick={() => void handleAddTasks()}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)] disabled:opacity-50 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            <ListChecks className="h-3 w-3" aria-hidden="true" />
            <span>Tasks</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Select Library folder"
            value={selectedFolderId}
            onChange={(e) => setSelectedFolderId(e.target.value)}
            className="min-w-0 flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
          >
            <option value="">Library Root</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={saving || !content.trim()}
            data-testid="canvas-save-library-btn"
            onClick={() => void handleSaveToLibrary()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-locus-sm bg-[var(--accent-primary)] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50 outline-none focus-visible:ring-1 focus-visible:ring-white"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving…' : 'Save to Library'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
