import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  dispatchStickyWallChange,
  getStickyStorageKeys,
  type StickyFontId,
  type StickyPaperColor,
  type WallStickyNote,
} from '@/features/sticky-walls/stickyWallUtils';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { emitLumiBridge, highlightLumiTarget } from '@/lib/lumi/lumiDomBridge';
import { prepareRoute } from '@/lib/lumi/navigation';
import {
  getToolCollectionRecord,
  loadActiveCollectionSelection,
  makeCollectionId,
  migrateAndLoadToolCollections,
  parseCollectionPayload,
  resolveToolWorkspaceId,
  saveActiveCollectionSelection,
  saveToolCollectionRecord,
  syncCollectionPayloadToToolsStore,
} from '@/lib/toolCollections';
import { safeJsonParse } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import type { Json, PriorityLevel } from '@/types/database';
import { parseSmartImportInput } from '@/utils/smartImportParser';

export type LocusSaveTarget =
  | 'library'
  | 'flashcards'
  | 'tasks'
  | 'revision'
  | 'sticky-walls'
  | 'planner'
  | 'quizzes'
  | 'mindmaps';

export interface SaveToLocusSuccess {
  ok: true;
  target: LocusSaveTarget;
  count: number;
  targetRoute: string;
  itemIds: string[];
  highlightId?: string;
  collectionId?: string;
  notesKey?: string;
  summary: string;
}

export interface SaveToLocusFailure {
  ok: false;
  target: LocusSaveTarget;
  error: string;
}

export type SaveToLocusResult = SaveToLocusSuccess | SaveToLocusFailure;

export interface FlashcardInput {
  front: string;
  back: string;
  hint?: string;
  tag?: string;
  deck?: string;
}

export interface StoredFlashcardItem {
  id: string;
  deck: string;
  front: string;
  back: string;
  hint?: string;
  tag?: string;
  confidence: 'again' | 'new' | 'hard' | 'good' | 'easy';
}

export interface TaskInput {
  title: string;
  priority?: PriorityLevel;
  dueDate?: string | null;
  subject?: string;
  notes?: string;
}

export interface QuizQuestionInput {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export function resolveSaveWorkspaceId(explicitWorkspaceId?: string | null): string {
  if (explicitWorkspaceId && explicitWorkspaceId !== 'all') {
    return explicitWorkspaceId;
  }
  const wsState = useWorkspaceStore.getState();
  if (wsState.activeWorkspaceId && wsState.activeWorkspaceId !== 'all') {
    return wsState.activeWorkspaceId;
  }
  return (
    wsState.workspaceOrder[0] ||
    Object.keys(wsState.workspaces)[0] ||
    'ws-exam'
  );
}

function makeUid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Strips broken AI encoding/table artifacts (`€\|`, null bytes, stray escaped pipes)
 * and normalizes `\(...\)` / `\[...\]` math delimiters before persisting or rendering.
 */
export function sanitizeAIText(text: string): string {
  if (!text) return '';
  const cleanedRaw = text
    .replace(/\u0000|\uFFFD|\uFEFF/g, '')
    .replace(/\r\n/g, '\n');

  const segments = cleanedRaw.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg;
      let out = seg
        // Strip corrupted Euro/pipe artifacts (`€\|`, `€|`, `|€`)
        .replace(/€\s*\\?\|+/g, ' ')
        .replace(/\\?\|\s*€/g, ' ')
        .replace(/€(?=\s*(?:\n|$|[^\d.,]))/g, '')
        // Strip broken escaped pipes outside tight math norms like \|v\|
        .replace(/(^|\s)\\\|(?=\s|$)/gm, '$1 ')
        // Normalize LaTeX delimiters to KaTeX-friendly `$...$` and `$$...$$`
        .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => `\n$$\n${inner.trim()}\n$$\n`)
        .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => `$${inner.trim()}$`)
        // Remove standalone empty table divider debris
        .replace(/^\s*\|\s*(?:[:|-]+\s*\|)+\s*$/gm, (line) =>
          line.replace(/[^|:\-\s]/g, '').length > 0 ? line : '',
        );

      out = out
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n');
      return out;
    })
    .join('')
    .trim();
}

function sanitizeCardSide(text: string): string {
  const base = sanitizeAIText(text)
    .replace(/^\|+\s*/, '')
    .replace(/\s*\|+$/, '')
    .replace(/\s+\|\s+/g, ' — ')
    .replace(/^\*\*(.+?)\*\*$/s, '$1')
    .trim();
  if (/^[:|\-\s]{2,}$/.test(base)) return '';
  return base;
}

export function sanitizeFlashcardRecord<
  T extends { front: string; back: string; deck?: string; tag?: string; hint?: string },
>(card: T): T {
  return {
    ...card,
    front: sanitizeCardSide(card.front),
    back: sanitizeCardSide(card.back),
    ...(card.hint ? { hint: sanitizeCardSide(card.hint) } : {}),
    ...(card.tag ? { tag: sanitizeCardSide(card.tag) } : {}),
    ...(card.deck ? { deck: sanitizeAIText(card.deck).trim() || card.deck } : {}),
  };
}

function unwrapJsonBlock(raw: string): string | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  if (!candidate.startsWith('{') && !candidate.startsWith('[')) return null;
  return candidate;
}

