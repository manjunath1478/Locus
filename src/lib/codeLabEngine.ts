export type CodeLabLanguage =
  | 'plaintext'
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'c'
  | 'cpp'
  | 'java'
  | 'sql'
  | 'html-css';

export type CodeLabRunnerKind =
  | 'sqlite-wasm'
  | 'js-worker'
  | 'ts-worker'
  | 'pyodide-worker'
  | 'html-iframe'
  | 'experimental-local';

export type CodeLabSupportTier = 'browser-sandbox' | 'browser-wasm' | 'experimental-local';

export interface CodeLabLanguageMeta {
  id: CodeLabLanguage;
  label: string;
  extension: string;
  runner: CodeLabRunnerKind;
  supportTier: CodeLabSupportTier;
  experimental?: boolean;
  supportsBrowserClangWasm?: boolean;
  localOnlyNotice?: string;
  starterCode: string;
}

export interface RuntimeDiagnostic {
  endColumn?: number;
  line: number;
  column: number;
  message: string;
  severity: 'error' | 'warning';
  code?: number;
}

export interface TypeScriptCompileResult {
  ok: boolean;
  code: string;
  diagnostics: RuntimeDiagnostic[];
}

export const DEFAULT_EXECUTION_TIMEOUT_MS = 5_000;
export const PYODIDE_EXECUTION_TIMEOUT_MS = 10_000;
export const PYODIDE_INIT_TIMEOUT_MS = 30_000;
export const MAX_RUNTIME_OUTPUT_CHARS = 32_768;
export const PYODIDE_CDN_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';

export const CODE_LAB_LANGUAGES: readonly CodeLabLanguageMeta[] = [
  {
    id: 'javascript',
    label: 'JavaScript',
    extension: 'js',
    runner: 'js-worker',
    supportTier: 'browser-sandbox',
    starterCode: `// LOCUS Code Lab — JavaScript (Isolated Web Worker)
function binarySearch(arr, target) {
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

console.log('Index of 13:', binarySearch([2, 5, 8, 13, 21, 34], 13));`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    extension: 'ts',
    runner: 'ts-worker',
    supportTier: 'browser-sandbox',
    starterCode: `// LOCUS Code Lab — TypeScript (Compiler + Isolated Web Worker)
interface NodeItem {
  id: string;
  score: number;
}

const rankTop = <T extends NodeItem>(items: readonly T[]): string => {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  return sorted[0]?.id ?? 'none';
};

console.log('Top Node:', rankTop([{ id: 'A', score: 82 }, { id: 'B', score: 96 }]));`,
  },
  {
    id: 'python',
    label: 'Python 3',
    extension: 'py',
    runner: 'pyodide-worker',
    supportTier: 'browser-wasm',
    starterCode: `# LOCUS Code Lab — Python 3 (Dedicated Pyodide Web Worker)
def fib(n: int) -> int:
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a

print("Fib(10):", fib(10))`,
  },
  {
    id: 'html-css',
    label: 'HTML / CSS',
    extension: 'html',
    runner: 'html-iframe',
    supportTier: 'browser-sandbox',
    starterCode: `<!-- LOCUS Code Lab — Sandboxed HTML / CSS Preview -->
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; background: #0f172a; color: #f8fafc; }
  .card { padding: 18px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.05); }
</style>
<div class="card">
  <h2 style="margin:0 0 6px">Live Layout Scratchpad</h2>
  <p style="margin:0;opacity:0.8">Edit HTML or CSS above and press Run to preview in a locked sandbox.</p>
</div>`,
  },
  {
    id: 'c',
    label: 'C (Experimental)',
    extension: 'c',
    runner: 'experimental-local',
    supportTier: 'experimental-local',
    experimental: true,
    supportsBrowserClangWasm: true,
    localOnlyNotice:
      'C execution is Experimental. Click Run or Download Toolchain in Runtimes to fetch the optional browser Clang/LLVM WASM toolchain (~100 MB, cached locally), or compile locally with gcc/clang. LOCUS never simulates compilation.',
    starterCode: `// LOCUS Code Lab — C (Experimental Browser Clang WASM / Local)
#include <stdio.h>

int main(void) {
    int sum = 0;
    for (int i = 1; i <= 10; i++) sum += i;
    printf("Sum 1..10 = %d\\n", sum);
    return 0;
}`,
  },
  {
    id: 'cpp',
    label: 'C++ 17 (Experimental)',
    extension: 'cpp',
    runner: 'experimental-local',
    supportTier: 'experimental-local',
    experimental: true,
    supportsBrowserClangWasm: true,
    localOnlyNotice:
      'C++ execution is Experimental. The browser toolchain uses C++17 without exception handling. Click Run or Download Toolchain in Runtimes to fetch the optional browser Clang/LLVM WASM toolchain (~100 MB, cached locally), or compile locally with g++/clang++. LOCUS never simulates compilation.',
    starterCode: `// LOCUS Code Lab — C++ 17 (Experimental Browser Clang WASM / Local)
#include <iostream>
#include <vector>
using namespace std;

int main() {
    vector<int> nums = {3, 1, 4, 1, 5};
    int total = 0;
    for (int x : nums) total += x;
    cout << "Vector sum = " << total << endl;
    return 0;
}`,
  },
  {
    id: 'java',
    label: 'Java (Experimental)',
    extension: 'java',
    runner: 'experimental-local',
    supportTier: 'experimental-local',
    experimental: true,
    localOnlyNotice:
      'Java execution is Experimental and local-only. LOCUS does not send your code to third-party public execution servers. Your code and snapshots stay saved locally; run with your local JDK (javac/java).',
    starterCode: `// LOCUS Code Lab — Java (Experimental Local-Only Scratchpad)
public class Main {
    public static void main(String[] args) {
        int[] arr = {10, 20, 30, 40};
        int sum = 0;
        for (int n : arr) sum += n;
        System.out.println("Java Array Sum = " + sum);
    }
}`,
  },
  {
    id: 'sql',
    label: 'SQLite',
    extension: 'sql',
    runner: 'sqlite-wasm',
    supportTier: 'browser-wasm',
    starterCode: `CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT);
CREATE TABLE students (name TEXT, course_id INTEGER REFERENCES courses(id));
INSERT INTO courses VALUES (1, 'Algorithms'), (2, 'Databases');
INSERT INTO students VALUES ('Asha', 1), ('Ravi', 2), ('Mira', 1);

SELECT s.name, c.title AS course
FROM students s JOIN courses c ON c.id = s.course_id
ORDER BY s.name;`,
  },
] as const;

