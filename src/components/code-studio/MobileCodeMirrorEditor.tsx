import { useEffect, useRef } from 'react';
import { EditorState, Transaction, type Extension } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  undo,
  indentWithTab,
} from '@codemirror/commands';
import {
  indentOnInput,
  bracketMatching,
  foldGutter,
  syntaxHighlighting,
  defaultHighlightStyle,
} from '@codemirror/language';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  snippet,
} from '@codemirror/autocomplete';
import { searchKeymap } from '@codemirror/search';
import { linter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { sql, SQLite } from '@codemirror/lang-sql';
import { json } from '@codemirror/lang-json';
import { suggestions, formatCodeLocal } from '@/lib/codeIntelliSense';
import type { MonacoCodeEditorProps } from './MonacoCodeEditor';

const languages: Record<string, () => Extension> = {
  cpp,
  c: cpp,
  java,
  javascript,
  typescript: () => javascript({ typescript: true }),
  python,
  html,
  css,
  sql: () => sql({ dialect: SQLite }),
  json,
};
function markers(
  state: EditorState,
  items: MonacoCodeEditorProps['diagnostics'],
): Diagnostic[] {
  return (items ?? []).map((d) => {
    const line = state.doc.line(Math.min(state.doc.lines, Math.max(1, d.line)));
    const from = Math.min(line.to, line.from + Math.max(0, d.column - 1));
    return {
      from,
      to: Math.min(
        line.to,
        Math.max(from + 1, line.from + (d.endColumn ?? d.column + 1) - 1),
      ),
      severity: d.severity,
      message: d.message,
    };
  });
}
function mobileSnippet(text: string) {
  const names: Record<string, string> = {};
  return snippet(
    text.replace(/\$\{(\d+):([^}]+)\}|\$(\d+)/g, (_, id, name, ref) => {
      if (id) names[id] = name;
      return '$' + '{' + (names[id ?? ref] ?? ref) + '}';
    }),
  );
}
function format(v: EditorView, lang: string) {
  const text = formatCodeLocal(v.state.doc.toString(), lang);
  if (text !== v.state.doc.toString())
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } });
}
export default function MobileCodeMirrorEditor(props: MonacoCodeEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const {
    language,
    path,
    workspaceScope,
    fontSize,
    wordWrap,
    formatSeq,
    value,
    diagnostics,
    revealLine,
    revealTarget,
  } = props;
  const seq = useRef(formatSeq);
  useEffect(() => {
    let external = false;
    const v = new EditorView({
      parent: host.current!,
      doc: latest.current.value,
      extensions: [
        languages[language]?.() ?? [],
        history(),
        lineNumbers(),
        foldGutter(),
        highlightActiveLine(),
        closeBrackets(),
        indentOnInput(),
        bracketMatching(),
        syntaxHighlighting(defaultHighlightStyle),
        wordWrap === false ? [] : EditorView.lineWrapping,
        EditorView.contentAttributes.of({
          'aria-label': 'Code editor for ' + path,
          autocapitalize: 'off',
          autocorrect: 'off',
          spellcheck: 'false',
        }),
        EditorView.theme({
          '&': {
            height: '100%',
            background: 'var(--bg-canvas)',
            color: 'var(--text-primary)',
            fontSize: (fontSize ?? 14) + 'px',
          },
          '.cm-scroller': {
            overflow: 'auto',
            fontFamily: 'JetBrains Mono, monospace',
          },
          '.cm-gutters,.cm-tooltip': {
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            borderColor: 'var(--border-subtle)',
          },
          '.cm-cursor': { borderLeftColor: 'var(--accent-primary)' },
          '.cm-content': { caretColor: 'var(--accent-primary)' },
          '.cm-activeLine': {
            background:
              'color-mix(in srgb, var(--accent-primary) 8%, transparent)',
          },
        }),
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              latest.current.onRun?.();
              return true;
            },
          },
          {
            key: 'Mod-s',
            run: () => {
              latest.current.onSave?.();
              return true;
            },
          },
          {
            key: 'Alt-Shift-f',
            run: (v) => {
              format(v, language);
              return true;
            },
          },
          ...closeBracketsKeymap,
          ...completionKeymap,
          ...historyKeymap,
          ...searchKeymap,
          ...defaultKeymap,
          indentWithTab,
        ]),
        autocompletion({
          override: [
            (ctx) => {
              const word = ctx.matchBefore(/\w*/);
              const before = ctx.state.sliceDoc(
                ctx.state.doc.lineAt(ctx.pos).from,
                ctx.pos,
              );
              if (
                !word ||
                (!ctx.explicit && !word.text && !/(?:\.|->|::)$/.test(before))
              )
                return null;
              return {
                from: word.from,
                options: suggestions(
                  ctx.state.doc.toString(),
                  language,
                  before,
                ).map((x) => ({
                  label: x.label,
                  detail: x.detail,
                  apply: x.snippet ? mobileSnippet(x.snippet) : x.label,
                  type: x.snippet ? 'snippet' : 'variable',
                })),
              };
            },
          ],
        }),
        linter((v) => markers(v.state, latest.current.diagnostics)),
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !external)
            latest.current.onChange(u.state.doc.toString());
          if (u.focusChanged && u.view.hasFocus) latest.current.onFocus?.();
          if (u.selectionSet) {
            const pos = u.state.selection.main.head,
              line = u.state.doc.lineAt(pos);
            latest.current.onCursorChange?.(line.number, pos - line.from + 1);
          }
        }),
      ],
    });
    view.current = v;
    sync.current = (text) => {
      if (v.state.doc.toString() === text) return;
      external = true;
      v.dispatch({
        changes: { from: 0, to: v.state.doc.length, insert: text },
        annotations: Transaction.addToHistory.of(false),
      });
      external = false;
    };
    return () => {
      v.destroy();
      view.current = null;
    };
  }, [path, language, workspaceScope, wordWrap, fontSize]);
  const sync = useRef<(text: string) => void>(() => {});
  useEffect(() => sync.current(value), [value]);
  useEffect(() => {
    const v = view.current;
    if (v) v.dispatch(setDiagnostics(v.state, markers(v.state, diagnostics)));
  }, [diagnostics, path]);
  useEffect(() => {
    if (view.current && seq.current !== formatSeq)
      format(view.current, language);
    seq.current = formatSeq;
  }, [formatSeq, language]);
  useEffect(() => {
    const v = view.current,
      n = revealTarget?.line ?? revealLine;
    if (!v || !n || n < 1 || n > v.state.doc.lines) return;
    const line = v.state.doc.line(n);
    v.dispatch({
      selection: {
        anchor: Math.min(line.to, line.from + (revealTarget?.column ?? 1) - 1),
      },
      scrollIntoView: true,
    });
  }, [revealTarget, revealLine]);
  function tap(key: string) {
    const v = view.current;
    if (!v) return;
    if (key === '▶ Run') return props.onRun?.();
    if (key === 'Undo') undo(v);
    else if (key === 'Format') format(v, language);
    else {
      const { from, to } = v.state.selection.main;
      const pair = key.includes(' ');
      const insert = pair
        ? key[0] + v.state.sliceDoc(from, to) + key[2]
        : key === 'Tab'
          ? '  '
          : key;
      v.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + insert.length - (pair ? 1 : 0) },
        scrollIntoView: true,
      });
    }
    v.focus();
  }
  return (
    <div
      className={
        'flex h-full min-w-0 flex-col overflow-hidden ' +
        (props.className ?? '')
      }
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--border-subtle)] p-1">
        {[
          '▶ Run',
          'Tab',
          '{ }',
          '( )',
          '[ ]',
          ';',
          '->',
          '<<',
          '=',
          '"',
          '/',
          'Undo',
          'Format',
        ].map((key) => (
          <button
            key={key}
            className="h-9 min-w-9 shrink-0 rounded bg-[var(--bg-elevated)] px-2 font-mono text-xs first:text-[var(--accent-primary)]"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => tap(key)}
          >
            {key}
          </button>
        ))}
      </div>
      <div ref={host} className="min-h-0 min-w-0 flex-1 overflow-hidden" />
    </div>
  );
}
