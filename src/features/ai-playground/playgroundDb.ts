import Dexie, { type EntityTable } from 'dexie';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';
import type { Project, AttachmentMeta, PlaygroundMessage, PlaygroundThread } from './types';

export const MAX_SYNCED_RECENT_THREADS = 40;

class AiPlaygroundDexie extends Dexie {
  projects!: EntityTable<Project, 'id'>;
  playground_threads!: EntityTable<PlaygroundThread, 'id'>;
  playground_messages!: EntityTable<PlaygroundMessage, 'id'>;

  constructor() {
    super('locus_ai_playground_db');
    this.version(1).stores({
      playground_threads: '&id, userId, workspace, pinned, updatedAt, [userId+updatedAt]',
      playground_messages:
        '&id, threadId, userId, parentMessageId, createdAt, [threadId+createdAt]',
    });
    this.version(2).stores({ projects: '&id,[userId+workspace]' });
  }
}

export const playgroundDb = new AiPlaygroundDexie();

/**
 * ZERO FILE STORAGE GUARD:
 * Strips any accidental file bytes, PDF text, or base64 data URLs before writing
 * to Dexie or Supabase. Only lightweight metadata chips are ever persisted.
 */
export function sanitizeAttachmentMeta(raw: unknown): AttachmentMeta[] {
  if (!Array.isArray(raw)) return [];
  const clean: AttachmentMeta[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name = String(rec.name ?? '')
      .trim()
      .slice(0, 140);
    if (!name) continue;
    const typeRaw = String(rec.type ?? 'text');
    const type: AttachmentMeta['type'] =
      typeRaw === 'pdf' ||
      typeRaw === 'docx' ||
      typeRaw === 'image' ||
      typeRaw === 'code' ||
      typeRaw === 'locus_context'
        ? typeRaw
        : 'text';
    const entry: AttachmentMeta = {
      name,
      type,
      ephemeral: true,
    };
    if (typeof rec.pages === 'string' && rec.pages.trim()) {
      entry.pages = rec.pages.trim().slice(0, 32);
    }
    if (typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes)) {
      entry.sizeBytes = Math.max(0, Math.floor(rec.sizeBytes));
    }
    clean.push(entry);
  }
  return clean;
}

/**
 * Strip ephemeral RAM-only fields (like ephemeralImageDataUrl) before saving.
 */
export function prepareMessageForPersistence(msg: PlaygroundMessage): PlaygroundMessage {
  return {
    id: msg.id,
    threadId: msg.threadId,
    userId: msg.userId,
    parentMessageId: msg.parentMessageId ?? null,
    role: msg.role,
    content: msg.content,
    thinking: msg.thinking,
    thinkingDurationMs: msg.thinkingDurationMs,
    modelUsed: msg.modelUsed,
    stopped: msg.stopped,
    sources: msg.sources,
    attachmentMeta: sanitizeAttachmentMeta(msg.attachmentMeta),
    ephemeralImageDataUrl: null,
    ephemeralImages: [],
    createdAt: msg.createdAt,
  };
}

/**
 * 500 MB FREE-TIER SYNC GUARD:
 * Selects all Pinned threads + the latest 40 non-pinned (or total 40 recent + all pinned)
 * threads per user for Supabase Postgres sync. Unlimited older threads stay in Dexie.
 */
export function selectThreadsForCloudSync(
  threads: PlaygroundThread[],
  recentLimit = MAX_SYNCED_RECENT_THREADS,
): PlaygroundThread[] {
  const sorted = [...threads].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  const pinnedIds = new Set(sorted.filter((t) => t.pinned).map((t) => t.id));
  const recentIds = new Set(sorted.slice(0, recentLimit).map((t) => t.id));
  return sorted.filter((t) => pinnedIds.has(t.id) || recentIds.has(t.id));
}

export function makePlaygroundUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-000000000000'.replace(/[0]/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  );
}

