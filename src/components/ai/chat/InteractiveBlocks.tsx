import {micro} from '@/lib/studyPulse'
import { useState } from 'react';
import {
  BarChart,
  LineChart,
  Line,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { mutation } from '@/lib/lumi/actionExecutor';
type Question = { prompt: string; options: string[]; correctIndex: number };
export function quizData(code: string): Question[] {
  try {
    const raw = JSON.parse(code),
      items = Array.isArray(raw) ? raw : raw.questions;
    if (
      Array.isArray(items) &&
      items.length &&
      items.every(
        (q) =>
          typeof q?.prompt === 'string' &&
          Array.isArray(q.options) &&
          q.options.length >= 2 &&
          q.options.every((s: unknown) => typeof s === 'string') &&
          Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex < q.options.length,
      )
    )
      return items;
  } catch {
    /* streamed JSON */
  }
  return [];
}
export function Quiz({ code }: { code: string }) {
  const questions = quizData(code);
  const [answers, set] = useState<Record<number, number>>({}),
    [status, report] = useState('');
  if (!questions.length) return <pre className="overflow-auto">{code}</pre>;
  return (
    <div className="my-3 space-y-4 rounded-locus-md border border-current/15 p-4">
      {questions.map((q, i) => (
        <fieldset key={i}>
          <legend className="mb-2 font-medium">{q.prompt}</legend>
          {q.options.map((o, j) => (
            <button
              key={j}
              className="my-1 block w-full rounded-locus-sm border border-current/15 p-2 text-left hover:bg-indigo-500/10"
              aria-pressed={answers[i] === j}
              onClick={()=>{const next={...answers,[i]:j}; if(answers[i]!==j&&questions.every((q,k)=>next[k]===q.correctIndex))micro('Quiz ace · 100%');set(next)}}
            >
              {answers[i] !== undefined &&
                (j === q.correctIndex ? '✓ ' : answers[i] === j ? '✗ ' : '')}
              {o}
            </button>
          ))}
        </fieldset>
      ))}
      <button
        disabled={status === 'Saved' || status === 'Saving…'}
        className="rounded-full bg-indigo-600 px-3 py-1.5 text-sm text-white"
        onClick={async () => {
          report('Saving…');
          try {
            await mutation({
              type: 'generate_flashcards',
              title: 'Quiz review',
              cards: questions.map((q) => ({ front: q.prompt, back: q.options[q.correctIndex] })),
            }).apply();
            report('Saved');
          } catch (e) {
            report(String(e));
          }
        }}
      >
        {status || 'Save to Flashcards'}
      </button>
    </div>
  );
}
export function chartData(code: string) {
  try {
    const { type, data } = JSON.parse(code);
    if (
      ['bar', 'line'].includes(type) &&
      Array.isArray(data) &&
      data.length &&
      data.every((r) => typeof r?.name === 'string' && Number.isFinite(r.value))
    )
      return { type, data };
  } catch {
    /* streamed JSON */
  }
}
export function Chart({ code }: { code: string }) {
  const chart = chartData(code);
  if (!chart) return <p>Waiting for valid chart data. Check Source for details.</p>;
  const Plot = chart.type === 'bar' ? BarChart : LineChart;
  return (
    <div className="h-60 min-w-48" role="img" aria-label={chart.type + ' chart'}>
      <ResponsiveContainer width="100%" height="100%">
        <Plot data={chart.data}>
          <XAxis dataKey="name" />
          <YAxis width={45} />
          <Tooltip contentStyle={{ color: '#0f172a' }} />
          {chart.type === 'bar' ? (
            <Bar dataKey="value" fill="#6366f1" />
          ) : (
            <Line dataKey="value" stroke="#6366f1" />
          )}
        </Plot>
      </ResponsiveContainer>
    </div>
  );
}
