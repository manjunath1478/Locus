import {
  parseClangDiagnostics,
  buildClangWasmWorkerScript,
  CLANG_WASM_EXECUTION_TIMEOUT_MS,
  getConfiguredLocalCcBridgeUrl,
  sharedClangToolchainController,
  type ClangWasmToolchainController,
} from '@/lib/codeLabClangWasm';
import {
  buildHtmlPreviewSrcDoc,
  buildJsWorkerHarness,
  buildPyodideWorkerScript,
  clampRuntimeOutput,
  compileTypeScriptSource,
  DEFAULT_EXECUTION_TIMEOUT_MS,
  getCodeLabLanguageMeta,
  MAX_RUNTIME_OUTPUT_CHARS,
  PYODIDE_EXECUTION_TIMEOUT_MS,
  PYODIDE_INIT_TIMEOUT_MS,
  type CodeLabLanguage,
  type RuntimeDiagnostic,
} from '@/lib/codeLabEngine';

export type RuntimeStatus =
  'idle' | 'initializing' | 'ready' | 'running' | 'error' | 'unavailable';

export interface RuntimeExecutionRequest {
  code: string;
  stdin?: string;
  timeoutMs?: number;
  maxOutputChars?: number;
  /** Explicit user opt-in flag required before downloading large lazy WASM toolchains */
  allowRuntimeDownload?: boolean;
  browserOnly?: boolean;
}

export interface RuntimeExecutionResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  diagnostics: RuntimeDiagnostic[];
  durationMs: number;
  timedOut?: boolean;
  terminated?: boolean;
  truncated?: boolean;
  tables?: SqlTable[];
  htmlPreviewDoc?: string;
  experimentalNotice?: string;
}

export type RuntimeStatusListener = (
  status: RuntimeStatus,
  note?: string,
) => void;

export interface RuntimeAdapter {
  readonly language: CodeLabLanguage;
  checkPythonSyntax?(code: string): Promise<RuntimeDiagnostic[]>;
  initialize(onStatus?: RuntimeStatusListener): Promise<void>;
  execute(
    request: RuntimeExecutionRequest,
    onStatus?: RuntimeStatusListener,
  ): Promise<RuntimeExecutionResult>;
  terminate(): void;
  getStatus(): RuntimeStatus;
  dispose(): void;
}

function executeInEphemeralJsWorker(params: {
  code: string;
  stdin: string;
  timeoutMs: number;
  maxOutputChars: number;
  onActiveWorker: (cleanup: (() => void) | null) => void;
}): Promise<RuntimeExecutionResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    if (typeof Worker === 'undefined' || typeof URL === 'undefined') {
      resolve({
        ok: false,
        stdout: '',
        stderr: 'Web Workers are unavailable in this environment.',
        diagnostics: [],
        durationMs: 0,
      });
      return;
    }

    const harness = buildJsWorkerHarness(
      params.code,
      params.stdin,
      params.maxOutputChars,
    );
    const blob = new Blob([harness], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    let settled = false;
    let timerId: number | null = null;

    const cleanup = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      worker.terminate();
      URL.revokeObjectURL(url);
      params.onActiveWorker(null);
    };

    const finish = (result: RuntimeExecutionResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    params.onActiveWorker(() => {
      finish({
        ok: false,
        stdout: '',
        stderr: 'Execution stopped by user.',
        diagnostics: [],
        durationMs: Date.now() - start,
        terminated: true,
      });
    });

    timerId = window.setTimeout(() => {
      finish({
        ok: false,
        stdout: '',
        stderr: `Execution timed out after ${(params.timeoutMs / 1000).toFixed(1)}s (infinite loop guard).`,
        diagnostics: [],
        durationMs: Date.now() - start,
        timedOut: true,
      });
    }, params.timeoutMs);

    worker.onmessage = (event) => {
      const payload = event.data as {
        ok?: boolean;
        stdout?: string;
        stderr?: string;
        truncated?: boolean;
        durationMs?: number;
      };
      const out = clampRuntimeOutput(
        payload.stdout ?? '',
        params.maxOutputChars,
      );
      const err = clampRuntimeOutput(
        payload.stderr ?? '',
        params.maxOutputChars,
      );
      finish({
        ok: Boolean(payload.ok),
        stdout: out.text,
        stderr: err.text,
        diagnostics: [],
        durationMs: payload.durationMs ?? Date.now() - start,
        truncated: Boolean(payload.truncated || out.truncated || err.truncated),
      });
    };

    worker.onerror = (err) => {
      finish({
        ok: false,
        stdout: '',
        stderr: err.message || 'Worker execution error.',
        diagnostics: [],
        durationMs: Date.now() - start,
      });
    };

    worker.postMessage('run');
  });
}

