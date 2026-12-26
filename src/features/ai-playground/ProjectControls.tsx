import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  FileText,
  FolderOpen,
  Paperclip,
  Sparkles,
  X,
} from 'lucide-react';
import { AppleButton, AppleSheetModal } from '@/components/ui/apple';
import { ActionCard } from '@/components/lumi/ActionCard';
import { mutation } from '@/lib/lumi/actionExecutor';
import { parseReply } from '@/lib/lumi/protocol';
import { cn } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { parseEphemeralFile } from './ephemeralFileParser';
import { plugins, sources } from './projects';
import type { PlaygroundThread, Project } from './types';

export function ProjectEditor({
  initial,
  close,
  save,
}: {
  initial: Project;
  close: () => void;
  save: (p: Project) => Promise<void>;
}) {
  const [p, set] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    set(initial);
    setError('');
  }, [initial]);

  const matches = (row: { workspace_ids: string[] }) =>
    p.workspace === 'all' || row.workspace_ids.includes(p.workspace);
  const courses = Object.values(useBatchStore((s) => s.batches)).filter(matches);
  const folders = Object.values(useLibraryStore((s) => s.foldersById)).filter(matches);

  async function addFiles(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const parsed = await Promise.all(
        files.map(async (f) => {
          if (!/\.(pdf|md|csv|cpp|c|py)$/i.test(f.name)) {
            throw Error(`"${f.name}" is unsupported. Use PDF, MD, CSV, C, C++, or Python files.`);
          }
          const item = await parseEphemeralFile(f);
          return {
            id: item.id,
            name: f.name,
            text: item.pdfPages ? '' : item.extractedText || '',
            pages: item.pdfPages,
          };
        }),
      );
      set((prev) => ({ ...prev, files: [...prev.files, ...parsed] }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppleSheetModal
      open
      onClose={busy ? () => undefined : close}
      size="md"
      testId="ai-project-editor-modal"
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>{initial.name ? 'Edit Study Project' : 'New Study Project'}</span>
        </span>
      }
      subtitle="Link a course, library folders, files, and custom instructions so every chat in this project stays grounded."
    >
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!p.name.trim()) return;
          setBusy(true);
          setError('');
          try {
            await save({ ...p, name: p.name.trim(), updatedAt: new Date().toISOString() });
            close();
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
            setBusy(false);
          }
        }}
      >
        <div>
          <label
            htmlFor="ai-project-name-input"
            className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
          >
            Project Name
          </label>
          <input
            id="ai-project-name-input"
            required
            pattern=".*\S.*"
            autoFocus
            placeholder="e.g., Operating Systems — Exam Prep"
            className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            value={p.name}
            onChange={(e) => set({ ...p, name: e.target.value })}
          />
        </div>

        <div>
          <label
            htmlFor="ai-project-instructions-input"
            className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
          >
            Custom AI Instructions
          </label>
          <textarea
            id="ai-project-instructions-input"
            placeholder="e.g., Explain step-by-step with intuition first, then formulas and exam edge cases..."
            className="w-full resize-y rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            rows={3}
            value={p.instructions}
            onChange={(e) => set({ ...p, instructions: e.target.value })}
          />
        </div>

        <div>
          <label
            htmlFor="ai-project-course-select"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Linked Course</span>
          </label>
          <select
            id="ai-project-course-select"
            aria-label="Course"
            className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            value={p.course}
            onChange={(e) => set({ ...p, course: e.target.value })}
          >
            <option value="">No linked course</option>
            {courses.map((c) => (
              <option value={c.id} key={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
            <FolderOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Library Folders ({p.folders.length} selected)</span>
          </div>
          {folders.length === 0 ? (
            <p className="rounded-locus-sm border border-dashed border-[var(--border-subtle)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
              No Library folders in this workspace yet.
            </p>
          ) : (
            <div className="max-h-36 space-y-1 overflow-y-auto rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 p-2">
              {folders.map((f) => {
                const checked = p.folders.includes(f.id);
                return (
                  <label
                    key={f.id}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-locus-xs px-2.5 py-1.5 text-xs transition',
                      checked
                        ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent-primary)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        set({
                          ...p,
                          folders: e.target.checked
                            ? [...p.folders, f.id]
                            : p.folders.filter((id) => id !== f.id),
                        })
                      }
                      className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                    />
                    <span className="truncate">{f.name}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <Paperclip className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Pinned Files</span>
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              PDF, MD, CSV, C/C++, Python
            </span>
          </div>

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-locus-sm border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)]/60 px-3 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]">
            <Paperclip className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>{busy ? 'Reading file…' : 'Attach files to this project'}</span>
            <input
              className="sr-only"
              disabled={busy}
              type="file"
              multiple
              accept=".pdf,.md,.csv,.c,.cpp,.py"
              onChange={(e) => {
                void addFiles(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
          </label>

          {p.files.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.files.map((f) => (
                <span
                  key={f.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                >
                  <FileText className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span className="max-w-[180px] truncate">{f.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => set({ ...p, files: p.files.filter((x) => x.id !== f.id) })}
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-500"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-locus-sm border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300"
          >
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
          <AppleButton
            type="button"
            variant="tonal"
            size="sm"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </AppleButton>
          <AppleButton
            type="submit"
            variant="primary"
            size="sm"
            loading={busy}
            disabled={!p.name.trim()}
            data-testid="ai-project-save-btn"
          >
            Save Project
          </AppleButton>
        </div>
      </form>
    </AppleSheetModal>
  );
}

export function ProjectPicker({
  projects,
  project,
  thread,
  change,
}: {
  projects: Project[];
  project?: Project;
  thread?: PlaygroundThread;
  change: (id: string, excluded: string[]) => void;
}) {
  useLibraryStore((s) => s.materialsById);
  useBatchStore((s) => s.batches);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const rows = project ? sources(project, '') : [];
  const excluded = thread?.excluded ?? [];
  const enabled = rows.filter((r) => !excluded.includes(r.id));

  return (
    <div ref={rootRef} className="relative max-w-[42%] text-xs">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
          project
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
        )}
      >
        <span className="truncate">
          {project
            ? `${project.name} · ${enabled.filter((r) => r.id.startsWith('note:')).length} notes${
                enabled.some((r) => r.id === 'course') ? ' + Course' : ''
              }`
            : 'Project'}
        </span>
        <ChevronDown
          className={cn('h-3.5 w-3.5 shrink-0 transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="locus-overlay-safe absolute right-0 top-full z-50 mt-2 max-h-80 w-64 overflow-y-auto rounded-locus-md p-2.5 text-xs">
          <div className="mb-1.5 px-1.5 text-[10.5px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Link Chat to Project
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                change('', []);
                setOpen(false);
              }}
              className={cn(
                'flex w-full items-center justify-between rounded-locus-xs px-2.5 py-1.5 text-left transition',
                !project
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <span>No project</span>
              {!project && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
            {projects.map((p) => {
              const active = project?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    change(p.id, []);
                    if (rows.length === 0) setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-locus-xs px-2.5 py-1.5 text-left transition',
                    active
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]',
                  )}
                >
                  <span className="truncate">{p.name}</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {project && rows.length > 0 && (
            <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
              <div className="mb-1 px-1.5 text-[10.5px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Active Sources
              </div>
              <div className="space-y-0.5">
                {rows.map((r) => {
                  const checked = !excluded.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className="flex cursor-pointer items-center gap-2 rounded-locus-xs px-2 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          change(
                            project.id,
                            e.target.checked
                              ? excluded.filter((x) => x !== r.id)
                              : [...excluded, r.id],
                          )
                        }
                        className="h-3.5 w-3.5 shrink-0 accent-[var(--accent-primary)]"
                      />
                      <span className="truncate">{r.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PluginPicker({ value, change }: { value: string; change: (v: string) => void }) {
  const [open, set] = useState(false);
  const match = /(?:^|\s)@([\w]*)$/.exec(value);
  return (
    <div className="relative mb-1 w-fit text-xs">
      <button
        type="button"
        className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        onClick={() => set(!open)}
      >
        @ Plugins
      </button>
      {(open || match) && (
        <div className="locus-overlay-safe absolute bottom-full z-30 mb-1 w-48 rounded-locus-sm p-1.5">
          {plugins
            .filter((n) => open || n.toLowerCase().startsWith(match?.[1].toLowerCase() ?? ''))
            .map((n) => (
              <button
                key={n}
                type="button"
                className="block w-full rounded-locus-xs px-2.5 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
                onClick={() => {
                  change(
                    (match ? value.slice(0, value.lastIndexOf('@')) : value + ' ') + '@' + n + ' ',
                  );
                  set(false);
                }}
              >
                @{n}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

export function ReplyTools({ raw, workspace }: { raw: string; workspace: string }) {
  const { text, actions } = parseReply(raw);
  const folders = Object.values(useLibraryStore((s) => s.foldersById)).filter(
    (f) => workspace === 'all' || f.workspace_ids.includes(workspace),
  );
  const [status, set] = useState('');
  return (
    <div className="mb-3 text-xs">
      {actions.map((a, i) => {
        try {
          return <ActionCard key={i} plan={mutation(a)} />;
        } catch (e) {
          return <p key={i}>{String(e)}</p>;
        }
      })}
      {text.trim() && folders.length > 0 && (
        <select
          aria-label="Save reply to folder"
          value=""
          className="max-w-52 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1 text-[var(--text-primary)]"
          onChange={async (e) => {
            const folder = folders.find((f) => f.id === e.target.value);
            if (!folder) return;
            try {
              await useLibraryStore.getState().createMarkdownNote({
                title: text.trim().slice(0, 70),
                folderId: folder.id,
                workspaceIds: workspace === 'all' ? folder.workspace_ids : [workspace],
                contentMd: text,
                openImmediately: false,
              });
              set('Saved to ' + folder.name);
            } catch (err) {
              set(String(err));
            }
          }}
        >
          <option value="">Save to folder…</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      )}{' '}
      {status}
    </div>
  );
}
