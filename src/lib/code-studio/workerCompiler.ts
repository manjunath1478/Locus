import type { CodeLabLanguage } from '@/lib/codeLabEngine';
import {
  createRuntimeAdapter,
  type RuntimeAdapter,
  type RuntimeExecutionResult,
  type RuntimeStatusListener,
} from '@/lib/codeLabRuntime';
import {
  getUnifiedLanguageMeta,
  type UnifiedLanguageId,
} from '@/lib/code-studio/engineRouter';

export const WORKER_COMPILER_MAX_OUTPUT_BYTES = 2 * 1024 * 1024; // 2 MB cap

const activeAdapters = new Map<CodeLabLanguage, RuntimeAdapter>();

function getOrCreateWorkerAdapter(lang: CodeLabLanguage): RuntimeAdapter {
  const existing = activeAdapters.get(lang);
  if (existing) return existing;
  const created = createRuntimeAdapter(lang);
  activeAdapters.set(lang, created);
  return created;
}

/**
 * Isolated Web Worker Compiler runner for DSA & Systems languages
 * (C C17, C++ C++20, Python 3, JavaScript, TypeScript, SQL).
 * Enforces timeout limits and 2 MB output capping with zero main-thread blocking.
 */
export async function executeWithWorkerCompiler(params: {
  language: UnifiedLanguageId | string;
  code: string;
  stdin?: string;
  timeoutMs?: number;
  onStatus?: RuntimeStatusListener;
}): Promise<RuntimeExecutionResult> {
  const meta = getUnifiedLanguageMeta(params.language);
  const workerLang: CodeLabLanguage = meta.workerLanguage ?? 'javascript';
  const adapter = getOrCreateWorkerAdapter(workerLang);
  adapter.terminate();

  return adapter.execute(
    {
      code: params.code,
      stdin: params.stdin ?? '',
      timeoutMs: params.timeoutMs,
      maxOutputChars: WORKER_COMPILER_MAX_OUTPUT_BYTES,
      allowRuntimeDownload: true,
      browserOnly: true,
    },
    params.onStatus,
  );
}

export function stopWorkerCompiler(): void {
  for (const adapter of activeAdapters.values()) {
    adapter.terminate();
  }
}

export function disposeAllWorkerCompilers(): void {
  for (const adapter of activeAdapters.values()) {
    adapter.dispose();
  }
  activeAdapters.clear();
}