class JsWorkerRuntimeAdapter implements RuntimeAdapter {
  readonly language: CodeLabLanguage = 'javascript';
  private status: RuntimeStatus = 'ready';
  private activeAbort: (() => void) | null = null;

  async initialize(): Promise<void> {
    this.status = 'ready';
  }

  async execute(
    request: RuntimeExecutionRequest,
    onStatus?: RuntimeStatusListener,
  ): Promise<RuntimeExecutionResult> {
    this.terminate();
    this.status = 'running';
    onStatus?.('running', 'Running JavaScript in isolated worker...');
    const result = await executeInEphemeralJsWorker({
      code: request.code,
      stdin: request.stdin ?? '',
      timeoutMs: request.timeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS,
      maxOutputChars: request.maxOutputChars ?? MAX_RUNTIME_OUTPUT_CHARS,
      onActiveWorker: (abort) => {
        this.activeAbort = abort;
      },
    });
    this.status = result.ok ? 'ready' : 'error';
    onStatus?.(
      this.status,
      result.timedOut
        ? 'Timed out'
        : result.terminated
          ? 'Stopped'
          : `Finished in ${result.durationMs}ms`,
    );
    return result;
  }

  terminate(): void {
    if (this.activeAbort) {
      const abort = this.activeAbort;
      this.activeAbort = null;
      abort();
    }
    if (this.status === 'running') {
      this.status = 'ready';
    }
  }

  getStatus(): RuntimeStatus {
    return this.status;
  }

  dispose(): void {
    this.terminate();
    this.status = 'idle';
  }
}

class TsWorkerRuntimeAdapter implements RuntimeAdapter {
  readonly language: CodeLabLanguage = 'typescript';
  private status: RuntimeStatus = 'idle';
  private activeAbort: (() => void) | null = null;

  async initialize(onStatus?: RuntimeStatusListener): Promise<void> {
    if (this.status === 'ready') return;
    this.status = 'initializing';
    onStatus?.('initializing', 'Loading TypeScript compiler...');
    await compileTypeScriptSource('');
    this.status = 'ready';
    onStatus?.('ready', 'TypeScript compiler ready.');
  }

  async execute(
    request: RuntimeExecutionRequest,
    onStatus?: RuntimeStatusListener,
  ): Promise<RuntimeExecutionResult> {
    this.terminate();
    const start = Date.now();
    try {
      this.status = 'initializing';
      onStatus?.('initializing', 'Compiling TypeScript...');
      const compiled = await compileTypeScriptSource(request.code);
      if (!compiled.ok) {
        this.status = 'error';
        const formattedErr = compiled.diagnostics
          .map(
            (d) =>
              `Ln ${d.line}, Col ${d.column}: ${d.message}${d.code ? ` (TS${d.code})` : ''}`,
          )
          .join('\n');
        onStatus?.('error', 'TypeScript compilation failed');
        return {
          ok: false,
          stdout: '',
          stderr: formattedErr,
          diagnostics: compiled.diagnostics,
          durationMs: Date.now() - start,
        };
      }

      this.status = 'running';
      onStatus?.(
        'running',
        'Running compiled TypeScript in isolated worker...',
      );
      const result = await executeInEphemeralJsWorker({
        code: compiled.code,
        stdin: request.stdin ?? '',
        timeoutMs: request.timeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS,
        maxOutputChars: request.maxOutputChars ?? MAX_RUNTIME_OUTPUT_CHARS,
        onActiveWorker: (abort) => {
          this.activeAbort = abort;
        },
      });
      this.status = result.ok ? 'ready' : 'error';
      onStatus?.(
        this.status,
        result.timedOut
          ? 'Timed out'
          : result.terminated
            ? 'Stopped'
            : `Compiled & ran in ${Date.now() - start}ms`,
      );
      return {
        ...result,
        diagnostics: compiled.diagnostics,
        durationMs: Date.now() - start,
      };
    } catch (err) {
      this.status = 'error';
      onStatus?.('error', 'TypeScript compiler error');
      return {
        ok: false,
        stdout: '',
        stderr: err instanceof Error ? err.message : String(err),
        diagnostics: [],
        durationMs: Date.now() - start,
      };
    }
  }

