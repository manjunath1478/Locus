import { beforeEach, describe, expect, it } from 'vitest';
import {
  getUnifiedLanguageMeta,
  inferUnifiedLanguageFromPath,
  normalizeUnifiedLanguage,
  routeLanguageEngine,
  UNIFIED_CODE_LANGUAGES,
} from '@/lib/code-studio/engineRouter';
import { WORKER_COMPILER_MAX_OUTPUT_BYTES } from '@/lib/code-studio/workerCompiler';
import { useCodeStudioStore } from '@/stores/useCodeStudioStore';
import { usePlayerSettingsStore } from '@/stores/playerSettingsStore';

describe('Phase 5 Verification — Unified Code Studio & Player Settings', () => {
  beforeEach(() => {
    usePlayerSettingsStore.getState().resetPlayerSettings();
    useCodeStudioStore.setState({ pendingSnippet: null, debugHandoff: null });
  });

  it('persists video player preferences cleanly', () => {
    const prefs = usePlayerSettingsStore.getState();
    expect(prefs.defaultCaptions).toBe(false);
    expect(prefs.captionLanguage).toBe('auto');
    expect(prefs.defaultSpeed).toBe(1);
    expect(prefs.rememberSpeedPerCourse).toBe(true);
    expect(prefs.stickyTopPlayer).toBe(true);
    expect(prefs.dataSaverMode).toBe(false);

    prefs.setDefaultCaptions(true);
    prefs.setCaptionLanguage('hi');
    prefs.setDefaultSpeed(1.5);
    prefs.setDataSaverMode(true);
    prefs.setStickyTopPlayer(false);

    const updated = usePlayerSettingsStore.getState();
    expect(updated.defaultCaptions).toBe(true);
    expect(updated.captionLanguage).toBe('hi');
    expect(updated.defaultSpeed).toBe(1.5);
    expect(updated.dataSaverMode).toBe(true);
    expect(updated.stickyTopPlayer).toBe(false);
  });

  it('routes DSA & Systems to worker-compiler and Web & Extended to livecodes-sandbox invisibly', () => {
    expect(WORKER_COMPILER_MAX_OUTPUT_BYTES).toBe(2 * 1024 * 1024);

    for (const lang of ['c', 'cpp', 'python', 'javascript', 'typescript', 'sql'] as const) {
      expect(routeLanguageEngine(lang)).toBe('worker-compiler');
      expect(getUnifiedLanguageMeta(lang).supportsTests).toBe(true);
    }

    for (const lang of [
      'web',
      'react',
      'vue',
      'svelte',
      'java',
      'go',
      'php',
      'ruby',
      'markdown',
    ] as const) {
      expect(routeLanguageEngine(lang)).toBe('livecodes-sandbox');
      expect(getUnifiedLanguageMeta(lang).supportsTests).toBe(false);
    }

    expect(normalizeUnifiedLanguage('C++')).toBe('cpp');
    expect(normalizeUnifiedLanguage('py')).toBe('python');
    expect(normalizeUnifiedLanguage('jsx')).toBe('react');
    expect(inferUnifiedLanguageFromPath('App.vue')).toBe('vue');
    expect(inferUnifiedLanguageFromPath('main.go')).toBe('go');
    expect(UNIFIED_CODE_LANGUAGES.length).toBe(15);
  });

  it('queues openSnippet and debugHandoff across AI Studio, Lumi, and Code Studio', () => {
    useCodeStudioStore.getState().openSnippet({
      language: 'c++',
      code: '#include <iostream>\nint main(){}',
      title: 'Quick Sort',
      autoRun: true,
    });
    const taken = useCodeStudioStore.getState().consumePendingSnippet();
    expect(taken?.language).toBe('cpp');
    expect(taken?.autoRun).toBe(true);
    expect(useCodeStudioStore.getState().consumePendingSnippet()).toBeNull();

    useCodeStudioStore.getState().setDebugHandoff({
      language: 'Python 3',
      code: 'print(1/0)',
      error: 'ZeroDivisionError: division by zero',
      filePath: 'main.py',
    });
    const dbg = useCodeStudioStore.getState().consumeDebugHandoff();
    expect(dbg?.language).toBe('Python 3');
    expect(dbg?.error).toContain('ZeroDivisionError');
    expect(useCodeStudioStore.getState().consumeDebugHandoff()).toBeNull();
  });
});
