import { afterEach, expect, it, vi } from 'vitest';
import { fetchVideoMeta } from './metaClient';
import { usePlayerStore, type ActiveTrackMeta } from '@/stores/usePlayerStore';

const cache = vi.hoisted(() => new Map<string, Blob>());
vi.mock('@/lib/dexie', () => ({
  getCachedBlob: async (key: string) => (cache.has(key) ? { blob: cache.get(key) } : undefined),
  cacheBlob: async (key: string, blob: Blob) => cache.set(key, blob),
}));
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'test' } } }) } },
}));
afterEach(() => {
  cache.clear();
  vi.unstubAllGlobals();
  usePlayerStore.getState().clearTrack();
});

it('coalesces requests and reads cached YouTube results offline without quota', async () => {
  const video = {
    ok: true,
    videoId: 'abcdefghijk',
    durationSec: 5,
    description: 'test',
    resources: [],
    topComments: [],
    chapters: [],
  };
  const request = vi.fn(async () => Response.json(video));
  vi.stubGlobal('fetch', request);
  await Promise.all([fetchVideoMeta(video.videoId), fetchVideoMeta(video.videoId)]);
  expect(request).toHaveBeenCalledTimes(1);
  vi.stubGlobal('fetch', () => {
    throw new Error('offline');
  });
  expect(await fetchVideoMeta(video.videoId)).toEqual(video);
});
it('does not cache failed metadata responses', async () => {
  const request = vi.fn(async () => Response.json({ ok: false, reason: 'VIDEO_UNAVAILABLE' }));
  vi.stubGlobal('fetch', request);
  await expect(fetchVideoMeta('abcdefghijk')).rejects.toThrow();
  await expect(fetchVideoMeta('abcdefghijk')).rejects.toThrow();
  expect(cache.size).toBe(0);
  expect(request).toHaveBeenCalledTimes(2);
});
it('remembers playback rate per course and keeps YouTube out of the floating player', () => {
  const preferences = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => preferences.get(k),
      setItem: (k: string, v: string) => preferences.set(k, v),
    },
  });
  const player = usePlayerStore.getState();
  const track = {
    batchId: 'one',
    videoId: '1',
    sourceType: 'youtube',
    lastWatchedSec: 0,
    durationSec: 100,
  } as ActiveTrackMeta;
  player.loadTrack(track);
  player.setPlaybackRate(1.75);
  player.toggleMiniPlayer();
  expect(usePlayerStore.getState().isMiniPlayer).toBe(true);
  player.loadTrack({ ...track, batchId: 'two' });
  expect(usePlayerStore.getState().playbackRate).toBe(1);
  player.loadTrack({ ...track, videoId: '2' });
  expect(usePlayerStore.getState().playbackRate).toBe(1.75);
});