export function getCodeLabLanguageMeta(lang: CodeLabLanguage): CodeLabLanguageMeta {
  if (lang === 'plaintext')
    return {
      id: 'plaintext',
      label: 'Plain Text',
      extension: 'txt',
      starterCode: '',
      runner: 'experimental-local',
      supportTier: 'experimental-local',
    };
  return CODE_LAB_LANGUAGES.find((l) => l.id === lang) ?? CODE_LAB_LANGUAGES[0]!;
}

export function clampRuntimeOutput(
  text: string,
  maxChars: number = MAX_RUNTIME_OUTPUT_CHARS,
): { text: string; truncated: boolean } {
  if (text.length <= maxChars) {
    return { text, truncated: false };
  }
  return {
    text: `${text.slice(0, maxChars)}\n... [output truncated at ${maxChars.toLocaleString()} chars]`,
    truncated: true,
  };
}

let cachedTypeScriptModule: Promise<typeof import('typescript')> | null = null;

function loadTypeScriptCompiler(): Promise<typeof import('typescript')> {
  if (!cachedTypeScriptModule) {
    cachedTypeScriptModule = import('typescript');
  }
  return cachedTypeScriptModule;
}

/**
 * Real TypeScript compilation using the official TypeScript compiler (lazy-loaded).
 * Replaces fragile regex type stripping with proper AST transpilation + diagnostics (B-14).
 */
