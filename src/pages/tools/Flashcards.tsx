import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  FolderPlus,
  Lightbulb,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AIToolsTriggerButton } from '@/components/ai-drawer';
import { AIMathMarkdown } from '@/components/ai-studio/AIMathMarkdown';
import { StudyVibeRecallModal } from '@/components/ai/StudyVibeRecallModal';
import { FlashcardCreationStudio } from '@/components/tools/FlashcardCreationStudio';
import { ToolCollectionBar } from '@/components/tools/ToolCollectionBar';
import {
  UniverseScopePill,
  UniverseScopeSelector,
} from '@/components/tools/UniverseScopeControl';
import {
  ImportExportActions,
  SmartModuleEmptyState,
} from '@/components/ui/ImportExportActions';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import type { SmartImportCommitPayload } from '@/components/ui/SmartAiImportModal';
import { sanitizeFlashcardRecord } from '@/lib/ai/saveToLocusTools';
import { recordStudyEvent } from '@/lib/ecosystem/bridge';
import { isItemVisibleInUniverse, type UniverseScope } from '@/features/universe/universeUtils';
import { useToolCollections } from '@/hooks/useToolCollections';
import {
  resolveToolWorkspaceId,
  TOOL_COLLECTION_META,
  updateTargetWorkspaceCollectionPayload,
} from '@/lib/toolCollections';
import { cn } from '@/lib/utils';
import { useRetentionStore } from '@/stores/retentionStore';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { exportJsonBackup } from '@/utils/smartImportParser';

type ConfidenceRating = 'again' | 'new' | 'hard' | 'good' | 'easy';

interface FlashcardItem {
  id: string;
  deck: string;
  front: string;
  back: string;
  hint?: string;
  tag?: string;
  confidence: ConfidenceRating;
  universeScope?: UniverseScope;
}

interface FlashcardsPayload {
  cards: FlashcardItem[];
}

const STARTER_CARDS: FlashcardsPayload = {
  cards: [
    {
      id: 'fc-1',
      deck: 'Linear Algebra',
      front: 'State the Rank-Nullity Theorem for an m × n matrix A.',
      back: 'rank(A) + nullity(A) = n (the number of columns of A).',
      confidence: 'good',
    },
    {
      id: 'fc-2',
      deck: 'Linear Algebra',
      front: 'What geometric property does det(A) = 0 indicate?',
      back: 'The linear transformation collapses space into a lower dimension (columns are linearly dependent, A is non-invertible).',
      confidence: 'new',
    },
    {
      id: 'fc-3',
      deck: 'Algorithms',
      front: 'Time complexity of Dijkstra with a binary min-heap?',
      back: 'O((V + E) log V) for non-negative edge weights.',
      confidence: 'easy',
    },
  ],
};

const EMPTY_CARDS: FlashcardsPayload = { cards: [] };

