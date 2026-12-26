import { useEffect, useRef, useState } from 'react';
import {
  createRuntimeAdapter,
  type RuntimeExecutionResult,
  type RuntimeAdapter,
} from '@/lib/codeLabRuntime';
import type { CodeStudioFile } from '@/lib/codeStudioWorkspace';

interface Case {
  label: string;
  stdin: string;
  expectedOutput: string;
}
const makeCase = (n: number): Case => ({
  label: 'Case ' + n,
  stdin: '',
  expectedOutput: '',
});
export const normalizeOutput = (s: string) =>
  s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .trimEnd();
function readCases(key: string): Case[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      Array.isArray(parsed) &&
      parsed.every(
        (c) =>
          c &&
          [c.label, c.stdin, c.expectedOutput].every(
            (v) => typeof v === 'string',
          ),
      )
    )
      return parsed;
  } catch {}
  return [makeCase(1), makeCase(2)];
}
type Result = RuntimeExecutionResult & { pass: boolean };
export function StudioTestRunner({
  scope,
  file,
  disabled,
}: {
  scope: string;
  file: CodeStudioFile;
  disabled: boolean;
}) {
  const key = 'locus.studio.tests.v1.' + scope;
  const [cases, setCases] = useState(() => readCases(key));
  const [selected, select] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [warning, warn] = useState('');
  const active = useRef<RuntimeAdapter | null>(null);
  const current = cases[selected],
    result = results[selected];
  const supported = ['c', 'cpp', 'javascript', 'typescript', 'python', 'sql'].includes(
    file.language,
  );
  function change(next: Case[]) {
    setResults([]);
    setCases(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      warn('');
    } catch {
      warn('Storage unavailable. Edits are temporary.');
    }
  }
  function edit(field: keyof Case, value: string) {
    change(
      cases.map((c, i) => (i === selected ? { ...c, [field]: value } : c)),
    );
  }
  function stop() {
    active.current?.dispose();
    active.current = null;
    setBusy(false);
  }
  useEffect(() => {
    setResults([]);
    setBusy(false);
    return () => {
      active.current?.dispose();
      active.current = null;
    };
  }, [file.content, file.path]);
  async function run() {
    setBusy(true);
    setResults([]);
    const rows: Result[] = [];
    for (const c of cases) {
      const runtime = createRuntimeAdapter(file.language);
      active.current = runtime;
      try {
        const r = await runtime.execute({
          code: file.content,
          stdin: c.stdin,
          allowRuntimeDownload: true,
          browserOnly: true,
        });
        if (active.current !== runtime) return;
        rows.push({
          ...r,
          pass:
            r.ok &&
            !r.truncated &&
            normalizeOutput(r.stdout) === normalizeOutput(c.expectedOutput),
        });
      } catch (e) {
        if (active.current !== runtime) return;
        rows.push({
          ok: false,
          pass: false,
          stdout: '',
          stderr: String(e),
          diagnostics: [],
          durationMs: 0,
        });
      } finally {
        runtime.dispose();
      }
      setResults([...rows]);
    }
    active.current = null;
    setBusy(false);
  }
  const passed = results.filter((r) => r.pass).length;
  const expected = normalizeOutput(current?.expectedOutput ?? '').split('\n');
  const actual = normalizeOutput(result?.stdout ?? '').split('\n');
  const button =
    'rounded-locus-xs border border-[var(--border-subtle)] px-2 py-1 whitespace-nowrap disabled:opacity-50';
  return (
    <section
      className="h-full min-w-0 overflow-auto p-2 text-xs"
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="locus-accent-btn rounded-locus-xs px-3 py-1.5 disabled:opacity-50"
          disabled={!busy && (disabled || !cases.length || !supported)}
          onClick={() => (busy ? stop() : void run())}
        >
          {busy ? 'Stop tests' : 'Run All Tests'}
        </button>
        {!supported && (
          <span>Select a DSA &amp; Systems language (C, C++, Python, JS, TS, or SQL).</span>
        )}
        <button
          className={button}
          disabled={busy || cases.length >= 5}
          onClick={() => {
            change([...cases, makeCase(cases.length + 1)]);
            select(cases.length);
          }}
        >
          + Add Case
        </button>
        {current && (
          <button
            className={button}
            disabled={busy}
            onClick={() => {
              change(cases.filter((_, i) => i !== selected));
              select(Math.max(0, selected - 1));
            }}
          >
            Delete case
          </button>
        )}
        {!!results.length && (
          <span
            role="status"
            className={
              'rounded-full px-2 py-1 ' +
              (passed === cases.length
                ? 'bg-emerald-500/15 text-emerald-600'
                : 'bg-rose-500/15 text-rose-500')
            }
          >
            {passed} / {cases.length} Passed ·{' '}
            {results.reduce((n, r) => n + r.durationMs, 0)} ms
          </span>
        )}
        {warning}
      </div>
      <div className="my-2 flex gap-1 overflow-x-auto">
        {cases.map((c, i) => (
          <button
            key={i}
            aria-pressed={i === selected}
            className={
              button +
              ' aria-pressed:text-[var(--accent-primary)] aria-pressed:bg-[var(--bg-elevated)]'
            }
            onClick={() => select(i)}
          >
            {c.label || 'Case ' + (i + 1)}{' '}
            {results[i] ? (
              <span
                className={
                  results[i].pass
                    ? 'ml-1 rounded bg-emerald-500/20 px-1 text-[9px] font-bold text-emerald-500'
                    : 'ml-1 rounded bg-rose-500/20 px-1 text-[9px] font-bold text-rose-500'
                }
              >
                {results[i].pass ? 'PASS' : 'FAIL'}
              </span>
            ) : (
              ''
            )}
          </button>
        ))}
      </div>
      {current && (
        <>
          <input
            disabled={busy}
            className="mb-2 w-full bg-transparent font-semibold"
            aria-label="Case label"
            value={current.label}
            onChange={(e) => edit('label', e.target.value)}
          />
          <div className="grid gap-2 md:grid-cols-3">
            {(['stdin', 'expectedOutput'] as const).map((k) => (
              <label key={k}>
                {k === 'stdin' ? 'Input' : 'Expected Output'}
                <textarea
                  disabled={busy}
                  className="mt-1 block h-20 w-full rounded bg-[var(--bg-input)] p-2 font-mono"
                  value={current[k]}
                  onChange={(e) => edit(k, e.target.value)}
                />
              </label>
            ))}
            <div className="min-w-0">
              Actual Output {result && ' · ' + result.durationMs + ' ms'}
              <pre className="mt-1 min-h-20 overflow-auto rounded bg-[var(--bg-input)] p-2">
                {result &&
                  Array.from(
                    { length: Math.max(actual.length, expected.length) },
                    (_, i) => (
                      <div
                        key={i}
                        className={
                          actual[i] !== expected[i]
                            ? 'bg-rose-500/20 text-rose-500'
                            : ''
                        }
                      >
                        {actual[i] ?? '〈missing line〉'}{' '}
                      </div>
                    ),
                  )}
              </pre>
            </div>
          </div>
          {result?.truncated && <p>Output truncated</p>}
          {result?.stderr && (
            <pre className="whitespace-pre-wrap text-rose-500">
              {result.stderr}
            </pre>
          )}
        </>
      )}
    </section>
  );
}
