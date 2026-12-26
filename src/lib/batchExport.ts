import { buildYouTubeWatchUrl, formatTimestamp } from '@/lib/youtube';
import type { Batch, BatchVideo } from '@/types/database';
import {
  buildExportFilename,
  exportJsonBackup,
  triggerTextDownload,
} from '@/utils/smartImportParser';

function slugifyTitle(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean.slice(0, 48) || 'playlist';
}

export interface BatchExportEntry {
  batch: Batch;
  videos: BatchVideo[];
}

export function buildPlaylistJsonPayload(entries: BatchExportEntry[]) {
  return {
    batches: entries.map(({ batch, videos }) => {
      const sorted = [...videos].sort((a, b) => a.position - b.position);
      return {
        title: batch.title,
        channelTitle: batch.channel_title ?? 'LOCUS Study Cohort',
        playlistId: batch.playlist_id,
        videoCount: sorted.length,
        lectures: sorted.map((v) => ({
          position: v.position,
          title: v.title,
          youtubeId: v.youtube_id,
          url: v.youtube_id ? buildYouTubeWatchUrl(v.youtube_id, 0) : null,
          durationSec: v.duration_sec,
          isCompleted: v.is_completed,
        })),
      };
    }),
  };
}

export function formatPlaylistsAsMarkdown(entries: BatchExportEntry[]): string {
  if (entries.length === 0) {
    return '# Empty Playlist Export\n';
  }
  return entries
    .map(({ batch, videos }) => {
      const sorted = [...videos].sort((a, b) => a.position - b.position);
      const header = `# ${batch.title}\n\n- **Channel:** ${batch.channel_title || 'YouTube'}\n- **Lectures:** ${sorted.length}`;
      const lines = sorted.map((v, idx) => {
        const dur = v.duration_sec > 0 ? ` (${formatTimestamp(v.duration_sec)})` : '';
        const check = v.is_completed ? '[x]' : '[ ]';
        const link = v.youtube_id
          ? `[${v.title}](${buildYouTubeWatchUrl(v.youtube_id, 0)})`
          : v.title;
        return `${idx + 1}. ${check} ${link}${dur}`;
      });
      return `${header}\n\n${lines.join('\n')}`;
    })
    .join('\n\n---\n\n');
}

export function formatPlaylistsAsUrlList(entries: BatchExportEntry[]): string {
  const urls: string[] = [];
  for (const { batch, videos } of entries) {
    const sorted = [...videos].sort((a, b) => a.position - b.position);
    if (entries.length > 1) {
      urls.push(`# ${batch.title} (${sorted.length} videos)`);
    }
    for (const v of sorted) {
      if (v.youtube_id) {
        urls.push(buildYouTubeWatchUrl(v.youtube_id, 0));
      }
    }
    if (entries.length > 1) {
      urls.push('');
    }
  }
  return urls.join('\n').trim();
}

export function exportBatchesJson(
  scopeName: string,
  entries: BatchExportEntry[],
): string {
  return exportJsonBackup('batches', scopeName, buildPlaylistJsonPayload(entries));
}

export function exportBatchesMarkdown(
  scopeName: string,
  entries: BatchExportEntry[],
): string {
  const base =
    entries.length === 1
      ? `${slugifyTitle(entries[0]!.batch.title)}-playlist`
      : buildExportFilename('batches', scopeName, 'md').replace(/\.md$/, '');
  const filename = base.endsWith('.md') ? base : `${base}.md`;
  triggerTextDownload(
    formatPlaylistsAsMarkdown(entries),
    filename,
    'text/markdown;charset=utf-8',
  );
  return filename;
}

export function exportBatchesUrlList(
  scopeName: string,
  entries: BatchExportEntry[],
): string {
  const base =
    entries.length === 1
      ? `${slugifyTitle(entries[0]!.batch.title)}-urls`
      : buildExportFilename('batches', scopeName, 'json').replace(/\.json$/, '-urls');
  const filename = `${base}.txt`;
  const content = formatPlaylistsAsUrlList(entries);
  triggerTextDownload(
    content || '# No YouTube URLs found in this playlist\n',
    filename,
    'text/plain;charset=utf-8',
  );
  return filename;
}
