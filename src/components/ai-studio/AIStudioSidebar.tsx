import { useState } from 'react';
import { ChevronLeft, Pencil, Pin, Plus, Search, Trash2, X } from 'lucide-react';
import { ExternalAIDock } from '@/features/ai-playground/ExternalAIDock';
import type { PlaygroundThread, Project } from '@/features/ai-playground/types';
import { cn } from '@/lib/utils';

const PROJECT_DOT_COLORS = ['#7C5CFF', '#06B6D4', '#10B981', '#F59E0B', '#F43F5E'] as const;

export interface AIStudioSidebarProps {
  projects: Project[];
  groupedHistory: ReadonlyArray<readonly [string, PlaygroundThread[]]>;
  activeThreadId: string;
  loading: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  onNewChat: (projectId?: string) => void;
  onCloseSidebar: () => void;
  onNewProject: () => void;
  onEditProject: (project: Project) => void;
  onSelectThread: (threadId: string) => void;
  onRenameThread: (thread: PlaygroundThread, nextTitle: string) => void;
  onTogglePinThread: (thread: PlaygroundThread) => void;
  onDeleteThread: (thread: PlaygroundThread) => void;
  buildClipboardPayload: () => string;
}

export function AIStudioSidebar({
  projects,
  groupedHistory,
  activeThreadId,
  loading,
  search,
  onSearchChange,
  onNewChat,
  onCloseSidebar,
  onNewProject,
  onEditProject,
  onSelectThread,
  onRenameThread,
  onTogglePinThread,
  onDeleteThread,
  buildClipboardPayload,
}: AIStudioSidebarProps) {
  const [renameId, setRenameId] = useState('');
  const [renameValue, setRenameValue] = useState('');

  const allThreads = groupedHistory.flatMap(([, list]) => list);
  const pinnedThreads = allThreads.filter((t) => t.pinned);

  const commitRename = (thread: PlaygroundThread) => {
    const trimmed = renameValue.trim().slice(0, 80);
    setRenameId('');
    if (trimmed && trimmed !== thread.title) {
      onRenameThread(thread, trimmed);
    }
  };

  const renderThreadRow = (thread: PlaygroundThread) => (
    <div
      key={thread.id}
      className={cn(
        'group flex min-h-9 items-center rounded-locus-sm px-2 transition',
        activeThreadId === thread.id
          ? 'bg-[#F5F5F7] font-medium text-[#0F172A] dark:bg-[#141519] dark:text-[#F5F5F7]'
          : 'text-[var(--text-secondary)] hover:bg-[#F5F5F7]/70 dark:hover:bg-[#141519]/60',
      )}
    >
      {renameId === thread.id ? (
        <input
          autoFocus
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename(thread);
            if (e.key === 'Escape') setRenameId('');
          }}
          onBlur={() => commitRename(thread)}
          className="min-w-0 flex-1 rounded bg-transparent px-1 text-xs text-[var(--text-primary)] outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={() => onSelectThread(thread.id)}
          className="min-w-0 flex-1 truncate py-1.5 text-left text-xs outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          {thread.title}
        </button>
      )}
      <span className="flex shrink-0 items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        <button
          type="button"
          aria-label={thread.pinned ? 'Unpin chat' : 'Pin chat'}
          title={thread.pinned ? 'Unpin' : 'Pin'}
          className={cn(
            'rounded p-1 transition',
            thread.pinned
              ? 'text-[var(--accent-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
          )}
          onClick={() => onTogglePinThread(thread)}
        >
          <Pin size={12} />
        </button>
        <button
          type="button"
          aria-label="Rename chat"
          title="Rename"
          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          onClick={() => {
            setRenameId(thread.id);
            setRenameValue(thread.title);
          }}
        >
          <Pencil size={12} />
        </button>
        <button
          type="button"
          aria-label="Delete chat"
          title="Delete"
          className="rounded p-1 text-[var(--text-muted)] hover:text-rose-500"
          onClick={() => onDeleteThread(thread)}
        >
          <Trash2 size={12} />
        </button>
      </span>
    </div>
  );

  return (
    <>
      <div className="flex h-[52px] items-center gap-2 border-b border-[var(--border-subtle)] px-3">
        <button
          type="button"
          data-testid="ai-new-chat-btn"
          onClick={() => onNewChat()}
          className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          <Plus size={14} aria-hidden="true" />
          <span>New Chat</span>
        </button>
        <button
          type="button"
          onClick={onCloseSidebar}
          className="hidden size-8 place-items-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] lg:grid outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          aria-label="Collapse sidebar"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          onClick={onCloseSidebar}
          className="grid size-8 place-items-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] lg:hidden"
          aria-label="Close sidebar"
        >
          <X size={16} />
        </button>
      </div>

      {/* Projects */}
      <section className="mx-3 mb-2 max-h-40 shrink-0 overflow-y-auto border-b border-[var(--border-subtle)] pb-2 pt-2 text-xs">
        <div className="flex items-center justify-between py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <span>Projects</span>
          <button
            type="button"
            aria-label="New project"
            className="inline-flex min-h-[28px] items-center rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            onClick={onNewProject}
          >
            + New
          </button>
        </div>
        {projects.length === 0 ? (
          <p className="py-1 text-[11px] text-[var(--text-muted)]">
            Link courses, folders &amp; custom prompts
          </p>
        ) : (
          projects.map((p, idx) => (
            <div key={p.id} className="group flex items-center gap-1 rounded-locus-sm hover:bg-[var(--bg-pill-track)]">
              <button
                type="button"
                title="Start project chat"
                className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-xs font-medium text-[var(--text-primary)]"
                onClick={() => onNewChat(p.id)}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: PROJECT_DOT_COLORS[idx % PROJECT_DOT_COLORS.length] }}
                />
                <span className="truncate">{p.name}</span>
              </button>
              <button
                type="button"
                onClick={() => onEditProject(p)}
                className="px-2 py-1 text-[10.5px] text-[var(--text-muted)] opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 hover:text-[var(--text-primary)]"
              >
                Edit
              </button>
            </div>
          ))
        )}
      </section>

      {/* Search Chats */}
      <div className="px-3 pb-2">
        <label className="flex h-8 items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-[var(--text-muted)]">
          <Search size={13} aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full bg-transparent text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            placeholder="Search chats…"
            aria-label="Search chats"
          />
        </label>
      </div>

      {/* Pinned + Recent Chats */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {pinnedThreads.length > 0 && (
          <section className="mb-3">
            <h2 className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Pinned
            </h2>
            {pinnedThreads.map(renderThreadRow)}
          </section>
        )}

        {loading ? (
          <p className="px-3 py-2 text-xs text-[var(--text-muted)]">Loading chats…</p>
        ) : (
          groupedHistory.map(([label, grouped]) => {
            const unpinned = grouped.filter((t) => !t.pinned);
            if (!unpinned.length) return null;
            return (
              <section key={label} className="mb-3">
                <h2 className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {label}
                </h2>
                {unpinned.map(renderThreadRow)}
              </section>
            );
          })
        )}
      </div>

      {/* Preserved External AI Quick-Links */}
      <div className="max-h-[32dvh] overflow-y-auto px-3 pb-3">
        <ExternalAIDock buildClipboardPayload={buildClipboardPayload} />
      </div>
    </>
  );
}
