import { useState, useMemo } from 'react';
import { useToolsStore } from '@/stores/useToolsStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { toLocalIsoDate } from '@/lib/habitUtils';
const starter = [
  [
    'Binary search',
    'Each comparison halves the search space. The worst case takes O(log n) comparisons.',
  ],
  ['Derivative of ln x', '1/x for x > 0. Differentiate x = exp(y) implicitly.'],
  ['Kinetic energy', '½mv². Integrate force over displacement from rest.'],
  [
    'When does a matrix have an inverse?',
    'A square matrix is invertible exactly when its determinant is nonzero.',
  ],
];
export function DailyConceptWidget({ now }: { now: Date }) {
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  const payloads = useToolsStore((s) => s.payloadsByKey);
  const deck = useMemo(() => {
    const cards: string[][] = [];
    for (const [key, payload] of Object.entries(payloads)) {
      const [ws, kind] = key.split('::');
      if (
        (workspace !== 'all' && ws !== workspace) ||
        !['flashcards', 'formulas'].includes(kind) ||
        !payload ||
        typeof payload !== 'object' ||
        Array.isArray(payload)
      )
        continue;
      const rows = kind === 'formulas' ? payload.formulas : payload.cards;
      if (!Array.isArray(rows)) continue;
      for (const r of rows) {
        if (!r || typeof r !== 'object' || Array.isArray(r)) continue;
        const front = r.front ?? r.title,
          back = r.back ?? r.expression;
        if (
          typeof front === 'string' &&
          front.trim() &&
          typeof back === 'string' &&
          back.trim()
        )
          cards.push([
            front,
            back + (typeof r.note === 'string' && r.note ? ' · ' + r.note : ''),
          ]);
      }
    }
    return cards.length ? cards : starter;
  }, [payloads, workspace]);
  const [offset, setOffset] = useState(0),
    [flip, setFlip] = useState(false);
  const index = (Date.parse(toLocalIsoDate(now)) / 86400000 + offset) % deck.length;
  return (
    <div className="study-ui study-face">
      <header className="study-head">
        <h3>Daily concept</h3>
        <small>
          {index + 1} / {deck.length}
        </small>
      </header>
      <div className="space-y-2">
        <small>{flip ? 'Answer' : 'Prompt'}</small>
        <p className="text-base font-medium whitespace-pre-wrap">{deck[index][flip ? 1 : 0]}</p>
      </div>
      <div className="study-head">
        <button aria-pressed={flip} onClick={() => setFlip(!flip)}>
          Flip
        </button>
        <button
          onClick={() => {
            setOffset(offset + 1);
            setFlip(false);
          }}
        >
          Next
        </button>
      </div>
    </div>
  );
}
