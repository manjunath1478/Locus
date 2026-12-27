import {
  extractFlashcardsFromMarkdown,
  extractQuizzesFromMarkdown,
  saveToFlashcards,
  saveToLibraryNote,
  saveToQuizzes,
  saveToRevision,
  saveToTasks,
} from '@/lib/ai/saveToLocusTools';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useToolsStore } from '@/stores/useToolsStore';
import type { LocusContextItem } from './types';

interface FlashcardRecord {
  id: string;
  deck: string;
  front: string;
  back: string;
  confidence: 'new' | 'hard' | 'good' | 'easy';
}

interface QuizQuestionRecord {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}

interface FormulaRecord {
  id: string;
  subject: string;
  title: string;
  expression: string;
  note: string;
}

function resolveWorkspaceId(workspaceId: string): string {
  return !workspaceId || workspaceId === 'all' ? 'ws-exam' : workspaceId;
}

/**
 * Collects attachable LOCUS items (Notes, Formula Sheets, Flashcard Decks,
 * Task Lists, and Batchify Video Notes) from local stores for the @LOCUS popover.
 */
export function collectLocusContextItems(workspaceId: string): LocusContextItem[] {
  const ws = workspaceId || 'all';
  const items: LocusContextItem[] = [];

  // 1. Notes Studio materials & Library PDFs
  const lib = useLibraryStore.getState();
  for (const id of lib.materialOrder) {
    const mat = lib.materialsById[id];
    if (!mat) continue;
    if (ws !== 'all' && !mat.workspace_ids.includes(ws)) continue;
    if (mat.file_type === 'note' && mat.content_md?.trim()) {
      items.push({
        id: `ctx-note-${mat.id}`,
        kind: 'note',
        title: mat.title,
        subtitle: 'Notes Studio',
        content: mat.content_md.trim().slice(0, 8000),
      });
    } else if (mat.file_type === 'pdf') {
      items.push({
        id: `ctx-pdf-${mat.id}`,
        kind: 'pdf',
        title: mat.title,
        subtitle: 'Library PDF · Extracts text on attach',
        content: mat.content_md?.trim().slice(0, 4000) || `PDF Document: ${mat.title}`,
        materialId: mat.id,
      });
    }
  }

  // 2. Formula Sheets
  const tools = useToolsStore.getState();
  const resolvedWs = resolveWorkspaceId(ws);
  const formulasPayload = tools.getToolPayload<{ formulas?: FormulaRecord[] }>(
    resolvedWs,
    'formulas',
    { formulas: [] },
  );
  if (Array.isArray(formulasPayload?.formulas) && formulasPayload.formulas.length > 0) {
    const formatted = formulasPayload.formulas
      .map((f) => `- **${f.title}** (${f.subject}): \`${f.expression}\` — ${f.note}`)
      .join('\n');
    items.push({
      id: `ctx-formulas-${resolvedWs}`,
      kind: 'formula',
      title: `Formula Sheet (${formulasPayload.formulas.length} formulas)`,
      subtitle: 'Tools Lab · Formula Sheets',
      content: formatted,
    });
  }

  // 3. Flashcard Decks (grouped by deck name)
  const flashcardsPayload = tools.getToolPayload<{ cards?: FlashcardRecord[] }>(
    resolvedWs,
    'flashcards',
    { cards: [] },
  );
  if (Array.isArray(flashcardsPayload?.cards) && flashcardsPayload.cards.length > 0) {
    const byDeck = new Map<string, FlashcardRecord[]>();
    for (const c of flashcardsPayload.cards) {
      const key = c.deck || 'General';
      byDeck.set(key, [...(byDeck.get(key) ?? []), c]);
    }
    for (const [deck, cards] of byDeck.entries()) {
      items.push({
        id: `ctx-deck-${deck}`,
        kind: 'flashcards',
        title: `${deck} Deck (${cards.length} cards)`,
        subtitle: 'Tools Lab · Flashcards',
        content: cards
          .slice(0, 30)
          .map((c, i) => `${i + 1}. Q: ${c.front}\n   A: ${c.back}`)
          .join('\n'),
      });
    }
  }

  // 4. Tasks List
  const cmd = useCommandStore.getState();
  const activeTasks = cmd.taskOrder
    .map((id) => cmd.tasksById[id])
    .filter((t): t is NonNullable<typeof t> => {
      if (!t) return false;
      if (ws !== 'all' && t.workspace_id !== ws) return false;
      return !t.is_done;
    });
  if (activeTasks.length > 0) {
    items.push({
      id: `ctx-tasks-${resolvedWs}`,
      kind: 'tasks',
      title: `Active Tasks (${activeTasks.length} open)`,
      subtitle: 'Tasks & Deadlines',
      content: activeTasks
        .slice(0, 25)
        .map(
          (t) =>
            `- [${t.priority.toUpperCase()}] ${t.title}${t.due_at ? ` (Due: ${t.due_at.slice(0, 10)})` : ''}`,
        )
        .join('\n'),
    });
  }

  // 5. Batchify Video Notes
  const batchState = useBatchStore.getState();
  const allVideoNotes = Object.values(batchState.notesByVideo).flat();
  const filteredNotes = allVideoNotes.filter(
    (n) => ws === 'all' || n.workspace_ids.includes(ws),
  );
  if (filteredNotes.length > 0) {
    items.push({
      id: `ctx-vnotes-${resolvedWs}`,
      kind: 'video_note',
      title: `Batchify Lecture Notes (${filteredNotes.length} pins)`,
      subtitle: 'Batchify Video Notes',
      content: filteredNotes
        .slice(0, 20)
        .map((n) => `- [${Math.floor(n.timestamp_sec / 60)}:${String(n.timestamp_sec % 60).padStart(2, '0')}] ${n.content_md}`)
        .join('\n'),
    });
  }

  return items;
}

