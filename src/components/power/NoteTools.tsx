import { stripNoteMetaHeader } from '@/lib/noteStudioUtils';
import {StudyTool} from '@/components/ai/StudyTools';
import { queueStudyRequest } from '@/lib/studyRequest';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useStudyLinks, parseLinks, type Target } from '@/lib/studyLinks';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { makeCollectionId, saveToolCollectionRecord } from '@/lib/toolCollections';
import { pushSmartToast } from '@/components/ui/SmartToast';
import type { PdfTextSelectionInfo } from '@/components/pdf/VirtualPdfCanvas';
const Pdf = lazy(() =>
  import('@/components/pdf/VirtualPdfCanvas').then((m) => ({ default: m.VirtualPdfCanvas })),
);
export function NoteTools({
  id,
  title,
  body,
  append,
}: {
  id: string;
  title: string;
  body: string;
  append: (s: string) => void;
}) {
  const { links, open } = useStudyLinks();
  const notes = useLibraryStore((s) => s.materialsById);
  const [split, set] = useState(false);
  const [menu, show] = useState<{
    input: HTMLTextAreaElement;
    start: number;
    end: number;
    query: string;
  }>();
  useEffect(() => {
    function input(e: Event) {
      const el = e.target;
      if (!(el instanceof HTMLTextAreaElement) || !el.closest('[data-testid="note-editor"]'))
        return;
      const end = el.selectionStart,
        m = /\[\[([^\[\]\n]*)$/.exec(el.value.slice(0, end));
      show(m ? { input: el, start: end - m[0].length, end, query: m[1].toLowerCase() } : undefined);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') show(undefined);
    }
    document.addEventListener('input', input, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('input', input, true);
      document.removeEventListener('keydown', esc);
    };
  }, []);
  const incoming = links.filter(
    (t) =>
      t.kind === 'Note' &&
      t.id !== 'note:' + id &&
      parseLinks(notes[t.id.slice(5)]?.content_md ?? '').some((l) =>
        l.id ? l.id === 'note:' + id : l.title === title,
      ),
  );
  const outgoing = parseLinks(body).flatMap((l) =>
    links.filter((t) => (l.id ? t.id === l.id : t.title === l.title)),
  );
  function insert(t: Target) {
    if (!menu) return;
    const { input, start, end } = menu,
      token = '[[' + t.title.replace(/[\[\]|\n]/g, ' ') + '|' + t.id + ']]';
    const value = input.value.slice(0, start) + token + input.value.slice(end);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
      input,
      value,
    );
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
    input.setSelectionRange(start + token.length, start + token.length);
    show(undefined);
  }
  const rect = menu?.input.getBoundingClientRect();
  return (
    <>
      <div className="pulse-card no-print flex flex-wrap items-center gap-2">
        <StudyTool note={stripNoteMetaHeader(body)} append={append}/><button onClick={() => set(!split)}>{split ? 'Close reader' : 'Split PDF / Slides'}</button>
        <details>
          <summary className="cursor-pointer">Referenced in {incoming.length} places</summary>
          {incoming.map((t) => (
            <button key={t.id} onClick={() => open(t)}>
              {t.title}
            </button>
          ))}
        </details>
        {outgoing.map((t, i) => (
          <button key={i} onClick={() => open(t)}>
            ↗ {t.title}
          </button>
        ))}
        <small>Type [[ to link</small>
        {menu && rect && (
          <div
            role="listbox"
            aria-label="Link destination"
            className="pulse-card fixed z-[15000] grid max-h-52 w-72 gap-1 overflow-auto shadow-xl"
            style={{
              left: Math.max(8, Math.min(innerWidth - 300, rect.left)),
              top: Math.max(8, Math.min(innerHeight - 220, rect.bottom)),
            }}
            onMouseDown={(e) => e.preventDefault()}
          >
            {links
              .filter(
                (t) =>
                  t.id !== 'note:' + id &&
                  t.kind !== 'Flashcard' &&
                  (t.title + ' ' + t.kind).toLowerCase().includes(menu.query),
              )
              .slice(0, 30)
              .map((t) => (
                <button key={t.id} onClick={() => insert(t)}>
                  {t.title} · {t.kind}
                </button>
              ))}
            <button onClick={() => show(undefined)}>Cancel</button>
          </div>
        )}
      </div>
      {split && <Reader append={append} />}
    </>
  );
}
function Reader({ append }: { append: (s: string) => void }) {
  const [bytes, set] = useState<Uint8Array | null>(null),
    [selection, select] = useState<PdfTextSelectionInfo | null>(null);
  const [name, label] = useState('PDF'),
    nav = useNavigate();
  const materials = useLibraryStore((s) => s.materialsById);
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  function load(b: Uint8Array, n: string) {
    set(b);
    label(n);
    select(null);
  }
  async function card(text: string) {
    const id = makeCollectionId('flashcards'),
      now = Date.now();
    const ws = workspace === 'all' ? useWorkspaceStore.getState().workspaceOrder[0] : workspace;
    await saveToolCollectionRecord({
      id,
      workspaceId: ws,
      toolType: 'flashcards',
      universeScope: 'both',
      name,
      payloadJson: JSON.stringify({
        cards: [
          {
            id: crypto.randomUUID(),
            deck: name,
            front: 'Recall the passage from ' + name + ' · p. ' + selection?.pageNumber,
            back: text,
            confidence: 'new',
          },
        ],
      }),
      createdAt: now,
      updatedAt: now,
    });
    pushSmartToast('Flashcard created');
    select(null);
  }
  return (
    <aside className="pulse-card split-reader no-print">
      <div className="flex flex-wrap gap-2">
        <label className="cursor-pointer">
          Open PDF
          <input
            type="file"
            accept="application/pdf"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) load(new Uint8Array(await f.arrayBuffer()), f.name);
            }}
          />
        </label>
        <select
          className="min-w-0 flex-1"
          aria-label="Library PDF"
          defaultValue=""
          onChange={async (e) => {
            const m = materials[e.target.value];
            if (m) load((await useLibraryStore.getState().resolvePdfBytes(m)).bytes, m.title);
          }}
        >
          <option value="">Library PDF…</option>
          {Object.values(materials)
            .filter((m) => m.file_type === 'pdf')
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
        </select>
      </div>
      {selection && (
        <div
          className="absolute inset-x-2 top-14 z-50 flex flex-wrap gap-1 rounded-locus-md bg-[var(--bg-surface)] p-2 shadow-lg"
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            onClick={() =>
              void nav({
                to: '/ai-studio',
                search: {
                  prompt: queueStudyRequest(
                    'Explain this passage from ' + name + ': ' + selection.text,
                  ),
                },
              })
            }
          >
            Ask LOCUS AI
          </button>
          <button
            onClick={() => {
              append('“' + selection.text + '” — ' + name + ', p. ' + selection.pageNumber);
              select(null);
            }}
          >
            Save Quote to Note
          </button>
          <button onClick={() => void card(selection.text)}>Create Flashcard</button>
        </div>
      )}
      {bytes ? (
        <Suspense fallback="Opening PDF…">
          <Pdf
            bytes={bytes}
            fillHeight
            readingMode="original"
            zoom={1}
            tool="select"
            penColor="#000"
            penThickness={1}
            highlightColor="#ffee88"
            jumpToPage={null}
            jumpNonce={0}
            getPageAnnotation={() => ({ strokes: [], highlights: [], comments: [] })}
            onCommitPageAnnotation={() => {}}
            onAddCommentPin={() => {}}
            onTextSelection={select}
          />
        </Suspense>
      ) : (
        <p>Select a PDF or slide deck exported as PDF. Highlight text to use it in your notes.</p>
      )}
    </aside>
  );
}