export function formatStructuredNoteJsonToMarkdown(raw: string): {
  title?: string;
  markdown: string;
} | null {
  const candidate = unwrapJsonBlock(raw);
  if (!candidate) return null;
  try {
    const parsed = JSON.parse(candidate) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (!Array.isArray(parsed.sections)) return null;

    const title = typeof parsed.title === 'string' ? sanitizeAIText(parsed.title) : '';
    const summary = typeof parsed.summary === 'string' ? sanitizeAIText(parsed.summary) : '';
    const lines: string[] = [];
    if (title) lines.push(`# ${title}`, '');
    if (summary) lines.push(`> ${summary}`, '');

    for (const sec of parsed.sections) {
      if (!sec || typeof sec !== 'object') continue;
      const s = sec as Record<string, unknown>;
      const heading = typeof s.heading === 'string' ? sanitizeAIText(s.heading) : '';
      if (heading) lines.push(`## ${heading}`, '');

      if (typeof s.body === 'string' && s.body.trim()) {
        lines.push(sanitizeAIText(s.body), '');
      }
      if (Array.isArray(s.bullets)) {
        for (const b of s.bullets) {
          const clean = sanitizeAIText(String(b ?? ''));
          if (clean) lines.push(`- ${clean}`);
        }
        lines.push('');
      }
      if (Array.isArray(s.formulas)) {
        for (const f of s.formulas) {
          const expr = sanitizeAIText(String(f ?? '')).replace(/^\$\$|\$\$$/g, '').trim();
          if (expr) lines.push('$$', expr, '$$', '');
        }
      }
      if (typeof s.code === 'string' && s.code.trim()) {
        lines.push('```', s.code.trim(), '```', '');
      } else if (s.code && typeof s.code === 'object') {
        const c = s.code as Record<string, unknown>;
        const lang = typeof c.language === 'string' ? c.language.trim() : '';
        const snippet = typeof c.snippet === 'string' ? c.snippet.trim() : '';
        if (snippet) lines.push(`\`\`\`${lang}`, snippet, '```', '');
      }
    }

    const md = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return md ? { ...(title ? { title } : {}), markdown: md } : null;
  } catch {
    return null;
  }
}

function tryParseStructuredFlashcardJson(
  raw: string,
  fallbackDeck: string,
): FlashcardInput[] {
  const candidate = unwrapJsonBlock(raw);
  if (!candidate) return [];
  try {
    const parsed = JSON.parse(candidate) as unknown;
    const obj =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    const rootDeck =
      obj && typeof obj.deckTitle === 'string' && obj.deckTitle.trim()
        ? sanitizeAIText(obj.deckTitle)
        : obj && typeof obj.deck === 'string' && obj.deck.trim()
          ? sanitizeAIText(obj.deck)
          : fallbackDeck;
    const arr = Array.isArray(parsed)
      ? parsed
      : obj && Array.isArray(obj.cards)
        ? obj.cards
        : obj && Array.isArray(obj.flashcards)
          ? obj.flashcards
          : null;
    if (!arr) return [];

    const out: FlashcardInput[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const card = sanitizeFlashcardRecord({
        front: String(r.front ?? r.question ?? r.q ?? ''),
        back: String(r.back ?? r.answer ?? r.a ?? ''),
        hint: typeof r.hint === 'string' ? r.hint : undefined,
        tag: typeof r.tag === 'string' ? r.tag : undefined,
        deck: typeof r.deck === 'string' && r.deck.trim() ? r.deck : rootDeck,
      });
      if (card.front && card.back) {
        out.push(card);
      }
    }
    return out;
  } catch {
    return [];
  }
}

function cleanLinePrefix(text: string): string {
  return sanitizeAIText(text)
    .replace(/^[-*•]\s+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/^\*\*(.+?)\*\*$/, '$1')
    .trim();
}

