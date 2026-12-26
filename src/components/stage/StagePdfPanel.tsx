import { usePdfWorkbenchStore } from '@/stores/usePdfWorkbenchStore';
import { useEffect, useState, useRef } from 'react';
import { VirtualPdfCanvas } from '@/components/pdf/VirtualPdfCanvas';
import {
  annotationKey,
  extractPageAnnotationPayload,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import {
  askLumiWithContext,
  sendSnippetToNote,
  useStageDraft,
} from '@/lib/stageContextBridge';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { StageProps } from './StagePanelRegistry';
export default function Pdf({ payload }: StageProps) {
  const { materialsById, resolvePdfBytes, annotationsByKey, activeMaterialId } =
    useLibraryStore();
  const pdfs = Object.values(materialsById).filter(
    (m) => m.file_type === 'pdf',
  );
  const saved = useRef(useStageDraft.getState().pdf).current;
  const [id, choose] = useState(
      String(payload?.materialId ?? saved?.id ?? activeMaterialId ?? ''),
    ),
    [bytes, set] = useState<Uint8Array | null>(null);
  const m = pdfs.find((m) => m.id === id) ?? pdfs[0];
  const [page, go] = useState(1),
    [jump, setJump] = useState({ page: 1, n: 0 }),
    [zoom, scale] = useState(saved?.zoom ?? 1),
    [count, total] = useState(1),
    [selection, select] = useState(''),
    [error, fail] = useState('');
  const filter = usePdfWorkbenchStore((s) => s.readingFilter);
  const doc = useRef<PDFDocumentProxy | null>(null);
  function seek(p: number) {
    setJump((j) => ({ n: j.n + 1, page: p }));
    go(p);
  }
  useEffect(() => {
    if (payload?.materialId) choose(String(payload.materialId));
    seek(Number(payload?.page) || (saved?.id === m?.id ? saved?.page : 1) || 1);
  }, [payload]);
  useEffect(() => {
    let live = true;
    set(null);
    select('');
    fail('');
    if (m)
      void resolvePdfBytes(m)
        .then((r) => {
          if (live) set(r.bytes.slice());
        })
        .catch(() => {
          if (live) fail('PDF unavailable offline');
        });
    return () => {
      live = false;
      doc.current = null;
    };
  }, [m?.id]);
  useEffect(() => {
    if (m && bytes) useStageDraft.setState({ pdf: { id: m.id, page, zoom } });
  }, [m?.id, page, zoom, bytes]);
  if (!m) return <p className="p-4">Add a PDF to your Library to begin.</p>;
  async function quote(ask: boolean) {
    const p = page;
    const content =
      selection ||
      (await (await doc.current?.getPage(p))?.getTextContent())?.items
        .map((x) => ('str' in x ? x.str : ''))
        .join(' ') ||
      '';
    if (!content.trim()) {
      fail('No selectable text. Try OCR Page in PDF Studio.');
      return;
    }
    if (ask)
      askLumiWithContext({
        sourceLabel: m.title + ' · p.' + p,
        code: content,
        prompt: 'Explain this passage',
      });
    else
      await sendSnippetToNote({
        text: content,
        pageNumber: p,
        sourceTitle: m.title,
      });
  }
  return (
    <div className="stage-column">
      <select
        aria-label="PDF document"
        value={m.id}
        onChange={(e) => {
          choose(e.target.value);
          seek(1);
        }}
      >
        {pdfs.map((d) => (
          <option key={d.id} value={d.id}>
            {d.title}
          </option>
        ))}
      </select>
      <div className="stage-row">
        <button disabled={page <= 1} onClick={() => seek(page - 1)}>
          Prev
        </button>
        {page}/{count}
        <button disabled={page >= count} onClick={() => seek(page + 1)}>
          Next
        </button>
        <button onClick={() => scale(Math.max(0.4, zoom - 0.1))}>−</button>
        <button onClick={() => scale(Math.min(4, zoom + 0.1))}>+</button>
      </div>
      {error && <p>{error}</p>}
      <div className="min-h-0 flex-1 overflow-hidden">
        {bytes && (
          <VirtualPdfCanvas
            bytes={bytes}
            readingMode={filter === 'smart-oled' ? 'oled' : filter}
            zoom={zoom}
            tool="select"
            penColor="black"
            penThickness={2}
            highlightColor="yellow"
            compact
            fillHeight
            jumpToPage={jump.page}
            jumpNonce={jump.n}
            onDocumentReady={(r) => {
              doc.current = r.pdfDoc;
              total(r.numPages);
            }}
            onActivePageChange={go}
            onTextSelection={(s) => {
              select(s?.text ?? '');
              if (s) go(s.pageNumber);
            }}
            getPageAnnotation={(p) =>
              extractPageAnnotationPayload(
                annotationsByKey[annotationKey(m.id, p)],
              )
            }
            onCommitPageAnnotation={() => {}}
            onAddCommentPin={() => {}}
          />
        )}
      </div>
      <div className="stage-row">
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void quote(false)}
        >
          Quote Page to Note
        </button>
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void quote(true)}
        >
          Ask LUMI
        </button>
      </div>
    </div>
  );
}
