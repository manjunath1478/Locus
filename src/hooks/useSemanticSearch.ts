import { useEffect, useState } from 'react';
import { parseNoteMeta, stripNoteMetaHeader } from '@/lib/noteStudioUtils';
import { getCuratedYouTubeChapters, loadSavedChapters } from '@/lib/videoChapters';
import { getCachedBlob } from '@/lib/dexie';
import { useAuthStore } from '@/stores/useAuthStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useBatchStore } from '@/stores/useBatchStore';

export interface AiSearchMatch {
  id: string;
  sourceType: 'note' | 'pdf_chunk' | 'lecture' | 'task';
  sourceId: string;
  workspaceId: string;
  textPreview: string;
}

function tokenize(text: string) {
  return [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])];
}

function score(queryTokens: string[], content: string) {
  const normalized = content.toLowerCase();
  return queryTokens.reduce((sum, token) => {
    const count = normalized.split(token).length - 1;
    return sum + (count ? 1 + Math.min(2, count * 0.25) : 0);
  }, 0);
}

export function useSemanticSearch(query: string, workspace: string) {
  const owner = useAuthStore((state) => state.user?.id);
  const materials = useLibraryStore((state) => state.materialsById);
  const blobs = useLibraryStore((state) => state.localFileBlobs);
  const videos = useBatchStore((state) => state.videosByBatch);
  const batches = useBatchStore((state) => state.batches);
  const notes = useBatchStore((state) => state.notesByVideo);
  const revision = useBatchStore((state) => state.revisionQueue);
  const [results, setResults] = useState<AiSearchMatch[]>([]);

  useEffect(() => {
    const needle = query.trim();
    if (!owner || needle.length < 2) {
      setResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        const queryTokens = tokenize(needle);
        const matches: Array<AiSearchMatch & { rank: number }> = [];
        const matchesWorkspace = (ids: string[]) => workspace === 'all' || ids.includes(workspace);
        const add = (sourceType: AiSearchMatch['sourceType'], sourceId: string, text: string) => {
          const rank = score(queryTokens, text);
          if (rank > 0) {
            matches.push({
              id: `${sourceType}:${sourceId}`,
              sourceType,
              sourceId,
              workspaceId: workspace,
              textPreview: text.slice(0, 850),
              rank,
            });
          }
        };
        for (const item of revision) {
          if (!item.is_resolved && matchesWorkspace(item.workspace_ids))
            add('task', item.id, `${item.title} ${item.excerpt ?? ''}`);
        }
        for (const [batchId, list] of Object.entries(videos)) {
          const batch = batches[batchId];
          if (!batch || !matchesWorkspace(batch.workspace_ids)) continue;
          for (const video of list) {
            const chapters =
              loadSavedChapters(video.youtube_id || video.id) ??
              getCuratedYouTubeChapters(video.youtube_id, video.duration_sec);
            add(
              'lecture',
              video.id,
              [batch.title, video.title, ...chapters.map((chapter) => chapter.title), ...(notes[video.id] ?? []).map((note) => note.content_md)].join('\n'),
            );
          }
        }
        for (const material of Object.values(materials)) {
          if (!matchesWorkspace(material.workspace_ids)) continue;
          if (material.file_type === 'note') {
            const meta = parseNoteMeta(material.content_md);
            if (!meta.isLocked && !meta.trashedAt)
              add('note', material.id, `${material.title}\n${stripNoteMetaHeader(material.content_md)}`);
          }
          if (material.file_type !== 'pdf') continue;
          let content = material.title;
          try {
            const blob = blobs[material.id] ?? (material.storage_path ? (await getCachedBlob(material.storage_path))?.blob : undefined);
            if (blob) {
              const { parseEphemeralFile } = await import('@/features/ai-playground/ephemeralFileParser');
              const pdf = await parseEphemeralFile(new File([blob], material.title || 'document.pdf', { type: 'application/pdf' }));
              content += ` ${pdf.pdfPages?.join(' ') ?? pdf.extractedText ?? ''}`;
            }
          } catch {
            // The title remains searchable when PDF text is unavailable.
          }
          add('pdf_chunk', material.id, content);
        }
        if (!active) return;
        setResults(matches.sort((a, b) => b.rank - a.rank).slice(0, 4));
      })().catch(() => {
        if (active) setResults([]);
      });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [owner, query, workspace, materials, blobs, videos, batches, notes, revision]);

  return results;
}
