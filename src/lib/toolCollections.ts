import {
  deleteToolCollection,
  getToolCollection,
  listAllToolCollectionsForType,
  listToolCollectionsForWorkspace,
  saveToolCollection,
  type ToolCollectionRecord,
} from '@/lib/dexie';
import type { UniverseScope } from '@/features/universe/universeUtils';
import { useToolsStore } from '@/stores/useToolsStore';
import type { Json, ToolType } from '@/types/database';
import {
  buildExportFilename,
  sanitizeWorkspaceSlug,
  triggerTextDownload,
  type SmartImportModuleId,
} from '@/utils/smartImportParser';

export interface ToolCollectionMeta {
  singular: string;
  plural: string;
  defaultName: string;
}

export const TOOL_COLLECTION_META: Record<ToolType, ToolCollectionMeta> = {
  flashcards: { singular: 'Deck', plural: 'Decks', defaultName: 'Default' },
  formulas: { singular: 'Sheet', plural: 'Sheets', defaultName: 'Default' },
  quizzes: { singular: 'Quiz', plural: 'Quizzes', defaultName: 'Default' },
  planner: { singular: 'Plan', plural: 'Plans', defaultName: 'Default' },
  goals: { singular: 'Goal Board', plural: 'Goal Boards', defaultName: 'Default' },
  mindmaps: { singular: 'Mind Map', plural: 'Mind Maps', defaultName: 'Default' },
  whiteboard: { singular: 'Board', plural: 'Boards', defaultName: 'Main Canvas' },
  habits: { singular: 'Habit Board', plural: 'Habit Boards', defaultName: 'Daily Rituals' },
};

export const ACTIVE_COLLECTION_KEY = 'locus_active_tool_collection_v1';
export const TOOL_COLLECTIONS_CHANGED_EVENT = 'locus:tool-collections-changed';
const memoryFallbackCollections = new Map<string, ToolCollectionRecord>();

export interface ToolCollectionsChangedDetail {
  toolType: ToolType;
  workspaceId: string;
  collectionId?: string;
}

export function dispatchToolCollectionsChanged(
  detail: ToolCollectionsChangedDetail,
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<ToolCollectionsChangedDetail>(
      TOOL_COLLECTIONS_CHANGED_EVENT,
      { detail },
    ),
  );
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

export function resolveToolWorkspaceId(workspaceId: string): string {
  return workspaceId === 'all' ? 'ws-exam' : workspaceId;
}

export function loadActiveCollectionSelection(
  toolType: ToolType,
  workspaceId: string,
): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_COLLECTION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed[`${workspaceId}::${toolType}`] ?? null;
  } catch {
    return null;
  }
}

