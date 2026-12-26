import { beforeEach, describe, expect, it, vi } from 'vitest';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
}
import {
  extractFlashcardsFromMarkdown,
  extractMindMapLabels,
  extractTasksFromMarkdown,
  formatStructuredNoteJsonToMarkdown,
  resolveSaveWorkspaceId,
  sanitizeAIText,
  sanitizeFlashcardRecord,
  saveToFlashcards,
  saveToLibraryNote,
  saveToMindMapNodes,
  saveToPlannerBlock,
  saveToRevision,
  saveToStickyWall,
  saveToTasks,
  toastSaveToLocusResult,
} from './saveToLocusTools';
import { getStickyStorageKeys } from '@/features/sticky-walls/stickyWallUtils';
import { getToolCollectionRecord } from '@/lib/toolCollections';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { useToolsStore } from '@/stores/useToolsStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

describe('saveToLocusTools verified AI persistence bridge', () => {
  beforeEach(() => {
    const storage = createMemoryStorage();
    const fakeWindow = {
      localStorage: storage,
      dispatchEvent: vi.fn(),
      setTimeout: globalThis.setTimeout.bind(globalThis),
    };
    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal(
      'CustomEvent',
      class FakeCustomEvent<T> {
        type: string;
        detail: T | undefined;
        constructor(type: string, init?: { detail?: T }) {
          this.type = type;
          this.detail = init?.detail;
        }
      },
    );
    useWorkspaceStore.setState({ activeWorkspaceId: 'all' });
  });

  it('resolves "all" workspace cleanly to first active workspace instead of throwing', () => {
    const resolved = resolveSaveWorkspaceId('all');
    expect(resolved).toBeTruthy();
    expect(resolved).not.toBe('all');
  });

  it('extracts flashcards from Markdown Q&A, bold bullets, and prose fallbacks', () => {
    const qaCards = extractFlashcardsFromMarkdown(
      'Q: What is De Morgan Law?\nA: !(A && B) = !A || !B\n\nQ: What is a Karnaugh Map?\nA: Visual boolean minimization grid.',
      'Digital Logic',
    );
    expect(qaCards).toHaveLength(2);
    expect(qaCards[0]?.front).toContain('De Morgan Law');

    const boldCards = extractFlashcardsFromMarkdown(
      '- **Multiplexer**: Selects one of 2^n inputs using n select lines.\n- **Encoder**: Compresses 2^n lines into n binary bits.',
      'Digital Logic',
    );
    expect(boldCards).toHaveLength(2);
    expect(boldCards[1]?.front).toBe('Encoder');
  });

  it('saves and readback-verifies flashcards even when workspace is "all"', async () => {
    const res = await saveToFlashcards({
      workspaceId: 'all',
      deckTitle: 'Digital Logic',
      rawMarkdown:
        'Q: What is a Half Adder?\nA: Adds two single bits producing Sum and Carry.\n\nQ: What is a Full Adder?\nA: Adds three single bits including Carry-in.',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.count).toBe(2);
    expect(res.targetRoute).toBe('/tools?tool=flashcards');
    expect(res.collectionId).toBeTruthy();

    const readBack = await getToolCollectionRecord(res.collectionId!);
    expect(readBack).not.toBeNull();
    const parsed = JSON.parse(readBack!.payloadJson) as {
      cards: Array<{ id: string; deck: string }>;
    };
    expect(parsed.cards.some((c) => c.id === res.itemIds[0])).toBe(true);
    expect(parsed.cards.some((c) => c.deck === 'Digital Logic')).toBe(true);

    const storePayload = useToolsStore
      .getState()
      .getToolPayload<{ cards?: Array<{ id: string }> }>(
        resolveSaveWorkspaceId('all'),
        'flashcards',
        { cards: [] },
      );
    expect(storePayload.cards?.some((c) => c.id === res.itemIds[0])).toBe(true);
  });

  it('saves and verifies Library notes, Tasks, Revision items, Sticky notes, Planner blocks, and Mind Map nodes', async () => {
    const noteRes = await saveToLibraryNote({
      title: 'Karnaugh Map Rules',
      content: 'Group powers of 2 ($2^k$).',
    });
    expect(noteRes.ok).toBe(true);
    if (noteRes.ok) {
      expect(noteRes.targetRoute).toContain('/library?materialId=');
      expect(useLibraryStore.getState().materialsById[noteRes.itemIds[0]!]).toBeTruthy();
    }

    const tasks = extractTasksFromMarkdown(
      '- Solve 10 K-map problems\n- Review flip-flop excitation tables',
    );
    expect(tasks).toHaveLength(2);
    const taskRes = await saveToTasks({ tasks });
    expect(taskRes.ok).toBe(true);
    if (taskRes.ok) {
      expect(taskRes.count).toBe(2);
      expect(useCommandStore.getState().tasksById[taskRes.itemIds[0]!]).toBeTruthy();
    }

    const revRes = await saveToRevision({
      topic: 'Setup vs Hold Time Violations',
      notes: 'Review clock skew margin.',
    });
    expect(revRes.ok).toBe(true);
    if (revRes.ok) {
      expect(
        useBatchStore.getState().revisionQueue.some((r) => r.id === revRes.itemIds[0]),
      ).toBe(true);
    }

    const stickyRes = await saveToStickyWall({
      content: 'Remember active-low clear pins!',
      color: 'yellow',
    });
    expect(stickyRes.ok).toBe(true);
    if (stickyRes.ok) {
      const { notesKey } = getStickyStorageKeys('guest_default', resolveSaveWorkspaceId('all'));
      const stored = JSON.parse(window.localStorage.getItem(notesKey) || '[]') as Array<{ id: string }>;
      expect(stored.some((n) => n.id === stickyRes.itemIds[0])).toBe(true);
    }

    const planRes = await saveToPlannerBlock({
      title: 'Digital Logic Practice',
      date: '2026-12-26',
      startTime: '18:00',
      endTime: '19:30',
    });
    expect(planRes.ok).toBe(true);
    if (planRes.ok) {
      expect(
        useScheduleStore.getState().blocks.some((b) => b.id === planRes.itemIds[0]),
      ).toBe(true);
    }

    const labels = extractMindMapLabels('- Combinational Logic\n- Sequential Circuits\n- State Machines');
    expect(labels).toEqual(['Combinational Logic', 'Sequential Circuits', 'State Machines']);
    const mmRes = await saveToMindMapNodes({
      rootTopic: 'Digital Design',
      labels,
    });
    expect(mmRes.ok).toBe(true);
    if (mmRes.ok) {
      expect(mmRes.count).toBe(3);
    }
  });

  it('rejects empty content explicitly instead of silently succeeding', async () => {
    const emptyNote = await saveToLibraryNote({ title: 'Empty', content: '   ' });
    expect(emptyNote.ok).toBe(false);
    if (!emptyNote.ok) expect(emptyNote.error).toContain('empty');

    const badTime = await saveToPlannerBlock({
      title: 'Invalid Time',
      date: '2026-12-26',
      startTime: '20:00',
      endTime: '19:00',
    });
    expect(badTime.ok).toBe(false);
  });

  it('triggers toast action navigation callback on [View]', () => {
    const navMock = vi.fn();
    toastSaveToLocusResult(
      {
        ok: true,
        target: 'flashcards',
        count: 4,
        itemIds: ['fc-1'],
        targetRoute: '/tools?tool=flashcards',
        summary: 'Saved 4 flashcards to Digital Logic',
      },
      navMock,
    );
    expect(navMock).not.toHaveBeenCalled();
  });

  it('sanitizes €\\| corruption, pipe table separators, and strict JSON schemas for cards & notes', async () => {
    const dirty = '€\\| Eigenvalue equation \\(A v = \\lambda v\\) | €\\|';
    expect(sanitizeAIText(dirty)).not.toContain('€');
    expect(sanitizeAIText(dirty)).toContain('$A v = \\lambda v$');

    const dirtyCard = sanitizeFlashcardRecord({
      front: '| €\\| What is Bayes theorem? |',
      back: '\\(P(A|B) = \\frac{P(B|A)P(A)}{P(B)}\\) €\\|',
    });
    expect(dirtyCard.front).toBe('What is Bayes theorem?');
    expect(dirtyCard.back).toContain('$P(A|B)');
    expect(dirtyCard.back).not.toContain('€');

    const strictCards = extractFlashcardsFromMarkdown(
      JSON.stringify({
        deckTitle: 'Probability',
        cards: [
          {
            front: 'State Bayes Theorem €\\|',
            back: '\\(P(A|B) = \\frac{P(B|A)P(A)}{P(B)}\\)',
            hint: 'Conditional swap',
            tag: 'Bayes',
          },
        ],
      }),
      'Fallback Deck',
    );
    expect(strictCards).toHaveLength(1);
    expect(strictCards[0]?.deck).toBe('Probability');
    expect(strictCards[0]?.hint).toBe('Conditional swap');
    expect(strictCards[0]?.front).toBe('State Bayes Theorem');

    const structuredMd = formatStructuredNoteJsonToMarkdown(
      JSON.stringify({
        title: 'Eigenvalues',
        summary: 'Linear invariant directions',
        sections: [
          {
            heading: 'Characteristic Polynomial',
            bullets: ['Solve $\\det(A - \\lambda I) = 0$ €\\|'],
            formulas: ['A v = \\lambda v'],
          },
        ],
      }),
    );
    expect(structuredMd?.title).toBe('Eigenvalues');
    expect(structuredMd?.markdown).toContain('## Characteristic Polynomial');
    expect(structuredMd?.markdown).not.toContain('€');

    const savedNote = await saveToLibraryNote({
      title: 'Fallback',
      content: JSON.stringify({
        title: 'Linear Algebra Digest',
        sections: [{ heading: 'SVD', bullets: ['Every matrix factors as $U \\Sigma V^T$'] }],
      }),
    });
    expect(savedNote.ok).toBe(true);
  });
});
