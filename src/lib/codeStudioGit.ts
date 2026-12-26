import { Buffer as BufferPolyfill } from 'buffer';
import type { CodeStudioFile } from '@/lib/codeStudioWorkspace';

export interface GitFileStatus {
  path: string;
  status: 'untracked' | 'modified' | 'deleted' | 'unmodified';
}

export interface GitCommitEntry {
  oid: string;
  shortOid: string;
  message: string;
  author: string;
  timestamp: number;
}

export interface GitWorkspaceSummary {
  initialized: boolean;
  branch: string;
  branches: string[];
  changes: GitFileStatus[];
  commits: GitCommitEntry[];
  gitEntries: Record<string, string>;
}

interface FsStatLike {
  isFile(): boolean;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
  size: number;
  mtimeMs: number;
  ctimeMs: number;
  mode: number;
  dev: number;
  ino: number;
  uid: number;
  gid: number;
}

function ensureGlobalBuffer(): void {
  const g = globalThis as unknown as { Buffer?: typeof BufferPolyfill };
  if (!g.Buffer) {
    g.Buffer = BufferPolyfill;
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  ensureGlobalBuffer();
  return BufferPolyfill.from(bytes).toString('base64');
}

function base64ToUint8(b64: string): Uint8Array {
  ensureGlobalBuffer();
  return new Uint8Array(BufferPolyfill.from(b64, 'base64'));
}

function makeEnoent(filepath: string): Error & { code: string } {
  const err = new Error(`ENOENT: no such file or directory, open '${filepath}'`) as Error & {
    code: string;
  };
  err.code = 'ENOENT';
  return err;
}

function makeEexist(filepath: string): Error & { code: string } {
  const err = new Error(`EEXIST: file already exists, '${filepath}'`) as Error & {
    code: string;
  };
  err.code = 'EEXIST';
  return err;
}

function normalizePosix(p: string): string {
  const parts = p.replace(/\\/g, '/').split('/').filter(Boolean);
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return '/' + stack.join('/');
}

/**
 * Lightweight Promise-based POSIX virtual filesystem compatible with isomorphic-git.
 * Synchronizes workspace source files and persists `.git/*` binary entries as base64 strings.
 */
class VirtualGitFs {
  private files = new Map<string, Uint8Array>();
  private dirs = new Set<string>(['/']);
  public readonly promises: {
    readFile: (
      filepath: string,
      opts?: { encoding?: string } | string,
    ) => Promise<Uint8Array | string>;
    writeFile: (filepath: string, data: Uint8Array | string) => Promise<void>;
    unlink: (filepath: string) => Promise<void>;
    readdir: (filepath: string) => Promise<string[]>;
    mkdir: (filepath: string) => Promise<void>;
    rmdir: (filepath: string) => Promise<void>;
    stat: (filepath: string) => Promise<FsStatLike>;
    lstat: (filepath: string) => Promise<FsStatLike>;
    readlink: (filepath: string) => Promise<string>;
    symlink: () => Promise<void>;
  };

  constructor(
    workspaceFiles: Record<string, CodeStudioFile>,
    gitEntries: Record<string, string>,
  ) {
    ensureGlobalBuffer();
    const encoder = new TextEncoder();

    for (const [gitPath, b64] of Object.entries(gitEntries)) {
      const full = normalizePosix(gitPath);
      this.ensureParentDirs(full);
      this.files.set(full, base64ToUint8(b64));
    }

    for (const file of Object.values(workspaceFiles)) {
      const full = normalizePosix('/' + file.path);
      this.ensureParentDirs(full);
      this.files.set(full, encoder.encode(file.content));
    }

    this.promises = this.buildPromisesApi();
  }

  private ensureParentDirs(fullPath: string): void {
    const parts = fullPath.split('/').filter(Boolean);
    let curr = '';
    for (let i = 0; i < parts.length - 1; i += 1) {
      curr += '/' + parts[i];
      this.dirs.add(curr);
    }
  }

  exportGitEntries(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [path, bytes] of this.files.entries()) {
      if (path.startsWith('/.git/')) {
        out[path] = uint8ToBase64(bytes);
      }
    }
    return out;
  }

  exportWorkspaceTextFiles(): Record<string, string> {
    const decoder = new TextDecoder();
    const out: Record<string, string> = {};
    for (const [path, bytes] of this.files.entries()) {
      if (path.startsWith('/.git/')) continue;
      out[path.replace(/^\/+/, '')] = decoder.decode(bytes);
    }
    return out;
  }

  private buildPromisesApi() {
    return {
      readFile: async (
        filepath: string,
        opts?: { encoding?: string } | string,
      ): Promise<Uint8Array | string> => {
        const p = normalizePosix(filepath);
        const data = this.files.get(p);
        if (!data) throw makeEnoent(p);
        const encoding = typeof opts === 'string' ? opts : opts?.encoding;
        if (encoding === 'utf8' || encoding === 'utf-8') {
          return new TextDecoder().decode(data);
        }
        return BufferPolyfill.from(data);
      },

      writeFile: async (
        filepath: string,
        data: Uint8Array | string,
      ): Promise<void> => {
        const p = normalizePosix(filepath);
        this.ensureParentDirs(p);
        const bytes =
          typeof data === 'string'
            ? new TextEncoder().encode(data)
            : new Uint8Array(data);
        this.files.set(p, bytes);
      },

      unlink: async (filepath: string): Promise<void> => {
        const p = normalizePosix(filepath);
        if (!this.files.delete(p)) throw makeEnoent(p);
      },

      readdir: async (filepath: string): Promise<string[]> => {
        const p = normalizePosix(filepath);
        if (!this.dirs.has(p)) throw makeEnoent(p);
        const prefix = p === '/' ? '/' : `${p}/`;
        const children = new Set<string>();
        for (const f of this.files.keys()) {
          if (f.startsWith(prefix)) {
            const rest = f.slice(prefix.length);
            const first = rest.split('/')[0];
            if (first) children.add(first);
          }
        }
        for (const d of this.dirs) {
          if (d !== p && d.startsWith(prefix)) {
            const rest = d.slice(prefix.length);
            const first = rest.split('/')[0];
            if (first) children.add(first);
          }
        }
        return Array.from(children).sort();
      },

      mkdir: async (filepath: string): Promise<void> => {
        const p = normalizePosix(filepath);
        if (this.dirs.has(p)) throw makeEexist(p);
        this.ensureParentDirs(p);
        this.dirs.add(p);
      },

      rmdir: async (filepath: string): Promise<void> => {
        const p = normalizePosix(filepath);
        if (!this.dirs.has(p)) throw makeEnoent(p);
        this.dirs.delete(p);
      },

      stat: async (filepath: string): Promise<FsStatLike> => {
        const p = normalizePosix(filepath);
        const fileData = this.files.get(p);
        if (fileData !== undefined) {
          return {
            isFile: () => true,
            isDirectory: () => false,
            isSymbolicLink: () => false,
            size: fileData.byteLength,
            mtimeMs: Date.now(),
            ctimeMs: Date.now(),
            mode: 0o100644,
            dev: 1,
            ino: 1,
            uid: 0,
            gid: 0,
          };
        }
        if (this.dirs.has(p)) {
          return {
            isFile: () => false,
            isDirectory: () => true,
            isSymbolicLink: () => false,
            size: 0,
            mtimeMs: Date.now(),
            ctimeMs: Date.now(),
            mode: 0o040755,
            dev: 1,
            ino: 1,
            uid: 0,
            gid: 0,
          };
        }
        throw makeEnoent(p);
      },

      lstat: async (filepath: string): Promise<FsStatLike> => {
        return this.promises.stat(filepath);
      },

      readlink: async (filepath: string): Promise<string> => {
        throw makeEnoent(filepath);
      },

      symlink: async (): Promise<void> => {
        // Not needed for local commit/branch workflows
      },
    };
  }
}

