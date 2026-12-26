let monacoWarmed = false;

/**
 * Pre-warms the Monaco editor chunk and Code Studio shell once when the user
 * hovers or focuses a Code Studio navigation entry.
 */
export function prewarmMonaco(): void {
  if (monacoWarmed || typeof window === 'undefined') return;
  monacoWarmed = true;
  void import('@/components/code-studio/MonacoCodeEditor').catch(() => {});
  void import('@/components/code-studio/BatchCodeStudio').catch(() => {});
}