export function saveActiveCollectionSelection(
  toolType: ToolType,
  workspaceId: string,
  collectionId: string,
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(ACTIVE_COLLECTION_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    parsed[`${workspaceId}::${toolType}`] = collectionId;
    window.localStorage.setItem(ACTIVE_COLLECTION_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

export function parseCollectionPayload<T>(record: ToolCollectionRecord | null | undefined, fallback: T): T {
  if (!record?.payloadJson) return fallback;
  try {
    return JSON.parse(record.payloadJson) as T;
  } catch {
    return fallback;
  }
}

export function getCollectionItemCount(toolType: ToolType, payloadJson: string): number {
  try {
    const obj = JSON.parse(payloadJson) as Record<string, unknown>;
    if (!obj || typeof obj !== 'object') return 0;
    switch (toolType) {
      case 'flashcards':
        return Array.isArray(obj.cards) ? obj.cards.length : 0;
      case 'formulas':
        return Array.isArray(obj.formulas) ? obj.formulas.length : 0;
      case 'quizzes':
        return Array.isArray(obj.questions) ? obj.questions.length : 0;
      case 'planner':
        return Array.isArray(obj.blocks) ? obj.blocks.length : 0;
      case 'goals':
        return Array.isArray(obj.goals) ? obj.goals.length : 0;
      case 'mindmaps':
        return Array.isArray(obj.nodes) ? obj.nodes.length : 0;
      case 'habits':
        return Array.isArray(obj.habits) ? obj.habits.length : 0;
      case 'whiteboard': {
if(Array.isArray(obj.excalidrawElements))return obj.excalidrawElements.filter(el=>!el.isDeleted).length;
        const s = Array.isArray(obj.strokes) ? obj.strokes.length : 0;
        const b = Array.isArray(obj.boxes) ? obj.boxes.length : 0;
        return s + b + (obj.backgroundImage ? 1 : 0);
      }
    }
  } catch {
    return 0;
  }
}

export function buildDuplicateCollectionName(
  sourceName: string,
  existingNames: string[],
): string {
  const lowerSet = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const base = sourceName.replace(/\s*\(Copy(?:\s+\d+)?\)$/i, '').trim() || 'Untitled';
  const candidate1 = `${base} (Copy)`;
  if (!lowerSet.has(candidate1.toLowerCase())) return candidate1;
  let n = 2;
  while (lowerSet.has(`${base} (Copy ${n})`.toLowerCase())) {
    n += 1;
  }
  return `${base} (Copy ${n})`;
}

export function makeCollectionId(toolType: ToolType): string {
  return `tc-${toolType}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function putRecord(record: ToolCollectionRecord): Promise<ToolCollectionRecord> {
  if (!hasIndexedDb()) {
    memoryFallbackCollections.set(record.id, record);
    return record;
  }
  return saveToolCollection(record);
}

async function listRecordsForWorkspace(
  toolType: ToolType,
  workspaceId: string,
): Promise<ToolCollectionRecord[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryFallbackCollections.values())
      .filter((r) => r.toolType === toolType && r.workspaceId === workspaceId)
      .sort((a, b) => a.createdAt - b.createdAt);
  }
  return listToolCollectionsForWorkspace(toolType, workspaceId);
}

async function listAllRecordsForType(toolType: ToolType): Promise<ToolCollectionRecord[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryFallbackCollections.values())
      .filter((r) => r.toolType === toolType)
      .sort((a, b) => a.createdAt - b.createdAt);
  }
  return listAllToolCollectionsForType(toolType);
}

export async function getToolCollectionRecord(
  id: string,
): Promise<ToolCollectionRecord | null> {
  if (!hasIndexedDb()) {
    return memoryFallbackCollections.get(id) ?? null;
  }
  const found = await getToolCollection(id);
  return found ?? null;
}

export async function removeToolCollectionRecord(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    memoryFallbackCollections.delete(id);
    return;
  }
  await deleteToolCollection(id);
}

export async function saveToolCollectionRecord(
  record: ToolCollectionRecord,
): Promise<ToolCollectionRecord> {
  const saved = await putRecord(record);
  dispatchToolCollectionsChanged({
    toolType: saved.toolType,
    workspaceId: saved.workspaceId,
    collectionId: saved.id,
  });
  return saved;
}

/**
 * Loads Dexie collections for (toolType, workspaceId). If none exist yet for the
 * target workspace, automatically migrates any pre-existing flat items from
 * `useToolsStore` into a `"Default"` collection (or seeds with `starterPayload`)
 * so zero existing user data is ever lost.
 */
export async function migrateAndLoadToolCollections<T>(
  toolType: ToolType,
  workspaceId: string,
  starterPayload: T,
): Promise<ToolCollectionRecord[]> {
  if (workspaceId === 'all') {
    const allExisting = await listAllRecordsForType(toolType);
    if (allExisting.length > 0) {
      return allExisting;
    }
    // Migrate default workspace first if no collections exist anywhere yet
    return migrateAndLoadToolCollections(toolType, 'ws-exam', starterPayload);
  }

  const existing = await listRecordsForWorkspace(toolType, workspaceId);
  if (existing.length > 0) {
    return existing;
  }

  const now = Date.now();
  const legacyRaw =
    useToolsStore.getState().payloadsByKey[`${workspaceId}::${toolType}`];

  // Special migration for Whiteboard legacy multi-board format
  if (
    toolType === 'whiteboard' &&
    legacyRaw &&
    typeof legacyRaw === 'object' &&
    !Array.isArray(legacyRaw) &&
    Array.isArray((legacyRaw as Record<string, unknown>).boards) &&
    ((legacyRaw as Record<string, unknown>).boards as unknown[]).length > 0
  ) {
    const legacyBoards = (legacyRaw as {
      boards: Array<{
        id?: string;
        name?: string;
        universeScope?: UniverseScope;
        strokes?: unknown[];
        backgroundImage?: string | null;
        boxes?: unknown[];
        arrows?: unknown[];
      }>;
    }).boards;
    const migrated: ToolCollectionRecord[] = [];
    for (let i = 0; i < legacyBoards.length; i += 1) {
      const b = legacyBoards[i]!;
      const boardPayload = {
        strokes: Array.isArray(b.strokes) ? b.strokes : [],
        backgroundImage: b.backgroundImage ?? null,
        boxes: Array.isArray(b.boxes) ? b.boxes : [],
        arrows: Array.isArray(b.arrows) ? b.arrows : [],
      };
      const rec: ToolCollectionRecord = {
        id: b.id ? `tc-wb-${workspaceId}-${b.id}` : makeCollectionId('whiteboard'),
        toolType: 'whiteboard',
        workspaceId,
        name: b.name?.trim() || (i === 0 ? 'Main Canvas' : `Board ${i + 1}`),
        universeScope: b.universeScope ?? 'both',
        payloadJson: JSON.stringify(boardPayload),
        createdAt: now + i,
        updatedAt: now + i,
      };
      await putRecord(rec);
      migrated.push(rec);
    }
    return migrated;
  }

  const hasLegacy = legacyRaw !== undefined && legacyRaw !== null;
  const initialPayload = hasLegacy ? legacyRaw : starterPayload;

  const defaultRecord: ToolCollectionRecord = {
    id: `tc-${toolType}-${workspaceId}-default`,
    toolType,
    workspaceId,
    name: TOOL_COLLECTION_META[toolType].defaultName,
    universeScope: 'both',
    payloadJson: JSON.stringify(initialPayload),
    createdAt: now,
    updatedAt: now,
  };

  await putRecord(defaultRecord);
  return [defaultRecord];
}

/**
 * Keeps `useToolsStore` in sync with the active collection so Hub counters
 * (`Tools.tsx`, `Dashboard.tsx`) remain accurate.
 */
export function syncCollectionPayloadToToolsStore(
  toolType: ToolType,
  workspaceId: string,
  payload: unknown,
): void {
  const resolvedWs = resolveToolWorkspaceId(workspaceId);
  void useToolsStore
    .getState()
    .saveToolPayload(resolvedWs, toolType, payload as Json);
}

/**
 * Used by `saveToLocusTools.ts` & `locusBridge.ts` when AI tools push flashcards,
 * quizzes, or formulas so Dexie's active/Default collection is initialized if needed,
 * updated, persisted, and broadcast to mounted views.
 */
export async function appendItemsToDexieCollection(
  toolType: 'flashcards' | 'quizzes' | 'formulas',
  workspaceId: string,
  itemsKey: 'cards' | 'questions' | 'formulas',
  newItems: unknown[],
): Promise<ToolCollectionRecord | null> {
  if (newItems.length === 0) return null;
  const resolvedWs = resolveToolWorkspaceId(workspaceId);
  const existingCols = await migrateAndLoadToolCollections<Record<string, unknown>>(
    toolType,
    resolvedWs,
    { [itemsKey]: [] },
  );
  const activeId = loadActiveCollectionSelection(toolType, workspaceId) ??
    loadActiveCollectionSelection(toolType, resolvedWs);
  const target =
    existingCols.find((c) => c.id === activeId) ?? existingCols[0];
  if (!target) return null;
  try {
    const parsed = JSON.parse(target.payloadJson) as Record<string, unknown>;
    const prevList = Array.isArray(parsed?.[itemsKey]) ? parsed[itemsKey] : [];
    const nextPayload = {
      ...parsed,
      [itemsKey]: [...prevList, ...newItems],
    };
    const updated = await saveToolCollectionRecord({
      ...target,
      payloadJson: JSON.stringify(nextPayload),
      updatedAt: Date.now(),
    });
    saveActiveCollectionSelection(toolType, resolvedWs, updated.id);
    syncCollectionPayloadToToolsStore(toolType, resolvedWs, nextPayload);
    return updated;
  } catch {
    return null;
  }
}

export async function updateTargetWorkspaceCollectionPayload<T>(
  toolType: ToolType,
  targetWorkspaceId: string,
  starterPayload: T,
  mergeFn: (current: T) => T,
): Promise<void> {
  const resolvedWs = resolveToolWorkspaceId(targetWorkspaceId);
  const cols = await migrateAndLoadToolCollections<T>(toolType, resolvedWs, starterPayload);
  const activeId = loadActiveCollectionSelection(toolType, resolvedWs);
  const target = cols.find((c) => c.id === activeId) ?? cols[0];
  if (!target) return;
  const currentPayload = parseCollectionPayload<T>(target, starterPayload);
  const nextPayload = mergeFn(currentPayload);
  await saveToolCollectionRecord({
    ...target,
    payloadJson: JSON.stringify(nextPayload),
    updatedAt: Date.now(),
  });
  syncCollectionPayloadToToolsStore(toolType, resolvedWs, nextPayload);
}

/* ---------- Collection Export Helpers (JSON + Markdown) ---------- */

export function formatCollectionAsMarkdown(
  toolType: ToolType,
  collectionName: string,
  payload: unknown,
): string {
  const obj =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const lines: string[] = [`# ${collectionName}`, ''];

  switch (toolType) {
    case 'flashcards': {
      const cards = Array.isArray(obj.cards)
        ? (obj.cards as Array<{ deck?: string; front?: string; back?: string; confidence?: string }>)
        : [];
      cards.forEach((c, idx) => {
        lines.push(`## ${idx + 1}. ${c.front ?? 'Question'}`);
        if (c.deck) lines.push(`*Deck:* ${c.deck}  `);
        lines.push(`**Answer:** ${c.back ?? ''}`);
        lines.push('');
      });
      break;
    }
    case 'formulas': {
      const formulas = Array.isArray(obj.formulas)
        ? (obj.formulas as Array<{ subject?: string; title?: string; expression?: string; note?: string }>)
        : [];
      formulas.forEach((f, idx) => {
        lines.push(`## ${idx + 1}. ${f.title ?? 'Formula'}${f.subject ? ` (${f.subject})` : ''}`);
        lines.push('```');
        lines.push(f.expression ?? '');
        lines.push('```');
        if (f.note) lines.push(`> ${f.note}`);
        lines.push('');
      });
      break;
    }
    case 'quizzes': {
      const questions = Array.isArray(obj.questions)
        ? (obj.questions as Array<{ prompt?: string; options?: string[]; correctIndex?: number }>)
        : [];
      questions.forEach((q, idx) => {
        lines.push(`${idx + 1}. **${q.prompt ?? ''}**`);
        (q.options ?? []).forEach((opt, oIdx) => {
          lines.push(`   ${String.fromCharCode(65 + oIdx)}) ${opt}`);
        });
        const ansLetter = String.fromCharCode(65 + (q.correctIndex ?? 0));
        lines.push(`   *Answer:* **${ansLetter}**`);
        lines.push('');
      });
      break;
    }
    case 'planner': {
      const blocks = Array.isArray(obj.blocks)
        ? (obj.blocks as Array<{ day?: string; startTime?: string; endTime?: string; subject?: string; focusNote?: string }>)
        : [];
      blocks.forEach((b) => {
        lines.push(
          `- **${b.day ?? ''} ${b.startTime ?? ''}–${b.endTime ?? ''}**: ${b.subject ?? ''}${b.focusNote ? ` — ${b.focusNote}` : ''}`,
        );
      });
      lines.push('');
      break;
    }
    case 'goals': {
      const goals = Array.isArray(obj.goals)
        ? (obj.goals as Array<{ title?: string; category?: string; targetLabel?: string; progressPct?: number }>)
        : [];
      goals.forEach((g) => {
        const checked = (g.progressPct ?? 0) >= 100 ? 'x' : ' ';
        lines.push(
          `- [${checked}] **${g.title ?? ''}** (${g.progressPct ?? 0}% · ${g.targetLabel ?? ''})`,
        );
      });
      lines.push('');
      break;
    }
    case 'mindmaps': {
      const nodes = Array.isArray(obj.nodes)
        ? (obj.nodes as Array<{ id: string; label: string; parentId: string | null }>)
        : [];
      const childrenByParent = new Map<string | null, typeof nodes>();
      for (const n of nodes) {
        const key = n.parentId ?? null;
        const list = childrenByParent.get(key) ?? [];
        list.push(n);
        childrenByParent.set(key, list);
      }
      const walk = (parentId: string | null, depth: number) => {
        const list = childrenByParent.get(parentId) ?? [];
        for (const node of list) {
          lines.push(`${'  '.repeat(depth)}- ${node.label}`);
          walk(node.id, depth + 1);
        }
      };
      walk(null, 0);
      lines.push('');
      break;
    }
    case 'habits': {
      const habits = Array.isArray(obj.habits)
        ? (obj.habits as Array<{ title?: string; targetPerWeek?: number }>)
        : [];
      habits.forEach((h) => {
        lines.push(`- **${h.title ?? 'Habit'}** (${h.targetPerWeek ?? 7} days/week)`);
      });
      lines.push('');
      break;
    }
    case 'whiteboard': {
      const boxes = Array.isArray(obj.boxes)
        ? (obj.boxes as Array<{ label?: string }>)
        : [];
      const strokes = Array.isArray(obj.strokes) ? obj.strokes : [];
      lines.push(`- Diagram boxes: ${boxes.length}`);
      lines.push(`- Freehand strokes: ${strokes.length}`);
      boxes.forEach((b) => {
        if (b.label) lines.push(`  - ${b.label}`);
      });
      lines.push('');
      break;
    }
  }

  return lines.join('\n');
}

export function exportToolCollectionJson(
  toolType: ToolType,
  collectionName: string,
  payload: unknown,
): string {
  const slug = sanitizeWorkspaceSlug(collectionName);
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename =
    toolType === 'goals' || toolType === 'habits'
      ? `locus-${toolType}-${slug}-${dateStr}.json`
      : buildExportFilename(toolType as SmartImportModuleId, collectionName, 'json');

  const content = JSON.stringify(
    {
      exportedBy: 'LOCUS',
      module: toolType,
      collection: collectionName,
      exportedAt: new Date().toISOString(),
      ...(payload && typeof payload === 'object' && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : { items: payload }),
    },
    null,
    2,
  );
  triggerTextDownload(content, filename, 'application/json;charset=utf-8');
  return filename;
}

export function exportToolCollectionMarkdown(
  toolType: ToolType,
  collectionName: string,
  payload: unknown,
): string {
  const slug = sanitizeWorkspaceSlug(collectionName);
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename =
    toolType === 'goals' || toolType === 'habits'
      ? `locus-${toolType}-${slug}-${dateStr}.md`
      : buildExportFilename(toolType as SmartImportModuleId, collectionName, 'md');
  const md = formatCollectionAsMarkdown(toolType, collectionName, payload);
  triggerTextDownload(md, filename, 'text/markdown;charset=utf-8');
  return filename;
}