let cachedGitModule: Promise<typeof import('isomorphic-git')> | null = null;

async function loadIsomorphicGit() {
  ensureGlobalBuffer();
  if (!cachedGitModule) {
    cachedGitModule = import('isomorphic-git');
  }
  const mod = await cachedGitModule;
  return (mod as unknown as { default?: typeof import('isomorphic-git') }).default ?? mod;
}

const DEFAULT_AUTHOR = {
  name: 'LOCUS Learner',
  email: 'learner@locus.local',
};

async function collectGitSummary(
  git: typeof import('isomorphic-git'),
  vfs: VirtualGitFs,
): Promise<GitWorkspaceSummary> {
  const fs = vfs as unknown as Parameters<typeof git.statusMatrix>[0]['fs'];
  const dir = '/';

  let branch = 'main';
  try {
    const current = await git.currentBranch({ fs, dir, fullname: false });
    if (current) branch = current;
  } catch {
    branch = 'main';
  }

  let branches: string[] = [branch];
  try {
    const listed = await git.listBranches({ fs, dir });
    if (listed.length > 0) branches = listed;
  } catch {
    branches = [branch];
  }

  const changes: GitFileStatus[] = [];
  try {
    const matrix = await git.statusMatrix({ fs, dir });
    for (const [filepath, head, workdir, stage] of matrix) {
      if (head === 0 && workdir === 2 && stage === 0) {
        changes.push({ path: filepath, status: 'untracked' });
      } else if (head === 1 && workdir === 0) {
        changes.push({ path: filepath, status: 'deleted' });
      } else if (head !== workdir || workdir !== stage) {
        changes.push({ path: filepath, status: 'modified' });
      }
    }
  } catch {
    // Uncommitted fresh repo before first commit
  }

  const commits: GitCommitEntry[] = [];
  try {
    const log = await git.log({ fs, dir, depth: 20 });
    for (const entry of log) {
      commits.push({
        oid: entry.oid,
        shortOid: entry.oid.slice(0, 7),
        message: entry.commit.message.trim(),
        author: entry.commit.author.name,
        timestamp: entry.commit.author.timestamp * 1000,
      });
    }
  } catch {
    // No commits yet
  }

  return {
    initialized: true,
    branch,
    branches,
    changes,
    commits,
    gitEntries: vfs.exportGitEntries(),
  };
}

