import { describe, expect, it, vi } from 'vitest';
import {
  ClangWasmToolchainController,
  computeSha256Hex,
  downloadAndVerifyToolchainAsset,
  runWasiPreview1Binary,
} from '@/lib/codeLabClangWasm';
import { ClangWasmRuntimeAdapter } from '@/lib/codeLabRuntime';
import {
  detectShortcutConflict,
  getDefaultStudioShortcuts,
  matchesShortcutChord,
  STUDIO_SHORTCUT_DEFINITIONS,
} from '@/lib/codeStudioShortcuts';
import {
  appendTerminalLines,
  clearTerminalSession,
  closeEditorGroup,
  closeTabInGroup,
  closeTerminalSession,
  createDefaultLayoutState,
  createDefaultTerminalDockState,
  createTerminalSession,
  fuzzyMatchScore,
  moveOrReorderTab,
  openFileInGroup,
  parseQuickOpenQuery,
  rankQuickOpenFiles,
  recordTerminalHistory,
  searchWorkspaceFiles,
  splitEditorGroup,
} from '@/lib/codeStudioWorkbench';
import type { CodeStudioFile } from '@/lib/codeStudioWorkspace';

function makeFiles(): Record<string, CodeStudioFile> {
  const now = Date.now();
  return {
    'src/main.ts': {
      path: 'src/main.ts',
      language: 'typescript',
      content: 'export function binarySearch(arr: number[], target: number) {\n  return arr.indexOf(target);\n}\n',
      updatedAt: now,
    },
    'src/helper.py': {
      path: 'src/helper.py',
      language: 'python',
      content: 'def BinarySearch(arr, target):\n    return target in arr\n',
      updatedAt: now,
    },
    'README.md': {
      path: 'README.md',
      language: 'javascript',
      content: '# Course Notes\nPractice binary search daily.\n',
      updatedAt: now,
    },
  };
}

describe('Phase 2: Independent Editor Groups, Splits & Draggable Tabs', () => {
  it('opens with a single editor pane by default and supports vertical and horizontal splits', () => {
    const initial = createDefaultLayoutState(
      ['src/main.ts', 'src/helper.py'],
      'src/main.ts',
    );
    expect(initial.groups).toHaveLength(1);
    expect(initial.groups[0]?.activeFilePath).toBe('src/main.ts');

    const verticalSplit = splitEditorGroup(initial, 'vertical', 'group-1', 'src/helper.py');
    expect(verticalSplit.groups).toHaveLength(2);
    expect(verticalSplit.splitDirection).toBe('vertical');
    expect(verticalSplit.groups[1]?.activeFilePath).toBe('src/helper.py');

    const horizontalSplit = splitEditorGroup(verticalSplit, 'horizontal', 'group-2', 'README.md');
    expect(horizontalSplit.groups).toHaveLength(3);
    expect(horizontalSplit.splitDirection).toBe('horizontal');
    expect(horizontalSplit.groups[2]?.activeFilePath).toBe('README.md');
  });

  it('reorders tabs within a group and drags tabs across independent editor groups cleanly', () => {
    const base = createDefaultLayoutState(
      ['src/main.ts', 'src/helper.py', 'README.md'],
      'src/main.ts',
    );
    // Reorder within group-1: drag README.md to index 0
    const reordered = moveOrReorderTab(base, 'group-1', 'group-1', 'README.md', 0);
    expect(reordered.groups[0]?.openTabs).toEqual([
      'README.md',
      'src/main.ts',
      'src/helper.py',
    ]);

    // Split and drag src/helper.py from group-1 into group-2
    const split = splitEditorGroup(reordered, 'vertical', 'group-1', 'src/main.ts');
    const moved = moveOrReorderTab(split, 'group-1', 'group-2', 'src/helper.py', 1);
    expect(moved.groups[0]?.openTabs).toEqual(['README.md', 'src/main.ts']);
    expect(moved.groups[1]?.openTabs).toEqual(['src/main.ts', 'src/helper.py']);
    expect(moved.groups[1]?.activeFilePath).toBe('src/helper.py');

    // Closing group-2 preserves any unique tabs in group-1
    const closed = closeEditorGroup(moved, 'group-2');
    expect(closed.groups).toHaveLength(1);
    expect(closed.groups[0]?.openTabs).toContain('src/helper.py');
  });

  it('collapses a secondary group automatically when its last tab is closed', () => {
    const base = createDefaultLayoutState(['src/main.ts'], 'src/main.ts');
    const split = splitEditorGroup(base, 'horizontal', 'group-1', 'src/helper.py');
    expect(split.groups).toHaveLength(2);

    const opened = openFileInGroup(split, 'group-1', 'README.md');
    expect(opened.groups[0]?.openTabs).toEqual(['src/main.ts', 'README.md']);

    const collapsed = closeTabInGroup(opened, 'group-2', 'src/helper.py');
    expect(collapsed.groups).toHaveLength(1);
    expect(collapsed.activeGroupId).toBe('group-1');
  });
});

