import { useToolsStore } from '@/stores/useToolsStore';
import { useEffect, useState } from 'react';
import { useToolCollections } from '@/hooks/useToolCollections';
type Card = {
  id: string;
  front: string;
  back: string;
  deck: string;
  confidence: string;
};
const empty = { cards: [] as Card[] };
export default function Cards() {
  const {
    reload,
    activePayload,
    collections,
    selectCollection,
    activeCollection,
    saveActivePayload,
  } = useToolCollections({
    toolType: 'flashcards',
    starterPayload: empty,
    emptyPayload: empty,
  });
  const [pos, setPos] = useState(0),
    [back, flip] = useState(false);
  useEffect(
    () =>
      useToolsStore.subscribe((s, prev) => {
        if (s.payloadsByKey !== prev.payloadsByKey) void reload();
      }),
    [reload],
  );
  const cards = activePayload?.cards ?? [],
    card = cards[pos % cards.length];
  return (
    <div className="stage-column">
      <select
        aria-label="Card collection"
        value={activeCollection?.id ?? ''}
        onChange={(e) => {
          selectCollection(e.target.value);
          flip(false);
          setPos(0);
        }}
      >
        {collections.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {card ? (
        <>
          <button
            className="flex-1 overflow-auto whitespace-pre-wrap text-base"
            onClick={() => flip(!back)}
          >
            {back ? card.back : card.front}
          </button>
          <div className="stage-row">
            {['Again', 'Hard', 'Good', 'Easy'].map((label, i) => (
              <button
                key={label}
                onClick={() => {
                  void saveActivePayload({
                    ...activePayload,
                    cards: cards.map((c) =>
                      c.id !== card.id
                        ? c
                        : { ...c, confidence: i ? label.toLowerCase() : 'new' },
                    ),
                  });
                  flip(false);
                  setPos(pos + 1);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>Save a flashcard from a PDF or open Flashcards to create a deck.</p>
      )}
    </div>
  );
}