/**
 * 1. Save AI Reply -> Notes Studio (Verified via unified bridge)
 */
export async function saveReplyToNotesStudio(
  workspaceId: string,
  title: string,
  markdown: string,
): Promise<{ title: string; targetRoute: string; itemIds: string[] }> {
  const res = await saveToLibraryNote({
    workspaceId: resolveWorkspaceId(workspaceId),
    title,
    content: markdown,
  });
  if (!res.ok) throw new Error(res.error);
  return { title: res.summary.replace(/^Saved "(.+)" to Library Notes$/, '$1') || title, targetRoute: res.targetRoute, itemIds: res.itemIds };
}

/**
 * Extract Q&A pairs from free-form markdown/JSON for Flashcards push.
 */
export function extractFlashcardsFromReply(
  replyText: string,
  fallbackDeck: string,
): FlashcardRecord[] {
  return extractFlashcardsFromMarkdown(replyText, fallbackDeck).map((c, idx) => ({
    id: `fc-pg-${Date.now().toString(36)}-${idx}`,
    deck: c.deck || fallbackDeck,
    front: c.front,
    back: c.back,
    confidence: 'new',
  }));
}

/**
 * 2. Push AI Reply -> Flashcards (Verified Dexie + Store sync)
 */
export async function pushReplyToFlashcards(
  workspaceId: string,
  replyText: string,
  fallbackDeck = 'AI Playground',
): Promise<{ count: number; targetRoute: string; itemIds: string[] }> {
  const res = await saveToFlashcards({
    workspaceId: resolveWorkspaceId(workspaceId),
    deckTitle: fallbackDeck,
    rawMarkdown: replyText,
  });
  if (!res.ok) throw new Error(res.error);
  return { count: res.count, targetRoute: res.targetRoute, itemIds: res.itemIds };
}

/**
 * Extract MCQs from structured JSON or numbered A/B/C/D markdown.
 */
export function extractQuizFromReply(replyText: string): QuizQuestionRecord[] {
  return extractQuizzesFromMarkdown(replyText).map((q, idx) => ({
    id: `q-pg-${Date.now().toString(36)}-${idx}`,
    prompt: q.prompt,
    options: q.options,
    correctIndex: q.correctIndex,
  }));
}

/**
 * 3. Create Practice Quiz -> Quiz Builder (Verified Dexie + Store sync)
 */
export async function createQuizFromReply(
  workspaceId: string,
  replyText: string,
): Promise<{ count: number; targetRoute: string }> {
  const res = await saveToQuizzes({
    workspaceId: resolveWorkspaceId(workspaceId),
    rawMarkdown: replyText,
  });
  if (!res.ok) return { count: 0, targetRoute: '/tools?tool=quizzes' };
  return { count: res.count, targetRoute: res.targetRoute };
}

/**
 * 4. Add to Tasks OR Exam Revision Queue (Verified store writes)
 */
export async function addReplyToTasks(
  workspaceId: string,
  replyText: string,
  fallbackTitle: string,
): Promise<{ count: number; targetRoute: string; itemIds: string[] }> {
  const res = await saveToTasks({
    workspaceId: resolveWorkspaceId(workspaceId),
    rawMarkdown: replyText,
    fallbackTitle,
  });
  if (!res.ok) throw new Error(res.error);
  return { count: res.count, targetRoute: res.targetRoute, itemIds: res.itemIds };
}

export async function addReplyToRevisionQueue(
  workspaceId: string,
  title: string,
  replyText: string,
): Promise<{ title: string; targetRoute: string; itemIds: string[] }> {
  const cleanTitle = title.trim().slice(0, 110) || 'AI Playground Revision Checkpoint';
  const res = await saveToRevision({
    workspaceId: resolveWorkspaceId(workspaceId),
    topic: cleanTitle,
    notes: replyText,
  });
  if (!res.ok) throw new Error(res.error);
  return { title: cleanTitle, targetRoute: res.targetRoute, itemIds: res.itemIds };
}
