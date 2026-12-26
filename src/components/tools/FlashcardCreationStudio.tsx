import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { BookOpen, FileText, Layers, Plus, Sparkles, Wand2 } from 'lucide-react';
import { AIMathMarkdown } from '@/components/ai-studio/AIMathMarkdown';
import {
  AppleButton,
  AppleSegmentedControl,
  AppleSheetModal,
} from '@/components/ui/apple';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  extractFlashcardsFromMarkdown,
  sanitizeFlashcardRecord,
  type FlashcardInput,
} from '@/lib/ai/saveToLocusTools';
import { isLiveMaterial, stripNoteMetaHeader } from '@/lib/noteStudioUtils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { cn } from '@/lib/utils';

type CreationTab = 'builder' | 'source' | 'paste';

export interface FlashcardCreationStudioProps {
  open: boolean;
  onClose: () => void;
  activeDeckName: string;
  onSaveCards: (cards: Array<{ front: string; back: string; hint?: string; tag?: string; deck?: string }>) => Promise<void> | void;
}

export function FlashcardCreationStudio({
  open,
  onClose,
  activeDeckName,
  onSaveCards,
}: FlashcardCreationStudioProps) {
  const [tab, setTab] = useState<CreationTab>('builder');
  const [saving, setSaving] = useState(false);

  // Tab 1: Keyboard-first Quick Card Builder
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [hint, setHint] = useState('');
  const [tag, setTag] = useState('');
  const [stagedCards, setStagedCards] = useState<FlashcardInput[]>([]);
  const frontInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 2: From Lecture / Library Note
  const batches = useBatchStore((s) => s.batches);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);
  const materialsById = useLibraryStore((s) => s.materialsById);
  const materialOrder = useLibraryStore((s) => s.materialOrder);
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [sourcePreviewCards, setSourcePreviewCards] = useState<FlashcardInput[]>([]);

  // Tab 3: Paste Study Text with live sanitized preview
  const [pasteDraft, setPasteDraft] = useState('');

  const libraryNotes = useMemo(
    () =>
      materialOrder
        .map((id) => materialsById[id])
        .filter((m): m is NonNullable<typeof m> => Boolean(m && isLiveMaterial(m) && m.content_md?.trim()))
        .slice(0, 14),
    [materialOrder, materialsById],
  );

  const lectureSources = useMemo(
    () =>
      Object.values(batches)
        .slice(0, 8)
        .map((b) => ({
          id: `batch:${b.id}`,
          title: b.title,
          videos: videosByBatch[b.id] ?? [],
        })),
    [batches, videosByBatch],
  );

  const pastePreviewCards = useMemo(() => {
    if (!pasteDraft.trim()) return [];
    return extractFlashcardsFromMarkdown(pasteDraft, activeDeckName || 'Study Deck').map((c) =>
      sanitizeFlashcardRecord(c),
    );
  }, [pasteDraft, activeDeckName]);

  const stageCurrentBuilderCard = (): boolean => {
    const clean = sanitizeFlashcardRecord({
      front,
      back,
      hint: hint.trim() || undefined,
      tag: tag.trim() || undefined,
      deck: activeDeckName || 'Study Deck',
    });
    if (!clean.front || !clean.back) return false;
    setStagedCards((prev) => [...prev, clean]);
    setFront('');
    setBack('');
    setHint('');
    frontInputRef.current?.focus();
    return true;
  };

  const handleBuilderSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const current = sanitizeFlashcardRecord({
      front,
      back,
      hint: hint.trim() || undefined,
      tag: tag.trim() || undefined,
      deck: activeDeckName || 'Study Deck',
    });
    const toCommit = [...stagedCards];
    if (current.front && current.back) {
      toCommit.push(current);
    }
    if (toCommit.length === 0) {
      pushSmartToast('Enter both a Front question and Back answer.', 'info');
      return;
    }
    setSaving(true);
    try {
      await onSaveCards(toCommit);
      setFront('');
      setBack('');
      setHint('');
      setTag('');
      setStagedCards([]);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleBuilderKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (stageCurrentBuilderCard()) {
        pushSmartToast('Card staged — keep typing or click Save All', 'info');
      }
    }
  };

  const handleSelectNoteSource = (noteId: string) => {
    setSelectedSourceId(noteId);
    const note = materialsById[noteId];
    if (note?.content_md) {
      const stripped = stripNoteMetaHeader(note.content_md);
      const cards = extractFlashcardsFromMarkdown(stripped, note.title || activeDeckName).map((c) =>
        sanitizeFlashcardRecord({ ...c, tag: note.title }),
      );
      setSourcePreviewCards(cards);
      return;
    }
    if (noteId.startsWith('batch:')) {
      const batchId = noteId.slice('batch:'.length);
      const batch = batches[batchId];
      const vids = videosByBatch[batchId] ?? [];
      const cards = vids.slice(0, 12).map((v) =>
        sanitizeFlashcardRecord({
          front: `Key concept in "${v.title}"`,
          back: `Explain core intuition, definitions, and edge cases covered in ${v.title}.`,
          tag: batch?.title || 'Batchify',
          deck: batch?.title || activeDeckName,
        }),
      );
      setSourcePreviewCards(cards);
    }
  };

  return (
    <AppleSheetModal
      open={open}
      onClose={onClose}
      size="lg"
      testId="flashcards-creation-studio"
      title="Flashcards Creation Studio"
      subtitle={`Clean KaTeX-ready cards into "${activeDeckName || 'Study Deck'}"`}
      headerAction={
        <AppleSegmentedControl<CreationTab>
          size="sm"
          layoutId="fc-studio-tabs"
          ariaLabel="Flashcard creation mode"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'builder', label: 'Quick Card Builder' },
            { id: 'source', label: 'From Lecture / Note' },
            { id: 'paste', label: 'Paste Study Text' },
          ]}
        />
      }
    >
      {tab === 'builder' && (
        <form onSubmit={(e) => void handleBuilderSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="fc-studio-front" className="block text-xs font-medium text-[var(--text-secondary)]">
              Front Prompt (supports `$...$` KaTeX math)
            </label>
            <input
              ref={frontInputRef}
              id="fc-studio-front"
              type="text"
              value={front}
              onChange={(e) => setFront(e.target.value)}
              placeholder="e.g., What is Bayes' Theorem? P(A|B) = ?"
              className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="fc-studio-back" className="block text-xs font-medium text-[var(--text-secondary)]">
              Back Answer <span className="text-[var(--text-muted)]">(Cmd/Ctrl+Enter to queue another card)</span>
            </label>
            <textarea
              id="fc-studio-back"
              rows={3}
              value={back}
              onChange={(e) => setBack(e.target.value)}
              onKeyDown={handleBuilderKeyDown}
              placeholder="e.g., $P(A|B) = \frac{P(B|A)P(A)}{P(B)}$ — updates prior belief with likelihood."
              className="mt-1.5 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fc-studio-hint" className="block text-xs font-medium text-[var(--text-secondary)]">
                Hint (Optional)
              </label>
              <input
                id="fc-studio-hint"
                type="text"
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="Recall nudge shown before flipping..."
                className="mt-1.5 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="fc-studio-tag" className="block text-xs font-medium text-[var(--text-secondary)]">
                Topic Tag (Optional)
              </label>
              <input
                id="fc-studio-tag"
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="e.g., Probability, Unit 2"
                className="mt-1.5 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          {stagedCards.length > 0 && (
            <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/60 p-3">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Staged in this session ({stagedCards.length})
              </p>
              <ul className="mt-2 max-h-32 space-y-1.5 overflow-y-auto text-xs text-[var(--text-secondary)]">
                {stagedCards.map((c, idx) => (
                  <li key={`${c.front}-${idx}`} className="flex items-center justify-between gap-2 truncate">
                    <span className="truncate font-medium text-[var(--text-primary)]">{idx + 1}. {c.front}</span>
                    {c.tag ? <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] text-[var(--accent-primary)]">{c.tag}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <AppleButton
              type="button"
              variant="tonal"
              size="sm"
              onClick={() => stageCurrentBuilderCard()}
              disabled={!front.trim() || !back.trim()}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Stage & Add Another</span>
            </AppleButton>
            <AppleButton type="submit" variant="primary" size="md" disabled={saving}>
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Save {stagedCards.length + (front.trim() && back.trim() ? 1 : 0)} Card
                {stagedCards.length + (front.trim() && back.trim() ? 1 : 0) === 1 ? '' : 's'}
              </span>
            </AppleButton>
          </div>
        </form>
      )}

      {tab === 'source' && (
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">
            Pick any Library note or Batchify course to extract clean, KaTeX-safe recall cards.
          </p>
          <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
            {libraryNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => handleSelectNoteSource(note.id)}
                className={cn(
                  'flex items-center gap-2.5 rounded-locus-sm border p-2.5 text-left transition',
                  selectedSourceId === note.id
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-strong)]',
                )}
              >
                <FileText className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                <span className="truncate text-xs font-medium text-[var(--text-primary)]">{note.title}</span>
              </button>
            ))}
            {lectureSources.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => handleSelectNoteSource(b.id)}
                className={cn(
                  'flex items-center gap-2.5 rounded-locus-sm border p-2.5 text-left transition',
                  selectedSourceId === b.id
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-strong)]',
                )}
              >
                <BookOpen className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                  {b.title} ({b.videos.length} lectures)
                </span>
              </button>
            ))}
          </div>

          {sourcePreviewCards.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Extracted Preview ({sourcePreviewCards.length} cards)
              </p>
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                {sourcePreviewCards.map((c, idx) => (
                  <div
                    key={idx}
                    className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 p-2.5 text-xs"
                  >
                    <div className="font-semibold text-[var(--text-primary)]">{c.front}</div>
                    <div className="mt-1 text-[var(--text-secondary)]">
                      <AIMathMarkdown content={c.back} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end pt-1">
                <AppleButton
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onSaveCards(sourcePreviewCards);
                      onClose();
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add {sourcePreviewCards.length} Cards to Deck</span>
                </AppleButton>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'paste' && (
        <div className="space-y-4">
          <textarea
            rows={5}
            value={pasteDraft}
            onChange={(e) => setPasteDraft(e.target.value)}
            placeholder={'Paste Q:/A: blocks, bullet lists, or JSON flashcards...\nQ: What is Dijkstra\'s time complexity with a min-heap?\nA: $O((V + E) \\log V)$'}
            className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />

          {pastePreviewCards.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  Sanitized Preview ({pastePreviewCards.length} ready)
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  KaTeX & encoding artifacts cleaned automatically
                </span>
              </div>
              <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                {pastePreviewCards.map((c, idx) => (
                  <div
                    key={idx}
                    className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 p-2.5 text-xs"
                  >
                    <div className="font-semibold text-[var(--text-primary)]">
                      <AIMathMarkdown content={c.front} />
                    </div>
                    <div className="mt-1 text-[var(--text-secondary)]">
                      <AIMathMarkdown content={c.back} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <AppleButton
              type="button"
              variant="primary"
              size="md"
              disabled={saving || pastePreviewCards.length === 0}
              onClick={async () => {
                setSaving(true);
                try {
                  await onSaveCards(pastePreviewCards);
                  setPasteDraft('');
                  onClose();
                } finally {
                  setSaving(false);
                }
              }}
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save {pastePreviewCards.length} Sanitized Cards</span>
            </AppleButton>
          </div>
        </div>
      )}
    </AppleSheetModal>
  );
}