describe('Phase 2: Multi-Session Terminal Dock State', () => {
  it('creates, switches, appends bounded lines/history, clears, and kills sessions cleanly', () => {
    let dock = createDefaultTerminalDockState();
    expect(dock.sessions).toHaveLength(1);

    dock = recordTerminalHistory(dock, dock.activeSessionId, 'ls');
    dock = appendTerminalLines(dock, dock.activeSessionId, ['$ ls', '  src/main.ts']);
    expect(dock.sessions[0]?.history).toEqual(['ls']);
    expect(dock.sessions[0]?.lines).toEqual(['$ ls', '  src/main.ts']);

    dock = createTerminalSession(dock);
    expect(dock.sessions).toHaveLength(2);
    expect(dock.sessions[1]?.title).toBe('Terminal 2');

    const term2Id = dock.activeSessionId;
    dock = clearTerminalSession(dock, term2Id);
    expect(dock.sessions[1]?.lines).toEqual([]);

    dock = closeTerminalSession(dock, term2Id);
    expect(dock.sessions).toHaveLength(1);
    expect(dock.activeSessionId).toBe(dock.sessions[0]?.id);
  });
});

describe('Phase 2: Configurable Conflict-Safe Keyboard Shortcuts', () => {
  it('ensures every default shortcut passes conflict validation against browser & Batchify player keys', () => {
    const defaults = getDefaultStudioShortcuts();
    for (const def of STUDIO_SHORTCUT_DEFINITIONS) {
      const check = detectShortcutConflict(def.id, defaults[def.id], defaults);
      expect(check.kind).toBe('none');
    }
  });

  it('rejects browser-reserved chords, Batchify player shortcuts, unmodified keys, and duplicates', () => {
    const defaults = getDefaultStudioShortcuts();

    expect(detectShortcutConflict('quick-open', 'Mod+P', defaults).kind).toBe(
      'browser-reserved',
    );
    expect(detectShortcutConflict('quick-open', 'Mod+W', defaults).kind).toBe(
      'browser-reserved',
    );
    expect(detectShortcutConflict('quick-open', 'Shift+S', defaults).kind).toBe(
      'player-reserved',
    );
    expect(detectShortcutConflict('quick-open', 'Space', defaults).kind).toBe(
      'player-reserved',
    );
    expect(detectShortcutConflict('quick-open', 'K', defaults).kind).toBe(
      'player-reserved',
    );
    expect(detectShortcutConflict('quick-open', 'Alt+B', defaults).kind).toBe(
      'studio-duplicate',
    );
    expect(detectShortcutConflict('quick-open', 'Alt+Shift+Q', defaults).kind).toBe(
      'none',
    );

    expect(
      matchesShortcutChord(
        {
          key: 'P',
          code: 'KeyP',
          ctrlKey: false,
          metaKey: false,
          altKey: true,
          shiftKey: true,
        },
        defaults['command-palette'],
      ),
    ).toBe(true);
  });
});

