import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useBatchStore } from '@/stores/useBatchStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { offlineDb } from '@/lib/dexie';
import { prepareRoute } from '@/lib/lumi/navigation';
import { readableNote } from '@/lib/lumi/contextSnapshot';
import { saveActiveCollectionSelection } from '@/lib/toolCollections';
import { GLOBAL_SCRATCHPAD_BATCH_ID, saveLastCodeStudioSession } from '@/lib/codeStudioPersistence';
export type Target = {
  id: string;
  title: string;
  kind: string;
  href: string;
  search?: string;
  deck?: string;
  course?: string;
};
export function parseLinks(text: string) {
  return [...text.matchAll(/\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g)].map((m) => ({
    title: m[1].trim(),
    id: m[2]?.trim(),
  }));
}
export function useStudyLinks(enabled = true) {
  const nav = useNavigate(),
    workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  const courses = useBatchStore((s) => s.batches),
    videos = useBatchStore((s) => s.videosByBatch),
    notes = useLibraryStore((s) => s.materialsById);
  const stored = useOfflineQuery(
    async () =>
      enabled
        ? Promise.all([
            offlineDb.code_studio_workspaces.toArray(),
            offlineDb.tool_collections.where('toolType').equals('flashcards').toArray(),
          ])
        : null,
    [enabled],
  );
  const links = useMemo(() => {
    const result: Target[] = [];
    if (!enabled) return result;
    const match = (ids: string[]) => workspace === 'all' || ids.includes(workspace);
    for (const c of Object.values(courses))
      if (match(c.workspace_ids))
        for (const v of videos[c.id] ?? [])
          result.push({
            id: 'lesson:' + v.id,
            title: v.title,
            kind: 'Lesson',
            search: c.title,
            href: '/batches/' + c.id + '?v=' + v.id,
          });
    for (const n of Object.values(notes))
      if (n.file_type === 'note' && match(n.workspace_ids) && readableNote(n.content_md || ' '))
        result.push({
          id: 'note:' + n.id,
          title: n.title,
          kind: 'Note',
          href: '/library?materialId=' + n.id,
        });
    if (stored) {
      for (const ws of stored[0])
        if (
          ws.batchId === GLOBAL_SCRATCHPAD_BATCH_ID ||
          (match(courses[ws.batchId]?.workspace_ids ?? []) && courses[ws.batchId])
        )
          for (const path of Object.keys(ws.files))
            result.push({
              id: 'file:' + ws.batchId + ':' + encodeURIComponent(path),
              kind: 'Code file',
              title: path,
              course: ws.batchId,
              search: courses[ws.batchId]?.title,
              href:
                '/code-studio?batchId=' +
                encodeURIComponent(ws.batchId) +
                '#file=' +
                encodeURIComponent(path),
            });
      for (const d of stored[1])
        if (workspace === 'all' || d.workspaceId === workspace) {
          result.push({
            id: 'deck:' + d.id,
            title: d.name,
            kind: 'Flashcard deck',
            deck: d.id,
            href: '/tools?tool=flashcards',
          });
          try {
            for (const c of JSON.parse(d.payloadJson).cards ?? [])
              if (c.front)
                result.push({
                  id: 'card:' + d.id + c.id,
                  title: c.front,
                  kind: 'Flashcard',
                  search: c.deck + ' ' + c.back,
                  deck: d.id,
                  href: '/tools?tool=flashcards',
                });
          } catch {
            /* invalid legacy deck */
          }
        }
    }
    return result;
  }, [stored, workspace, courses, videos, notes, enabled]);
  function open(t: Target) {
    if (t.deck) saveActiveCollectionSelection('flashcards', workspace, t.deck);
    if (t.course) saveLastCodeStudioSession(t.course, null);
    prepareRoute(t.href);
    void nav({ href: t.href });
  }
  return { links, open };
}
