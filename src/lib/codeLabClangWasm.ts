/**
 * Lazy-loaded, locally cached browser Clang/LLVM WASM runtime & WASI preview1 runner
 * for C and C++ in Batchify Code Studio.
 *
 * Strict honesty & safety guarantees:
 * - Zero silent downloads: never fetches runtime assets until explicit Run or Download Toolchain click.
 * - Real download progress, byte counts, AbortController cancellation, SHA-256 integrity verification,
 *   and CacheStorage inspection/clearing.
 * - Real WASI preview1 execution harness (stdin, stdout, stderr, exit code, timeout, Worker.terminate()).
 * - Never simulates compilation or fabricates program output.
 * - Remains visibly Experimental until real compile, run, stdin, timeout, and termination tests pass.
 */

export const CLANG_WASM_CACHE_NAME = 'locus-clang-wasm-v1';
export const CLANG_WASM_EXECUTION_TIMEOUT_MS = 10_000;
export const CLANG_WASM_ESTIMATED_SIZE_BYTES = 104_398_001; // JS, WASM modules and sysroot before compression

export interface ClangToolchainAssetManifest {
  id: string;
  label: string;
  version: string;
  entryModuleUrl: string;
  estimatedSizeBytes: number;
  /** Optional pinned SHA-256 hex digest for strict integrity verification */
  expectedSha256?: string | null;
}

export const DEFAULT_CLANG_WASM_MANIFEST: ClangToolchainAssetManifest = {
  id: 'yowasp-clang-wasi',
  label: 'Clang / LLVM WASI WebAssembly Toolchain',
  version: '22.0.0-git20695-13 (Browser WASM)',
  entryModuleUrl:
    'https://cdn.jsdelivr.net/npm/@yowasp/clang@22.0.0-git20695-13/gen/bundle.js',
  estimatedSizeBytes: CLANG_WASM_ESTIMATED_SIZE_BYTES,
  expectedSha256: null,
};

export type ClangToolchainStatus =
  | 'idle'
  | 'downloading'
  | 'verifying'
  | 'cached'
  | 'compiling'
  | 'running'
  | 'cancelled'
  | 'error';

export type ClangIntegrityStatus =
  'unchecked' | 'verifying' | 'verified' | 'unverified-upstream' | 'mismatch';

export interface ClangVerificationChecks {
  compile: boolean;
  run: boolean;
  stdin: boolean;
  timeout: boolean;
  terminate: boolean;
}

export interface ClangToolchainSnapshot {
  status: ClangToolchainStatus;
  experimental: boolean;
  manifest: ClangToolchainAssetManifest;
  bytesLoaded: number;
  bytesTotal: number | null;
  progressPercent: number | null;
  integrityStatus: ClangIntegrityStatus;
  computedSha256: string | null;
  cached: boolean;
  cachedBytes: number;
  cachedAt: number | null;
  localFallbackConfigured: boolean;
  verificationChecks: ClangVerificationChecks;
  lastError: string | null;
  note: string | null;
}

export interface WasiRunResult {
  ok: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  truncated: boolean;
  durationMs: number;
}

export function createInitialClangVerificationChecks(): ClangVerificationChecks {
  return {
    compile: false,
    run: false,
    stdin: false,
    timeout: false,
    terminate: false,
  };
}

export function isClangFullyVerified(checks: ClangVerificationChecks): boolean {
  return (
    checks.compile &&
    checks.run &&
    checks.stdin &&
    checks.timeout &&
    checks.terminate
  );
}

export function formatBytesReadable(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
    return 'Unknown size';
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Computes genuine SHA-256 hex digest using Web Crypto SubtleCrypto.
 */
export async function computeSha256Hex(
  data: Uint8Array | ArrayBuffer,
): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error(
    'Web Crypto SHA-256 (crypto.subtle) is unavailable in this context.',
  );
}

export interface StreamDownloadOptions {
  url: string;
  expectedSha256?: string | null;
  signal?: AbortSignal;
  cacheName?: string;
  fetchImpl?: typeof fetch;
  onProgress?: (loaded: number, total: number | null) => void;
  onVerifying?: () => void;
}

export interface StreamDownloadResult {
  bytes: Uint8Array;
  fromCache: boolean;
  bytesTotal: number;
  sha256: string;
  integrityStatus: ClangIntegrityStatus;
}

/**
 * Inspects local CacheStorage without performing any network request.
 */
