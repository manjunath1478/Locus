import JSZip from 'jszip';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { GLOBAL_SCRATCHPAD_BATCH_ID } from '@/lib/codeStudioPersistence';
import type Dexie from 'dexie';
import { offlineDb } from '@/lib/dexie';
import { playgroundDb } from '@/features/ai-playground/playgroundDb';
import { owner, pulse } from '@/lib/studyPulse';
import { useAuthStore } from '@/stores/useAuthStore';
import { getBatchCacheKey } from '@/lib/batchPersistence';
const databases: Dexie[] = [offlineDb, pulse, playgroundDb];
function allowed(key: string, user: string) {
  return (
    /^locus_(?:workspaces_cache|library_cache|command_cache|countdowns|countdown_stickers|habits|tools_data|theme_prefs|pdf_bookmarks|pdf_companion_notes|desk_display_prefs|quote_favorites|quote_custom|lumi_desk_bot|player_playback_rate|daily_quotes_enabled)_v\d+$/.test(
      key,
    ) ||
    key === getBatchCacheKey(user, useAuthStore.getState().isDemoMode) ||
    key === 'locus_regain_schedule_v1_' + user ||
    key.startsWith('locus_sticky_notes_' + user + '_') ||
    key.startsWith('locus_sticky_threads_' + user + '_') ||
    key === 'locus_sticky_wall_bg_' + user
  );
}
export async function pack(value: unknown): Promise<unknown> {
  if (value instanceof Blob || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    const bytes =
      value instanceof Blob
        ? new Uint8Array(await value.arrayBuffer())
        : value instanceof ArrayBuffer
          ? new Uint8Array(value)
          : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    let raw = '';
    for (let i = 0; i < bytes.length; i += 16384)
      raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return {
      __binary: value instanceof Blob ? 'Blob' : value.constructor.name,
      mime: value instanceof Blob ? value.type : '',
      data: btoa(raw),
    };
  }
  if (Array.isArray(value)) return Promise.all(value.map(pack));
  if (value && typeof value === 'object')
    return Object.fromEntries(
      await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await pack(v)])),
    );
  return value;
}
export function unpack(_key: string, value: unknown) {
  if (
    value &&
    typeof value === 'object' &&
    '__binary' in value &&
    'data' in value &&
    typeof value.data === 'string'
  ) {
    const bytes = Uint8Array.from(atob(value.data), (c) => c.charCodeAt(0));
    if (value.__binary === 'Blob')
      return new Blob([bytes], { type: 'mime' in value ? String(value.mime) : '' });
    if (value.__binary === 'Float32Array') return new Float32Array(bytes.buffer);
    if (value.__binary === 'ArrayBuffer') return bytes.buffer;
    return bytes;
  }
  return value;
}
type Row = Record<string, unknown>;
type Bundle = {
  format: 'locus-1';
  user: string;
  local: Record<string, string>;
  tables: Record<string, Row[]>;
};
function belongs(row: Row, user: string) {
  return [row.owner, row.user_id, row.userId].every(
    (id) => !id || id === user || (id === 'local-guest' && useAuthStore.getState().isDemoMode),
  );
}
export async function backup() {
  const user = owner();
  const workspaces = new Set(['all', ...useWorkspaceStore.getState().workspaceOrder]);
  const courses = new Set([
    GLOBAL_SCRATCHPAD_BATCH_ID,
    ...Object.keys(useBatchStore.getState().batches),
  ]);
  const materials = useLibraryStore.getState().materialsById;
  const paths = new Set(Object.values(materials).map((m) => m.storage_path));
  const files = new Set(
    (await offlineDb.code_lab_files.toArray())
      .filter((f) => courses.has(f.batchId))
      .map((f) => f.id),
  );
  const data: Bundle = { format: 'locus-1', user, local: {}, tables: {} };
  for (const key of Object.keys(localStorage))
    if (allowed(key, user)) data.local[key] = localStorage.getItem(key)!;
  for (const db of databases)
    for (const table of db.tables) {
      const rows: Row[] = await table.toArray();
      data.tables[db.name + '/' + table.name] = rows.filter((row) => {
        if (!belongs(row, user)) return false;
        if (db !== offlineDb) return true;
        if (typeof row.batchId === 'string' && !courses.has(row.batchId)) return false;
        if (typeof row.workspaceId === 'string' && !workspaces.has(row.workspaceId)) return false;
        if (table.name === 'note_media') return Object.hasOwn(materials, String(row.noteId));
        if (table.name === 'blobs')
          return (
            paths.has(String(row.storagePath)) || String(row.storagePath).startsWith(user + '/')
          );
        if (table.name === 'code_lab_snapshots') return files.has(String(row.fileId));
        return true;
      });
    }
  return new Blob([JSON.stringify(await pack(data))], { type: 'application/json' });
}
export async function restore(file: File) {
  const data: Bundle = JSON.parse(await file.text(), unpack);
  const user = owner();
  if (data?.format !== 'locus-1' || data.user !== user)
    throw Error('Select a LOCUS backup from this account.');
  const local = Object.entries(data.local);
  if (!local.every(([k, v]) => allowed(k, user) && typeof v === 'string'))
    throw Error('Invalid backup keys');
  for (const db of databases)
    for (const table of db.tables) {
      const rows = data.tables[db.name + '/' + table.name];
      if (
        !Array.isArray(rows) ||
        !rows.every((row) => row && typeof row === 'object' && belongs(row, user))
      )
        throw Error('Invalid backup rows');
    }
  const before = local.map(([k]) => [k, localStorage.getItem(k)] as const);
  try {
    for (const [key, value] of local) localStorage.setItem(key, value);
    for (const db of databases)
      await db.transaction('rw', db.tables, async () => {
        for (const table of db.tables) await table.bulkPut(data.tables[db.name + '/' + table.name]);
      });
  } catch (err) {
    for (const [k, v] of before)
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    throw err;
  }
}

export async function exportAllStudyDataZip(): Promise<Blob> {
  const zip = new JSZip();
  const backupBlob = await backup();
  zip.file('locus-backup.json', await backupBlob.text());

  const materials = Object.values(useLibraryStore.getState().materialsById);
  const notesFolder = zip.folder('notes');
  let noteCount = 0;
  for (const mat of materials) {
    if (mat.file_type === 'note' || Boolean(mat.content_md)) {
      const safeName =
        (mat.title || mat.id)
          .replace(/[^a-z0-9\-_ ]+/gi, '-')
          .trim()
          .slice(0, 60) || mat.id;
      notesFolder?.file(`${safeName}.md`, mat.content_md ?? '');
      noteCount += 1;
    }
  }

  zip.file(
    'README.md',
    [
      '# LOCUS Study Archive',
      '',
      `Exported: ${new Date().toISOString()}`,
      `Markdown Notes Included: ${noteCount}`,
      '',
      '- `locus-backup.json`: Full Dexie + workspace/course/retention archive (compatible with LOCUS Restore).',
      '- `notes/*.md`: Human-readable Markdown copies of your Library notes.',
    ].join('\n'),
  );

  return zip.generateAsync({ type: 'blob' });
}
