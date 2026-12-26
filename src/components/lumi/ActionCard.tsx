import { useState } from 'react';
import type { Preview } from '@/lib/lumi/automation';
export function ActionCard({ plan }: { plan: Preview }) {
  const [state, set] = useState<'open' | 'closed' | 'busy' | 'done'>('open');
  const [undo, remember] = useState<Awaited<ReturnType<Preview['apply']>>>();
  const [issue, report] = useState('');
  if (state === 'closed') return null;
  async function apply() {
    set('busy');
    report('');
    try {
      if (undo) {
        await undo();
        set('closed');
      } else {
        const revert = await plan.apply();
        remember(() => revert);
        set('done');
      }
    } catch (e) {
      report(String(e));
      set(undo ? 'done' : 'open');
    }
  }
  return (
    <div className="my-2 rounded-locus-md border border-current/15 p-3 text-sm">
      <strong>{plan.title}</strong>
      <div className="my-2 max-h-36 overflow-auto">
        {plan.rows.map((r, i) => (
          <p key={i}>{r}</p>
        ))}
      </div>
      {issue}
      <button
        disabled={state === 'busy'}
        className="rounded-full bg-indigo-600 px-4 py-1 text-white"
        onClick={apply}
      >
        {state === 'busy' ? 'Saving…' : undo ? 'Undo' : 'Apply'}
      </button>
      {state === 'open' && (
        <button className="ml-4" onClick={() => set('closed')}>
          Cancel
        </button>
      )}
    </div>
  );
}