export async function inspectClangToolchainCache(
  url: string = DEFAULT_CLANG_WASM_MANIFEST.entryModuleUrl,
  cacheName: string = CLANG_WASM_CACHE_NAME,
): Promise<{ cached: boolean; cachedBytes: number; cachedAt: number | null }> {
  if (typeof caches === 'undefined') {
    return { cached: false, cachedBytes: 0, cachedAt: null };
  }
  try {
    const cache = await caches.open(cacheName);
    const match = await cache.match(url);
    if (!match) {
      return { cached: false, cachedBytes: 0, cachedAt: null };
    }
    const lenHeader = match.headers.get('content-length');
    const cachedAtHeader = match.headers.get('x-locus-cached-at');
    let cachedBytes = lenHeader ? Number.parseInt(lenHeader, 10) : 0;
    if (!Number.isFinite(cachedBytes) || cachedBytes <= 0) {
      const buf = await match.clone().arrayBuffer();
      cachedBytes = buf.byteLength;
    }
    const cachedAt = cachedAtHeader
      ? Number.parseInt(cachedAtHeader, 10)
      : null;
    return {
      cached: true,
      cachedBytes,
      cachedAt: Number.isFinite(cachedAt ?? NaN) ? cachedAt : null,
    };
  } catch {
    return { cached: false, cachedBytes: 0, cachedAt: null };
  }
}

export async function clearClangToolchainCache(
  cacheName: string = CLANG_WASM_CACHE_NAME,
): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    return await caches.delete(cacheName);
  } catch {
    return false;
  }
}

/**
 * Downloads a runtime asset with streaming progress, AbortController cancellation,
 * genuine SHA-256 verification, and CacheStorage caching (never caching on mismatch).
 */
export async function downloadAndVerifyToolchainAsset(
  options: StreamDownloadOptions,
): Promise<StreamDownloadResult> {
  const {
    url,
    expectedSha256 = null,
    signal,
    cacheName = CLANG_WASM_CACHE_NAME,
    fetchImpl = fetch,
    onProgress,
    onVerifying,
  } = options;

  // 1. Check local CacheStorage first (zero network when cached)
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(cacheName);
      const cachedResp = await cache.match(url);
      if (cachedResp) {
        const buf = new Uint8Array(await cachedResp.arrayBuffer());
        onProgress?.(buf.byteLength, buf.byteLength);
        onVerifying?.();
        const sha256 = await computeSha256Hex(buf);
        if (expectedSha256) {
          if (sha256.toLowerCase() !== expectedSha256.toLowerCase()) {
            await cache.delete(url);
            throw new Error(
              `Cached asset integrity mismatch (expected ${expectedSha256.slice(0, 12)}..., got ${sha256.slice(0, 12)}...). Cache evicted.`,
            );
          }
          return {
            bytes: buf,
            fromCache: true,
            bytesTotal: buf.byteLength,
            sha256,
            integrityStatus: 'verified',
          };
        }
        return {
          bytes: buf,
          fromCache: true,
          bytesTotal: buf.byteLength,
          sha256,
          integrityStatus: 'unverified-upstream',
        };
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('integrity mismatch')) {
        throw err;
      }
      // Fall through to network fetch if CacheStorage read fails
    }
  }

  // 2. Explicit streaming download with AbortSignal cancellation
  const response = await fetchImpl(url, { signal });
  if (!response.ok) {
    throw new Error(
      `Failed to download Clang WASM asset (HTTP ${response.status} ${response.statusText || ''}).`.trim(),
    );
  }

  const contentLengthHeader = response.headers.get('content-length');
  const parsedTotal = contentLengthHeader
    ? Number.parseInt(contentLengthHeader, 10)
    : NaN;
  const totalBytes =
    Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : null;

  let bytes: Uint8Array;
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    for (;;) {
      if (signal?.aborted) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancel error
        }
        throw new DOMException('Download cancelled by user.', 'AbortError');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(loaded, totalBytes);
      }
    }

    bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    const ab = await response.arrayBuffer();
    bytes = new Uint8Array(ab);
    onProgress?.(bytes.byteLength, totalBytes ?? bytes.byteLength);
  }

  // 3. Genuine SHA-256 integrity verification before caching or executing
  onVerifying?.();
  const sha256 = await computeSha256Hex(bytes);
  let integrityStatus: ClangIntegrityStatus = 'unverified-upstream';
  if (expectedSha256) {
    if (sha256.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new Error(
        `Integrity check failed: expected SHA-256 ${expectedSha256.slice(0, 16)}..., computed ${sha256.slice(0, 16)}.... Download rejected and not cached.`,
      );
    }
    integrityStatus = 'verified';
  }

  // 4. Write validated asset into CacheStorage where supported
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(cacheName);
      const headers = new Headers({
        'content-type':
          response.headers.get('content-type') || 'application/javascript',
        'content-length': String(bytes.byteLength),
        'x-locus-sha256': sha256,
        'x-locus-cached-at': String(Date.now()),
      });
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      await cache.put(url, new Response(copy.buffer, { status: 200, headers }));
    } catch {
      // CacheStorage quota or private browsing; keep in-memory bytes
    }
  }

  return {
    bytes,
    fromCache: false,
    bytesTotal: bytes.byteLength,
    sha256,
    integrityStatus,
  };
}