export function extractFlashcardsFromMarkdown(
  rawMarkdown: string,
  fallbackDeck = 'AI Study Deck',
): FlashcardInput[] {
  // 0. Strict structured JSON schema on raw payload BEFORE regex sanitization:
  const strictJsonCards = tryParseStructuredFlashcardJson(rawMarkdown, fallbackDeck);
  if (strictJsonCards.length > 0) return strictJsonCards.slice(0, 40);

  const trimmed = sanitizeAIText(rawMarkdown);
  if (!trimmed) return [];

  // 1. Structured JSON or Smart Import syntax
  const parsed = parseSmartImportInput('flashcards', trimmed);
  if (parsed.ok && parsed.data.moduleId === 'flashcards' && parsed.data.items.length > 0) {
    return parsed.data.items
      .map((item) => {
        const rawDeck = item.deck?.trim();
        const deck =
          rawDeck && rawDeck !== 'Imported Deck' && rawDeck !== 'General'
            ? rawDeck
            : fallbackDeck;
        return sanitizeFlashcardRecord({
          front: item.front.trim(),
          back: item.back.trim(),
          deck,
        });
      })
      .filter((c) => c.front && c.back);
  }

  const cards: FlashcardInput[] = [];

  // 2. Q: / A: or **Question:** / **Answer:** pairs
  const qaRegex =
    /(?:^|\n)\s*(?:[-*]\s+|\d+[.)]\s+)?(?:\*\*)?(?:Q(?:uestion)?|Front)(?:\*\*)?\s*[:.-]\s*(?:\*\*)?\s*(.+?)\n+\s*(?:\*\*)?(?:A(?:nswer)?|Back)(?:\*\*)?\s*[:.-]\s*(?:\*\*)?\s*([\s\S]+?)(?=\n\s*(?:[-*]\s+|\d+[.)]\s+)?(?:\*\*)?(?:Q(?:uestion)?|Front)(?:\*\*)?\s*[:.-]|\n\s*---|\n\n|$)/gi;
  let match = qaRegex.exec(trimmed);
  while (match) {
    const clean = sanitizeFlashcardRecord({
      front: (match[1] ?? '').replace(/\*\*$/g, '').trim(),
      back: (match[2] ?? '').replace(/\*\*$/g, '').trim(),
      deck: fallbackDeck,
    });
    if (clean.front && clean.back) {
      cards.push(clean);
    }
    match = qaRegex.exec(trimmed);
  }
  if (cards.length > 0) return cards.slice(0, 30);

  // 3. Markdown bold term: definition or dash-separated rows
  const lines = trimmed.split('\n');
  for (const line of lines) {
    if (/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(line)) {
      continue;
    }
    const boldDef = line.match(
      /^\s*(?:[-*•]|\d+[.)])\s+\*\*(.+?)\*\*\s*[:—–-]\s*(.+)$/,
    );
    if (boldDef && boldDef[1] && boldDef[2]) {
      const clean = sanitizeFlashcardRecord({
        front: boldDef[1].trim(),
        back: boldDef[2].trim(),
        deck: fallbackDeck,
      });
      if (clean.front && clean.back) cards.push(clean);
      continue;
    }
    const colonDef = line.match(/^\s*(?:[-*•]|\d+[.)])\s+([^:]{4,90}):\s+(.{6,})$/);
    if (colonDef && colonDef[1] && colonDef[2]) {
      const clean = sanitizeFlashcardRecord({
        front: colonDef[1].replace(/\*\*/g, '').trim(),
        back: colonDef[2].trim(),
        deck: fallbackDeck,
      });
      if (clean.front && clean.back) cards.push(clean);
    }
  }
  if (cards.length > 0) return cards.slice(0, 30);

  // 4. Single concept summary card fallback for unstructured prose
  const firstHeading = trimmed
    .split('\n')
    .map((l) => sanitizeCardSide(l.replace(/^[#*\-\s>]+/, '')))
    .find((l) => l.length >= 4);
  const cleanedBack = sanitizeCardSide(trimmed);
  return cleanedBack
    ? [
        {
          front: (firstHeading || 'Key Concept Recall').slice(0, 140),
          back: cleanedBack.slice(0, 900),
          deck: fallbackDeck,
        },
      ]
    : [];
}

export function extractTasksFromMarkdown(
  rawMarkdown: string,
  fallbackTitle?: string,
): TaskInput[] {
  const trimmed = sanitizeAIText(rawMarkdown);
  if (!trimmed) return [];

  const parsed = parseSmartImportInput('tasks', trimmed);
  if (parsed.ok && parsed.data.moduleId === 'tasks' && parsed.data.items.length > 0) {
    return parsed.data.items.slice(0, 20).map((item) => ({
      title: item.title.trim(),
      priority: item.priority ?? 'medium',
      dueDate: item.dueAt ?? null,
      notes: item.notes ?? undefined,
    }));
  }

  const lines = trimmed
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        /^[-*•]\s*(?:\[[ xX]\]\s*)?/.test(l) || /^\d+[.)]\s+/.test(l),
    )
    .map((l) =>
      cleanLinePrefix(l.replace(/^[-*•]\s*\[[ xX]\]\s*/, '')).replace(
        /\*\*/g,
        '',
      ),
    )
    .filter((l) => l.length >= 4 && l.length <= 180)
    .slice(0, 15);

  if (lines.length > 0) {
    return lines.map((title) => ({
      title,
      priority: 'medium',
      dueDate: null,
    }));
  }

  const derivedTitle =
    fallbackTitle?.trim() ||
    cleanLinePrefix(trimmed.split('\n').find(Boolean) || '').slice(0, 120) ||
    'Review AI study plan';
  return [
    {
      title: derivedTitle,
      priority: 'medium',
      dueDate: null,
      notes: trimmed.slice(0, 400),
    },
  ];
}

export function extractQuizzesFromMarkdown(rawMarkdown: string): QuizQuestionInput[] {
  const trimmed = sanitizeAIText(rawMarkdown);
  if (!trimmed) return [];

  const parsed = parseSmartImportInput('quizzes', trimmed);
  if (parsed.ok && parsed.data.moduleId === 'quizzes' && parsed.data.items.length > 0) {
    return parsed.data.items.map((q) => ({
      prompt: q.prompt.trim(),
      options: q.options,
      correctIndex: q.correctIndex,
    }));
  }

  const blocks = trimmed.split(/\n(?=\s*(?:\*\*)?(?:Q?\d+[.):]\s+|\*\*Question\s*\d+))/i);
  const questions: QuizQuestionInput[] = [];
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 5) continue;
    const promptLine = lines[0]!
      .replace(/^\**\s*(?:Question\s*)?\d+[.):]\s*/i, '')
      .replace(/\*\*/g, '')
      .trim();
    const opts: string[] = [];
    let correctIndex = 0;
    for (const line of lines.slice(1)) {
      const optMatch = line.match(/^(?:[-*]\s*)?(?:\*\*)?([A-Da-d])[.)]\s*(?:\*\*)?\s*(.+)$/);
      if (optMatch && optMatch[2] && opts.length < 4) {
        let optText = optMatch[2].trim();
        if (/\((?:correct|answer)\)|✓|✅/i.test(optText)) {
          correctIndex = opts.length;
          optText = optText.replace(/\((?:correct|answer)\)|✓|✅/gi, '').trim();
        }
        opts.push(optText);
      }
      const ansMatch = line.match(
        /(?:answer|correct(?:\s+option)?)\s*[:=-]\s*\**([A-Da-d])\**/i,
      );
      if (ansMatch && ansMatch[1]) {
        const idx = ['A', 'B', 'C', 'D'].indexOf(ansMatch[1].toUpperCase());
        if (idx !== -1) correctIndex = idx;
      }
    }
    if (promptLine && opts.length === 4) {
      questions.push({
        prompt: promptLine,
        options: [opts[0]!, opts[1]!, opts[2]!, opts[3]!],
        correctIndex,
      });
    }
  }
  return questions;
}