describe('Phase 2: Cross-File Search, Command Palette & Quick Open', () => {
  it('finds literal, case-sensitive, whole-word, and regex matches across workspace files safely', () => {
    const files = makeFiles();

    const insensitive = searchWorkspaceFiles(files, 'binarysearch');
    expect(insensitive.error).toBeNull();
    expect(insensitive.totalMatches).toBe(2);

    const sensitive = searchWorkspaceFiles(files, 'binarySearch', {
      caseSensitive: true,
    });
    expect(sensitive.totalMatches).toBe(1);
    expect(sensitive.groups[0]?.path).toBe('src/main.ts');
    expect(sensitive.groups[0]?.hits[0]?.line).toBe(1);

    const regexResult = searchWorkspaceFiles(files, 'target\\s*:', {
      useRegex: true,
    });
    expect(regexResult.totalMatches).toBe(1);

    const invalidRegex = searchWorkspaceFiles(files, '[unclosed', {
      useRegex: true,
    });
    expect(invalidRegex.error).toBeTruthy();
    expect(invalidRegex.totalMatches).toBe(0);
  });

  it('ranks Quick Open files fuzzily and parses :line jumps accurately', () => {
    expect(parseQuickOpenQuery('src/main.ts:42')).toEqual({
      fileQuery: 'src/main.ts',
      targetLine: 42,
    });

    const ranked = rankQuickOpenFiles(
      ['README.md', 'src/helper.py', 'src/main.ts'],
      'mts:15',
    );
    expect(ranked[0]?.path).toBe('src/main.ts');
    expect(ranked[0]?.targetLine).toBe(15);
    expect(fuzzyMatchScore('split v', 'Split Editor Vertically')).toBeGreaterThan(0);
  });
});