export default function FlashcardsTool() {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);

  const {
    collections,
    activeCollection,
    activePayload,
    isLoading,
    selectCollection,
    createCollection,
    renameCollection,
    duplicateCollection,
    deleteCollection,
    updateCollectionScope,
    saveActivePayload,
    hiddenCount,
    showOtherUniverse,
    setShowOtherUniverse,
  } = useToolCollections<FlashcardsPayload>({
    toolType: 'flashcards',
    starterPayload: STARTER_CARDS,
    emptyPayload: EMPTY_CARDS,
  });

  const rawCards = Array.isArray(activePayload?.cards) ? activePayload.cards : [];
  const cards = useMemo(
    () => rawCards.map((c) => sanitizeFlashcardRecord(c)),
    [rawCards],
  );
  const universeCards = cards.filter((c) =>
    isItemVisibleInUniverse(c.universeScope, activeUniverse),
  );

  // Auto-clean legacy corrupted cards (e.g., `€\|` or unnormalized LaTeX) once per deck load
  useEffect(() => {
    if (!activeCollection || rawCards.length === 0) return;
    const dirty = rawCards.some(
      (orig, idx) =>
        orig.front !== cards[idx]?.front ||
        orig.back !== cards[idx]?.back ||
        (orig.hint ?? '') !== (cards[idx]?.hint ?? ''),
    );
    if (dirty) {
      void saveActivePayload({ cards });
    }
  }, [activeCollection, cards, rawCards, saveActivePayload]);

  const decks = Array.from(new Set(universeCards.map((c) => c.deck)));
  const [selectedDeck, setSelectedDeck] = useState<string>('All');
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [recallOpen, setRecallOpen] = useState(false);
  const [sessionCombo, setSessionCombo] = useState(0);
  const [bestSessionCombo, setBestSessionCombo] = useState(0);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [baselineMasteryPct, setBaselineMasteryPct] = useState<number | null>(null);
  const [deckSummaryOpen, setDeckSummaryOpen] = useState(false);
  const frontInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [newDeck, setNewDeck] = useState('');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [newScope, setNewScope] = useState<UniverseScope>(activeUniverse);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  useEffect(() => {
    setNewScope(activeUniverse);
  }, [activeUniverse]);

  useEffect(() => {
    setSelectedDeck('All');
    setIndex(0);
    setFlipped(false);
  }, [activeCollection?.id]);

  const workspaceLabel =
    activeWorkspaceId === 'all'
      ? 'all-workspaces'
      : (workspaces[activeWorkspaceId]?.name ?? activeWorkspaceId);

  const visibleCards =
    selectedDeck === 'All'
      ? universeCards
      : universeCards.filter((c) => c.deck === selectedDeck);
  const safeIndex = visibleCards.length > 0 ? index % visibleCards.length : 0;
  const activeCard = visibleCards[safeIndex] ?? null;

  const persist = (nextCards: FlashcardItem[]) => {
    void saveActivePayload({ cards: nextCards });
  };

  const handleCommitImport = async ({
    data: parsed,
    selectedIndices,
    targetWorkspaceId,
    mode,
    collectionTarget,
    newCollectionName,
  }: SmartImportCommitPayload) => {
    if (parsed.moduleId !== 'flashcards') return;
    const picked: FlashcardItem[] = selectedIndices
      .map((i) => parsed.items[i])
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .map((c) => ({ ...c, universeScope: activeUniverse }));
    if (picked.length === 0) return;

    if (collectionTarget === 'new') {
      const name = newCollectionName?.trim() || picked[0]?.deck || 'Imported Flashcard Deck';
      await createCollection(name, { cards: picked }, activeUniverse, targetWorkspaceId);
    } else if (
      resolveToolWorkspaceId(targetWorkspaceId) ===
      (activeCollection?.workspaceId ?? resolveToolWorkspaceId(activeWorkspaceId))
    ) {
      const base = mode === 'replace' ? [] : cards;
      await saveActivePayload({ cards: [...picked, ...base] });
    } else {
      await updateTargetWorkspaceCollectionPayload<FlashcardsPayload>(
        'flashcards',
        targetWorkspaceId,
        STARTER_CARDS,
        (existing) => ({
          cards:
            mode === 'replace'
              ? picked
              : [...picked, ...(Array.isArray(existing?.cards) ? existing.cards : [])],
        }),
      );
    }

    setSelectedDeck('All');
    setIndex(0);
    setFlipped(false);
  };

  const handleExport = () =>
    exportJsonBackup('flashcards', activeCollection?.name ?? workspaceLabel, { cards });

  const computeDeckMasteryPct = (list: FlashcardItem[]): number => {
    if (list.length === 0) return 0;
    const scoreSum = list.reduce(
      (sum, c) => sum + (c.confidence === 'easy' ? 1 : c.confidence === 'good' ? 0.85 : c.confidence === 'hard' ? 0.45 : 0),
      0,
    );
    return Math.round((scoreSum / list.length) * 100);
  };

  const handleRate = (rating: Exclude<ConfidenceRating, 'new'>) => {
    if (!activeCard) return;
    if (baselineMasteryPct === null) {
      setBaselineMasteryPct(computeDeckMasteryPct(visibleCards));
    }
    const next = cards.map((c) => (c.id === activeCard.id ? { ...c, confidence: rating } : c));
    persist(next);
    useRetentionStore.getState().recordStudyActivity({ kind: 'flashcard', amount: 1 });
    void recordStudyEvent({
      type: 'flashcard_review',
      xp: 0,
      minutes: 0,
      entityId: activeCard.id,
      title: activeCard.front.slice(0, 48),
      pulseOnly: true,
    });
    setReviewedCount((n) => n + 1);

    if (rating === 'good' || rating === 'easy') {
      const nextCombo = sessionCombo + 1;
      setSessionCombo(nextCombo);
      setBestSessionCombo((b) => Math.max(b, nextCombo));
      const xpGain = nextCombo >= 5 ? 8 : 5;
      setSessionXp((x) => x + xpGain);
      useRetentionStore.setState((s) => ({ xpTotal: s.xpTotal + xpGain }));
      if (nextCombo >= 5 && nextCombo % 5 === 0) {
        useLumiPresenceStore.getState().emitLumiEvent('flashcard_combo_5', 1800);
      } else if (nextCombo === 3) {
        useLumiPresenceStore.getState().emitLumiEvent('flashcard_combo_3', 1400);
      }
    } else if (rating === 'again') {
      setSessionCombo(0);
      useLumiPresenceStore.getState().emitLumiEvent('flashcard_miss', 1200);
    } else {
      setSessionXp((x) => x + 3);
    }

    setShowHint(false);
    setFlipped(false);
    const isLastCard = visibleCards.length > 0 && safeIndex >= visibleCards.length - 1;
    if (isLastCard) {
      setDeckSummaryOpen(true);
    }
    setIndex((i) => (visibleCards.length > 0 ? (i + 1) % visibleCards.length : 0));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (studioOpen || importOpen || recallOpen || !activeCard) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
        setShowHint(false);
      } else if (flipped) {
        if (e.key === '1') handleRate('again');
        else if (e.key === '2') handleRate('hard');
        else if (e.key === '3') handleRate('good');
        else if (e.key === '4') handleRate('easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleAddCard = (event: FormEvent) => {
    event.preventDefault();
    if (!newFront.trim() || !newBack.trim()) {
      setFormError('Enter both a front prompt and back answer.');
      return;
    }
    setFormError(null);
    const created: FlashcardItem = {
      id: `fc-${Date.now().toString(36)}`,
      deck: newDeck.trim() || 'General',
      front: newFront.trim(),
      back: newBack.trim(),
      confidence: 'new',
      universeScope: newScope,
    };
    persist([created, ...cards]);
    setNewFront('');
    setNewBack('');
    setFlipped(false);
    setIndex(0);
  };

  const handleScopeChange = (id: string, nextScope: UniverseScope) => {
    persist(cards.map((c) => (c.id === id ? { ...c, universeScope: nextScope } : c)));
  };

  const handleDelete = (id: string) => {
    const target = cards.find((c) => c.id === id);
    requestDelete({
      title: 'Delete flashcard?',
      description: target
        ? `Remove "${target.front.slice(0, 80)}${target.front.length > 80 ? '…' : ''}" from this deck?`
        : 'Remove this flashcard from your deck?',
      confirmLabel: 'Delete Card',
      onConfirm: () => {
        persist(cards.filter((c) => c.id !== id));
        setFlipped(false);
        setIndex(0);
      },
    });
  };

  return (
    <div className="space-y-4">
      <ToolCollectionBar
        toolType="flashcards"
        collections={collections}
        activeCollection={activeCollection}
        activePayload={activePayload}
        onSelect={selectCollection}
        onCreate={(name) => createCollection(name, EMPTY_CARDS, activeUniverse)}
        onRename={renameCollection}
        onDuplicate={duplicateCollection}
        onDelete={deleteCollection}
        onScopeChange={updateCollectionScope}
        hiddenCount={hiddenCount}
        showOtherUniverse={showOtherUniverse}
        onToggleShowOtherUniverse={() => setShowOtherUniverse((v) => !v)}
      />

      {!isLoading && !activeCollection ? (
        <div className="glass-card flex flex-col items-center justify-center rounded-locus-lg p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            No flashcard decks in this view yet
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Create a new deck file to start organizing cards.
          </p>
          <button
            type="button"
            onClick={() => void createCollection('New Deck', EMPTY_CARDS, activeUniverse)}
            className="locus-accent-btn mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>Create Deck</span>
          </button>
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-12">
          {/* LEFT: 3D Flip Deck Stage */}
          <section
            aria-label="Flashcards study stage"
            className="glass-card flex flex-col justify-between rounded-locus-lg p-5 sm:p-6 lg:col-span-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {['All', ...decks].map((deck) => (
                  <button
                    key={deck}
                    type="button"
                    onClick={() => {
                      setSelectedDeck(deck);
                      setIndex(0);
                      setFlipped(false);
                    }}
                    className={cn(
                      'rounded-locus-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap transition',
                      selectedDeck === deck
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {deck}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="flashcards-open-studio-btn"
                  onClick={() => setStudioOpen(true)}
                  className="locus-accent-btn inline-flex items-center gap-1.5 rounded-locus-sm px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create Studio</span>
                </button>
                <AIToolsTriggerButton
                  toolId="flashcard-generator"
                  testId="flashcards-ai-tools-btn"
                />
                <button
                  type="button"
                  onClick={() => setRecallOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AI Drill</span>
                </button>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {visibleCards.length > 0
                    ? `${safeIndex + 1} / ${visibleCards.length}`
                    : '0 / 0'}
                </span>
                <ImportExportActions
                  moduleId="flashcards"
                  open={importOpen}
                  onOpenChange={setImportOpen}
                  onCommitImport={handleCommitImport}
                  onExport={handleExport}
                  activeCollectionName={activeCollection?.name}
                  collectionUnitLabel={TOOL_COLLECTION_META.flashcards.singular}
                />
              </div>
            </div>

            {/* 3D CSS Flip Card + Session Combo + Spring Swipe */}
            {deckSummaryOpen && visibleCards.length > 0 ? (
              <div
                data-testid="flashcards-mastery-summary"
                className="my-6 rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)] p-6 text-center space-y-3"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary)]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Deck Round Complete</span>
                </span>
                <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  Mastery {baselineMasteryPct ?? 0}% → {computeDeckMasteryPct(visibleCards)}%
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {reviewedCount} cards reviewed · Best Combo {bestSessionCombo}× · +{sessionXp} XP
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDeckSummaryOpen(false);
                    setIndex(0);
                    setFlipped(false);
                  }}
                  className="locus-accent-btn inline-flex items-center gap-1.5 rounded-locus-sm px-4 py-2 text-xs font-semibold"
                >
                  Practice Again
                </button>
              </div>
            ) : activeCard ? (
              <div className="my-6 space-y-2.5" style={{ perspective: '1100px' }}>
                {sessionCombo >= 2 && (
                  <div className="flex items-center justify-center">
                    <span
                      data-testid="flashcards-combo-badge"
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold',
                        sessionCombo >= 5
                          ? 'bg-orange-500/15 text-orange-700 border border-orange-500/35 [[data-mode=extra-dark]_&]:text-orange-300'
                          : 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]',
                      )}
                    >
                      <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {sessionCombo}× {sessionCombo >= 10 ? 'Unstoppable!' : sessionCombo >= 5 ? 'On Fire!' : 'Combo Streak'}
                      </span>
                    </span>
                  </div>
                )}

                <motion.div
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.28}
                  whileDrag={{ scale: 0.99 }}
                  onDragEnd={(_e, info) => {
                    if (info.offset.x < -95) {
                      handleRate('again');
                    } else if (info.offset.x > 95) {
                      handleRate('good');
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  data-testid="flashcard-flip-stage"
                  onClick={() => {
                    setFlipped((f) => !f);
                    setShowHint(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      setFlipped((f) => !f);
                      setShowHint(false);
                    }
                  }}
                  aria-label={flipped ? 'Show question side' : 'Flip card to reveal answer'}
                  className={cn(
                    'relative grid min-h-[240px] w-full cursor-pointer text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                    sessionCombo >= 5 && 'rounded-locus-md ring-2 ring-orange-400/50',
                  )}
                  style={{
                    transformStyle: 'preserve-3d',
                    transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                    transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {/* Front Face */}
                  <div
                    style={{ backfaceVisibility: 'hidden' }}
                    className="col-start-1 row-start-1 min-w-0 break-words [overflow-wrap:anywhere] flex flex-col justify-between rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-6 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                      <div className="flex items-center gap-2">
                        <span>{activeCard.deck} · Question</span>
                        {activeCard.tag ? (
                          <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-primary)]">
                            {activeCard.tag}
                          </span>
                        ) : null}
                      </div>
                      <span className="capitalize">{activeCard.confidence}</span>
                    </div>

                    <div className="my-3 font-display text-lg leading-snug font-semibold text-[var(--text-primary)] sm:text-xl">
                      <AIMathMarkdown content={activeCard.front} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-[var(--accent-primary)]">
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Click/Space to flip · Swipe L=Again R=Good</span>
                      </span>
                      {activeCard.hint ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowHint((h) => !h);
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Lightbulb className="h-3 w-3 text-amber-500" aria-hidden="true" />
                          <span>{showHint ? activeCard.hint : 'Show Hint'}</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Back Face */}
                  <div
                    style={{
                      backfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                    }}
                    className="col-start-1 row-start-1 min-w-0 break-words [overflow-wrap:anywhere] flex flex-col justify-between rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)] p-6 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-[var(--accent-primary)]">
                      <span>{activeCard.deck} · Answer</span>
                      {activeCard.tag ? (
                        <span className="rounded-full border border-[var(--accent-border)] px-2 py-0.5 text-[10px]">
                          {activeCard.tag}
                        </span>
                      ) : null}
                    </div>
                    <div className="my-3 text-base leading-relaxed font-medium text-[var(--text-primary)]">
                      <AIMathMarkdown content={activeCard.back} />
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      Rate your recall confidence below
                    </div>
                  </div>
                </motion.div>
              </div>
            ) : (
              <div className="my-6">
                <SmartModuleEmptyState
                  title="No cards in this deck yet"
                  description="Open the Creation Studio to build cards cleanly from Scratch, Notes, or pasted Q&A."
                  manualLabel="Open Creation Studio"
                  onCreateManual={() => setStudioOpen(true)}
                  onOpenAiImport={() => setImportOpen(true)}
                />
              </div>
            )}

            {/* Confidence & Navigation Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setIndex((i) =>
                      visibleCards.length > 0
                        ? (i - 1 + visibleCards.length) % visibleCards.length
                        : 0,
                    );
                  }}
                  aria-label="Previous flashcard"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setIndex((i) =>
                      visibleCards.length > 0 ? (i + 1) % visibleCards.length : 0,
                    );
                  }}
                  aria-label="Next flashcard"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
                {activeCard ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDelete(activeCard.id)}
                      aria-label={`Delete card '${activeCard.front}'`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-rose-500/40 hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <UniverseScopePill
                      scope={activeCard.universeScope}
                      onChange={(nextScope) => handleScopeChange(activeCard.id, nextScope)}
                      className="ml-1"
                    />
                  </>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)] disabled:opacity-40"
                  disabled={!activeCard}
                  onClick={() => handleRate('again')}
                >
                  Again
                </button>
                <button
                  type="button"
                  onClick={() => handleRate('hard')}
                  disabled={!activeCard}
                  className="h-9 rounded-locus-sm border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-medium text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40"
                >
                  Hard
                </button>
                <button
                  type="button"
                  onClick={() => handleRate('good')}
                  disabled={!activeCard}
                  className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)] disabled:opacity-40"
                >
                  Good
                </button>
                <button
                  type="button"
                  onClick={() => handleRate('easy')}
                  disabled={!activeCard}
                  className="h-9 rounded-locus-sm border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
                >
                  Easy
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT: Create New Card */}
          <section
            aria-labelledby="new-flashcard-heading"
            className="glass-card rounded-locus-lg p-5 sm:p-6 lg:col-span-5"
          >
            <h2
              id="new-flashcard-heading"
              className="font-display text-xl font-semibold text-[var(--text-primary)]"
            >
              Add Flashcard
            </h2>
            <form onSubmit={handleAddCard} noValidate className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="fc-deck-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Topic / Category{' '}
                  <span className="rounded-full bg-[var(--accent-soft)] px-2">
                    Adding to: {activeCollection?.name}
                  </span>
                </label>
                <input
                  id="fc-deck-input"
                  type="text"
                  value={newDeck}
                  onChange={(e) => setNewDeck(e.target.value)}
                  placeholder="e.g., Linear Algebra"
                  className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="fc-front-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Question (Front)
                </label>
                <textarea
                  ref={frontInputRef}
                  id="fc-front-input"
                  rows={2}
                  value={newFront}
                  onChange={(e) => {
                    setNewFront(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Enter theorem, definition, or prompt..."
                  className="mt-1.5 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="fc-back-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Answer (Back)
                </label>
                <textarea
                  id="fc-back-input"
                  rows={3}
                  value={newBack}
                  onChange={(e) => {
                    setNewBack(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Concise active-recall answer..."
                  className="mt-1.5 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <button
                  type="button"
                  aria-expanded={showAdvanced}
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="text-xs font-medium text-[var(--text-secondary)] underline-offset-4 transition hover:text-[var(--text-primary)] hover:underline"
                >
                  {showAdvanced ? 'Hide more options' : 'More options (Visibility scope)'}
                </button>

                {showAdvanced ? (
                  <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                    <UniverseScopeSelector
                      value={newScope}
                      onChange={setNewScope}
                      compact
                      label="Visible in Universe"
                    />
                  </div>
                ) : null}
              </div>

              {formError ? (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400"
                >
                  {formError}
                </p>
              ) : null}

              <button
                type="submit"
                className="locus-accent-btn inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-locus-md px-4 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Save Card to Deck</span>
              </button>
            </form>
          </section>
        </div>
      )}
      <FlashcardCreationStudio
        open={studioOpen}
        onClose={() => setStudioOpen(false)}
        activeDeckName={activeCollection?.name || selectedDeck || 'Study Deck'}
        onSaveCards={async (incoming) => {
          const stamped: FlashcardItem[] = incoming.map((c, idx) => ({
            id: `fc-${Date.now().toString(36)}-${idx}`,
            deck: c.deck?.trim() || activeCollection?.name || 'General',
            front: c.front,
            back: c.back,
            ...(c.hint ? { hint: c.hint } : {}),
            ...(c.tag ? { tag: c.tag } : {}),
            confidence: 'new',
            universeScope: activeUniverse,
          }));
          persist([...stamped, ...cards]);
          setSelectedDeck('All');
          setIndex(0);
          setFlipped(false);
          setShowHint(false);
        }}
      />
      <StudyVibeRecallModal
        open={recallOpen}
        onClose={() => setRecallOpen(false)}
        workspaceId={resolveToolWorkspaceId(activeWorkspaceId)}
        weakTopics={universeCards
          .filter((c) => c.confidence === 'again' || c.confidence === 'hard' || c.confidence === 'new')
          .map((c) => `${c.deck}: ${c.front}`)}
        sourceText={visibleCards.map((c) => `Q: ${c.front}\nA: ${c.back}`).join('\n\n')}
        sourceTitle={activeCollection?.name || 'Flashcards Deck'}
      />
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
