import { getUnifiedLanguageMeta } from '@/lib/code-studio/engineRouter';
import { useCodeStudioStore } from '@/stores/useCodeStudioStore';

let pending: { path: string; code: string } | undefined;

export function queueSnippet(
  language: string,
  code: string,
  title?: string,
  autoRun = true,
) {
  const meta = getUnifiedLanguageMeta(language);
  const path = `${title ? title.toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'studio'}-${Date.now()}.${meta.extension}`;
  pending = { path, code };
  useCodeStudioStore.getState().openSnippet({
    language: meta.id,
    code,
    title,
    autoRun,
  });
}

export function takeSnippet() {
  const item = pending;
  pending = undefined;
  return item;
}
