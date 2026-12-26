import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { stripNoteMetaHeader } from '@/lib/noteStudioUtils';
import {
  askLumiWithContext,
  quickNote,
  selectStageNote,
  editStageNote,
  flushStageNote,
  clock,
  useStageDraft,
  usableNote,
  seekVideoFromNote,
} from '@/lib/stageContextBridge';
import type { StageProps } from './StagePanelRegistry';
export default function Notes({ payload }: StageProps) {
  const materials = useLibraryStore((s) => s.materialsById),
    active = useLibraryStore((s) => s.activeMaterialId);
  const notes = Object.values(materials).filter(usableNote);
  const id = useStageDraft((s) => s.noteId),
    body = useStageDraft((s) => s.body);
  const note =
    notes.find((n) => n.id === id) ??
    notes.find((n) => n.id === active) ??
    notes[0];
  const value = body ?? stripNoteMetaHeader(note?.content_md);
  const track = usePlayerStore((s) => s.activeTrack);
  const navigate = useNavigate();
  useEffect(() => {
    const requested = String(payload?.materialId ?? '');
    if (usableNote(materials[requested])) selectStageNote(requested);
    else if (!id && note) selectStageNote(note.id);
  }, [payload, !!note]);
  useEffect(() => flushStageNote, []);
  return (
    <div className="stage-column">
      <div className="stage-row">
        <select
          aria-label="Choose note"
          className="min-w-0 flex-1"
          value={note?.id ?? ''}
          onChange={(e) => selectStageNote(e.target.value)}
        >
          {notes.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
        <button onClick={() => void quickNote()}>+ New Quick Note</button>
      </div>
      {note ? (
        <>
          <textarea
            className="min-h-24 flex-1 resize-none leading-6"
            aria-label="Side note"
            onBlur={flushStageNote}
            placeholder="Capture a thought…"
            value={value}
            onChange={(e) => editStageNote(note.id, e.target.value)}
          />
          <div className="stage-row">
            {[...value.matchAll(/\[(\d+):(\d{2})\]/g)].map((m) => (
              <button
                key={m.index}
                onClick={() => seekVideoFromNote(+m[1] * 60 + +m[2])}
              >
                {m[0]}
              </button>
            ))}
          </div>
          <div className="stage-row">
            {track && (
              <button
                onClick={() =>
                  editStageNote(
                    note.id,
                    value +
                      ' [' +
                      clock(usePlayerStore.getState().currentTime) +
                      '] ',
                  )
                }
              >
                Insert Video Timestamp
              </button>
            )}
            <button
              onClick={() =>
                askLumiWithContext({
                  prompt: 'Explain this section',
                  code: value,
                  sourceLabel: note.title,
                })
              }
            >
              Ask LUMI
            </button>
            <button
              onClick={() => {
                flushStageNote();
                void navigate({
                  to: '/library',
                  search: { materialId: note.id },
                });
              }}
            >
              Open Full Note
            </button>
          </div>
        </>
      ) : (
        <p>Create a quick note to begin.</p>
      )}
    </div>
  );
}