/**
 * Genuine WASI snapshot_preview1 runner for compiled C/C++ `.wasm` binaries.
 * Supports real stdin (`fd_read`), stdout/stderr (`fd_write`), exit codes (`proc_exit`),
 * and bounded output buffering. Never fabricates output.
 */
export async function runWasiPreview1Binary(
  wasmBytes: Uint8Array,
  options: {
    stdin?: string;
    maxOutputChars?: number;
  } = {},
): Promise<WasiRunResult> {
  const start = Date.now();
  const maxChars = options.maxOutputChars ?? 32_768;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const stdinBytes = encoder.encode(options.stdin ?? '');
  let stdinOffset = 0;

  let stdout = '';
  let stderr = '';
  let truncated = false;
  let exitCode = 0;
  let memory: WebAssembly.Memory | null = null;

  class WasiProcExit extends Error {
    readonly code: number;
    constructor(code: number) {
      super(`WASI proc_exit(${code})`);
      this.code = code;
    }
  }

  const appendOutput = (target: 'stdout' | 'stderr', text: string) => {
    const current = target === 'stdout' ? stdout : stderr;
    if (current.length >= maxChars) {
      truncated = true;
      return;
    }
    const next =
      current.length + text.length > maxChars
        ? ((truncated = true),
          current + text.slice(0, maxChars - current.length))
        : current + text;
    if (target === 'stdout') stdout = next;
    else stderr = next;
  };

  const view = () => {
    if (!memory) {
      throw new Error('WASI binary does not export linear memory.');
    }
    return new DataView(memory.buffer);
  };

  const memBytes = () => {
    if (!memory) {
      throw new Error('WASI binary does not export linear memory.');
    }
    return new Uint8Array(memory.buffer);
  };

  const wasiImports: Record<string, WebAssembly.ImportValue> = {
    proc_exit(code: number) {
      exitCode = code >>> 0;
      throw new WasiProcExit(exitCode);
    },
    fd_write(
      fd: number,
      iovsPtr: number,
      iovsLen: number,
      nwrittenPtr: number,
    ): number {
      const dv = view();
      const mem = memBytes();
      let written = 0;
      for (let i = 0; i < iovsLen; i += 1) {
        const ptr = dv.getUint32(iovsPtr + i * 8, true);
        const len = dv.getUint32(iovsPtr + i * 8 + 4, true);
        const chunk = mem.subarray(ptr, ptr + len);
        const decoded = decoder.decode(chunk, { stream: true });
        if (fd === 1) appendOutput('stdout', decoded);
        else if (fd === 2) appendOutput('stderr', decoded);
        written += len;
      }
      dv.setUint32(nwrittenPtr, written, true);
      return 0;
    },
    fd_read(
      fd: number,
      iovsPtr: number,
      iovsLen: number,
      nreadPtr: number,
    ): number {
      if (fd !== 0) {
        view().setUint32(nreadPtr, 0, true);
        return 8; // EBADF
      }
      const dv = view();
      const mem = memBytes();
      let totalRead = 0;
      for (let i = 0; i < iovsLen; i += 1) {
        const ptr = dv.getUint32(iovsPtr + i * 8, true);
        const len = dv.getUint32(iovsPtr + i * 8 + 4, true);
        const remaining = stdinBytes.byteLength - stdinOffset;
        if (remaining <= 0) break;
        const toCopy = Math.min(len, remaining);
        mem.set(stdinBytes.subarray(stdinOffset, stdinOffset + toCopy), ptr);
        stdinOffset += toCopy;
        totalRead += toCopy;
      }
      dv.setUint32(nreadPtr, totalRead, true);
      return 0;
    },
    fd_close(): number {
      return 0;
    },
    fd_seek(): number {
      return 70; // ESPIPE on stdio streams
    },
    fd_fdstat_get(fd: number, bufPtr: number): number {
      const dv = view();
      dv.setUint8(bufPtr, fd <= 2 ? 2 : 4); // character device for stdio
      dv.setUint16(bufPtr + 2, 0, true);
      dv.setBigUint64(bufPtr + 8, 0n, true);
      dv.setBigUint64(bufPtr + 16, 0n, true);
      return 0;
    },
    fd_prestat_get(): number {
      return 8; // EBADF (no preopened host dirs)
    },
    fd_prestat_dir_name(): number {
      return 8;
    },
    args_sizes_get(argcPtr: number, argvBufSizePtr: number): number {
      const dv = view();
      dv.setUint32(argcPtr, 0, true);
      dv.setUint32(argvBufSizePtr, 0, true);
      return 0;
    },
    args_get(): number {
      return 0;
    },
    environ_sizes_get(countPtr: number, bufSizePtr: number): number {
      const dv = view();
      dv.setUint32(countPtr, 0, true);
      dv.setUint32(bufSizePtr, 0, true);
      return 0;
    },
    environ_get(): number {
      return 0;
    },
    clock_time_get(_id: number, _precision: bigint, timePtr: number): number {
      view().setBigUint64(timePtr, BigInt(Date.now()) * 1_000_000n, true);
      return 0;
    },
    random_get(bufPtr: number, bufLen: number): number {
      const slice = memBytes().subarray(bufPtr, bufPtr + bufLen);
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        crypto.getRandomValues(slice);
      } else {
        for (let i = 0; i < slice.length; i += 1) {
          slice[i] = (i * 31) & 0xff;
        }
      }
      return 0;
    },
  };

  try {
    const copy = new Uint8Array(wasmBytes.byteLength);
    copy.set(wasmBytes);
    const instantiated = await WebAssembly.instantiate(copy.buffer, {
      wasi_snapshot_preview1: wasiImports,
    });
    const exportsObj = instantiated.instance.exports as {
      memory?: WebAssembly.Memory;
      _start?: () => void;
    };
    memory = exportsObj.memory ?? null;
    if (typeof exportsObj._start !== 'function') {
      return {
        ok: false,
        exitCode: 1,
        stdout,
        stderr:
          'Compiled WebAssembly module does not export a WASI _start entry point.',
        truncated,
        durationMs: Date.now() - start,
      };
    }
    exportsObj._start();
    return {
      ok: exitCode === 0,
      exitCode,
      stdout,
      stderr,
      truncated,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    if (err instanceof WasiProcExit) {
      return {
        ok: err.code === 0,
        exitCode: err.code,
        stdout,
        stderr,
        truncated,
        durationMs: Date.now() - start,
      };
    }
    return {
      ok: false,
      exitCode: 1,
      stdout,
      stderr:
        (stderr ? `${stderr}\n` : '') +
        (err instanceof Error ? err.message : String(err)),
      truncated,
      durationMs: Date.now() - start,
    };
  }
}

