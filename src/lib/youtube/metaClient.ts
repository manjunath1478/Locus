import { cacheBlob, getCachedBlob } from '@/lib/dexie';
import { supabase } from '@/lib/supabase';
import type { youtubeMeta } from '../../../supabase/functions/_shared/youtubeMeta';

type ResponseData = Awaited<ReturnType<typeof youtubeMeta>>;
export type VideoMeta = Extract<ResponseData, { videoId: string }> & {
  isFallback?: boolean;
  fallbackLabel?: string;
};

export async function fetchYouTubeOembedFallback(
  videoId: string,
  fallbackTitle?: string,
  durationSec = 0,
  signal?: AbortSignal,
): Promise<VideoMeta | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`,
    )}&format=json`;
    const res = await fetch(oembedUrl, { signal });
    if (!res.ok) return null;
    const payload = (await res.json().catch(() => null)) as {
      title?: string;
      author_name?: string;
    } | null;
    if (!payload?.title && !fallbackTitle) return null;
    return {
      ok: true,
      videoId,
      title: payload?.title?.trim() || fallbackTitle || 'Lecture Video',
      channelTitle: payload?.author_name?.trim() || 'YouTube',
      durationSec,
      description: '',
      chapters: [],
      topComments: [],
      commentsDisabled: false,
      resources: [],
      isFallback: true,
      fallbackLabel: 'Basic preview',
    } as unknown as VideoMeta;
  } catch {
    return null;
  }
}

function getSupabaseEdgeConfig() {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const url = env?.VITE_SUPABASE_URL?.trim().replace(/\/$/, '') ?? '';
  const anonKey = env?.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  return {
    url,
    anonKey,
    configured:
      url.length > 0 &&
      anonKey.length > 0 &&
      !url.includes('placeholder') &&
      !anonKey.includes('placeholder') &&
      Boolean(supabase),
  };
}

async function callYoutubeMetaEdge(body: Record<string, string>, signal?: AbortSignal): Promise<ResponseData> {
  const { url, anonKey, configured } = getSupabaseEdgeConfig();
  if (configured) {
    let accessToken: string | null = null;
    try {
      const { data } = await supabase.auth.getSession();
      accessToken = data.session?.access_token ?? null;
    } catch {
      accessToken = null;
    }

    if (!accessToken) {
      throw new Error('Metadata fallback active');
    }

    let response: Response;
    try {
      response = await fetch(`${url}/functions/v1/youtube-meta`, {
        method: 'POST', signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
          apikey: anonKey,
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error('Could not reach YouTube metadata service. Check your connection.');
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error('YouTube metadata authorization failed (HTTP ' + response.status + ').');
    }
    if (!response.ok) {
      const errJson = (await response.json().catch(() => null)) as { reason?: string; error?: string } | null;
      if (errJson?.reason?.endsWith('_MISSING')) {
        throw new Error('Metadata fallback active');
      }
      throw new Error('YouTube metadata temporarily unavailable.');
    }

    const parsed = (await response.json().catch(() => null)) as ResponseData | null;
    if (!parsed) throw new Error('Invalid response from YouTube metadata service.');
    return parsed;
  }

  // Secondary fallback only when VITE_SUPABASE_URL is absent
  let devResp: Response;
  try {
    devResp = await fetch('/api/dev-youtube-meta', {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach local YouTube metadata proxy.');
  }
  const parsed = (await devResp.json().catch(() => null)) as ResponseData | null;
  if (!parsed) throw new Error('YouTube metadata proxy returned an empty response.');
  return parsed;
}

async function request(body: Record<string, string>, signal?: AbortSignal) {
  const data = await callYoutubeMetaEdge(body, signal);
  if (!data?.ok) {
    if (data?.reason === 'YOUTUBE_API_KEY_MISSING') {
      throw new Error('Metadata fallback active');
    }
    if (data?.reason === 'VIDEO_UNAVAILABLE') {
      throw new Error('Video metadata unavailable.');
    }
    if (data?.reason === 'INVALID_REQUEST') {
      throw new Error('Invalid YouTube metadata request.');
    }
    throw new Error('YouTube metadata unavailable. Try again later.');
  }
  return data;
}

export async function fetchPlaylist(playlistId: string, signal?: AbortSignal) {
  const data = await request({ action: 'playlist-diff', playlistId }, signal);
  if (!data.videos) throw new Error('Playlist unavailable.');
  return data.videos;
}

const pending = new Map<string, Promise<VideoMeta>>();
async function readVideo(videoId: string, signal?: AbortSignal) {
  const path = 'youtube-meta/v1/' + videoId;
  const cached = await getCachedBlob(path).catch(() => undefined);
  if (cached) {
    try {
      return JSON.parse(await cached.blob.text()) as VideoMeta;
    } catch {
      /* Replace corrupt records. */
    }
  }
  let data: ResponseData;
  try {
    data = await request({ action: 'video-meta', videoId }, signal);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'Video metadata unavailable.' || msg === 'Invalid YouTube metadata request.') {
      throw err;
    }
    const oembedMeta = await fetchYouTubeOembedFallback(videoId, undefined, 0, signal);
    if (oembedMeta) {
      await cacheBlob(
        path,
        new Blob([JSON.stringify(oembedMeta)], { type: 'application/json' }),
      ).catch(() => {});
      return oembedMeta;
    }
    throw new Error('Offline metadata preview');
  }
  if (!data.videoId) throw new Error('Video unavailable.');
  await cacheBlob(path, new Blob([JSON.stringify(data)], { type: 'application/json' })).catch(
    () => {},
  );
  return data as VideoMeta;
}

export function fetchVideoMeta(videoId: string, signal?: AbortSignal) {
  if (signal) return readVideo(videoId, signal);
  const inflight = pending.get(videoId);
  if (inflight) return inflight;
  const promise = readVideo(videoId).finally(() => pending.delete(videoId));
  pending.set(videoId, promise);
  return promise;
}
