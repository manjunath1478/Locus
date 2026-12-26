import { useEffect, useRef, useState } from 'react';
import {
  createPlayground,
  type Config,
  type Playground,
} from 'livecodes';
import { Loader2 } from 'lucide-react';
import { buildHtmlPreviewSrcDoc } from '@/lib/codeLabEngine';
import {
  getUnifiedLanguageMeta,
  type UnifiedLanguageId,
} from '@/lib/code-studio/engineRouter';
import { useThemeStore } from '@/stores/useThemeStore';

export interface LiveCodesRunnerProps {
  language: UnifiedLanguageId;
  code: string;
  runTriggerSeq?: number;
  onCodeChange?: (nextCode: string) => void;
  onRuntimeError?: (errorText: string) => void;
  className?: string;
}

function splitHtmlIntoLiveCodesParts(raw: string): {
  html: string;
  css: string;
  js: string;
} {
  const styleMatch = /<style[^>]*>([\s\S]*?)<\/style>/i.exec(raw);
  const scriptMatch = /<script[^>]*>([\s\S]*?)<\/script>/i.exec(raw);
  const css = styleMatch?.[1]?.trim() ?? '';
  const js = scriptMatch?.[1]?.trim() ?? '';
  const html = raw
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .trim();
  return { html, css, js };
}

function buildLiveCodesConfig(
  language: UnifiedLanguageId,
  code: string,
  isDark: boolean,
): Partial<Config> {
  const meta = getUnifiedLanguageMeta(language);
  const theme = isDark ? 'dark' : 'light';

  if (language === 'web') {
    const parts = splitHtmlIntoLiveCodesParts(code);
    return {
      theme,
      view: 'split',
      mode: 'lite',
      autoupdate: true,
      markup: { language: 'html', content: parts.html },
      style: { language: 'css', content: parts.css },
      script: { language: 'javascript', content: parts.js },
      tools: { enabled: ['console'], status: 'closed' },
    };
  }

  if (language === 'markdown') {
    return {
      theme,
      view: 'split',
      mode: 'lite',
      autoupdate: true,
      activeEditor: 'markup',
      markup: { language: 'markdown', content: code },
      style: { language: 'css', content: '' },
      script: { language: 'javascript', content: '' },
      tools: { enabled: ['console'], status: 'closed' },
    };
  }

  if (language === 'vue' || language === 'svelte') {
    return {
      theme,
      view: 'split',
      mode: 'lite',
      autoupdate: true,
      activeEditor: 'script',
      markup: { language: 'html', content: '' },
      style: { language: 'css', content: '' },
      script: { language: meta.liveCodesLanguage ?? language, content: code },
      tools: { enabled: ['console'], status: 'closed' },
    };
  }

  return {
    theme,
    view: 'split',
    mode: 'lite',
    autoupdate: language === 'react',
    activeEditor: 'script',
    markup: { language: 'html', content: '<div id="root"></div>' },
    style: { language: 'css', content: '' },
    script: {
      language: meta.liveCodesLanguage ?? 'react',
      content: code,
    },
    ...(language === 'react' ? { processors: ['tailwindcss'] } : {}),
    tools: { enabled: ['console'], status: 'open' },
  };
}