export async function listLocalThreads(userId: string): Promise<PlaygroundThread[]> {
  const all = await playgroundDb.playground_threads.where('userId').equals(userId).toArray();
  return all.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export async function listLocalMessages(threadId: string): Promise<PlaygroundMessage[]> {
  const rows = await playgroundDb.playground_messages.where('threadId').equals(threadId).toArray();
  return rows.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export async function searchLocalThreads(userId: string, query: string): Promise<Set<string>> {
  const needle = query.trim().toLowerCase();
  const matched = new Set<string>();
  if (!needle) return matched;

  const threads = await listLocalThreads(userId);
  for (const t of threads) {
    if (t.title.toLowerCase().includes(needle)) {
      matched.add(t.id);
    }
  }
  const messages = await playgroundDb.playground_messages.where('userId').equals(userId).toArray();
  for (const m of messages) {
    if (m.content.toLowerCase().includes(needle)) {
      matched.add(m.threadId);
    }
  }
  return matched;
}

export async function upsertLocalThread(
  thread: PlaygroundThread,
  syncToCloud = false,
): Promise<PlaygroundThread> {
  await playgroundDb.playground_threads.put(thread);
  if (syncToCloud) {
    void pushThreadToSupabase(thread);
  }
  return thread;
}

export async function deleteLocalThread(threadId: string, syncToCloud = false): Promise<void> {
  await playgroundDb.transaction(
    'rw',
    playgroundDb.playground_threads,
    playgroundDb.playground_messages,
    async () => {
      await playgroundDb.playground_messages.where('threadId').equals(threadId).delete();
      await playgroundDb.playground_threads.delete(threadId);
    },
  );
  if (syncToCloud && isSupabaseConfigured) {
    try {
      await supabase.from('ai_playground_threads').delete().eq('id', threadId);
    } catch {
      // Non-blocking cloud delete
    }
  }
}

export async function saveLocalMessage(
  message: PlaygroundMessage,
  syncToCloud = false,
): Promise<PlaygroundMessage> {
  const safe = prepareMessageForPersistence(message);
  await playgroundDb.playground_messages.put(safe);
  if (syncToCloud) {
    void pushMessageToSupabase(safe);
  }
  return safe;
}

export async function deleteMessagesAfter(
  threadId: string,
  messageIdInclusive: string,
  syncToCloud = false,
): Promise<void> {
  const msgs = await listLocalMessages(threadId);
  const idx = msgs.findIndex((m) => m.id === messageIdInclusive);
  if (idx === -1) return;
  const toRemove = msgs.slice(idx).map((m) => m.id);
  if (toRemove.length === 0) return;
  await playgroundDb.playground_messages.bulkDelete(toRemove);
  if (syncToCloud && isSupabaseConfigured) {
    try {
      await supabase.from('ai_playground_messages').delete().in('id', toRemove);
    } catch {
      // Non-blocking
    }
  }
}

export async function forkThreadAtMessage(params: {
  sourceThread: PlaygroundThread;
  upToMessageId: string;
  userId: string;
  syncToCloud: boolean;
}): Promise<{ thread: PlaygroundThread; messages: PlaygroundMessage[] }> {
  const sourceMessages = await listLocalMessages(params.sourceThread.id);
  const cutIdx = sourceMessages.findIndex((m) => m.id === params.upToMessageId);
  const slice = cutIdx === -1 ? sourceMessages : sourceMessages.slice(0, cutIdx + 1);
  const now = new Date().toISOString();
  const newThreadId = makePlaygroundUuid();

  const forkedThread: PlaygroundThread = {
    ...params.sourceThread,
    id: newThreadId,
    title: `${params.sourceThread.title.slice(0, 42)} (Branch)`,
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };

  const idMap = new Map<string, string>();
  const forkedMessages: PlaygroundMessage[] = slice.map((m, idx) => {
    const nextId = makePlaygroundUuid();
    idMap.set(m.id, nextId);
    return {
      ...prepareMessageForPersistence(m),
      id: nextId,
      threadId: newThreadId,
      userId: params.userId,
      parentMessageId:
        idx === 0
          ? null
          : m.parentMessageId
            ? (idMap.get(m.parentMessageId) ?? null)
            : (idMap.get(slice[idx - 1]!.id) ?? null),
    };
  });

  await playgroundDb.transaction(
    'rw',
    playgroundDb.playground_threads,
    playgroundDb.playground_messages,
    async () => {
      await playgroundDb.playground_threads.put(forkedThread);
      if (forkedMessages.length > 0) {
        await playgroundDb.playground_messages.bulkPut(forkedMessages);
      }
    },
  );

  if (params.syncToCloud) {
    void (async () => {
      await pushThreadToSupabase(forkedThread);
      for (const fm of forkedMessages) {
        await pushMessageToSupabase(fm);
      }
    })();
  }

  return { thread: forkedThread, messages: forkedMessages };
}

let extendedThreadColsUnsupported = false;

async function pushThreadToSupabase(thread: PlaygroundThread): Promise<void> {
  if (!isSupabaseConfigured || thread.userId.startsWith('local')) return;
  const basePayload = {
    id: thread.id,
    user_id: thread.userId,
    workspace: thread.workspace,
    title: thread.title,
    pinned: thread.pinned,
    created_at: thread.createdAt,
    updated_at: thread.updatedAt,
  };
  try {
    if (extendedThreadColsUnsupported) {
      await supabase.from('ai_playground_threads').upsert(basePayload);
      return;
    }
    const { error } = await supabase.from('ai_playground_threads').upsert({
      ...basePayload,
      project_id: thread.projectId ?? null,
      excluded_sources: thread.excluded ?? [],
      system_prompt: thread.systemPrompt || null,
    });
    if (error && (error.code === 'PGRST204' || /column|schema cache/i.test(error.message))) {
      extendedThreadColsUnsupported = true;
      await supabase.from('ai_playground_threads').upsert(basePayload);
    }
  } catch {
    // Non-blocking sync failure (offline / migration pending)
  }
}

async function pushMessageToSupabase(msg: PlaygroundMessage): Promise<void> {
  if (!isSupabaseConfigured || msg.userId.startsWith('local')) return;
  const safe = prepareMessageForPersistence(msg);
  try {
    await supabase.from('ai_playground_messages').upsert({
      id: safe.id,
      thread_id: safe.threadId,
      user_id: safe.userId,
      parent_message_id: safe.parentMessageId,
      role: safe.role,
      content: safe.content,
      stopped: safe.stopped ?? false,
      context_sources: safe.sources ?? [],
      attachment_meta: safe.attachmentMeta as unknown as Json,
      created_at: safe.createdAt,
    });
  } catch {
    // Non-blocking sync failure
  }
}

/**
 * Bidirectional sync for signed-in Supabase users:
 * - Pulls remote threads & messages into local Dexie
 * - Pushes latest 40 local threads + all Pinned threads to Supabase (500 MB Free-Tier Guard)
 */
export async function syncPlaygroundWithSupabase(
  userId: string,
  canSyncCloud: boolean,
): Promise<PlaygroundThread[]> {
  const localThreads = await listLocalThreads(userId);
  if (!canSyncCloud || !isSupabaseConfigured || userId.startsWith('local')) {
    return localThreads;
  }

  try {
    const { data: remoteThreads, error } = await supabase
      .from('ai_playground_threads')
      .select('*')
      .eq('user_id', userId)
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(80);

    if (!error && Array.isArray(remoteThreads)) {
      const localMap = new Map(localThreads.map((t) => [t.id, t]));
      for (const rt of remoteThreads) {
        const existing = localMap.get(rt.id);
        if (
          !existing ||
          new Date(rt.updated_at).getTime() > new Date(existing.updatedAt).getTime()
        ) {
          await playgroundDb.playground_threads.put({
            id: rt.id,
            userId: rt.user_id,
            workspace: rt.workspace || 'default',
            title: rt.title || 'New Chat',
            pinned: Boolean(rt.pinned),
            projectId: rt.project_id ?? undefined,
            excluded: rt.excluded_sources ?? [],
            systemPrompt: rt.system_prompt ?? '',
            createdAt: rt.created_at,
            updatedAt: rt.updated_at,
            syncedAt: new Date().toISOString(),
          });
        }
      }

      const remoteIds = remoteThreads.map((t) => t.id);
      if (remoteIds.length > 0) {
        const { data: remoteMsgs } = await supabase
          .from('ai_playground_messages')
          .select('*')
          .in('thread_id', remoteIds)
          .order('created_at', { ascending: true });

        if (Array.isArray(remoteMsgs) && remoteMsgs.length > 0) {
          const toPut: PlaygroundMessage[] = remoteMsgs.map((rm) => ({
            id: rm.id,
            threadId: rm.thread_id,
            userId: rm.user_id,
            parentMessageId: rm.parent_message_id ?? null,
            role: rm.role,
            content: rm.content,
            stopped: rm.stopped,
            sources: rm.context_sources,
            attachmentMeta: sanitizeAttachmentMeta(rm.attachment_meta),
            ephemeralImageDataUrl: null,
            createdAt: rm.created_at,
          }));
          await playgroundDb.playground_messages.bulkPut(toPut);
        }
      }
    }

    // Push eligible local threads (latest 40 + all pinned)
    const refreshed = await listLocalThreads(userId);
    const eligible = selectThreadsForCloudSync(refreshed, MAX_SYNCED_RECENT_THREADS);
    for (const thread of eligible.slice(0, 12)) {
      await pushThreadToSupabase(thread);
    }
    return refreshed;
  } catch {
    return localThreads;
  }
}

export interface PlaygroundBackupBundle {
  version: 1;
  exportedAt: string;
  threads: PlaygroundThread[];
  messages: PlaygroundMessage[];
}

export async function exportAllLocalPlaygroundBackup(
  userId: string,
): Promise<PlaygroundBackupBundle> {
  const threads = await listLocalThreads(userId);
  const messages = await playgroundDb.playground_messages.where('userId').equals(userId).toArray();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    threads,
    messages: messages.map(prepareMessageForPersistence),
  };
}

export async function importLocalPlaygroundBackup(
  userId: string,
  bundle: PlaygroundBackupBundle,
): Promise<{ threadsImported: number; messagesImported: number }> {
  const safeThreads = (bundle.threads ?? []).map((t) => ({
    ...t,
    userId,
  }));
  const safeMessages = (bundle.messages ?? []).map((m) =>
    prepareMessageForPersistence({ ...m, userId }),
  );
  await playgroundDb.transaction(
    'rw',
    playgroundDb.playground_threads,
    playgroundDb.playground_messages,
    async () => {
      if (safeThreads.length > 0) {
        await playgroundDb.playground_threads.bulkPut(safeThreads);
      }
      if (safeMessages.length > 0) {
        await playgroundDb.playground_messages.bulkPut(safeMessages);
      }
    },
  );
  return {
    threadsImported: safeThreads.length,
    messagesImported: safeMessages.length,
  };
}

export function formatThreadAsMarkdown(
  thread: PlaygroundThread,
  messages: PlaygroundMessage[],
): string {
  const lines = [
    `# ${thread.title}`,
    '',
    `- Workspace: ${thread.workspace}`,
    `- Updated: ${thread.updatedAt}`,
    '',
    '---',
    '',
  ];
  for (const m of messages) {
    const label = m.role === 'user' ? '## You' : '## LOCUS AI';
    lines.push(label, '');
    if (m.attachmentMeta.length > 0) {
      lines.push(
        `> Ephemeral attachments: ${m.attachmentMeta
          .map((a) => (a.pages ? `${a.name} (Pages ${a.pages})` : a.name))
          .join(', ')}`,
        '',
      );
    }
    lines.push(m.content, '', '---', '');
  }
  return lines.join('\n');
}