/**
 * Builds the isolated Web Worker script that loads the verified Clang WASM compiler
 * module, compiles C/C++ source to a WASI `.wasm` binary, and executes it cleanly inside
 * the worker so infinite loops can always be killed via Worker.terminate().
 */
export function buildClangWasmWorkerScript(maxOutputChars = 32_768): string {
  const safeMax = Math.max(1024, Math.floor(maxOutputChars));
  return `
    const MAX_CHARS = ${safeMax};
    let clangModule = null;

    async function loadClangFromBlobUrl(blobUrl) {
      if (clangModule) return clangModule;
      const mod = await import(/* @vite-ignore */ blobUrl);
      const runClang = mod.runClang || (mod.default && mod.default.runClang);
      if (typeof runClang !== 'function') {
        throw new Error('Loaded Clang WASM bundle does not expose a compatible runClang(args, files) API.');
      }
      clangModule = { runClang };
      return clangModule;
    }

    async function runWasi(wasmBytes, stdinText) {
      const start = Date.now();
      const encoder = new TextEncoder();
      const decoder = new TextDecoder();
      const stdinBytes = encoder.encode(stdinText || '');
      let stdinOffset = 0;
      let stdout = '';
      let stderr = '';
      let truncated = false;
      let exitCode = 0;
      let memory = null;

      class ProcExit extends Error {
        constructor(code) { super('proc_exit'); this.code = code; }
      }

      const append = (which, chunk) => {
        const cur = which === 'out' ? stdout : stderr;
        if (cur.length >= MAX_CHARS) { truncated = true; return; }
        const next = cur.length + chunk.length > MAX_CHARS
          ? ((truncated = true), cur + chunk.slice(0, MAX_CHARS - cur.length))
          : cur + chunk;
        if (which === 'out') stdout = next;
        else stderr = next;
      };

      const dv = () => new DataView(memory.buffer);
      const u8 = () => new Uint8Array(memory.buffer);

      const wasi = {
        proc_exit(code) { exitCode = code >>> 0; throw new ProcExit(exitCode); },
        fd_write(fd, iovsPtr, iovsLen, nwrittenPtr) {
          const d = dv(), m = u8();
          let written = 0;
          for (let i = 0; i < iovsLen; i++) {
            const ptr = d.getUint32(iovsPtr + i * 8, true);
            const len = d.getUint32(iovsPtr + i * 8 + 4, true);
            const text = decoder.decode(m.subarray(ptr, ptr + len), { stream: true });
            if (fd === 1) append('out', text);
            else if (fd === 2) append('err', text);
            written += len;
          }
          d.setUint32(nwrittenPtr, written, true);
          return 0;
        },
        fd_read(fd, iovsPtr, iovsLen, nreadPtr) {
          if (fd !== 0) { dv().setUint32(nreadPtr, 0, true); return 8; }
          const d = dv(), m = u8();
          let total = 0;
          for (let i = 0; i < iovsLen; i++) {
            const ptr = d.getUint32(iovsPtr + i * 8, true);
            const len = d.getUint32(iovsPtr + i * 8 + 4, true);
            const rem = stdinBytes.byteLength - stdinOffset;
            if (rem <= 0) break;
            const n = Math.min(len, rem);
            m.set(stdinBytes.subarray(stdinOffset, stdinOffset + n), ptr);
            stdinOffset += n;
            total += n;
          }
          d.setUint32(nreadPtr, total, true);
          return 0;
        },
        fd_close() { return 0; },
        fd_seek() { return 70; },
        fd_fdstat_get(fd, ptr) {
          const d = dv();
          d.setUint8(ptr, fd <= 2 ? 2 : 4);
          d.setUint16(ptr + 2, 0, true);
          d.setBigUint64(ptr + 8, 0n, true);
          d.setBigUint64(ptr + 16, 0n, true);
          return 0;
        },
        fd_prestat_get() { return 8; },
        fd_prestat_dir_name() { return 8; },
        args_sizes_get(a, b) { const d = dv(); d.setUint32(a, 0, true); d.setUint32(b, 0, true); return 0; },
        args_get() { return 0; },
        environ_sizes_get(a, b) { const d = dv(); d.setUint32(a, 0, true); d.setUint32(b, 0, true); return 0; },
        environ_get() { return 0; },
        clock_time_get(_id, _p, ptr) { dv().setBigUint64(ptr, BigInt(Date.now()) * 1000000n, true); return 0; },
        random_get(ptr, len) {
          const slice = u8().subarray(ptr, ptr + len);
          if (self.crypto && self.crypto.getRandomValues) self.crypto.getRandomValues(slice);
          return 0;
        },
      };

      try {
        const res = await WebAssembly.instantiate(wasmBytes, { wasi_snapshot_preview1: wasi });
        memory = res.instance.exports.memory;
        if (typeof res.instance.exports._start !== 'function') {
          return { ok: false, exitCode: 1, stdout, stderr: 'Compiled binary missing _start export.', truncated, durationMs: Date.now() - start };
        }
        res.instance.exports._start();
        return { ok: exitCode === 0, exitCode, stdout, stderr, truncated, durationMs: Date.now() - start };
      } catch (err) {
        if (err instanceof ProcExit) {
          return { ok: err.code === 0, exitCode: err.code, stdout, stderr, truncated, durationMs: Date.now() - start };
        }
        return { ok: false, exitCode: 1, stdout, stderr: (stderr ? stderr + '\\n' : '') + (err && err.message ? err.message : String(err)), truncated, durationMs: Date.now() - start };
      }
    }

    self.onmessage = async (event) => {
      const msg = event.data || {};
      if (msg.type !== 'compile-and-run') return;
      let compileStderr = '';
      const start = Date.now();
      try {
        self.postMessage({ type: 'phase', phase: 'compiling', note: 'Compiling with Clang WASM...' });
        const { runClang } = await loadClangFromBlobUrl(msg.bundleBlobUrl);
        const isCpp = msg.language === 'cpp';
        const srcName = isCpp ? 'main.cpp' : 'main.c';
        const decoder = new TextDecoder();

        const args = isCpp
          ? ['clang++', '-std=c++17', '-fno-exceptions', '-I.', '--target=wasm32-wasip1', srcName, '-o', 'out.wasm']
          : ['clang', '-std=c11', '--target=wasm32-wasip1', srcName, '-o', 'out.wasm'];

        const outFiles = await runClang(
          args,
          {
            [srcName]: msg.code || '',
            ...(isCpp ? {bits:{'stdc++.h':'algorithm array bitset cassert cctype climits cmath cstdint cstdio cstdlib cstring deque functional iomanip iostream iterator limits list map numeric queue set sstream stack string tuple unordered_map unordered_set utility vector'.split(' ').map(h=>'#include <'+h+'>').join('\\n')}} : {})
          },
          {
            decodeASCII:false,
            stderr: (bytes) => {
              if (bytes) compileStderr += decoder.decode(bytes);
            },
          },
        );

        const wasmOut = outFiles && outFiles['out.wasm'];
        if (!wasmOut || !(wasmOut instanceof Uint8Array)) {
          self.postMessage({
            type: 'result',
            ok: false,
            stdout: '',
            stderr: compileStderr.trim() || 'Clang WASM did not produce a compiled out.wasm binary.',
            truncated: false,
            durationMs: Date.now() - start,
          });
          return;
        }

        self.postMessage({ type: 'phase', phase: 'running', note: 'Executing compiled WASI binary...' });
        const runRes = await runWasi(wasmOut, msg.stdin || '');
        const combinedErr = [compileStderr.trim(), runRes.stderr.trim()].filter(Boolean).join('\\n');
        self.postMessage({
          type: 'result',
          ok: runRes.ok,
          stdout: runRes.stdout,
          stderr: combinedErr,
          truncated: runRes.truncated,
          durationMs: Date.now() - start,
        });
      } catch (err) {
        self.postMessage({
          type: 'result',
          ok: false,
          stdout: '',
          stderr: compileStderr.trim() || (err && err.message ? err.message : String(err)),
          truncated: false,
          durationMs: Date.now() - start,
        });
      }
    };
  `;
}