  terminate(): void {
    if (this.activeAbort) {
      const abort = this.activeAbort;
      this.activeAbort = null;
      abort();
    }
    if (this.status === 'running') {
      this.status = 'ready';
    }
  }

  getStatus(): RuntimeStatus {
    return this.status;
  }

  dispose(): void {
    this.terminate();
    this.status = 'idle';
  }
}

class PyodideWorkerRuntimeAdapter implements RuntimeAdapter {
  readonly language: CodeLabLanguage = 'python';
  private status: RuntimeStatus = 'idle';
  private worker: Worker | null = null;
  private workerUrl: string | null = null;
  private pyodideReady = false;
  private syntaxId = 0;
  async checkPythonSyntax(code: string): Promise<RuntimeDiagnostic[]> {
    const worker = this.worker;
    if (!worker || !this.pyodideReady || this.status === 'running') return [];
    const id = ++this.syntaxId;
    return new Promise((resolve) => {
      const finish = (items: RuntimeDiagnostic[]) => {
        clearTimeout(timer);
        worker.removeEventListener('message', receive);
        resolve(items);
      };
      const receive = (event: MessageEvent) => {
        if (event.data?.type === 'syntax' && event.data.id === id)
          finish(event.data.diagnostics);
      };
      const timer = setTimeout(() => finish([]), 2000);
      worker.addEventListener('message', receive);
      worker.postMessage({ type: 'syntax', code, id });
    });
  }
  private runSeq = 0;
  private activeAbort: (() => void) | null = null;