export async function compileTypeScriptSource(
  source: string,
): Promise<TypeScriptCompileResult> {
  const tsMod = await loadTypeScriptCompiler();
  const ts = (tsMod as unknown as { default?: typeof import('typescript') }).default ?? tsMod;

  const transpiled = ts.transpileModule(source, {
    fileName: 'scratch.ts',
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
      isolatedModules: true,
      esModuleInterop: true,
      useDefineForClassFields: true,
      strict: false,
      noEmitOnError: false,
    },
  });

  const diagnostics: RuntimeDiagnostic[] = (transpiled.diagnostics ?? []).map((diag) => {
    let line = 1;
    let column = 1;
    if (diag.file && typeof diag.start === 'number') {
      const pos = diag.file.getLineAndCharacterOfPosition(diag.start);
      line = pos.line + 1;
      column = pos.character + 1;
    }
    const message = ts.flattenDiagnosticMessageText(diag.messageText, '\n');
    const severity: 'error' | 'warning' =
      diag.category === ts.DiagnosticCategory.Warning ? 'warning' : 'error';
    return {
      line,
      column,
      message,
      severity,
      code: diag.code,
    };
  });

  const hasErrors = diagnostics.some((d) => d.severity === 'error');
  return {
    ok: !hasErrors,
    code: transpiled.outputText,
    diagnostics,
  };
}

export function buildJsWorkerHarness(
  code: string,
  stdin = '',
  maxOutputChars: number = MAX_RUNTIME_OUTPUT_CHARS,
): string {
  const escapedCode = JSON.stringify(code);
  const escapedStdin = JSON.stringify(stdin);
  const safeMax = Math.max(1024, Math.floor(maxOutputChars));
  return `
    self.onmessage = async () => {
      const start = Date.now();
      const MAX_CHARS = ${safeMax};
      let stdoutBuf = '';
      let stderrBuf = '';
      let truncated = false;
      const appendOut = (line) => {
        if (stdoutBuf.length >= MAX_CHARS) { truncated = true; return; }
        const piece = stdoutBuf.length ? '\\n' + line : line;
        if (stdoutBuf.length + piece.length > MAX_CHARS) {
          stdoutBuf += piece.slice(0, MAX_CHARS - stdoutBuf.length);
          truncated = true;
        } else {
          stdoutBuf += piece;
        }
      };
      const appendErr = (line) => {
        if (stderrBuf.length >= MAX_CHARS) { truncated = true; return; }
        const piece = stderrBuf.length ? '\\n' + line : line;
        if (stderrBuf.length + piece.length > MAX_CHARS) {
          stderrBuf += piece.slice(0, MAX_CHARS - stderrBuf.length);
          truncated = true;
        } else {
          stderrBuf += piece;
        }
      };
      const stdinLines = ${escapedStdin}.split(/\\r?\\n/);
      let stdinCursor = 0;
      const fmt = (args) => args.map((a) => {
        if (typeof a === 'string') return a;
        try { return JSON.stringify(a); } catch { return String(a); }
      }).join(' ');

      const consoleProxy = {
        log: (...args) => appendOut(fmt(args)),
        info: (...args) => appendOut(fmt(args)),
        warn: (...args) => appendOut('[warn] ' + fmt(args)),
        error: (...args) => appendErr(fmt(args)),
      };
      const readline = () => (stdinCursor < stdinLines.length ? stdinLines[stdinCursor++] : '');
      try {
        const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
        const fn = new AsyncFunction('console', 'readline', 'input', ${escapedCode});
        await fn(consoleProxy, readline, readline);
        self.postMessage({
          ok: true,
          stdout: stdoutBuf,
          stderr: stderrBuf,
          truncated,
          durationMs: Date.now() - start,
        });
      } catch (err) {
        appendErr(err && err.stack ? String(err.stack) : String(err));
        self.postMessage({
          ok: false,
          stdout: stdoutBuf,
          stderr: stderrBuf,
          truncated,
          durationMs: Date.now() - start,
        });
      }
    };
  `;
}

/**
 * Builds the dedicated Pyodide Web Worker script so Python execution never blocks the main UI thread (B-07).
 * Infinite Python loops can be halted instantly via Worker.terminate().
 */
