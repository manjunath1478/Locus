import { parseChapters, parseResources, durationSeconds } from './metaParser.ts';

interface Item {
  snippet: {
    title: string;
    description?: string;
    resourceId?: { videoId: string };
    topLevelComment?: {
      snippet: { textDisplay: string; authorDisplayName: string; likeCount: number };
    };
  };
  contentDetails?: { duration: string };
}
interface Page {
  items: Item[];
  nextPageToken?: string;
  disabled?: boolean;
}

export async function youtubeMeta(body: unknown, key?: string, request = fetch) {
  if (!key?.trim()) return { ok: false, reason: 'YOUTUBE_API_KEY_MISSING' } as const;
  async function list(path: string, params: Record<string, string>): Promise<Page> {
    const url = new URL('https://www.googleapis.com/youtube/v3/' + path);
    url.search = new URLSearchParams({ part: 'snippet', ...params, key: key!.trim() }).toString();
    const response = await request(url, { signal: AbortSignal.timeout(12000) });
    if (path === 'commentThreads' && response.status === 403) return { items: [], disabled: true };
    if (!response.ok) throw new Error('YouTube unavailable');
    return response.json();
  }
  const { action, videoId, playlistId } = (body ?? {}) as Record<string, unknown>;
  try {
    if (action === 'video-meta' && typeof videoId === 'string' && /^[\w-]{11}$/.test(videoId)) {
      const [videos, comments] = await Promise.all([
        list('videos', { part: 'snippet,contentDetails', id: videoId }),
        list('commentThreads', {
          videoId,
          order: 'relevance',
          maxResults: '20',
          textFormat: 'plainText',
        }),
      ]);
      const video = videos.items[0];
      if (!video) return { ok: false, reason: 'VIDEO_UNAVAILABLE' } as const;
      const description = video.snippet.description ?? '';
      const topComments = comments.items.slice(0, 20).flatMap((item) => {
        const comment = item.snippet.topLevelComment?.snippet;
        return comment
          ? [
              {
                author: comment.authorDisplayName,
                text: comment.textDisplay,
                likes: comment.likeCount,
              },
            ]
          : [];
      });
      return {
        ok: true,
        videoId,
        description,
        durationSec: durationSeconds(video.contentDetails?.duration ?? ''),
        chapters: parseChapters(description),
        resources: parseResources(description),
        topComments,
        commentsDisabled: !!comments.disabled,
      } as const;
    }
    if (
      action === 'playlist-diff' &&
      typeof playlistId === 'string' &&
      /^[\w-]{10,64}$/.test(playlistId)
    ) {
      const videos: { youtubeId: string; title: string }[] = [];
      const seen = new Set<string>();
      let pageToken = '';
      do {
        if (seen.has(pageToken) || seen.size >= 100) throw new Error('Incomplete playlist');
        seen.add(pageToken);
        const page = await list('playlistItems', {
          playlistId,
          maxResults: '50',
          ...(pageToken ? { pageToken } : {}),
        });
        for (const { snippet } of page.items) {
          const youtubeId = snippet.resourceId?.videoId;
          if (youtubeId && !/^(Private|Deleted) video$/i.test(snippet.title))
            videos.push({ youtubeId, title: snippet.title });
        }
        pageToken = page.nextPageToken ?? '';
      } while (pageToken);
      return { ok: true, videoIds: videos.map((v) => v.youtubeId), videos } as const;
    }
    return { ok: false, reason: 'INVALID_REQUEST' } as const;
  } catch {
    return { ok: false, reason: 'YOUTUBE_UNAVAILABLE' } as const;
  }
}