  private destroyWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.workerUrl) {
      URL.revokeObjectURL(this.workerUrl);
      this.workerUrl = null;
    }
    this.pyodideReady = false;
  }

  private ensureWorker(maxOutputChars: number): Worker {
    if (this.worker) return this.worker;
    const script = buildPyodideWorkerScript(undefined, maxOutputChars);
    const blob = new Blob([script], { type: 'application/javascript' });
    this.workerUrl = URL.createObjectURL(blob);
    this.worker = new Worker(this.workerUrl);
    return this.worker;
  }

  async initialize(onStatus?: RuntimeStatusListener): Promise<void> {
    if (this.pyodideReady && this.worker) {
      this.status = 'ready';
      return;
    }
    if (typeof Worker === 'undefined') {
      this.status = 'unavailable';
      onStatus?.('unavailable', 'Web Workers are unavailable in this browser.');
      return;
    }

    this.status = 'initializing';
    onStatus?.('initializing', 'Loading Python 3 worker...');
    const worker = this.ensureWorker(MAX_RUNTIME_OUTPUT_CHARS);

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.destroyWorker();
        this.status = 'unavailable';
        reject(new Error('Python runtime initialization timed out.'));
      }, PYODIDE_INIT_TIMEOUT_MS);

      const handleMsg = (event: MessageEvent) => {
        const data = event.data as {
          type?: string;
          ok?: boolean;
          status?: RuntimeStatus;
          note?: string;
          error?: string;
        };
        if (data.type === 'status' && data.status) {
          this.status = data.status;
          if (data.status === 'ready') this.pyodideReady = true;
          onStatus?.(data.status, data.note);
        } else if (data.type === 'init-done') {
          window.clearTimeout(timer);
          worker.removeEventListener('message', handleMsg);
          if (data.ok) {
            this.pyodideReady = true;
            this.status = 'ready';
            resolve();
          } else {
            this.destroyWorker();
            this.status = 'unavailable';
            reject(
              new Error(data.error || 'Could not initialize Python runtime.'),
            );
          }
        }
      };

      worker.addEventListener('message', handleMsg);
      worker.postMessage({ type: 'init' });
    });
  }

  async execute(
    request: RuntimeExecutionRequest,
    onStatus?: RuntimeStatusListener,
  ): Promise<RuntimeExecutionResult> {
    this.terminate();
    const start = Date.now();
    const maxOutputChars = request.maxOutputChars ?? MAX_RUNTIME_OUTPUT_CHARS;
    const timeoutMs =
      request.timeoutMs ??
      (this.pyodideReady
        ? PYODIDE_EXECUTION_TIMEOUT_MS
        : PYODIDE_INIT_TIMEOUT_MS + PYODIDE_EXECUTION_TIMEOUT_MS);

    if (typeof Worker === 'undefined') {
      this.status = 'unavailable';
      return {
        ok: false,
        stdout: '',
        stderr: 'Web Workers are unavailable in this environment.',
        diagnostics: [],
        durationMs: 0,
      };
    }

    const worker = this.ensureWorker(maxOutputChars);
    const runId = ++this.runSeq;
    this.status = this.pyodideReady ? 'running' : 'initializing';
    onStatus?.(
      this.status,
      this.pyodideReady
        ? 'Running Python 3 in worker...'
        : 'Loading Python 3 worker...',
    );

    return new Promise<RuntimeExecutionResult>((resolve) => {
      let settled = false;
      let timerId: number | null = null;

      const finish = (result: RuntimeExecutionResult, destroyAfter = false) => {
        if (settled) return;
        settled = true;
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        this.activeAbort = null;
        if (destroyAfter) {
          this.destroyWorker();
        }
        resolve(result);
      };

      const handleMessage = (event: MessageEvent) => {
        const data = event.data as {
          type?: string;
          runId?: number;
          ok?: boolean;
          stdout?: string;
          stderr?: string;
          truncated?: boolean;
          durationMs?: number;
          status?: RuntimeStatus;
          note?: string;
        };

        if (data.type === 'status' && data.status) {
          this.status = data.status;
          if (data.status === 'ready') {
            this.pyodideReady = true;
            // Reset execution timeout now that Pyodide is warm and about to execute
            if (timerId !== null) {
              window.clearTimeout(timerId);
            }
            const execTimeout =
              request.timeoutMs ?? PYODIDE_EXECUTION_TIMEOUT_MS;
            timerId = window.setTimeout(() => {
              this.status = 'error';
              onStatus?.('error', 'Python execution timed out');
              finish(
                {
                  ok: false,
                  stdout: '',
                  stderr: `Python execution timed out after ${(execTimeout / 1000).toFixed(1)}s and worker was terminated.`,
                  diagnostics: [],
                  durationMs: Date.now() - start,
                  timedOut: true,
                },
                true,
              );
            }, execTimeout);
          }
          onStatus?.(data.status, data.note);
          return;
        }

        if (data.type === 'result' && data.runId === runId) {
          const out = clampRuntimeOutput(data.stdout ?? '', maxOutputChars);
          const err = clampRuntimeOutput(data.stderr ?? '', maxOutputChars);
          const ok = Boolean(data.ok);
          this.status = ok ? 'ready' : 'error';
          onStatus?.(
            this.status,
            ok
              ? `Python 3 finished in ${data.durationMs ?? Date.now() - start}ms`
              : 'Python 3 exited with an error',
          );
          finish({
            ok,
            stdout: out.text,
            stderr: err.text,
            diagnostics: [],
            durationMs: data.durationMs ?? Date.now() - start,
            truncated: Boolean(
              data.truncated || out.truncated || err.truncated,
            ),
          });
        }
      };

      const handleError = (err: ErrorEvent) => {
        this.status = 'unavailable';
        onStatus?.('unavailable', 'Python worker error');
        finish(
          {
            ok: false,
            stdout: '',
            stderr: err.message || 'Python worker crashed unexpectedly.',
            diagnostics: [],
            durationMs: Date.now() - start,
          },
          true,
        );
      };

      this.activeAbort = () => {
        this.status = 'idle';
        onStatus?.('idle', 'Python worker terminated');
        finish(
          {
            ok: false,
            stdout: '',
            stderr: 'Python execution stopped by user (worker terminated).',
            diagnostics: [],
            durationMs: Date.now() - start,
            terminated: true,
          },
          true,
        );
      };

      timerId = window.setTimeout(() => {
        this.status = 'error';
        onStatus?.('error', 'Python execution timed out');
        finish(
          {
            ok: false,
            stdout: '',
            stderr: `Python execution timed out after ${(timeoutMs / 1000).toFixed(1)}s and worker was terminated.`,
            diagnostics: [],
            durationMs: Date.now() - start,
            timedOut: true,
          },
          true,
        );
      }, timeoutMs);

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      worker.postMessage({
        type: 'execute',
        runId,
        code: request.code,
        stdin: request.stdin ?? '',
      });
    });
  }

  terminate(): void {
    if (this.activeAbort) {
      const abort = this.activeAbort;
      this.activeAbort = null;
      abort();
    }
  }

  getStatus(): RuntimeStatus {
    return this.status;
  }

  dispose(): void {
    this.terminate();
    this.destroyWorker();
    this.status = 'idle';
  }
}