/**
 * Auto-initializes a local Git repository if none exists and returns live status, branches & commits.
 */
export async function ensureAndInspectGitRepo(
  workspaceFiles: Record<string, CodeStudioFile>,
  gitEntries: Record<string, string>,
): Promise<GitWorkspaceSummary> {
  const git = await loadIsomorphicGit();
  const vfs = new VirtualGitFs(workspaceFiles, gitEntries);
  const fs = vfs as unknown as Parameters<typeof git.init>[0]['fs'];

  const hasGitHead = Object.keys(gitEntries).some((k) => k === '/.git/HEAD');
  if (!hasGitHead) {
    await git.init({ fs, dir: '/', defaultBranch: 'main' });
  }

  return collectGitSummary(git, vfs);
}

/**
 * Stages all current workspace changes and records a real local Git commit via isomorphic-git.
 */
export async function commitAllWorkspaceChanges(
  workspaceFiles: Record<string, CodeStudioFile>,
  gitEntries: Record<string, string>,
  message: string,
): Promise<{ summary: GitWorkspaceSummary; oid: string }> {
  const trimmed = message.trim();
  if (!trimmed) {
    throw new Error('Commit message cannot be empty.');
  }

  const git = await loadIsomorphicGit();
  const vfs = new VirtualGitFs(workspaceFiles, gitEntries);
  const fs = vfs as unknown as Parameters<typeof git.commit>[0]['fs'];
  const dir = '/';

  const hasGitHead = Object.keys(gitEntries).some((k) => k === '/.git/HEAD');
  if (!hasGitHead) {
    await git.init({ fs, dir, defaultBranch: 'main' });
  }

  const matrix = await git.statusMatrix({ fs, dir });
  for (const [filepath, , workdir] of matrix) {
    if (workdir === 0) {
      await git.remove({ fs, dir, filepath });
    } else {
      await git.add({ fs, dir, filepath });
    }
  }

  const oid = await git.commit({
    fs,
    dir,
    message: trimmed,
    author: DEFAULT_AUTHOR,
  });

  const summary = await collectGitSummary(git, vfs);
  return { summary, oid };
}

/**
 * Creates or switches local Git branches cleanly inside the workspace repo.
 */
export async function switchOrCreateGitBranch(
  workspaceFiles: Record<string, CodeStudioFile>,
  gitEntries: Record<string, string>,
  branchName: string,
  createNew = false,
): Promise<{
  summary: GitWorkspaceSummary;
  checkedOutFiles: Record<string, string>;
}> {
  const cleanName = branchName.trim().replace(/[^A-Za-z0-9/_-]/g, '-');
  if (!cleanName) {
    throw new Error('Branch name is required.');
  }
  const git = await loadIsomorphicGit();
  const vfs = new VirtualGitFs(workspaceFiles, gitEntries);
  const fs = vfs as unknown as Parameters<typeof git.branch>[0]['fs'];
  const dir = '/';

  const hasGitHead = Object.keys(gitEntries).some((k) => k === '/.git/HEAD');
  if (!hasGitHead) {
    await git.init({ fs, dir, defaultBranch: 'main' });
  }

  if (createNew) {
    await git.branch({ fs, dir, ref: cleanName, checkout: true });
  } else {
    await git.checkout({ fs, dir, ref: cleanName, force: true });
  }

  const summary = await collectGitSummary(git, vfs);
  return {
    summary,
    checkedOutFiles: vfs.exportWorkspaceTextFiles(),
  };
}
