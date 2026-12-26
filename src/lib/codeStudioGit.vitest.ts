import { describe, expect, it } from 'vitest';
import {
  commitAllWorkspaceChanges,
  ensureAndInspectGitRepo,
  switchOrCreateGitBranch,
} from '@/lib/codeStudioGit';
import {
  createDefaultCodeStudioWorkspace,
  updateWorkspaceFileContent,
} from '@/lib/codeStudioWorkspace';

describe('codeStudioGit local isomorphic-git engine', () => {
  it('auto-initializes a local repo, commits changes, and persists .git entries cleanly', async () => {
    const ws = createDefaultCodeStudioWorkspace('batch-git-1', 'Algorithms');

    // Auto-init when panel opens
    const initial = await ensureAndInspectGitRepo(ws.files, ws.gitEntries);
    expect(initial.initialized).toBe(true);
    expect(initial.branch).toBe('main');
    expect(initial.changes.length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(initial.gitEntries).some((k) => k === '/.git/HEAD')).toBe(true);

    // Stage all & commit
    const committed = await commitAllWorkspaceChanges(
      ws.files,
      initial.gitEntries,
      'Initial course starter',
    );
    expect(committed.oid.length).toBeGreaterThanOrEqual(7);
    expect(committed.summary.changes).toHaveLength(0);
    expect(committed.summary.commits[0]?.message).toBe('Initial course starter');

    // Modify a file and verify status detects the modification after reload round-trip
    const edited = updateWorkspaceFileContent(
      ws,
      'src/main.js',
      'console.log("updated for lecture 2");\n',
    );
    const inspected = await ensureAndInspectGitRepo(
      edited.files,
      committed.summary.gitEntries,
    );
    expect(inspected.changes.some((c) => c.path === 'src/main.js')).toBe(true);
  });

  it('creates and switches local branches with checked-out file snapshots', async () => {
    const ws = createDefaultCodeStudioWorkspace('batch-git-2', 'Dynamic Programming');
    const init = await ensureAndInspectGitRepo(ws.files, {});
    const c1 = await commitAllWorkspaceChanges(
      ws.files,
      init.gitEntries,
      'Base main commit',
    );

    // Create feature branch
    const created = await switchOrCreateGitBranch(
      ws.files,
      c1.summary.gitEntries,
      'feature/memoization',
      true,
    );
    expect(created.summary.branch).toBe('feature/memoization');
    expect(created.summary.branches).toContain('main');
    expect(created.summary.branches).toContain('feature/memoization');

    // Commit different content on feature branch
    const branchWs = updateWorkspaceFileContent(
      ws,
      'src/main.js',
      'console.log("memoized version");\n',
    );
    const c2 = await commitAllWorkspaceChanges(
      branchWs.files,
      created.summary.gitEntries,
      'Add memoization',
    );
    expect(c2.summary.commits[0]?.message).toBe('Add memoization');

    // Switch back to main and confirm original main file content is restored
    const backToMain = await switchOrCreateGitBranch(
      branchWs.files,
      c2.summary.gitEntries,
      'main',
      false,
    );
    expect(backToMain.summary.branch).toBe('main');
    expect(backToMain.checkedOutFiles['src/main.js']).toBe(
      ws.files['src/main.js']?.content,
    );
  });
});