class HtmlIframeRuntimeAdapter implements RuntimeAdapter {
  readonly language: CodeLabLanguage = 'html-css';
  private status: RuntimeStatus = 'ready';

  async initialize(): Promise<void> {
    this.status = 'ready';
  }

  async execute(
    request: RuntimeExecutionRequest,
    onStatus?: RuntimeStatusListener,
  ): Promise<RuntimeExecutionResult> {
    const start = Date.now();
    const doc = buildHtmlPreviewSrcDoc(request.code);
    this.status = 'ready';
    onStatus?.('ready', 'Sandboxed HTML/CSS preview updated.');
    return {
      ok: true,
      stdout: '',
      stderr: '',
      diagnostics: [],
      durationMs: Date.now() - start,
      htmlPreviewDoc: doc,
    };
  }

  terminate(): void {
    // No async worker to terminate
  }

  getStatus(): RuntimeStatus {
    return this.status;
  }

  dispose(): void {
    this.status = 'idle';
  }
}

class ExperimentalLocalRuntimeAdapter implements RuntimeAdapter {
  readonly language: CodeLabLanguage;
  private status: RuntimeStatus = 'unavailable';

  constructor(language: 'c' | 'cpp' | 'java') {
    this.language = language;
  }

  async initialize(): Promise<void> {
    this.status = 'unavailable';
  }

  async execute(
    _request: RuntimeExecutionRequest,
    onStatus?: RuntimeStatusListener,
  ): Promise<RuntimeExecutionResult> {
    const meta = getCodeLabLanguageMeta(this.language);
    const notice =
      meta.localOnlyNotice ??
      `${meta.label} execution is Experimental and local-only.`;
    this.status = 'unavailable';
    onStatus?.('unavailable', 'Experimental · Local-only');
    return {
      ok: false,
      stdout: '',
      stderr: '',
      diagnostics: [],
      durationMs: 0,
      experimentalNotice: notice,
    };
  }

  terminate(): void {
    // No active worker
  }

  getStatus(): RuntimeStatus {
    return this.status;
  }

  dispose(): void {
    this.status = 'unavailable';
  }
}

export class ClangWasmRuntimeAdapter implements RuntimeAdapter {
  readonly language: 'c' | 'cpp';
  private status: RuntimeStatus = 'unavailable';
  private activeAbort: (() => void) | null = null;
  private controller: ClangWasmToolchainController;

  constructor(
    language: 'c' | 'cpp',
    controller: ClangWasmToolchainController = sharedClangToolchainController,
  ) {
    this.language = language;
    this.controller = controller;
  }

  /**
   * Inspects local cache status only — never triggers a silent download.
   */
  async initialize(): Promise<void> {
    await this.controller.refreshCacheStatus();
    this.status = this.controller.getSnapshot().cached
      ? 'ready'
      : 'unavailable';
  }