describe('Phase 2: Lazy Clang WASM Lifecycle, Integrity Verification & Real WASI Execution', () => {
  it('never fetches runtime assets silently when instantiated or executed without explicit opt-in', async () => {
    const fetchSpy = vi.fn();
    const controller = new ClangWasmToolchainController(undefined, fetchSpy as unknown as typeof fetch);
    const adapter = new ClangWasmRuntimeAdapter('cpp', controller);

    await adapter.initialize();
    const res = await adapter.execute({ code: 'int main() { return 0; }' });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res.ok).toBe(false);
    expect(res.experimentalNotice).toContain('Experimental');
    expect(controller.getSnapshot().experimental).toBe(true);
  });

  it('streams download progress, verifies SHA-256 integrity, rejects mismatches, and supports AbortController cancellation', async () => {
    const payload = new TextEncoder().encode('export function runClang() {}');
    const expectedHash = await computeSha256Hex(payload);

    const makeStreamResponse = (bytes: Uint8Array) =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(ctrl) {
            ctrl.enqueue(bytes.subarray(0, 10));
            ctrl.enqueue(bytes.subarray(10));
            ctrl.close();
          },
        }),
        {
          status: 200,
          headers: { 'content-length': String(bytes.byteLength) },
        },
      );

    // 1. Verified SHA-256 pass with streaming progress
    const progressEvents: number[] = [];
    const verified = await downloadAndVerifyToolchainAsset({
      url: 'https://example.test/clang.js',
      expectedSha256: expectedHash,
      fetchImpl: (async () => makeStreamResponse(payload)) as unknown as typeof fetch,
      onProgress: (loaded) => progressEvents.push(loaded),
    });
    expect(verified.integrityStatus).toBe('verified');
    expect(verified.sha256).toBe(expectedHash);
    expect(progressEvents.length).toBeGreaterThanOrEqual(2);
    expect(progressEvents[progressEvents.length - 1]).toBe(payload.byteLength);

    // 2. SHA-256 mismatch aborts cleanly
    await expect(
      downloadAndVerifyToolchainAsset({
        url: 'https://example.test/clang-bad.js',
        expectedSha256: '0'.repeat(64),
        fetchImpl: (async () => makeStreamResponse(payload)) as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/integrity check failed/i);

    // 3. AbortController cancellation aborts cleanly
    const abortCtrl = new AbortController();
    abortCtrl.abort();
    await expect(
      downloadAndVerifyToolchainAsset({
        url: 'https://example.test/clang-cancel.js',
        signal: abortCtrl.signal,
        fetchImpl: (async (_url: RequestInfo | URL, init?: RequestInit) => {
          if (init?.signal?.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }
          return makeStreamResponse(payload);
        }) as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/abort/i);
  });

  it('executes a genuine WASI snapshot_preview1 WebAssembly binary with real stdin, stdout, and proc_exit', async () => {
    const enc = (s: string) => {
      const b = Array.from(new TextEncoder().encode(s));
      return [b.length, ...b];
    };
    const section = (id: number, body: number[]) => [id, body.length, ...body];

    // Types: 0=(i32,i32,i32,i32)->i32 (fd_read / fd_write), 1=(i32)->() (proc_exit), 2=()->() (_start)
    const typeSec = section(1, [
      3,
      0x60, 4, 0x7f, 0x7f, 0x7f, 0x7f, 1, 0x7f,
      0x60, 1, 0x7f, 0,
      0x60, 0, 0,
    ]);
    // Imports: func 0 = fd_read, func 1 = fd_write, func 2 = proc_exit
    const importSec = section(2, [
      3,
      ...enc('wasi_snapshot_preview1'), ...enc('fd_read'), 0x00, 0,
      ...enc('wasi_snapshot_preview1'), ...enc('fd_write'), 0x00, 0,
      ...enc('wasi_snapshot_preview1'), ...enc('proc_exit'), 0x00, 1,
    ]);
    // Function section: func 3 has type 2
    const funcSec = section(3, [1, 2]);
    // Memory: 1 page
    const memSec = section(5, [1, 0x00, 1]);
    // Exports: "memory" -> mem 0, "_start" -> func 3
    const exportSec = section(7, [
      2,
      ...enc('memory'), 0x02, 0,
      ...enc('_start'), 0x00, 3,
    ]);
    // Code for _start:
    // iovec at addr 0 = { ptr: 32, len: 64 }
    // fd_read(0, 0, 1, 4) -> writes nread directly into iovec[0].len at addr 4!
    // fd_write(1, 0, 1, 8) -> echoes exact stdin bytes to stdout!
    // proc_exit(0)
    const body = [
      0, // 0 locals
      0x41, 0, 0x41, 0, 0x41, 1, 0x41, 4, 0x10, 0, 0x1a, // fd_read(0, 0, 1, 4); drop
      0x41, 1, 0x41, 0, 0x41, 1, 0x41, 8, 0x10, 1, 0x1a, // fd_write(1, 0, 1, 8); drop
      0x41, 0, 0x10, 2, // proc_exit(0)
      0x0b,
    ];
    const codeSec = section(10, [1, body.length, ...body]);
    // Data section: iovec at 0 = { ptr=32 (0x20), len=64 (0x40) }
    const dataSec = section(11, [
      1,
      0x00, 0x41, 0, 0x0b, 8,
      0x20, 0x00, 0x00, 0x00,
      0x40, 0x00, 0x00, 0x00,
    ]);

    const wasm = new Uint8Array([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
      ...typeSec,
      ...importSec,
      ...funcSec,
      ...memSec,
      ...exportSec,
      ...codeSec,
      ...dataSec,
    ]);

    const result = await runWasiPreview1Binary(wasm, { stdin: 'Hello WASI!\n' });
    expect(result.ok).toBe(true);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('Hello WASI!\n');
    expect(result.stderr).toBe('');
  });
});