export function extractMindMapLabels(rawMarkdown: string): string[] {
  const lines = sanitizeAIText(rawMarkdown)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^([-*•]|\d+[.)]|#{2,4})\s+/.test(l))
    .map((l) =>
      l
        .replace(/^(#{1,6}|[-*•]|\d+[.)])\s+/, '')
        .replace(/\*\*/g, '')
        .split(/[:—]/)[0]!
        .trim(),
    )
    .filter((l) => l.length >= 2 && l.length <= 72);

  return Array.from(new Set(lines)).slice(0, 14);
}

/**
 * 1. Save AI content to Library Notes and verify presence in store.
 */
export async function saveToLibraryNote(input: {
  title: string;
  content: string;
  folderId?: string | null;
  courseId?: string | null;
  tags?: string[];
  workspaceId?: string | null;
  openImmediately?: boolean;
}): Promise<SaveToLocusResult> {
  const structuredNote = formatStructuredNoteJsonToMarkdown(input.content);
  const content = sanitizeAIText(structuredNote?.markdown ?? input.content);
  if (!content) {
    return { ok: false, target: 'library', error: 'Note content is empty.' };
  }

  try {
    const wsId = resolveSaveWorkspaceId(input.workspaceId);
    const cleanTitle =
      sanitizeAIText(structuredNote?.title || input.title)
        .replace(/^#+\s*/, '')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
        .replace(/(\*\*|__|\*|_|`)/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 96) || 'AI Study Note';
    const lib = useLibraryStore.getState();
    const created = await lib.createMarkdownNote({
      title: cleanTitle,
      contentMd: content,
      folderId: input.folderId ?? null,
      workspaceIds: [wsId],
      meta: input.tags?.length ? { tags: input.tags } : undefined,
      openImmediately: input.openImmediately ?? false,
    });

    const verified = useLibraryStore.getState().materialsById[created.id];
    if (!verified || verified.id !== created.id) {
      return {
        ok: false,
        target: 'library',
        error: 'Note write could not be verified in Library store.',
      };
    }

    return {
      ok: true,
      target: 'library',
      count: 1,
      itemIds: [verified.id],
      highlightId: verified.id,
      targetRoute: `/library?materialId=${verified.id}`,
      summary: `Saved "${verified.title}" to Library Notes`,
    };
  } catch (err) {
    return {
      ok: false,
      target: 'library',
      error: err instanceof Error ? err.message : 'Failed to save Library note.',
    };
  }
}

/**
 * 2. Save structured or extracted flashcards to Dexie `tool_collections`, sync `useToolsStore`,
 *    broadcast refresh to mounted hooks, and verify inserted IDs via readback.
 */
export async function saveToFlashcards(input: {
  deckTitle?: string;
  cards?: FlashcardInput[];
  rawMarkdown?: string;
  courseId?: string | null;
  workspaceId?: string | null;
  collectionId?: string;
}): Promise<SaveToLocusResult> {
  const deckTitle = sanitizeAIText(input.deckTitle ?? '').trim().slice(0, 80) || 'AI Flashcards';
  const sourceCards =
    input.cards && input.cards.length > 0
      ? input.cards
          .map((c) => sanitizeFlashcardRecord(c))
          .filter((c) => c.front.trim() && c.back.trim())
      : extractFlashcardsFromMarkdown(input.rawMarkdown ?? '', deckTitle);

  if (sourceCards.length === 0) {
    return {
      ok: false,
      target: 'flashcards',
      error: 'No valid flashcard pairs found to save.',
    };
  }

  try {
    const wsId = resolveSaveWorkspaceId(input.workspaceId);
    const cols = await migrateAndLoadToolCollections<{
      cards?: StoredFlashcardItem[];
    }>('flashcards', wsId, { cards: [] });

    const preferredId =
      input.collectionId ??
      loadActiveCollectionSelection('flashcards', wsId);
    const targetRecord =
      cols.find((c) => c.id === preferredId) ?? cols[0];

    const newCards: StoredFlashcardItem[] = sourceCards.map((c) => ({
      id: makeUid('fc'),
      deck: c.deck?.trim() || deckTitle,
      front: c.front.trim(),
      back: c.back.trim(),
      ...(c.hint ? { hint: c.hint.trim() } : {}),
      ...(c.tag ? { tag: c.tag.trim() } : {}),
      confidence: 'new',
    }));

    const now = Date.now();
    let recordToSave;
    let nextCards: StoredFlashcardItem[];

    if (targetRecord) {
      const current = parseCollectionPayload<{ cards?: StoredFlashcardItem[] }>(
        targetRecord,
        { cards: [] },
      );
      const prevCards = Array.isArray(current.cards) ? current.cards : [];
      nextCards = [...prevCards, ...newCards];
      recordToSave = {
        ...targetRecord,
        payloadJson: JSON.stringify({ ...current, cards: nextCards }),
        updatedAt: now,
      };
    } else {
      nextCards = newCards;
      recordToSave = {
        id: makeCollectionId('flashcards'),
        toolType: 'flashcards' as const,
        workspaceId: resolveToolWorkspaceId(wsId),
        name: deckTitle,
        universeScope: 'both' as const,
        payloadJson: JSON.stringify({ cards: nextCards }),
        createdAt: now,
        updatedAt: now,
      };
    }

    const savedRecord = await saveToolCollectionRecord(recordToSave);
    saveActiveCollectionSelection('flashcards', wsId, savedRecord.id);
    if (wsId !== 'all') {
      saveActiveCollectionSelection('flashcards', 'all', savedRecord.id);
    }
    syncCollectionPayloadToToolsStore('flashcards', savedRecord.workspaceId, {
      cards: nextCards,
    });

    // Readback verify from Dexie / fallback store
    const readBack = await getToolCollectionRecord(savedRecord.id);
    if (!readBack) {
      return {
        ok: false,
        target: 'flashcards',
        error: 'Flashcards collection record could not be read back from IndexedDB.',
      };
    }
    const readBackPayload = parseCollectionPayload<{
      cards?: StoredFlashcardItem[];
    }>(readBack, { cards: [] });
    const readBackIds = new Set(
      (readBackPayload.cards ?? []).map((c) => c.id),
    );
    const verifiedCount = newCards.filter((c) => readBackIds.has(c.id)).length;
    if (verifiedCount !== newCards.length) {
      return {
        ok: false,
        target: 'flashcards',
        error: `Verified only ${verifiedCount}/${newCards.length} flashcards in storage.`,
      };
    }

    return {
      ok: true,
      target: 'flashcards',
      count: newCards.length,
      itemIds: newCards.map((c) => c.id),
      collectionId: savedRecord.id,
      highlightId: savedRecord.id,
      targetRoute: '/tools?tool=flashcards',
      summary: `Saved ${newCards.length} flashcard${newCards.length === 1 ? '' : 's'} to ${deckTitle}`,
    };
  } catch (err) {
    return {
      ok: false,
      target: 'flashcards',
      error: err instanceof Error ? err.message : 'Failed to save flashcards.',
    };
  }
}

/**
 * 3. Save tasks to Tasks store (`useCommandStore`) and verify inserted IDs.
 */
export async function saveToTasks(input: {
  tasks?: TaskInput[];
  rawMarkdown?: string;
  workspaceId?: string | null;
  courseId?: string | null;
  fallbackTitle?: string;
}): Promise<SaveToLocusResult> {
  const candidates =
    input.tasks && input.tasks.length > 0
      ? input.tasks.filter((t) => t.title.trim())
      : extractTasksFromMarkdown(input.rawMarkdown ?? '', input.fallbackTitle);

  if (candidates.length === 0) {
    return {
      ok: false,
      target: 'tasks',
      error: 'No actionable tasks found to add.',
    };
  }

  try {
    const wsId = resolveSaveWorkspaceId(input.workspaceId);
    const cmd = useCommandStore.getState();
    const createdIds: string[] = [];

    for (const item of candidates.slice(0, 20)) {
      const notes =
        item.notes ||
        (item.subject ? `Subject: ${item.subject}` : null);
      const parsedDue =
        item.dueDate && !Number.isNaN(Date.parse(item.dueDate))
          ? new Date(item.dueDate).toISOString()
          : null;
      const created = await cmd.createTask({
        workspaceId: wsId,
        title: item.title.trim().slice(0, 180),
        priority: item.priority ?? 'medium',
        dueAt: parsedDue,
        notes,
        batchId: input.courseId ?? null,
      });
      if (created?.id) {
        createdIds.push(created.id);
      }
    }

    const latestById = useCommandStore.getState().tasksById;
    const verifiedIds = createdIds.filter((id) => Boolean(latestById[id]));
    if (verifiedIds.length === 0) {
      return {
        ok: false,
        target: 'tasks',
        error: 'Tasks could not be verified in Tasks store.',
      };
    }

    return {
      ok: true,
      target: 'tasks',
      count: verifiedIds.length,
      itemIds: verifiedIds,
      highlightId: verifiedIds[0],
      targetRoute: '/tasks',
      summary: `Added ${verifiedIds.length} task${verifiedIds.length === 1 ? '' : 's'} to Tasks`,
    };
  } catch (err) {
    return {
      ok: false,
      target: 'tasks',
      error: err instanceof Error ? err.message : 'Failed to save tasks.',
    };
  }
}

/**
 * 4. Save topic into Revision Queue (`useBatchStore`) and verify inserted record.
 */
export async function saveToRevision(input: {
  topic: string;
  notes?: string;
  courseId?: string | null;
  dueDate?: string;
  workspaceId?: string | null;
}): Promise<SaveToLocusResult> {
  const topic = input.topic.trim().slice(0, 140);
  if (!topic) {
    return {
      ok: false,
      target: 'revision',
      error: 'Revision topic cannot be empty.',
    };
  }

  try {
    const wsId = resolveSaveWorkspaceId(input.workspaceId);
    const excerptParts = [
      input.dueDate ? `Target review: ${input.dueDate}` : '',
      input.notes?.replace(/[#*`]/g, '').trim() ?? '',
    ].filter(Boolean);

    const created = await useBatchStore.getState().addManualRevisionItem({
      title: topic,
      excerpt: excerptParts.join(' · ').slice(0, 260) || undefined,
      deepLink: input.courseId ? `/batches/${input.courseId}/overview` : '/revision',
      sourceType: 'manual',
      workspaceIds: [wsId],
      priority: 'high',
    });

    if (!created) {
      return {
        ok: false,
        target: 'revision',
        error: 'Revision store rejected the item.',
      };
    }

    const exists = useBatchStore
      .getState()
      .revisionQueue.some((r) => r.id === created.id);
    if (!exists) {
      return {
        ok: false,
        target: 'revision',
        error: 'Revision item write could not be verified.',
      };
    }

    return {
      ok: true,
      target: 'revision',
      count: 1,
      itemIds: [created.id],
      highlightId: created.id,
      targetRoute: '/revision',
      summary: `Saved "${created.title}" to Revision Queue`,
    };
  } catch (err) {
    return {
      ok: false,
      target: 'revision',
      error: err instanceof Error ? err.message : 'Failed to save to Revision Queue.',
    };
  }
}

/**
 * 5. Save sticky note to Sticky Wall storage, notify active board, and readback-verify.
 */
export async function saveToStickyWall(input: {
  content: string;
  color?: StickyPaperColor;
  pinned?: boolean;
  fontFamily?: StickyFontId;
  workspaceId?: string | null;
  userId?: string | null;
}): Promise<SaveToLocusResult> {
  const text = input.content.trim();
  if (!text) {
    return {
      ok: false,
      target: 'sticky-walls',
      error: 'Sticky note content is empty.',
    };
  }
  if (typeof window === 'undefined') {
    return {
      ok: false,
      target: 'sticky-walls',
      error: 'Sticky Wall storage requires a browser environment.',
    };
  }

  try {
    const wsId = resolveSaveWorkspaceId(input.workspaceId);
    const uid =
      input.userId ||
      useAuthStore.getState().user?.id ||
      'guest_default';
    const { notesKey } = getStickyStorageKeys(uid, wsId);
    const existing = safeJsonParse<WallStickyNote[]>(
      window.localStorage.getItem(notesKey),
      [],
    );

    const newNote: WallStickyNote = {
      id: makeUid('sticky'),
      text: text.slice(0, 800),
      color: input.color ?? 'yellow',
      x: 72 + (existing.length % 4) * 240,
      y: 64 + Math.floor(existing.length / 4) * 210,
      priority: input.color === 'pink' ? 'High' : 'Medium',
      pinned: input.pinned ?? true,
      fontFamily: input.fontFamily ?? 'sans',
      zIndex: Math.max(14, ...existing.map((n) => n.zIndex || 10)) + 1,
      rotation: ((existing.length % 5) - 2) * 1.4,
      createdAt: Date.now(),
    };

    const next = [...existing, newNote];
    window.localStorage.setItem(notesKey, JSON.stringify(next));
    dispatchStickyWallChange();
    await emitLumiBridge('sticky:refresh', {});

    const verifiedList = safeJsonParse<WallStickyNote[]>(
      window.localStorage.getItem(notesKey),
      [],
    );
    if (!verifiedList.some((n) => n.id === newNote.id)) {
      return {
        ok: false,
        target: 'sticky-walls',
        error: 'Sticky note could not be verified in storage.',
      };
    }

    return {
      ok: true,
      target: 'sticky-walls',
      count: 1,
      itemIds: [newNote.id],
      highlightId: newNote.id,
      notesKey,
      targetRoute: '/sticky-walls',
      summary: 'Pinned note to Sticky Wall',
    };
  } catch (err) {
    return {
      ok: false,
      target: 'sticky-walls',
      error: err instanceof Error ? err.message : 'Failed to save sticky note.',
    };
  }
}

/**
 * 6. Save schedule block to Study Planner (`useScheduleStore`) and verify inserted ID.
 */
export function normalizePlannerDateInput(raw?: string): string {
  const today = toLocalIsoDate();
  if (!raw || typeof raw !== 'string') return today;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'today') return today;
  if (trimmed === 'tomorrow') {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalIsoDate(d);
  }
  const isoMatch = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(raw.trim());
  if (!Number.isNaN(parsed.getTime())) return toLocalIsoDate(parsed);
  return today;
}

export function normalizePlannerTimeInput(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    const h = Number(match24[1]);
    const m = Number(match24[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  const match12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (match12) {
    let h = Number(match12[1]);
    const m = Number(match12[2] ?? '0');
    const meridiem = match12[3];
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (meridiem === 'pm' && h < 12) h += 12;
      if (meridiem === 'am' && h === 12) h = 0;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  return null;
}

export function addMinutesToHHMM(hhmm: string, deltaMins: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = Math.min(23 * 60 + 59, Math.max(0, (h || 0) * 60 + (m || 0) + deltaMins));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export async function saveToPlannerBlock(input: {
  title: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  durationMins?: number;
  subject?: string;
  workspaceId?: string | null;
}): Promise<SaveToLocusResult> {
  const title = input.title.trim().slice(0, 120);
  if (!title) {
    return {
      ok: false,
      target: 'planner',
      error: 'Planner block title is empty.',
    };
  }

  const date = normalizePlannerDateInput(input.date);
  const startTime = normalizePlannerTimeInput(input.startTime) ?? '18:00';
  const durationMins =
    typeof input.durationMins === 'number' && Number.isFinite(input.durationMins) && input.durationMins >= 10
      ? Math.min(480, Math.round(input.durationMins))
      : 60;
  const hasExplicitEnd = Boolean(input.endTime && input.endTime.trim());
  const parsedEnd = normalizePlannerTimeInput(input.endTime);
  if (hasExplicitEnd && (!parsedEnd || parsedEnd <= startTime)) {
    return {
      ok: false,
      target: 'planner',
      error: 'Planner end time must be after start time.',
    };
  }
  const endTime = parsedEnd ?? addMinutesToHHMM(startTime, durationMins);

  if (startTime >= endTime) {
    return {
      ok: false,
      target: 'planner',
      error: 'Planner end time must be after start time.',
    };
  }

  try {
    const wsId = resolveSaveWorkspaceId(input.workspaceId);
    const block = useScheduleStore.getState().addBlock({
      title,
      workspaceId: wsId,
      subjectTag: input.subject?.trim() || 'Deep Focus',
      recurrence: 'one-time',
      date,
      daysOfWeek: [],
      startTime,
      endTime,
      linkedCountdownId: null,
      alarmChime: false,
      autoEnterStudyMode: false,
    });

    const verified = useScheduleStore
      .getState()
      .blocks.some((b) => b.id === block.id);
    if (!verified) {
      return {
        ok: false,
        target: 'planner',
        error: 'Planner block could not be verified in schedule store.',
      };
    }

    return {
      ok: true,
      target: 'planner',
      count: 1,
      itemIds: [block.id],
      highlightId: block.id,
      targetRoute: '/planner',
      summary: `Scheduled "${block.title}" (${startTime}–${endTime})`,
    };
  } catch (err) {
    return {
      ok: false,
      target: 'planner',
      error: err instanceof Error ? err.message : 'Failed to save planner block.',
    };
  }
}

/**
 * 7. Save generated MCQs to Quiz Builder (`tool_collections` + `useToolsStore`) and verify.
 */
export async function saveToQuizzes(input: {
  quizTitle?: string;
  questions?: QuizQuestionInput[];
  rawMarkdown?: string;
  workspaceId?: string | null;
}): Promise<SaveToLocusResult> {
  const sourceQuestions =
    input.questions && input.questions.length > 0
      ? input.questions
      : extractQuizzesFromMarkdown(input.rawMarkdown ?? '');

  if (sourceQuestions.length === 0) {
    return {
      ok: false,
      target: 'quizzes',
      error: 'No valid multiple-choice questions found to save.',
    };
  }

  try {
    const wsId = resolveSaveWorkspaceId(input.workspaceId);
    const cols = await migrateAndLoadToolCollections<{
      questions?: Array<QuizQuestionInput & { id: string }>;
    }>('quizzes', wsId, { questions: [] });
    const preferredId = loadActiveCollectionSelection('quizzes', wsId);
    const targetRecord = cols.find((c) => c.id === preferredId) ?? cols[0];

    const newQuestions = sourceQuestions.map((q) => ({
      id: makeUid('q'),
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
    }));

    const now = Date.now();
    const current = targetRecord
      ? parseCollectionPayload<{
          questions?: Array<QuizQuestionInput & { id: string }>;
        }>(targetRecord, { questions: [] })
      : { questions: [] };
    const nextQuestions = [...(current.questions ?? []), ...newQuestions];

    const savedRecord = await saveToolCollectionRecord(
      targetRecord
        ? {
            ...targetRecord,
            payloadJson: JSON.stringify({ ...current, questions: nextQuestions }),
            updatedAt: now,
          }
        : {
            id: makeCollectionId('quizzes'),
            toolType: 'quizzes',
            workspaceId: resolveToolWorkspaceId(wsId),
            name: input.quizTitle?.trim() || 'AI Practice Quiz',
            universeScope: 'both',
            payloadJson: JSON.stringify({ questions: nextQuestions }),
            createdAt: now,
            updatedAt: now,
          },
    );
    saveActiveCollectionSelection('quizzes', wsId, savedRecord.id);
    syncCollectionPayloadToToolsStore('quizzes', savedRecord.workspaceId, {
      questions: nextQuestions,
    } as unknown as Json);

    const readBack = await getToolCollectionRecord(savedRecord.id);
    const verified = parseCollectionPayload<{
      questions?: Array<{ id: string }>;
    }>(readBack, { questions: [] });
    const ids = new Set((verified.questions ?? []).map((q) => q.id));
    if (!newQuestions.every((q) => ids.has(q.id))) {
      return {
        ok: false,
        target: 'quizzes',
        error: 'Quiz questions could not be verified in IndexedDB.',
      };
    }

    return {
      ok: true,
      target: 'quizzes',
      count: newQuestions.length,
      itemIds: newQuestions.map((q) => q.id),
      collectionId: savedRecord.id,
      highlightId: savedRecord.id,
      targetRoute: '/tools?tool=quizzes',
      summary: `Saved ${newQuestions.length} quiz question${newQuestions.length === 1 ? '' : 's'} to Quiz Builder`,
    };
  } catch (err) {
    return {
      ok: false,
      target: 'quizzes',
      error: err instanceof Error ? err.message : 'Failed to save quiz.',
    };
  }
}

interface StoredMindNode {
  id: string;
  label: string;
  parentId: string | null;
  x: number;
  y: number;
}

/**
 * 8. Insert generated branch nodes into the active Mind Map and readback-verify.
 */
export async function saveToMindMapNodes(input: {
  rootTopic?: string;
  labels?: string[];
  rawMarkdown?: string;
  workspaceId?: string | null;
  collectionId?: string;
}): Promise<SaveToLocusResult> {
  const labels =
    input.labels && input.labels.length > 0
      ? input.labels.map((l) => l.trim()).filter(Boolean)
      : extractMindMapLabels(input.rawMarkdown ?? '');

  if (labels.length === 0) {
    return {
      ok: false,
      target: 'mindmaps',
      error: 'No mind map branch nodes found to insert.',
    };
  }

  try {
    const wsId = resolveSaveWorkspaceId(input.workspaceId);
    const cols = await migrateAndLoadToolCollections<{ nodes?: StoredMindNode[] }>(
      'mindmaps',
      wsId,
      {
        nodes: [
          {
            id: 'n-root',
            label: input.rootTopic?.trim() || 'Core Topic',
            parentId: null,
            x: 380,
            y: 185,
          },
        ],
      },
    );
    const preferredId =
      input.collectionId ?? loadActiveCollectionSelection('mindmaps', wsId);
    const targetRecord = cols.find((c) => c.id === preferredId) ?? cols[0];
    const current = parseCollectionPayload<{ nodes?: StoredMindNode[] }>(
      targetRecord,
      { nodes: [] },
    );
    const existingNodes = Array.isArray(current.nodes) ? [...current.nodes] : [];

    let anchorNode =
      existingNodes.find((n) => n.parentId === null) ?? existingNodes[0];
    if (!anchorNode) {
      anchorNode = {
        id: makeUid('n-root'),
        label: input.rootTopic?.trim() || 'Concept Map',
        parentId: null,
        x: 380,
        y: 185,
      };
      existingNodes.push(anchorNode);
    }

    const baseAngleOffset = existingNodes.length * 0.45;
    const inserted: StoredMindNode[] = labels.slice(0, 12).map((label, idx) => {
      const angle = baseAngleOffset + (idx / Math.max(1, labels.length)) * Math.PI * 2;
      const radius = 180 + (idx % 2) * 48;
      return {
        id: makeUid('mn'),
        label: label.slice(0, 72),
        parentId: anchorNode.id,
        x: Math.round(anchorNode.x + Math.cos(angle) * radius),
        y: Math.round(anchorNode.y + Math.sin(angle) * radius),
      };
    });

    const nextNodes = [...existingNodes, ...inserted];
    const now = Date.now();
    const savedRecord = await saveToolCollectionRecord(
      targetRecord
        ? {
            ...targetRecord,
            payloadJson: JSON.stringify({ ...current, nodes: nextNodes }),
            updatedAt: now,
          }
        : {
            id: makeCollectionId('mindmaps'),
            toolType: 'mindmaps',
            workspaceId: resolveToolWorkspaceId(wsId),
            name: input.rootTopic?.trim() || 'AI Mind Map',
            universeScope: 'both',
            payloadJson: JSON.stringify({ nodes: nextNodes }),
            createdAt: now,
            updatedAt: now,
          },
    );

    saveActiveCollectionSelection('mindmaps', wsId, savedRecord.id);
    syncCollectionPayloadToToolsStore('mindmaps', savedRecord.workspaceId, {
      nodes: nextNodes,
    } as unknown as Json);

    const readBack = await getToolCollectionRecord(savedRecord.id);
    const readBackNodes = parseCollectionPayload<{ nodes?: StoredMindNode[] }>(
      readBack,
      { nodes: [] },
    ).nodes ?? [];
    const readBackIds = new Set(readBackNodes.map((n) => n.id));
    if (!inserted.every((n) => readBackIds.has(n.id))) {
      return {
        ok: false,
        target: 'mindmaps',
        error: 'Inserted mind map nodes could not be verified.',
      };
    }

    return {
      ok: true,
      target: 'mindmaps',
      count: inserted.length,
      itemIds: inserted.map((n) => n.id),
      collectionId: savedRecord.id,
      highlightId: savedRecord.id,
      targetRoute: '/tools?tool=mindmaps',
      summary: `Added ${inserted.length} node${inserted.length === 1 ? '' : 's'} to Mind Map`,
    };
  } catch (err) {
    return {
      ok: false,
      target: 'mindmaps',
      error: err instanceof Error ? err.message : 'Failed to insert mind map nodes.',
    };
  }
}

/**
 * Displays an Apple toast for any `SaveToLocusResult`, including a `[View]` button on success
 * and the exact real error reason on failure.
 */
export function toastSaveToLocusResult(
  result: SaveToLocusResult,
  navigate?: (path: string) => void | Promise<void>,
): SaveToLocusResult {
  if (!result.ok) {
    pushSmartToast(result.error, 'error');
    return result;
  }

  pushSmartToast(result.summary, 'success', {
    actionLabel: 'View',
    onAction: () => {
      prepareRoute(result.targetRoute);
      if (navigate) {
        void navigate(result.targetRoute);
      } else if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('locus:navigate', {
            detail: { path: result.targetRoute },
          }),
        );
      }
      if (result.highlightId && typeof window !== 'undefined') {
        window.setTimeout(() => {
          highlightLumiTarget(result.highlightId!);
        }, 260);
      }
    },
  });

  return result;
}