  async execute(
    request: RuntimeExecutionRequest,
    onStatus?: RuntimeStatusListener,
  ): Promise<RuntimeExecutionResult> {
    this.terminate();
    const start = Date.now();
    const meta = getCodeLabLanguageMeta(this.language);
    const notice =
      meta.localOnlyNotice ?? `${meta.label} execution is Experimental.`;

    // 1. Optional genuine local compiler bridge ONLY when explicitly configured by the user
    const localBridgeUrl = getConfiguredLocalCcBridgeUrl();
    if (
      !request.browserOnly &&
      localBridgeUrl &&
      request.allowRuntimeDownload
    ) {
      const abortController = new AbortController();
      this.activeAbort = () => abortController.abort();
      this.status = 'running';
      onStatus?.('running', 'Executing via configured local C/C++ runner...');
      try {
        const res = await fetch(localBridgeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language: this.language,
            code: request.code,
            stdin: request.stdin ?? '',
            timeoutMs: request.timeoutMs ?? CLANG_WASM_EXECUTION_TIMEOUT_MS,
          }),
          signal: abortController.signal,
        });
        if (res.ok) {
          const payload = (await res.json()) as {
            ok?: boolean;
            stdout?: string;
            stderr?: string;
            durationMs?: number;
          };
          this.activeAbort = null;
          this.status = payload.ok ? 'ready' : 'error';
          return {
            ok: Boolean(payload.ok),
            stdout: payload.stdout ?? '',
            stderr: payload.stderr ?? '',
            diagnostics: parseClangDiagnostics(payload.stderr ?? ''),
            durationMs: payload.durationMs ?? Date.now() - start,
          };
        }
      } catch {
        // Genuine local bridge unreachable — fall through honestly to browser Clang WASM
      } finally {
        this.activeAbort = null;
      }
    }

    // 2. Require Web Workers + explicit opt-in (or already cached runtime) before fetching large WASM
    const snap = this.controller.getSnapshot();
    if (
      typeof Worker === 'undefined' ||
      typeof URL === 'undefined' ||
      (!request.allowRuntimeDownload && !snap.cached)
    ) {
      this.status = 'unavailable';
      onStatus?.('unavailable', 'Experimental · Download required');
      return {
        ok: false,
        stdout: '',
        stderr: '',
        diagnostics: [],
        durationMs: 0,
        experimentalNotice: notice,
      };
    }

    // 3. Explicit user-triggered download + SHA-256 verification + CacheStorage caching
    let bundleBlobUrl = '';
    try {
      this.status = 'initializing';
      onStatus?.('initializing', 'Preparing Clang/LLVM WASM toolchain...');
      const downloaded = await this.controller.downloadToolchain();
      bundleBlobUrl = downloaded.blobUrl;
    } catch (err) {
      const isCancelled =
        err instanceof DOMException
          ? err.name === 'AbortError'
          : err instanceof Error && /abort|cancel/i.test(err.message);
      this.status = isCancelled ? 'idle' : 'unavailable';
      onStatus?.(
        this.status,
        isCancelled ? 'Download cancelled' : 'Clang WASM toolchain unavailable',
      );
      return {
        ok: false,
        stdout: '',
        stderr: err instanceof Error ? err.message : String(err),
        diagnostics: [],
        durationMs: Date.now() - start,
        terminated: isCancelled,
        experimentalNotice: notice,
      };
    }

    // 4. Compile & run in isolated Web Worker with timeout & instant Worker.terminate()
    const timeoutMs = request.timeoutMs ?? CLANG_WASM_EXECUTION_TIMEOUT_MS;
    const maxOutputChars = request.maxOutputChars ?? MAX_RUNTIME_OUTPUT_CHARS;

    return new Promise<RuntimeExecutionResult>((resolve) => {
      const workerScript = buildClangWasmWorkerScript(maxOutputChars);
      const workerBlob = new Blob([workerScript], {
        type: 'application/javascript',
      });
      const workerUrl = URL.createObjectURL(workerBlob);
      const worker = new Worker(workerUrl, { type: 'module' });
      let settled = false;
      let timerId: number | null = null;

      const cleanup = () => {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        worker.terminate();
        URL.revokeObjectURL(workerUrl);
        this.activeAbort = null;
      };

      const finish = (result: RuntimeExecutionResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      this.activeAbort = () => {
        this.status = 'idle';
        this.controller.updatePhase(
          'cached',
          'C/C++ execution stopped (worker terminated).',
        );
        this.controller.recordVerificationResult({ terminate: true });
        onStatus?.('idle', 'Stopped by user');
        finish({
          ok: false,
          stdout: '',
          stderr: 'C/C++ execution stopped by user (worker terminated).',
          diagnostics: [],
          durationMs: Date.now() - start,
          terminated: true,
        });
      };

      timerId = window.setTimeout(() => {
        this.status = 'error';
        this.controller.updatePhase(
          'cached',
          `Timed out after ${(timeoutMs / 1000).toFixed(1)}s and worker terminated.`,
        );
        this.controller.recordVerificationResult({ timeout: true });
        onStatus?.('error', 'C/C++ execution timed out');
        finish({
          ok: false,
          stdout: '',
          stderr: `C/C++ execution timed out after ${(timeoutMs / 1000).toFixed(1)}s and worker was terminated.`,
          diagnostics: [],
          durationMs: Date.now() - start,
          timedOut: true,
        });
      }, timeoutMs);

      worker.onmessage = (event) => {
        const data = event.data as {
          type?: string;
          phase?: 'compiling' | 'running';
          note?: string;
          ok?: boolean;
          stdout?: string;
          stderr?: string;
          truncated?: boolean;
          durationMs?: number;
        };

        if (data.type === 'phase' && data.phase) {
          this.status = data.phase === 'compiling' ? 'initializing' : 'running';
          this.controller.updatePhase(data.phase, data.note ?? '');
          onStatus?.(this.status, data.note);
          return;
        }

        if (data.type === 'result') {
          const out = clampRuntimeOutput(data.stdout ?? '', maxOutputChars);
          const err = clampRuntimeOutput(data.stderr ?? '', maxOutputChars);
          const ok = Boolean(data.ok);
          this.status = ok ? 'ready' : 'error';
          this.controller.updatePhase(
            'cached',
            ok
              ? `Compiled & ran in ${data.durationMs ?? Date.now() - start}ms`
              : 'Compilation or execution exited with an error.',
            ok ? null : err.text || 'Execution failed.',
          );
          if (ok) {
            this.controller.recordVerificationResult({
              compile: true,
              run: true,
              ...(request.stdin && request.stdin.length > 0
                ? { stdin: true }
                : {}),
            });
          }
          onStatus?.(
            this.status,
            ok
              ? `${meta.label} finished in ${data.durationMs ?? Date.now() - start}ms`
              : `${meta.label} exited with error`,
          );
          finish({
            ok,
            stdout: out.text,
            stderr: err.text,
            diagnostics: parseClangDiagnostics(err.text),
            durationMs: data.durationMs ?? Date.now() - start,
            truncated: Boolean(
              data.truncated || out.truncated || err.truncated,
            ),
          });
        }
      };

      worker.onerror = (err) => {
        this.status = 'error';
        const message =
          err.message ||
          'Clang WASM worker encountered an unexpected execution error.';
        this.controller.updatePhase('error', message, message);
        onStatus?.('error', 'Clang WASM worker error');
        finish({
          ok: false,
          stdout: '',
          stderr: message,
          diagnostics: [],
          durationMs: Date.now() - start,
          experimentalNotice: notice,
        });
      };

      this.status = 'running';
      onStatus?.('running', `Compiling ${meta.label} in isolated worker...`);
      worker.postMessage({
        type: 'compile-and-run',
        language: this.language,
        code: request.code,
        stdin: request.stdin ?? '',
        bundleBlobUrl,
      });
    });
  }

  terminate(): void {
    this.controller.cancelDownload();
    if (this.activeAbort) {
      const abort = this.activeAbort;
      this.activeAbort = null;
      abort();
    }
    if (this.status === 'running' || this.status === 'initializing') {
      this.status = this.controller.getSnapshot().cached ? 'ready' : 'idle';
    }
  }

  getStatus(): RuntimeStatus {
    return this.status;
  }

  dispose(): void {
    this.terminate();
  }
}