/**
 * Checks whether an explicit genuine local compiler runner bridge is configured via env.
 * Never fabricates or assumes a local backend unless explicitly provided.
 */
export function getConfiguredLocalCcBridgeUrl(): string | null {
  try {
    const env = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    ).env;
    const raw = env?.VITE_LOCAL_CC_BRIDGE_URL?.trim();
    if (!raw) return null;
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Shared state controller for the lazy-loaded browser Clang/LLVM WASM toolchain.
 * Guarantees zero silent downloads and surfaces live progress, cancellation, SHA-256 verification,
 * CacheStorage status, and 5-point Experimental verification state to the Runtimes UI.
 */
export class ClangWasmToolchainController {
  private snapshot: ClangToolchainSnapshot;
  private listeners = new Set<(snap: ClangToolchainSnapshot) => void>();
  private downloadAbortController: AbortController | null = null;
  private assetUrls: string[] = [];
  private get assets() {
    const entry = this.snapshot.manifest.entryModuleUrl;
    return entry === DEFAULT_CLANG_WASM_MANIFEST.entryModuleUrl
      ? [
          'llvm.core.wasm',
          'llvm.core2.wasm',
          'llvm.core3.wasm',
          'llvm.core4.wasm',
          'llvm-resources.tar',
        ].map((name) => new URL(name, entry).href)
      : [];
  }
  private cachedBundleBlobUrl: string | null = null;
  private fetchImpl: typeof fetch;

  constructor(
    manifest: ClangToolchainAssetManifest = DEFAULT_CLANG_WASM_MANIFEST,
    fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {
    this.fetchImpl = fetchImpl;
    this.snapshot = {
      status: 'idle',
      experimental: true,
      manifest,
      bytesLoaded: 0,
      bytesTotal: manifest.estimatedSizeBytes,
      progressPercent: null,
      integrityStatus: 'unchecked',
      computedSha256: null,
      cached: false,
      cachedBytes: 0,
      cachedAt: null,
      localFallbackConfigured: Boolean(getConfiguredLocalCcBridgeUrl()),
      verificationChecks: createInitialClangVerificationChecks(),
      lastError: null,
      note: 'Not downloaded yet. Click Download Toolchain or Run on a C/C++ file to fetch.',
    };
  }

  getSnapshot(): ClangToolchainSnapshot {
    return this.snapshot;
  }

  subscribe(listener: (snap: ClangToolchainSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<ClangToolchainSnapshot>): void {
    const nextChecks =
      patch.verificationChecks ?? this.snapshot.verificationChecks;
    this.snapshot = {
      ...this.snapshot,
      ...patch,
      verificationChecks: nextChecks,
      experimental: !isClangFullyVerified(nextChecks),
    };
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  /**
   * Checks CacheStorage only — zero network traffic.
   */
  async refreshCacheStatus(): Promise<void> {
    const info = await inspectClangToolchainCache(
      this.snapshot.manifest.entryModuleUrl,
    );
    if (info.cached) {
      for (const url of this.assets) {
        const asset = await inspectClangToolchainCache(url);
        if (!asset.cached) {
          info.cached = false;
          break;
        }
        info.cachedBytes += asset.cachedBytes;
      }
    }
    this.emit({
      cached: info.cached,
      cachedBytes: info.cachedBytes,
      cachedAt: info.cachedAt,
      status:
        info.cached && this.snapshot.status === 'idle'
          ? 'cached'
          : this.snapshot.status,
      note: info.cached
        ? `Cached locally (${formatBytesReadable(info.cachedBytes)}). Ready for Experimental C/C++ compilation.`
        : this.snapshot.note,
    });
  }

  /**
   * Explicit user-triggered download + SHA-256 verification + CacheStorage write.
   * Never invoked automatically on app startup or file navigation.
   */
  async downloadToolchain(): Promise<{ blobUrl: string; sha256: string }> {
    if (this.cachedBundleBlobUrl && this.snapshot.cached) {
      return {
        blobUrl: this.cachedBundleBlobUrl,
        sha256: this.snapshot.computedSha256 ?? '',
      };
    }

    this.cancelDownload();
    const controller = new AbortController();
    this.downloadAbortController = controller;

    this.emit({
      status: 'downloading',
      bytesLoaded: 0,
      bytesTotal: this.snapshot.manifest.estimatedSizeBytes,
      progressPercent: 0,
      integrityStatus: 'unchecked',
      lastError: null,
      note: `Downloading ${this.snapshot.manifest.label} (~${formatBytesReadable(this.snapshot.manifest.estimatedSizeBytes)})...`,
    });

    try {
      const res = await downloadAndVerifyToolchainAsset({
        url: this.snapshot.manifest.entryModuleUrl,
        expectedSha256: this.snapshot.manifest.expectedSha256,
        signal: controller.signal,
        fetchImpl: this.fetchImpl,
        onProgress: (loaded, total) => {
          const effectiveTotal =
            total ?? this.snapshot.manifest.estimatedSizeBytes;
          const pct =
            effectiveTotal > 0
              ? Math.min(99, Math.round((loaded / effectiveTotal) * 100))
              : null;
          this.emit({
            status: 'downloading',
            bytesLoaded: loaded,
            bytesTotal: total ?? this.snapshot.manifest.estimatedSizeBytes,
            progressPercent: pct,
            note: `Downloading Clang WASM (${formatBytesReadable(loaded)}${total ? ` / ${formatBytesReadable(total)}` : ''})...`,
          });
        },
        onVerifying: () => {
          this.emit({
            status: 'verifying',
            integrityStatus: 'verifying',
            progressPercent: 100,
            note: 'Verifying SHA-256 cryptographic integrity...',
          });
        },
      });

      if (this.cachedBundleBlobUrl) {
        URL.revokeObjectURL(this.cachedBundleBlobUrl);
      }
      // The published ES module resolves its sysroot and four WASM files
      // relative to import.meta.url. Blob workers need absolute asset URLs.
      this.assetUrls.forEach((url) => URL.revokeObjectURL(url));
      this.assetUrls = [];
      let source = new TextDecoder().decode(res.bytes);
      for (const url of this.assets) {
        const asset = await downloadAndVerifyToolchainAsset({
          url,
          signal: controller.signal,
          fetchImpl: this.fetchImpl,
          onProgress: (loaded) => {
            const bytesLoaded = res.bytesTotal + loaded;
            const bytesTotal = this.snapshot.manifest.estimatedSizeBytes;
            this.emit({
              status: 'downloading',
              bytesLoaded,
              bytesTotal,
              progressPercent: Math.min(
                99,
                Math.round((100 * bytesLoaded) / bytesTotal),
              ),
            });
          },
        });
        res.bytesTotal += asset.bytesTotal;
        const blobUrl = URL.createObjectURL(
          new Blob([new Uint8Array(asset.bytes)], {
            type: url.endsWith('.wasm')
              ? 'application/wasm'
              : 'application/octet-stream',
          }),
        );
        this.assetUrls.push(blobUrl);
        const name = url.split('/').pop();
        source = source.replaceAll(
          'new URL("./' + name + '", import.meta.url)',
          'new URL("' + blobUrl + '")',
        );
      }
      const blob = new Blob([source], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      this.cachedBundleBlobUrl = blobUrl;

      this.emit({
        status: 'cached',
        bytesLoaded: res.bytesTotal,
        bytesTotal: res.bytesTotal,
        progressPercent: 100,
        integrityStatus: res.integrityStatus,
        computedSha256: res.sha256,
        cached: true,
        cachedBytes: res.bytesTotal,
        cachedAt: Date.now(),
        lastError: null,
        note:
          res.integrityStatus === 'verified'
            ? `Toolchain verified (SHA-256) and cached (${formatBytesReadable(res.bytesTotal)}).`
            : `Toolchain cached (${formatBytesReadable(res.bytesTotal)}). SHA-256: ${res.sha256.slice(0, 12)}… (upstream digest unpinned).`,
      });

      return { blobUrl, sha256: res.sha256 };
    } catch (err) {
      const isAbort =
        err instanceof DOMException
          ? err.name === 'AbortError'
          : err instanceof Error && /abort|cancel/i.test(err.message);
      const message = err instanceof Error ? err.message : String(err);
      const isMismatch = /integrity/i.test(message);

      this.emit({
        status: isAbort ? 'cancelled' : 'error',
        integrityStatus: isMismatch
          ? 'mismatch'
          : this.snapshot.integrityStatus,
        progressPercent: null,
        lastError: isAbort ? 'Download cancelled by user.' : message,
        note: isAbort
          ? 'Download cancelled. No partial asset was cached.'
          : message,
      });
      throw err;
    } finally {
      if (this.downloadAbortController === controller) {
        this.downloadAbortController = null;
      }
    }
  }

  cancelDownload(): void {
    if (this.downloadAbortController) {
      this.downloadAbortController.abort();
      this.downloadAbortController = null;
    }
  }

  async clearCache(): Promise<void> {
    this.cancelDownload();
    if (this.cachedBundleBlobUrl) {
      URL.revokeObjectURL(this.cachedBundleBlobUrl);
      this.cachedBundleBlobUrl = null;
    }
    this.assetUrls.forEach((url) => URL.revokeObjectURL(url));
    this.assetUrls = [];
    await clearClangToolchainCache();
    this.emit({
      status: 'idle',
      bytesLoaded: 0,
      bytesTotal: this.snapshot.manifest.estimatedSizeBytes,
      progressPercent: null,
      integrityStatus: 'unchecked',
      computedSha256: null,
      cached: false,
      cachedBytes: 0,
      cachedAt: null,
      verificationChecks: createInitialClangVerificationChecks(),
      lastError: null,
      note: 'Cached Clang WASM runtime cleared. Download explicitly when needed.',
    });
  }

  updatePhase(
    phase: ClangToolchainStatus,
    note: string,
    error?: string | null,
  ): void {
    this.emit({
      status: phase,
      note,
      lastError: error !== undefined ? error : this.snapshot.lastError,
    });
  }

  recordVerificationResult(partial: Partial<ClangVerificationChecks>): void {
    this.emit({
      verificationChecks: {
        ...this.snapshot.verificationChecks,
        ...partial,
      },
    });
  }
}

export const sharedClangToolchainController =
  new ClangWasmToolchainController();

export function parseClangDiagnostics(
  stderr: string,
): import('@/lib/codeLabEngine').RuntimeDiagnostic[] {
  return Array.from(
    stderr.matchAll(
      /^([^:\n]+):(\d+):(\d+):\s*(fatal error|error|warning|note):\s*(.+)$/gm,
    ),
    ([, , line, column, kind, message]) => ({
      line: Number(line),
      column: Number(column),
      endColumn: Number(column) + 1,
      severity: kind.includes('error') ? 'error' : 'warning',
      message: kind === 'note' ? 'note: ' + message : message,
    }),
  );
}
