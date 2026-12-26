import { describe, expect, it } from 'vitest';
import { executeStudioTerminalCommand } from '@/lib/codeStudioTerminal';
import {
  createDefaultCodeStudioWorkspace,
  createWorkspaceFile,
  deleteWorkspaceFile,
} from '@/lib/codeStudioWorkspace';

describe('codeStudioTerminal command processor', () => {
  function buildHarness() {
    let ws = createDefaultCodeStudioWorkspace('batch-term-1', 'Systems');
    const selected: string[] = [];
    const ran: Array<string | undefined> = [];

    const runCmd = (cmd: string) =>
      executeStudioTerminalCommand(cmd, {
        workspace: ws,
        onCreateFile: (p) => {
          ws = createWorkspaceFile(ws, p).workspace;
        },
        onDeleteFile: (p) => {
          ws = deleteWorkspaceFile(ws, p);
        },
        onSelectFile: (p) => {
          selected.push(p);
        },
        onRunFile: async (p) => {
          ran.push(p);
        },
        onGitStatus: async () => 'On branch main\nnothing to commit',
        onGitLog: async () => 'abc1234 Initial commit',
        onGitCommit: async (msg) => `[main def5678] ${msg}`,
        onGitBranch: async (b) => (b ? `Switched to '${b}'` : '* main'),
      });

    return { runCmd, getWorkspace: () => ws, selected, ran };
  }

  it('handles workspace inspection and file commands', async () => {
    const h = buildHarness();

    const lsRes = await h.runCmd('ls');
    expect(lsRes.lines.join('\n')).toContain('src/main.js');

    const touchRes = await h.runCmd('touch src/notes.ts');
    expect(touchRes.lines[0]).toBe('Created src/notes.ts');
    expect(h.getWorkspace().files['src/notes.ts']).toBeDefined();

    const openRes = await h.runCmd('open src/notes.ts');
    expect(openRes.lines[0]).toBe('Opened src/notes.ts');
    expect(h.selected).toContain('src/notes.ts');

    const rmRes = await h.runCmd('rm src/notes.ts');
    expect(rmRes.lines[0]).toBe('Deleted src/notes.ts');
    expect(h.getWorkspace().files['src/notes.ts']).toBeUndefined();
  });

  it('routes git subcommands and run commands cleanly', async () => {
    const h = buildHarness();

    const status = await h.runCmd('git status');
    expect(status.lines[0]).toContain('On branch main');

    const commit = await h.runCmd('git commit -m "Solve binary search"');
    expect(commit.lines[0]).toContain('Solve binary search');

    await h.runCmd('run src/practice.py');
    expect(h.ran).toEqual(['src/practice.py']);
  });

  it('gives honest local-only notices for native OS compilers', async () => {
    const h = buildHarness();
    const gcc = await h.runCmd('gcc main.c');
    expect(gcc.lines.join(' ')).toMatch(/Experimental|not installed/i);

    const clear = await h.runCmd('clear');
    expect(clear.clear).toBe(true);
  });
});