export function createRuntimeAdapter(
  language: CodeLabLanguage,
): RuntimeAdapter {
  switch (language) {
case 'plaintext':throw Error('Plain text cannot be run');
    case 'sql':
      return new SqlRuntime();
    case 'javascript':
      return new JsWorkerRuntimeAdapter();
    case 'typescript':
      return new TsWorkerRuntimeAdapter();
    case 'python':
      return new PyodideWorkerRuntimeAdapter();
    case 'html-css':
      return new HtmlIframeRuntimeAdapter();
    case 'c':
    case 'cpp':
      return new ClangWasmRuntimeAdapter(language);
    case 'java':
      return new ExperimentalLocalRuntimeAdapter(language);
  }
}

export interface SqlTable {
  columns: string[];
  values: unknown[][];
}
export function sqlText(tables: SqlTable[]) {
  return (
    tables
      .map(({ columns, values }) => {
        const rows = [
          columns,
          ...values.map((row) =>
            row.map((x) => String(x ?? 'NULL').replace(/\n/g, '\\n')),
          ),
        ];
        const widths = columns.map((_, i) =>
          rows.reduce((n, r) => Math.max(n, r[i].length), 0),
        );
        const lines = rows.map((row) =>
          row.map((v, i) => v.padEnd(widths[i])).join(' | '),
        );
        lines.splice(1, 0, widths.map((w) => '-'.repeat(w)).join('-+-'));
        return lines.join('\n');
      })
      .join('\n\n') || 'Statement completed.'
  );
}

