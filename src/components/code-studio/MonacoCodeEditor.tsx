import { useEffect, useRef, useState } from 'react';
import {EditorProgress} from './EditorProgress'
import type { RuntimeDiagnostic } from '@/lib/codeLabEngine';
import { cn } from '@/lib/utils';

type MonacoNamespace = typeof import('monaco-editor');
type MonacoEditorInstance =
  import('monaco-editor').editor.IStandaloneCodeEditor;
type WorkerCtor = new () => Worker;

interface MonacoWorkerConstructors {
  EditorWorker: WorkerCtor;
  JsonWorker: WorkerCtor;
  CssWorker: WorkerCtor;
  HtmlWorker: WorkerCtor;
  TsWorker: WorkerCtor;
}

import { suggestions, formatCodeLocal } from '@/lib/codeIntelliSense';

function registerStudioProviders(m: MonacoNamespace) {
  for (const lang of ['c', 'cpp', 'python', 'java', 'sql']) {
    const api = m.languages;
    api.registerCompletionItemProvider(lang, {
      triggerCharacters: ['.', '>', ':', '#'],
      provideCompletionItems(model, pos) {
        const word = model.getWordUntilPosition(pos);
        const range = new m.Range(
          pos.lineNumber,
          word.startColumn,
          pos.lineNumber,
          pos.column,
        );
        const before = model
          .getLineContent(pos.lineNumber)
          .slice(0, pos.column - 1);
        return {
          suggestions: suggestions(model.getValue(), lang, before).map(
            (item) => ({
              label: item.label,
              detail: item.detail,
              documentation: item.detail,
              range,
              kind: item.snippet
                ? api.CompletionItemKind.Snippet
                : item.detail.includes('(')
                  ? api.CompletionItemKind.Function
                  : api.CompletionItemKind.Variable,
              insertText: item.snippet ?? item.label,
              insertTextRules: item.snippet
                ? api.CompletionItemInsertTextRule.InsertAsSnippet
                : undefined,
            }),
          ),
        };
      },
    });
    api.registerHoverProvider(lang, {
      provideHover(model, pos) {
        const word = model.getWordAtPosition(pos);
        if (!word) return;
        const before = model
          .getLineContent(pos.lineNumber)
          .slice(0, word.endColumn - 1);
        const item = suggestions(model.getValue(), lang, before).find(
          (x) => x.label === word.word,
        );
        if (item)
          return {
            contents: [{ value: '~~~' + lang + '\n' + item.detail + '\n~~~' }],
          };
      },
    });
    api.registerDocumentFormattingEditProvider(lang, {
      provideDocumentFormattingEdits: (model) => [
        {
          range: model.getFullModelRange(),
          text: formatCodeLocal(model.getValue(), lang),
        },
      ],
    });
    if (lang === 'sql') continue;
    api.registerSignatureHelpProvider(lang, {
      signatureHelpTriggerCharacters: ['(', ','],
      provideSignatureHelp(model, pos) {
        const match = model
          .getLineContent(pos.lineNumber)
          .slice(0, pos.column - 1)
          .match(/(.*?(\w+))\s*\(([^()]*)$/);
        if (!match) return;
        const item = suggestions(model.getValue(), lang, match[1]).find(
          (x) => x.label === match[2],
        );
        const params = item?.detail.match(/\((.*?)\)/)?.[1];
        if (!item || !params) return;
        const parameters = params.split(',').map((p) => ({ label: p.trim() }));
        return {
          dispose() {},
          value: {
            activeSignature: 0,
            activeParameter: Math.min(
              parameters.length - 1,
              match[3].split(',').length - 1,
            ),
            signatures: [{ label: item.detail, parameters }],
          },
        };
      },
    });
  }
}

let monacoLoadPromise: Promise<MonacoNamespace> | null = null;
let monacoThemesRegistered = false;
let monacoWorkersRegistered = false;

function createFallbackNoopWorker(): Worker {
  const blob = new Blob(['self.onmessage = () => {};'], {
    type: 'application/javascript',
  });
  const url = URL.createObjectURL(blob);
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function ensureMonacoWorkers(): Promise<void> {
  if (typeof window === 'undefined' || monacoWorkersRegistered) return;
  monacoWorkersRegistered = true;

  let ctors: MonacoWorkerConstructors | null = null;
  try {
    const [ed, json, css, html, ts] = await Promise.all([
      import('monaco-editor/editor/editor.worker.js?worker'),
      import('monaco-editor/language/json/json.worker.js?worker'),
      import('monaco-editor/language/css/css.worker.js?worker'),
      import('monaco-editor/language/html/html.worker.js?worker'),
      import('monaco-editor/language/typescript/ts.worker.js?worker'),
    ]);
    ctors = {
      EditorWorker: ed.default,
      JsonWorker: json.default,
      CssWorker: css.default,
      HtmlWorker: html.default,
      TsWorker: ts.default,
    };
  } catch {
    ctors = null;
  }

  const w = window as unknown as {
    MonacoEnvironment?: {
      getWorker: (workerId: string, label: string) => Worker;
    };
  };
  w.MonacoEnvironment = {
    getWorker: (_workerId: string, label: string) => {
      if (!ctors) return createFallbackNoopWorker();
      try {
        if (label === 'json') return new ctors.JsonWorker();
        if (label === 'css' || label === 'scss' || label === 'less') {
          return new ctors.CssWorker();
        }
        if (label === 'html' || label === 'handlebars' || label === 'razor') {
          return new ctors.HtmlWorker();
        }
        if (label === 'typescript' || label === 'javascript') {
          return new ctors.TsWorker();
        }
        return new ctors.EditorWorker();
      } catch {
        return createFallbackNoopWorker();
      }
    },
  };
}

async function loadMonaco(): Promise<MonacoNamespace> {
  await ensureMonacoWorkers();
  if (!monacoLoadPromise) {
    monacoLoadPromise = import('monaco-editor');
  }
  const monaco = await monacoLoadPromise;
  if (!monacoThemesRegistered) {
    monacoThemesRegistered = true;
    registerStudioProviders(monaco);
    monaco.editor.defineTheme('locus-light', {
      base: 'vs',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#ffffff',
        'editor.foreground': '#0f172a',
        'editorLineNumber.foreground': '#94a3b8',
        'editorLineNumber.activeForeground': '#0f172a',
        'editor.lineHighlightBackground': '#f1f5f9',
        'editorGutter.background': '#f8fafc',
      },
    });
    monaco.editor.defineTheme('locus-oled', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#000000',
        'editor.foreground': '#e5e7eb',
        'editorLineNumber.foreground': '#64748b',
        'editorLineNumber.activeForeground': '#f8fafc',
        'editor.lineHighlightBackground': '#111827',
        'editorGutter.background': '#050505',
      },
    });
  }
  return monaco;
}