export default function LiveCodesRunner({
  language,
  code,
  runTriggerSeq = 0,
  onCodeChange,
  onRuntimeError,
  className,
}: LiveCodesRunnerProps) {
  const colorMode = useThemeStore((s) => s.colorMode);
  const isDark = colorMode === 'extra-dark';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sdkRef = useRef<Playground | null>(null);
  const [ready, setReady] = useState(false);
  const [fallbackLocalPreview, setFallbackLocalPreview] = useState(false);

  const activeLangRef = useRef<UnifiedLanguageId>(language);
  const lastEmittedCodeRef = useRef<string>(code);
  const latestPropsRef = useRef({ language, code, isDark });
  latestPropsRef.current = { language, code, isDark };

  const onCodeChangeRef = useRef(onCodeChange);
  onCodeChangeRef.current = onCodeChange;
  const onRuntimeErrorRef = useRef(onRuntimeError);
  onRuntimeErrorRef.current = onRuntimeError;

  // React 19 StrictMode-safe direct LiveCodes SDK mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let instance: Playground | null = null;
    let watchers: Array<{ remove: () => void }> = [];
    setReady(false);
    setFallbackLocalPreview(false);
    container.innerHTML = '';

    const timeoutId = window.setTimeout(() => {
      if (!cancelled && !sdkRef.current) {
        setFallbackLocalPreview(true);
        setReady(true);
      }
    }, 9000);

    const { language: initLang, code: initCode, isDark: initDark } = latestPropsRef.current;
    activeLangRef.current = initLang;
    lastEmittedCodeRef.current = initCode;

    void createPlayground(container, {
      config: buildLiveCodesConfig(initLang, initCode, initDark),
      loading: 'eager',
    })
      .then((sdk) => {
        if (cancelled) {
          void sdk.destroy().catch(() => {});
          return;
        }
        window.clearTimeout(timeoutId);
        instance = sdk;
        sdkRef.current = sdk;
        setReady(true);

        const codeWatcher = sdk.watch('code', ({ code: codeObj }) => {
          const curLang = activeLangRef.current;
          if (curLang === 'web') {
            const combined = [
              codeObj.markup?.content ?? '',
              codeObj.style?.content ? `<style>\n${codeObj.style.content}\n</style>` : '',
              codeObj.script?.content ? `<script>\n${codeObj.script.content}\n</script>` : '',
            ]
              .filter(Boolean)
              .join('\n');
            if (combined && combined !== lastEmittedCodeRef.current) {
              lastEmittedCodeRef.current = combined;
              onCodeChangeRef.current?.(combined);
            }
            return;
          }
          const next =
            curLang === 'markdown'
              ? (codeObj.markup?.content ?? '')
              : (codeObj.script?.content ?? '');
          if (next && next !== lastEmittedCodeRef.current) {
            lastEmittedCodeRef.current = next;
            onCodeChangeRef.current?.(next);
          }
        });

        const consoleWatcher = sdk.watch('console', ({ method, args }) => {
          if (method === 'error' && args.length > 0) {
            const msg = args
              .map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
              .join(' ');
            if (msg.trim()) onRuntimeErrorRef.current?.(msg);
          }
        });

        watchers = [codeWatcher, consoleWatcher];
      })
      .catch(() => {
        window.clearTimeout(timeoutId);
        if (!cancelled) {
          setFallbackLocalPreview(true);
          setReady(true);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      watchers.forEach((w) => w.remove());
      watchers = [];
      sdkRef.current = null;
      if (instance) {
        void instance.destroy().catch(() => {});
        instance = null;
      }
      container.innerHTML = '';
    };
  }, []);

  // Push language, external snippet edits, or Light/OLED Dark switches into live SDK
  useEffect(() => {
    const sdk = sdkRef.current;
    if (!sdk) return;
    if (activeLangRef.current !== language || code !== lastEmittedCodeRef.current) {
      activeLangRef.current = language;
      lastEmittedCodeRef.current = code;
      void sdk.setConfig(buildLiveCodesConfig(language, code, isDark)).catch(() => {});
    } else {
      void sdk.setConfig({ theme: isDark ? 'dark' : 'light' }).catch(() => {});
    }
  }, [language, code, isDark]);

  // Execute when unified toolbar Run is clicked
  useEffect(() => {
    if (!runTriggerSeq || !sdkRef.current) return;
    void sdkRef.current.run().catch(() => {});
  }, [runTriggerSeq]);

  return (
    <div
      data-testid="livecodes-sandbox-container"
      className={`relative h-full min-h-[380px] w-full overflow-hidden bg-white dark:bg-[#000000] ${className ?? ''}`}
    >
      {!ready && (
        <div
          data-testid="livecodes-loading-overlay"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 bg-[#F5F5F7]/90 text-xs text-[var(--text-secondary)] dark:bg-[#000000]/90"
        >
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          <span>Loading sandboxed live runtime…</span>
        </div>
      )}

      {fallbackLocalPreview && language === 'web' ? (
        <div className="grid h-full min-h-[380px] grid-cols-1 divide-y divide-[var(--border-subtle)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <textarea
            aria-label="HTML / CSS / JS source"
            value={code}
            onChange={(e) => onCodeChange?.(e.target.value)}
            className="h-full min-h-[240px] w-full resize-none bg-[var(--bg-surface)] p-3 font-mono text-xs text-[var(--text-primary)] outline-none"
          />
          <iframe
            title="Local HTML / CSS / JS Sandbox"
            sandbox="allow-scripts"
            srcDoc={buildHtmlPreviewSrcDoc(code)}
            className="h-full min-h-[240px] w-full border-0 bg-white"
          />
        </div>
      ) : (
        <div
          ref={mountRef}
          data-default-styles="false"
          className="h-full w-full"
          style={{ height: '100%', width: '100%' }}
        />
      )}
    </div>
  );
}
