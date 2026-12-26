import { useRef } from 'react';
import {
  useStageDraft as draft,
  askLumiWithContext,
  sendSnippetToNote,
} from '@/lib/stageContextBridge';
import {
  getCodeLabLanguageMeta,
  type CodeLabLanguage,
} from '@/lib/codeLabEngine';
import { createRuntimeAdapter } from '@/lib/codeLabRuntime';
export default function Code() {
  const { language, sources, output, running } = draft();
  const lang = language as CodeLabLanguage,
    code = sources[lang] ?? getCodeLabLanguageMeta(lang).starterCode;
  const editor = useRef<HTMLTextAreaElement>(null);
  const selected = () =>
    code.slice(editor.current?.selectionStart, editor.current?.selectionEnd) ||
    code;
  async function run() {
    if (running) return;
    const runtime = createRuntimeAdapter(lang);
    draft.setState({ running: true, output: 'Running…' });
    try {
      const r = await runtime.execute({
        code,
        browserOnly: true,
        allowRuntimeDownload: true,
      });
      draft.setState({
        output: [r.stdout, r.stderr].filter(Boolean).join('\n') || 'Done',
      });
    } catch (e) {
      draft.setState({ output: String(e) });
    } finally {
      runtime.dispose();
      draft.setState({ running: false });
    }
  }
  return (
    <div className="stage-column">
      <div className="stage-row">
        <select
          aria-label="Scratchpad language"
          value={lang}
          onChange={(e) =>
            draft.setState({ language: e.target.value, output: '' })
          }
        >
          {['python', 'javascript', 'c', 'cpp', 'sql'].map((k) => (
            <option key={k} value={k}>
              {getCodeLabLanguageMeta(k as CodeLabLanguage).label}
            </option>
          ))}
        </select>
        <button disabled={running} onClick={run}>
          ▶ Run
        </button>
      </div>
      <textarea
        aria-label="Scratchpad"
        spellCheck={false}
        ref={editor}
        className="min-h-24 flex-1 resize-none font-mono"
        value={code}
        onChange={(e) =>
          draft.setState({ sources: { ...sources, [lang]: e.target.value } })
        }
      />
      {output && (
        <details open className="max-h-40 overflow-auto">
          <summary>Output</summary>
          <pre>{output}</pre>
        </details>
      )}
      <div className="stage-row">
        <button
          onClick={() =>
            askLumiWithContext({
              prompt: 'Debug this code',
              language,
              code: selected() + '\n' + output,
            })
          }
        >
          Ask LUMI to Debug
        </button>
        <button
          onClick={() =>
            void sendSnippetToNote({ text: selected(), sourceTitle: lang })
          }
        >
          Copy to Note
        </button>
      </div>
    </div>
  );
}
