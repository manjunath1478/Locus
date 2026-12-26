import { cacheBlob, getCachedBlob } from '@/lib/dexie';
import { supabase } from '@/lib/supabase';
import type { youtubeMeta } from '../../../supabase/functions/_shared/youtubeMeta';

type ResponseData = Awaited<ReturnType<typeof youtubeMeta>>;
export type VideoMeta = Extract<ResponseData, { videoId: string }>;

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

async function callYoutubeMetaEdge(body: Record<string, string>): Promise<ResponseData> {
  const { url, anonKey, configured } = getSupabaseEdgeConfig();
  if (configured) {
    let accessToken = anonKey;
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) accessToken = data.session.access_token;
    } catch {
      // fall back to anon key JWT
    }

    let response: Response;
    try {
      response = await fetch(`${url}/functions/v1/youtube-meta`, {
        method: 'POST',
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
        throw new Error('YouTube metadata requires YOUTUBE_API_KEY in Supabase Edge Function secrets.');
      }
      throw new Error(errJson?.error || `YouTube metadata unavailable (HTTP ${response.status}).`);
    }

    const parsed = (await response.json().catch(() => null)) as ResponseData | null;
    if (!parsed) throw new Error('Invalid response from YouTube metadata service.');
    return parsed;
  }

  // Secondary fallback only when VITE_SUPABASE_URL is absent
  let devResp: Response;
  try {
    devResp = await fetch('/api/dev-youtube-meta', {
      method: 'POST',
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

async function request(body: Record<string, string>) {
  const data = await callYoutubeMetaEdge(body);
  if (!data?.ok) {
    if (data?.reason === 'YOUTUBE_API_KEY_MISSING') {
      throw new Error('YouTube metadata requires YOUTUBE_API_KEY in Supabase Edge Function secrets.');
    }
    if (data?.reason === 'VIDEO_UNAVAILABLE') {
      throw new Error('YouTube video metadata unavailable for this video ID.');
    }
    if (data?.reason === 'INVALID_REQUEST') {
      throw new Error('Invalid YouTube metadata request.');
    }
    throw new Error('YouTube metadata unavailable. Try again later.');
  }
  return data;
}

export async function fetchPlaylist(playlistId: string) {
  const data = await request({ action: 'playlist-diff', playlistId });
  if (!data.videos) throw new Error('Playlist unavailable.');
  return data.videos;
}

const pending = new Map<string, Promise<VideoMeta>>();
async function readVideo(videoId: string) {
  const path = 'youtube-meta/v1/' + videoId;
  const cached = await getCachedBlob(path).catch(() => undefined);
  if (cached) {
    try {
      return JSON.parse(await cached.blob.text()) as VideoMeta;
    } catch {
      /* Replace corrupt records. */
    }
  }
  const data = await request({ action: 'video-meta', videoId });
  if (!data.videoId) throw new Error('Video unavailable.');
  await cacheBlob(path, new Blob([JSON.stringify(data)], { type: 'application/json' })).catch(
    () => {},
  );
  return data;
}

export function fetchVideoMeta(videoId: string) {
  const inflight = pending.get(videoId);
  if (inflight) return inflight;
  const promise = readVideo(videoId).finally(() => pending.delete(videoId));
  pending.set(videoId, promise);
  return promise;
}