export function buildPyodideWorkerScript(
  pyodideIndexUrl: string = PYODIDE_CDN_INDEX_URL,
  maxOutputChars: number = MAX_RUNTIME_OUTPUT_CHARS,
): string {
  const escapedIndex = JSON.stringify(pyodideIndexUrl);
  const safeMax = Math.max(1024, Math.floor(maxOutputChars));
  return `
    const PYODIDE_INDEX_URL = ${escapedIndex};
    const MAX_CHARS = ${safeMax};
    let pyodideInstance = null;
    let initPromise = null;

    async function ensurePyodide() {
      if (pyodideInstance) return pyodideInstance;
      if (initPromise) return initPromise;
      initPromise = (async () => {
        self.postMessage({ type: 'status', status: 'initializing', note: 'Loading Python 3 runtime in background worker...' });
        try {
          importScripts(PYODIDE_INDEX_URL + 'pyodide.js');
        } catch (err) {
          initPromise = null;
          throw new Error('Could not load Python runtime. Check internet connection or retry when online.');
        }
        if (typeof self.loadPyodide !== 'function') {
          initPromise = null;
          throw new Error('Pyodide loader failed to initialize in worker.');
        }
        pyodideInstance = await self.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
        self.postMessage({ type: 'status', status: 'ready', note: 'Python 3 worker ready.' });
        return pyodideInstance;
      })();
      return initPromise;
    }

    self.onmessage = async (event) => {
      const msg = event.data || {};
      if (msg.type === 'syntax') {
        let diagnostics = [];
        try {
          const py = await ensurePyodide();
          const scope = py.toPy({source: msg.code});
          try {
            diagnostics = JSON.parse(py.runPython([
              'import ast, json',
              'errors = []',
              'try:',
              '    ast.parse(source)',
              'except SyntaxError as e:',
              '    col = max(e.offset or 1, 1)',
              '    errors.append(dict(line=e.lineno or 1, column=col, endColumn=max(col+1,e.end_offset or 0), severity="error", message=e.msg))',
              'json.dumps(errors)'
            ].join('\\n'), {globals:scope}));
          } finally { scope.destroy(); }
        } catch {}
        self.postMessage({type:'syntax', id:msg.id, diagnostics});
        return;
      }
      if (msg.type === 'init') {
        try {
          await ensurePyodide();
          self.postMessage({ type: 'init-done', ok: true });
        } catch (err) {
          self.postMessage({
            type: 'init-done',
            ok: false,
            error: err && err.message ? err.message : String(err),
          });
        }
        return;
      }

      if (msg.type === 'execute') {
        const runId = msg.runId;
        const start = Date.now();
        let stdoutBuf = '';
        let stderrBuf = '';
        let truncated = false;

        const appendBuf = (current, chunk) => {
          if (current.length >= MAX_CHARS) { truncated = true; return current; }
          const piece = current.length ? '\\n' + chunk : chunk;
          if (current.length + piece.length > MAX_CHARS) {
            truncated = true;
            return current + piece.slice(0, MAX_CHARS - current.length);
          }
          return current + piece;
        };

        try {
          const py = await ensurePyodide();
          self.postMessage({ type: 'status', status: 'running', note: 'Running Python 3...' });

          py.setStdout({
            batched: (text) => {
              stdoutBuf = appendBuf(stdoutBuf, String(text));
            },
          });
          py.setStderr({
            batched: (text) => {
              stderrBuf = appendBuf(stderrBuf, String(text));
            },
          });

          const stdinValue = typeof msg.stdin === 'string' ? msg.stdin : '';
          py.globals.set('__locus_stdin__', stdinValue);
          await py.runPythonAsync('import io, sys\\nsys.stdin = io.StringIO(__locus_stdin__)');

          const result = await py.runPythonAsync(String(msg.code || ''));
          if (result !== undefined && result !== null) {
            const repr = String(result);
            if (repr.length > 0) {
              stdoutBuf = appendBuf(stdoutBuf, repr);
            }
          }

          self.postMessage({
            type: 'result',
            runId,
            ok: true,
            stdout: stdoutBuf,
            stderr: stderrBuf,
            truncated,
            durationMs: Date.now() - start,
          });
        } catch (err) {
          stderrBuf = appendBuf(stderrBuf, err && err.message ? err.message : String(err));
          self.postMessage({
            type: 'result',
            runId,
            ok: false,
            stdout: stdoutBuf,
            stderr: stderrBuf,
            truncated,
            durationMs: Date.now() - start,
          });
        }
      }
    };
  `;
}

export function buildHtmlPreviewSrcDoc(htmlCode: string): string {
  const hasHtmlWrapper = /<html[\s>]/i.test(htmlCode);
  if (hasHtmlWrapper) return htmlCode;
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body>${htmlCode}</body></html>`;
}
