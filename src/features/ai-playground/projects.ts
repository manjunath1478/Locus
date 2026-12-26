import { supabase } from '@/lib/supabase';
import {
  isMissingTableOrColumnError,
  isTableKnownMissing,
  markTableMissing,
} from '@/lib/supabaseHelpers';
import type { Json } from '@/types/database';
import { useBatchStore } from '@/stores/useBatchStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { offlineDb } from '@/lib/dexie';
import { stripNoteMetaHeader } from '@/lib/noteStudioUtils';
import { currentCode, snapshot, readableNote } from '@/lib/lumi/contextSnapshot';
import { mutationSchema } from '@/lib/ai/prompts';
import { playgroundDb } from './playgroundDb';
import { selectRelevantPdfText } from './ephemeralFileParser';
import type { Project } from './types';

export async function saveProject(p: Project, cloud: boolean) {
  await playgroundDb.projects.put(p);
  if (!cloud || isTableKnownMissing('ai_projects')) return true;
  const { error } = await supabase.from('ai_projects').upsert({
    id: p.id,
    user_id: p.userId,
    workspace: p.workspace,
    updated_at: p.updatedAt,
    data: p as unknown as Json,
  });
  if (error && isMissingTableOrColumnError(error)) {
    markTableMissing('ai_projects', error);
  }
  return !error;
}
export async function projectsFor(userId: string, workspace: string, cloud: boolean) {
  const local = await playgroundDb.projects.where({ userId, workspace }).toArray();
  const byId = new Map(local.map((p) => [p.id, p]));
  if (cloud && !isTableKnownMissing('ai_projects')) {
    const { data, error } = await supabase
      .from('ai_projects')
      .select('id, user_id, workspace, updated_at, data')
      .eq('user_id', userId)
      .eq('workspace', workspace);
    if (error) {
      if (isMissingTableOrColumnError(error)) {
        markTableMissing('ai_projects', error);
      }
      return [...byId.values()];
    }
    const rows = Array.isArray(data) ? data : [];
    for (const row of rows) {
      const remote = row.data as unknown as Project | null;
      if (
        remote?.userId === userId &&
        remote.workspace === workspace &&
        remote.id === row.id &&
        remote.updatedAt > (byId.get(row.id)?.updatedAt ?? '')
      ) {
        await playgroundDb.projects.put(remote);
        byId.set(row.id, remote);
      }
    }
    await Promise.all(
      local
        .filter(
          (p) =>
            !rows.some(
              (r) => r.id === p.id && Date.parse(r.updated_at) >= Date.parse(p.updatedAt),
            ),
        )
        .map((p) => saveProject(p, true)),
    );
  }
  return [...byId.values()];
}
export function budget(parts: string[], limit = 24000) {
  let remaining = limit;
  return parts
    .filter(Boolean)
    .sort((a, b) => a.length - b.length)
    .map((p, i, all) => {
      const value = p.slice(0, Math.max(0, Math.floor(remaining / (all.length - i)) - 1));
      remaining -= value.length + 1;
      return value;
    })
    .filter(Boolean)
    .join('\n');
}
export const plugins = [
  'Courses',
  'Notes',
  'CodeStudio',
  'Quiz & Flashcards',
  'Planner',
  'Charts & Visuals',
];
export function sources(p: Project, query: string) {
  const store = useBatchStore.getState();
  const batch = store.batches[p.course];
  const videos = store.videosByBatch[p.course] ?? [];
  const rows: { id: string; label: string; text: string }[] = [];
  if (p.instructions)
    rows.push({ id: 'instructions', label: 'Instructions', text: p.instructions });
  if (batch && (p.workspace === 'all' || batch.workspace_ids.includes(p.workspace)))
    rows.push({
      id: 'course',
      label: 'Course · ' + batch.title,
      text: budget(
        [
          batch.modules?.map((m) => m.title).join(', ') || '',
          videos.filter((v) => v.is_completed).length + '/' + videos.length + ' complete',
          videos.map((v) => v.title).join('\n'),
        ],
        8000,
      ),
    });
  const notes = Object.values(useLibraryStore.getState().materialsById);
  const words = query.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? [];
  for (const note of notes) {
    if (
      !note.content_md ||
      !p.folders.includes(note.folder_id ?? '') ||
      (p.workspace !== 'all' && !note.workspace_ids.includes(p.workspace)) ||
      !readableNote(note.content_md)
    )
      continue;
    const text = stripNoteMetaHeader(note.content_md);
    rows.push({ id: 'note:' + note.id, label: note.title, text });
  }
  for (const f of p.files)
    rows.push({
      id: f.id,
      label: f.name,
      text:
        f.pages?.length && query
          ? selectRelevantPdfText(f.pages, 1, f.pages.length, query)
          : f.text,
    });
  const score = (r: (typeof rows)[number]) =>
    words.reduce((n, w) => n + Number((r.label + ' ' + r.text).toLowerCase().includes(w)), 0);
  return query
    ? rows
        .map((row) => ({ row, rank: score(row) }))
        .sort((a, b) => b.rank - a.rank)
        .map((x) => x.row)
    : rows;
}
export async function ground(
  query: string,
  userId: string,
  workspace: string,
  project?: Project,
  excluded: string[] = [],
) {
  const has = (name: string) => query.toLowerCase().includes('@' + name.toLowerCase());
  const all = project ? sources(project, query).filter((r) => !excluded.includes(r.id)) : [];
  const rows = [
    ...all.filter((r) => !r.id.startsWith('note:')),
    ...all.filter((r) => r.id.startsWith('note:')).slice(0, 12),
  ];
  const extra: string[] = [];
  const live = snapshot(userId);
  const temp: Project = {
    id: '',
    workspace,
    userId,
    name: '',
    updatedAt: '',
    course: '',
    instructions: '',
    files: [],
    folders: [],
  };
  if (has('Courses')) {
    const course =
      live.courses.find((c) => query.toLowerCase().includes(c.title.toLowerCase())) ??
      live.activeCourse ??
      live.courses[0];
    if (course) rows.push(...sources({ ...temp, course: course.id }, query));
    else extra.push('No active course.');
  }
  if (has('Notes')) {
    const folders = [
      ...new Set(
        Object.values(useLibraryStore.getState().materialsById).map((n) => n.folder_id ?? ''),
      ),
    ];
    const terms = query.replace(/@notes/gi, '').toLowerCase();
    const matches = sources({ ...temp, folders }, terms).filter((r) => !excluded.includes(r.id));
    // The Library is authoritative for access and current text. Only rank cached IDs
    // that still correspond to accessible, unlocked notes in this workspace.
    const indexed = await offlineDb.aiEmbeddings
      .where('sourceType')
      .equals('note')
      .toArray()
      .catch(() => []);
    const ranked = new Set(
      indexed
        .filter(
          (row) =>
            (workspace === 'all' || row.workspaceId === workspace) &&
            terms.trim() &&
            row.textPreview.toLowerCase().includes(terms.trim()),
        )
        .map((row) => 'note:' + row.sourceId),
    );
    const selected = matches
      .sort((a, b) => Number(ranked.has(b.id)) - Number(ranked.has(a.id)))
      .slice(0, 6);
    rows.push(...selected.filter((note) => !rows.some((r) => r.id === note.id)));
    if (!selected.length) extra.push('No accessible matching notes in this workspace.');
  }
  if (has('CodeStudio'))
    extra.push('Last active file and diagnostics: ' + JSON.stringify(currentCode(userId)));
  if (has('Planner'))
    extra.push(
      'Now: ' +
        live.now +
        ' Tasks: ' +
        JSON.stringify(live.dueTasks) +
        ' Propose changes with <locus_action>{"type":"create_task","title":"..."}</locus_action> using ' +
        mutationSchema,
    );
  if (has('Quiz'))
    extra.push(
      'Output only a code fence labeled quiz followed by the suggestions marker. Use this JSON schema: {"questions":[{"prompt":"...","options":["a","b"],"correctIndex":0}]}.',
    );
  if (has('Charts'))
    extra.push(
      'Use a code fence labeled chart with JSON {"type":"bar","data":[{"name":"A","value":1}]} or type line or fenced mermaid or svg.',
    );
  const included = rows.filter((r) => !excluded.includes(r.id));
  const data = budget([...extra, ...included.map((r) => r.label + '\n' + r.text)]);
  return {
    data,
    labels: [...new Set([...included.map((r) => r.label), ...plugins.filter(has)])],
    deep:
      data.length > 12000 ||
      rows.filter((r) => /\.pdf$/i.test(r.label)).length > 1 ||
      /\b(proof|prove|derive rigorously)\b/i.test(query),
  };
}
