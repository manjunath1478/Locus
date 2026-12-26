import {
  listSortedWorkspacePaths,
  normalizeStudioPath,
  type CodeStudioWorkspace,
} from '@/lib/codeStudioWorkspace';

export interface StudioTerminalCommandContext {
  workspace: CodeStudioWorkspace;
  onCreateFile: (path: string) => void;
  onDeleteFile: (path: string) => void;
  onSelectFile: (path: string) => void;
  onRunFile: (path?: string) => Promise<void>;
  onGitStatus: () => Promise<string>;
  onGitLog: () => Promise<string>;
  onGitCommit: (message: string) => Promise<string>;
  onGitBranch: (branchName?: string) => Promise<string>;
}

export interface StudioTerminalCommandResult {
  lines: string[];
  clear?: boolean;
}

const NATIVE_UNAVAILABLE_TOOLS = new Set([
  'gcc',
  'g++',
  'clang',
  'clang++',
  'javac',
  'java',
  'npm',
  'node',
  'python',
  'python3',
]);

/**
 * Honest local command processor for Batchify Code Studio's xterm.js terminal.
 * Executes real commands against the virtual workspace, RuntimeAdapters, and isomorphic-git.
 */
export async function executeStudioTerminalCommand(
  rawInput: string,
  ctx: StudioTerminalCommandContext,
): Promise<StudioTerminalCommandResult> {
  const input = rawInput.trim();
  if (!input) return { lines: [] };

  const tokens = input.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
  const cmd = (tokens[0] ?? '').toLowerCase();
  const args = tokens.slice(1).map((t) => t.replace(/^"|"$/g, ''));

  if (cmd === 'clear' || cmd === 'cls') {
    return { lines: [], clear: true };
  }

  if (cmd === 'help') {
    return {
      lines: [
        'LOCUS Code Studio Local Console — Available commands:',
        '  ls                 List files in this course workspace',
        '  pwd                Show virtual workspace path',
        '  cat <file>         Print file contents',
        '  open <file>        Open file in Monaco Editor',
        '  touch <file>       Create a new file',
        '  rm <file>          Delete a file from workspace',
        '  run [file]         Run active file (or specified file) in Worker sandbox',
        '  git status         Inspect local isomorphic-git status',
        '  git commit -m "…"  Stage all files and commit locally',
        '  git log            Show local commit history',
        '  git branch [name]  List branches or create a new local branch',
        '  history            Show command history for this terminal session',
        '  clear              Clear terminal output',
      ],
    };
  }

  if (cmd === 'pwd') {
    return { lines: [`/workspace/${ctx.workspace.batchId}`] };
  }

  if (cmd === 'ls') {
    const paths = listSortedWorkspacePaths(ctx.workspace);
    return {
      lines: paths.length > 0 ? paths.map((p) => `  ${p}`) : ['(empty workspace)'],
    };
  }

  if (cmd === 'cat') {
    const target = args[0] ? normalizeStudioPath(args[0]) : ctx.workspace.activeFilePath;
    const file = ctx.workspace.files[target];
    if (!file) return { lines: [`cat: ${target}: No such file in workspace`] };
    return { lines: file.content.split('\n') };
  }

  if (cmd === 'open') {
    if (!args[0]) return { lines: ['Usage: open <file>'] };
    const target = normalizeStudioPath(args[0]);
    if (!ctx.workspace.files[target]) {
      return { lines: [`open: ${target}: No such file in workspace`] };
    }
    ctx.onSelectFile(target);
    return { lines: [`Opened ${target}`] };
  }

  if (cmd === 'touch') {
    if (!args[0]) return { lines: ['Usage: touch <path/to/file.ext>'] };
    const target = normalizeStudioPath(args[0]);
    ctx.onCreateFile(target);
    return { lines: [`Created ${target}`] };
  }

  if (cmd === 'rm') {
    if (!args[0]) return { lines: ['Usage: rm <path/to/file.ext>'] };
    const target = normalizeStudioPath(args[0]);
    if (!ctx.workspace.files[target]) {
      return { lines: [`rm: ${target}: No such file`] };
    }
    if (Object.keys(ctx.workspace.files).length <= 1) {
      return { lines: ['rm: cannot remove the last file in the workspace'] };
    }
    ctx.onDeleteFile(target);
    return { lines: [`Deleted ${target}`] };
  }

  if (cmd === 'run') {
    const target = args[0] ? normalizeStudioPath(args[0]) : undefined;
    if (target && !ctx.workspace.files[target]) {
      return { lines: [`run: ${target}: No such file in workspace`] };
    }
    await ctx.onRunFile(target);
    return { lines: [] };
  }

  if (cmd === 'git') {
    const sub = (args[0] ?? '').toLowerCase();
    if (sub === 'status') {
      const out = await ctx.onGitStatus();
      return { lines: out.split('\n') };
    }
    if (sub === 'log') {
      const out = await ctx.onGitLog();
      return { lines: out.split('\n') };
    }
    if (sub === 'branch') {
      const out = await ctx.onGitBranch(args[1]);
      return { lines: out.split('\n') };
    }
    if (sub === 'commit') {
      const mIdx = args.indexOf('-m');
      const msg = mIdx !== -1 ? args.slice(mIdx + 1).join(' ') : args.slice(1).join(' ');
      if (!msg.trim()) {
        return { lines: ['Usage: git commit -m "Your commit message"'] };
      }
      const out = await ctx.onGitCommit(msg);
      return { lines: out.split('\n') };
    }
    return {
      lines: [
        'Supported local git commands: git status | git commit -m "msg" | git log | git branch [name]',
      ],
    };
  }

  if (NATIVE_UNAVAILABLE_TOOLS.has(cmd)) {
    return {
      lines: [
        `${cmd}: native OS binaries are not installed in this browser sandbox.`,
        cmd === 'python' || cmd === 'python3' || cmd === 'node'
          ? `Tip: use "run <file>" to execute JS/TS/Python in LOCUS's isolated Web Worker runtime.`
          : cmd === 'gcc' || cmd === 'g++' || cmd === 'clang' || cmd === 'clang++'
            ? `C/C++ is Experimental: use "run <file>" or the Runtimes panel to opt into browser Clang WASM (~34 MB, cached), or export ZIP to compile locally.`
            : `Java execution is Experimental (local-only). Save & export ZIP to compile with your local JDK.`,
      ],
    };
  }

  return {
    lines: [`Unknown command "${cmd}". Type "help" to list supported workspace commands.`],
  };
}
