import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  commitAllWorkspaceChanges,
  ensureAndInspectGitRepo,
  switchOrCreateGitBranch,
  type GitWorkspaceSummary,
} from '@/lib/codeStudioGit';
import type { CodeStudioFile } from '@/lib/codeStudioWorkspace';
import { cn } from '@/lib/utils';

export interface StudioGitPanelProps {
  files: Record<string, CodeStudioFile>;
  gitEntries: Record<string, string>;
  onGitUpdated: (
    nextGitEntries: Record<string, string>,
    branch: string,
    checkedOutFiles?: Record<string, string>,
  ) => void;
}

export function StudioGitPanel({
  files,
  gitEntries,
  onGitUpdated,
}: StudioGitPanelProps) {
  const [summary, setSummary] = useState<GitWorkspaceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [committing, setCommitting] = useState(false);
  const [commitMessage, setCommitMessage] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [creatingBranch, setCreatingBranch] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await ensureAndInspectGitRepo(files, gitEntries);
      setSummary(result);
      onGitUpdated(result.gitEntries, result.branch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not inspect local Git repo.');
    } finally {
      setLoading(false);
    }
  }, [files, gitEntries, onGitUpdated]);

  // Auto-initialize local repo when Git panel opens (confirmed user decision)
  useEffect(() => {
    void refreshStatus();
    // Refresh on mount and when file count/timestamps change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Object.keys(files).length]);

  const handleCommit = async () => {
    const msg = commitMessage.trim();
    if (!msg) return;
    setCommitting(true);
    setError(null);
    try {
      const { summary: nextSummary, oid } = await commitAllWorkspaceChanges(
        files,
        summary?.gitEntries ?? gitEntries,
        msg,
      );
      setSummary(nextSummary);
      setCommitMessage('');
      onGitUpdated(nextSummary.gitEntries, nextSummary.branch);
      pushSmartToast(`Committed ${oid.slice(0, 7)} locally`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Git commit failed.');
    } finally {
      setCommitting(false);
    }
  };

  const handleBranchSwitch = async (branchName: string, createNew: boolean) => {
    setError(null);
    try {
      const { summary: nextSummary, checkedOutFiles } =
        await switchOrCreateGitBranch(
          files,
          summary?.gitEntries ?? gitEntries,
          branchName,
          createNew,
        );
      setSummary(nextSummary);
      setNewBranchName('');
      setCreatingBranch(false);
      onGitUpdated(nextSummary.gitEntries, nextSummary.branch, checkedOutFiles);
      pushSmartToast(
        createNew
          ? `Created & switched to branch "${nextSummary.branch}"`
          : `Switched to branch "${nextSummary.branch}"`,
        'success',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Branch operation failed.');
    }
  };

  return (
    <div
      data-testid="studio-git-panel"
      className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
          <GitBranch className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>{summary?.branch ?? 'main'}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCreatingBranch((p) => !p)}
            title="New branch"
            className="inline-flex h-7 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>Branch</span>
          </button>
          <button
            type="button"
            onClick={() => void refreshStatus()}
            title="Refresh Git status"
            aria-label="Refresh Git status"
            className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RefreshCw
              className={cn('h-3 w-3', loading && 'animate-spin')}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {creatingBranch ? (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={newBranchName}
            onChange={(e) => setNewBranchName(e.target.value)}
            placeholder="feature/dp-solution"
            className="h-7 min-w-0 flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <button
            type="button"
            disabled={!newBranchName.trim()}
            onClick={() => void handleBranchSwitch(newBranchName, true)}
            className="locus-accent-btn h-7 rounded-locus-sm px-2 text-[11px] font-semibold disabled:opacity-45"
          >
            Create
          </button>
        </div>
      ) : null}

      {summary && summary.branches.length > 1 ? (
        <div className="flex flex-wrap items-center gap-1">
          {summary.branches.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => {
                if (b !== summary.branch) void handleBranchSwitch(b, false);
              }}
              className={cn(
                'rounded-locus-xs border px-2 py-0.5 font-mono text-[10px] transition',
                b === summary.branch
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {b}
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <p className="rounded-locus-sm border border-rose-500/35 bg-rose-500/10 p-2 text-[11px] text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300">
          {error}
        </p>
      ) : null}

      {/* Commit Box */}
      <div className="space-y-1.5">
        <input
          type="text"
          data-testid="git-commit-input"
          value={commitMessage}
          onChange={(e) => setCommitMessage(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && commitMessage.trim()) {
              void handleCommit();
            }
          }}
          placeholder="Commit message (stages all changes)..."
          className="h-8 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
        />
        <button
          type="button"
          data-testid="git-commit-btn"
          disabled={committing || !commitMessage.trim()}
          onClick={() => void handleCommit()}
          className="locus-accent-btn inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-locus-sm text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
        >
          {committing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Commit All Locally</span>
        </button>
      </div>

      {/* Changed Files */}
      <div>
        <p className="mb-1.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          Changes ({summary?.changes.length ?? 0})
        </p>
        {loading && !summary ? (
          <p className="text-[11px] text-[var(--text-muted)]">Initializing local Git...</p>
        ) : summary && summary.changes.length > 0 ? (
          <ul className="space-y-1">
            {summary.changes.map((c) => (
              <li
                key={c.path}
                className="flex items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px]"
              >
                <span className="truncate text-[var(--text-primary)]">{c.path}</span>
                <span
                  className={cn(
                    'shrink-0 text-[10px] font-semibold uppercase',
                    c.status === 'untracked'
                      ? 'text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400'
                      : c.status === 'deleted'
                        ? 'text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400'
                        : 'text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300',
                  )}
                >
                  {c.status === 'untracked' ? 'U' : c.status === 'deleted' ? 'D' : 'M'}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-[var(--text-muted)]">
            Working tree clean.
          </p>
        )}
      </div>

      {/* Commit History */}
      <div>
        <p className="mb-1.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          Local Commits ({summary?.commits.length ?? 0})
        </p>
        {summary && summary.commits.length > 0 ? (
          <ul className="space-y-1.5">
            {summary.commits.map((commit) => (
              <li
                key={commit.oid}
                className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--accent-primary)]">
                    <GitCommitHorizontal className="h-3 w-3" aria-hidden="true" />
                    {commit.shortOid}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                    {new Date(commit.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-primary)]">
                  {commit.message}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-[var(--text-muted)]">
            No commits yet. Write a message above to record your first checkpoint.
          </p>
        )}
      </div>
    </div>
  );
}
