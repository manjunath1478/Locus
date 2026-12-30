import type { BatchModule } from './batchifyEngine';
import type { BatchVideo } from '../types/database';
import type { supabase } from './supabase';

export function reconcileCurriculum(
  batchId: string,
  userId: string,
  modules: BatchModule[],
  videos: BatchVideo[],
) {
  const used = new Set<string>(),
    remap = new Map<string, string>();
  const normalizedModules = modules.map((m) => {
    const id =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        m.id,
      ) && !used.has(m.id)
        ? m.id
        : crypto.randomUUID();
    used.add(id);
    if (!remap.has(m.id)) remap.set(m.id, id);
    return { ...m, id };
  });
  const rows = normalizedModules.map((m, position) => {
    m.prerequisites = m.prerequisites?.map((p) => remap.get(p) ?? p);
    return {
      id: m.id,
      batch_id: batchId,
      user_id: userId,
      position,
      title: m.title,
      summary: m.summary ?? null,
      objective: m.objective ?? null,
      prerequisites: m.prerequisites ?? [],
      recall_prompts: m.recallPrompts ?? [],
      video_ids: m.videoIds,
      mastered: !!m.mastered,
    };
  });
  const validModuleIds = new Set<string>(),
    videoToModuleId = new Map<string, string>();
  for (const row of rows) {
    validModuleIds.add(row.id);
    for (const vid of row.video_ids) videoToModuleId.set(vid, row.id);
  }
  return {
    batchId,
    userId,
    normalizedModules,
    rows,
    videos: videos.map((v) => ({
      ...v,
      module_id:
        videoToModuleId.get(v.id) ??
        (v.module_id && validModuleIds.has(v.module_id) ? v.module_id : null),
    })),
  };
}

export async function syncBatchModulesAndPositions(
  client: Pick<typeof supabase, 'from'>,
  { batchId, userId, rows, videos }: ReturnType<typeof reconcileCurriculum>,
) {
  const clear = await client
    .from('batch_videos')
    .update({ module_id: null })
    .eq('batch_id', batchId);
  if (clear.error) return { error: clear.error };
  const del = await client
    .from('batch_modules')
    .delete()
    .eq('batch_id', batchId)
    .eq('user_id', userId);
  if (del.error) return { error: del.error };
  if (rows.length) {
    const insert = await client.from('batch_modules').insert(rows);
    if (insert.error) return { error: insert.error };
  }
  // Include required insert fields but leave watch history, notes and assets untouched on conflict.
  for (let i = 0; i < videos.length; i += 50) {
    const chunk = videos.slice(i, i + 50).map((v) => ({
      id: v.id,
      batch_id: batchId,
      user_id: userId,
      source_type: v.source_type,
      youtube_id: v.youtube_id,
      title: v.title,
      duration_sec: v.duration_sec,
      position: v.position,
      original_position: v.original_position ?? v.position,
      tag: v.tag ?? null,
      skipped: !!v.skipped,
      module_id: v.module_id,
    }));
    const { error } = await client
      .from('batch_videos')
      .upsert(chunk, { onConflict: 'id', defaultToNull: false });
    if (error) return { error };
  }
  return { error: null };
}

// Require the affected row unless it is already absent remotely.
export async function deleteRemoteCourse(
  client: Pick<typeof supabase, 'from'>,
  batchId: string,
  owner: string,
) {
  const signal = AbortSignal.timeout(15_000);
  const { data, error, status } = await client
    .from('batches')
    .delete()
    .eq('id', batchId)
    .eq('user_id', owner)
    .select('id').abortSignal(signal);

  const deletedRows = Array.isArray(data) ? data : data ? [data] : [];
  if (!error && deletedRows.some((row) => row?.id === batchId)) {
    return;
  }

  // Zero rows is idempotent only after a successful owner-scoped read.
  if ((!error && !deletedRows.length) || error?.code === 'PGRST116') {
    const check = await client.from('batches').select('id')
      .eq('id', batchId).eq('user_id', owner).limit(1).abortSignal(signal);
    if (!check.error && Array.isArray(check.data) && !check.data.length) return;
  }
  const reason = status === 409 ? 'A database conflict blocked deletion.'
    : status === 403 || status === 401 || error?.code === '42501' ? 'Check account permissions.'
    : status === 406 ? 'The server could not verify the course.'
    : 'Check your connection and account.';
  throw Error('Supabase did not confirm deletion. ' + reason + ' Retry sync.');
}