function getCurrentLocusMonacoTheme(): 'locus-oled' | 'locus-light' {
  if (typeof document === 'undefined') return 'locus-light';
  return document.documentElement.getAttribute('data-mode') === 'extra-dark'
    ? 'locus-oled'
    : 'locus-light';
}

function buildModelUri(
  monaco: MonacoNamespace,
  workspaceScope: string,
  filePath: string,
) {
  const safeScope = encodeURIComponent(workspaceScope || 'default');
  const cleanPath = filePath.replace(/^\/+/, '');
  return monaco.Uri.parse(`file:///${safeScope}/${cleanPath}`);
}

export interface MonacoRevealTarget {
  line: number;
  column?: number;
  seq: number;
}

export interface MonacoCodeEditorProps {
switchEditor?:()=>void;
  workspaceScope?: string;
  value: string;
  language: string;
  path: string;
  diagnostics?: readonly RuntimeDiagnostic[];
  wordWrap?: boolean;
  minimap?: boolean;
  fontSize?: number;
  formatSeq?: number;
  onChange: (nextValue: string) => void;
  onRun?: () => void;
  onSave?: () => void;
  onFocus?: () => void;
  onCursorChange?: (line: number, column: number) => void;
  onWorkerDiagnosticsChange?: (
    path: string,
    diagnostics: RuntimeDiagnostic[],
  ) => void;
  revealTarget?: MonacoRevealTarget | null;
  revealLine?: number | null;
  className?: string;
}