// Keep potentially expensive recursive queries off the UI thread.
const sqlWorkerScript = `
self.onmessage=async ({data:{code,local,limit}})=>{
 try {
  const url='https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm.wasm'
  let cache,bytes
  try {cache=await caches.open('locus-sql-v1')} catch {}
  for(const src of [url,local]){
   try{
    const response=await cache?.match(src)||await fetch(src,{signal:AbortSignal.timeout(4000)})
    if(!response.ok)continue
    const buffer=await response.arrayBuffer()
    if(!WebAssembly.validate(buffer))continue
    bytes=buffer
    try{await cache?.put(url,new Response(buffer))}catch{}
    break
   }catch{}
  }
  if(!bytes)throw Error('SQLite is unavailable. Connect once to cache the runtime.')
  const SQL=await initSqlJs({wasmBinary:bytes})
  const db=new SQL.Database()
  try{
   const tables=[]
   let budget=limit,truncated=false
   for(const stmt of db.iterateStatements(code)){
    const columns=stmt.getColumnNames(),values=[]
    while(stmt.step()){
     const row=stmt.get()
     budget-=JSON.stringify(row).length
     if(budget>=0)values.push(row)
     else truncated=true
    }
    if(columns.length)tables.push({columns,values})
   }
   self.postMessage({tables,truncated})
  }finally{db.close()}
 }catch(e){self.postMessage({stderr:String(e)})}
}
`;

class SqlRuntime implements RuntimeAdapter {
  readonly language = 'sql';
  private status: RuntimeStatus = 'idle';
  private stop?: () => void;
  async initialize() {
    this.status = 'ready' as const;
  }
  getStatus() {
    return this.status;
  }
  dispose() {
    this.terminate();
  }
  terminate() {
    this.stop?.();
  }
  execute(request: RuntimeExecutionRequest, onStatus?: RuntimeStatusListener) {
    this.terminate();
    this.status = 'running';
    onStatus?.('running', 'Running SQLite…');
    const start = Date.now(),
      limit = request.maxOutputChars ?? MAX_RUNTIME_OUTPUT_CHARS;
    return new Promise<RuntimeExecutionResult>((resolve) => {
      let worker: Worker | undefined,
        done = false;
      const finish = (
        stderr: string,
        tables: SqlTable[] = [],
        truncated = false,
        terminated = false,
        timedOut = false,
      ) => {
        if (done) return;
        done = true;
        worker?.terminate();
        clearTimeout(timer);
        this.stop = undefined;
        this.status = terminated ? 'idle' : stderr ? 'error' : 'ready';
        onStatus?.(this.status, stderr || 'SQLite complete');
        const out = clampRuntimeOutput(stderr ? '' : sqlText(tables), limit);
        resolve({
          ok: !stderr,
          stdout: out.text,
          tables,
          stderr,
          diagnostics: [],
          durationMs: Date.now() - start,
          truncated: truncated || out.truncated,
          terminated,
          timedOut,
        });
      };
      this.stop = () => finish('SQLite stopped', [], false, true);
      const timer = setTimeout(
        () => finish('SQLite timed out', [], false, false, true),
        request.timeoutMs ?? 15000,
      );
      void Promise.all([
        import('sql.js/dist/sql-wasm.js?raw'),
        import('sql.js/dist/sql-wasm.wasm?url'),
      ])
        .then(([script, wasm]) => {
          if (done) return;
          const url = URL.createObjectURL(
            new Blob([script.default, '\n', sqlWorkerScript], {
              type: 'application/javascript',
            }),
          );
          try {
            worker = new Worker(url);
          } finally {
            URL.revokeObjectURL(url);
          }
          worker.onerror = (e) => finish(e.message || 'SQLite worker error');
          worker.onmessage = ({ data }) =>
            finish(data.stderr ?? '', data.tables, data.truncated);
          worker.postMessage({
            code: request.code,
            local: new URL(wasm.default, location.href).href,
            limit,
          });
        })
        .catch((e) => finish(String(e)));
    });
  }
}