export function MonacoCodeEditor({
switchEditor,
  workspaceScope = 'workspace',
  value,
  language,
  path,
  diagnostics = [],
  wordWrap = true,
  minimap = false,
  fontSize = 13,
  formatSeq = 0,
  onChange,
  onRun,
  onSave,
  onFocus,
  onCursorChange,
  onWorkerDiagnosticsChange,
  revealTarget,
  revealLine,
  className,
}: MonacoCodeEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<MonacoEditorInstance | null>(null);
  const monacoRef = useRef<MonacoNamespace | null>(null);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  const onSaveRef = useRef(onSave);
  const onFocusRef = useRef(onFocus);
  const onCursorRef = useRef(onCursorChange);
  const onWorkerDiagRef = useRef(onWorkerDiagnosticsChange);
  const pathRef = useRef(path);
  const suppressChangeRef = useRef(false);
  const lastFormatSeqRef = useRef(formatSeq);

  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  onChangeRef.current = onChange;
  onRunRef.current = onRun;
  onSaveRef.current = onSave;
  onFocusRef.current = onFocus;
  onCursorRef.current = onCursorChange;
  onWorkerDiagRef.current = onWorkerDiagnosticsChange;
  pathRef.current = path;

  const getOrCreateModel = (
    monaco: MonacoNamespace,
    scope: string,
    filePath: string,
    lang: string,
    content: string,
  ) => {
    const uri = buildModelUri(monaco, scope, filePath);
    let model = monaco.editor.getModel(uri);
    if (!model) {
      model = monaco.editor.createModel(content, lang, uri);
    } else {
      if (model.getLanguageId() !== lang) {
        monaco.editor.setModelLanguage(model, lang);
      }
      if (model.getValue() !== content) {
        suppressChangeRef.current = true;
        model.setValue(content);
        suppressChangeRef.current = false;
      }
    }
    return model;
  };

  useEffect(() => {
    let disposed = false;
    let observer: MutationObserver | null = null;
    let markerDisposable: { dispose: () => void } | null = null;

    void loadMonaco()
      .then((monaco) => {
        if (disposed || !containerRef.current) return;
        monacoRef.current = monaco;

        const initialModel = getOrCreateModel(
          monaco,
          workspaceScope,
          path,
          language,
          value,
        );

        const editor = monaco.editor.create(containerRef.current, {
          model: initialModel,
          theme: getCurrentLocusMonacoTheme(),
          automaticLayout: true,
          minimap: { enabled: minimap },
          fontSize,
          lineHeight: Math.round(fontSize * 1.54),
          fontFamily:
            'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          scrollBeyondLastLine: false,
          tabSize: 2,
          insertSpaces: true,
          wordWrap: wordWrap ? 'on' : 'off',
          padding: { top: 10, bottom: 10 },
          renderLineHighlight: 'gutter',
          smoothScrolling: true,
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          guides: {
            bracketPairs: true,
            indentation: true,
            highlightActiveIndentation: true,
          },
          autoClosingBrackets: 'always',
          autoClosingQuotes: 'always',
          autoSurround: 'languageDefined',
          autoIndent: 'full',
          formatOnType: true,
          formatOnPaste: true,
          linkedEditing: true,
          stickyScroll: { enabled: true, maxLineCount: 3 },
          quickSuggestions: { other: true, comments: false, strings: true },
          suggestOnTriggerCharacters: true,
          acceptSuggestionOnEnter: 'on',
          tabCompletion: 'on',
          snippetSuggestions: 'top',
          parameterHints: { enabled: true, cycle: true },
          wordBasedSuggestions: 'currentDocument',
          bracketPairColorization: { enabled: true },
        });
        editorRef.current = editor;
        editor.addCommand(
          monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF,
          () => {
            void editor.getAction('editor.action.formatDocument')?.run();
          },
        );

        editor.onDidChangeModelContent(() => {
          if (suppressChangeRef.current) return;
          onChangeRef.current(editor.getValue());
        });

        editor.onDidChangeCursorPosition((e) => {
          onCursorRef.current?.(e.position.lineNumber, e.position.column);
        });

        editor.onDidFocusEditorWidget(() => {
          onFocusRef.current?.();
        });

        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
          onRunRef.current?.();
        });

        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
          onSaveRef.current?.();
        });

        markerDisposable = monaco.editor.onDidChangeMarkers((uris) => {
          const currentModel = editor.getModel();
          if (!currentModel) return;
          if (!uris.some((u) => u.toString() === currentModel.uri.toString())) {
            return;
          }
          const rawMarkers = monaco.editor
            .getModelMarkers({ resource: currentModel.uri })
            .filter((m) => m.owner !== 'locus-ts');
          const mapped: RuntimeDiagnostic[] = rawMarkers
            .filter(
              (m) =>
                m.severity === monaco.MarkerSeverity.Error ||
                m.severity === monaco.MarkerSeverity.Warning,
            )
            .slice(0, 40)
            .map((m) => ({
              line: m.startLineNumber,
              column: m.startColumn,
              message: m.message,
              severity:
                m.severity === monaco.MarkerSeverity.Warning
                  ? 'warning'
                  : 'error',
            }));
          onWorkerDiagRef.current?.(pathRef.current, mapped);
        });

        if (typeof document !== 'undefined') {
          observer = new MutationObserver(() => {
            monaco.editor.setTheme(getCurrentLocusMonacoTheme());
          });
          observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['data-mode'],
          });
        }

        setReady(true);
      })
      .catch(() => {
        if (!disposed) setLoadFailed(true);
      });

    return () => {
      disposed = true;
      observer?.disconnect();
      markerDisposable?.dispose();
      if (editorRef.current) {
        // Detach shared model cleanly before disposing editor instance so split peers keep editing
        editorRef.current.setModel(null);
        editorRef.current.dispose();
        editorRef.current = null;
      }
    };
    // Intentionally mount Monaco once per editor pane container
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch URI-keyed model or sync external file updates cleanly across independent editor groups
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const targetModel = getOrCreateModel(
      monaco,
      workspaceScope,
      path,
      language,
      value,
    );
    if (editor.getModel() !== targetModel) {
      suppressChangeRef.current = true;
      editor.setModel(targetModel);
      suppressChangeRef.current = false;
    }
  }, [ready, workspaceScope, value, language, path]);

  // Apply live editor preferences (word wrap, minimap, font size)
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.updateOptions({
      wordWrap: wordWrap ? 'on' : 'off',
      minimap: { enabled: minimap },
      fontSize,
      lineHeight: Math.round(fontSize * 1.54),
    });
  }, [wordWrap, minimap, fontSize]);

  // Trigger Monaco format document when requested via Command Palette or shortcut
  useEffect(() => {
    if (!ready || formatSeq === lastFormatSeqRef.current) return;
    lastFormatSeqRef.current = formatSeq;
    const editor = editorRef.current;
    if (!editor) return;
    const action = editor.getAction('editor.action.formatDocument');
    if (action) {
      void action.run();
    }
  }, [formatSeq, ready]);

  // Sync compiler diagnostics directly onto Monaco inline markers
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const model = editor.getModel();
    if (!model) return;

    const markers = diagnostics.map((diag) => ({
      severity:
        diag.severity === 'warning'
          ? monaco.MarkerSeverity.Warning
          : monaco.MarkerSeverity.Error,
      message: diag.code ? `${diag.message} (TS${diag.code})` : diag.message,
      startLineNumber: Math.max(1, diag.line),
      startColumn: Math.max(1, diag.column),
      endLineNumber: Math.max(1, diag.line),
      endColumn: Math.max(diag.column + 1, diag.endColumn ?? diag.column + 4),
    }));
    monaco.editor.setModelMarkers(model, 'locus-ts', markers);
  }, [ready, diagnostics, path]);

  // Jump to diagnostic or search hit line/column cleanly
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const line = revealTarget?.line ?? revealLine ?? null;
    const col = revealTarget?.column ?? 1;
    if (!line || line < 1) return;
    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column: Math.max(1, col) });
    editor.focus();
  }, [ready, revealTarget, revealLine]);

  if (loadFailed) {
    return (
      <textarea
        data-testid="code-lab-editor"
        aria-label={`Code editor for ${path}`}
        spellCheck={false}
        value={value}
        onFocus={() => onFocus?.()}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'h-full w-full resize-none bg-[var(--bg-input)] p-3 font-mono text-xs leading-5 text-[var(--text-primary)] focus:outline-none',
          className,
        )}
      />
    );
  }

  return (
    <div
      data-testid="monaco-code-editor"
      onKeyDown={(e) => {
        // Allow Alt-based, F1, and Mod+Enter workbench shortcuts to bubble to Code Studio;
        // stop plain keystrokes so Batchify player shortcuts (Shift+S, Space, J/K/L) never collide.
        const isWorkbenchChord =
          e.altKey ||
          e.key === 'F1' ||
          ((e.ctrlKey || e.metaKey) && e.key === 'Enter');
        if (!isWorkbenchChord) {
          e.stopPropagation();
        }
      }}
      className={cn('relative h-full w-full overflow-hidden', className)}
    >
      {!ready ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-[var(--bg-input)] text-xs text-[var(--text-muted)]">
<EditorProgress stage="Starting Monaco" switchEditor={()=>switchEditor?.()}/>
        </div>
      ) : null}
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
