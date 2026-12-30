/**
 * LOCUS — Supabase Edge Function: youtube-playlist
 * 100% ₹0/month 3-Tier Real YouTube Playlist & Single-Video Metadata Extractor
 *
 * POST { urlOrId: string, pageToken?: string }
 * Returns:
 * {
 *   title: string,
 *   channelTitle: string,
 *   thumbnailUrl: string,
 *   isPlaylist: boolean,
 *   sourceTier: 'youtube-api-v3' | 'innertube' | 'invidious',
 *   videos: [{ youtubeId, title, durationSec, position, thumbnailUrl }],
 *   nextPageToken: string | null
 * }
 *
 * Tier 1 (Primary): Official YouTube Data API v3 (playlists + playlistItems + videos.list contentDetails)
 * Tier 2 (Zero-Key Fallback): Native YouTube HTML ytInitialData + INNERTUBE_API_KEY continuationToken browse loop (up to 1,000 videos) + oembed for single videos
 * Tier 3 (Secondary Fallback): Healthy Invidious mirrors dynamically loaded from api.invidious.io/instances.json
 * STRICTLY OMITS Tier 4 (Fake AI Syllabus Fallback) — never fabricates video lists.
 */

import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

interface ExtractedVideo {
  youtubeId: string;
  title: string;
  durationSec: number;
  position: number;
  thumbnailUrl: string;
}

interface ExtractionResult {
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  isPlaylist: boolean;
  sourceTier: 'youtube-api-v3' | 'innertube' | 'invidious';
  videos: ExtractedVideo[];
  nextPageToken: string | null;
  totalExpected?: number | null;
  isPartial?: boolean;
  warning?: string | null;
}

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

function parseYouTubeTarget(rawInput: string): {
  playlistId: string | null;
  videoId: string | null;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { playlistId: null, videoId: null };
  }
  if (VIDEO_ID_RE.test(trimmed)) {
    return { playlistId: null, videoId: trimmed };
  }
  if (
    PLAYLIST_ID_RE.test(trimmed) &&
    !trimmed.includes('.') &&
    /^(PL|UU|LL|FL|OLAK|RD|WL)[a-zA-Z0-9_-]+$/.test(trimmed)
  ) {
    return { playlistId: trimmed, videoId: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return { playlistId: null, videoId: null };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const allowed =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com';
  if (!allowed) {
    return { playlistId: null, videoId: null };
  }

  const listParam = parsed.searchParams.get('list');
  const playlistId = listParam && PLAYLIST_ID_RE.test(listParam) ? listParam : null;

  let videoId: string | null = null;
  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    if (VIDEO_ID_RE.test(seg)) videoId = seg;
  } else {
    const vParam = parsed.searchParams.get('v');
    if (vParam && VIDEO_ID_RE.test(vParam)) {
      videoId = vParam;
    } else {
      const m = parsed.pathname.match(/^\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})(?:\/|$)/);
      if (m && VIDEO_ID_RE.test(m[1])) videoId = m[1];
    }
  }

  return { playlistId, videoId };
}

function parseIso8601Duration(iso?: string): number {
  if (!iso) return 0;
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  return (
    (m[1] ? Number.parseInt(m[1], 10) * 3600 : 0) +
    (m[2] ? Number.parseInt(m[2], 10) * 60 : 0) +
    (m[3] ? Number.parseInt(m[3], 10) : 0)
  );
}

function parseDurationText(text?: string): number {
  if (!text) return 0;
  const parts = text.trim().split(':').map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] ?? 0;
}

async function fetchWithTimeout(
  signal: AbortSignal,
  url: string,
  init: RequestInit = {},
  timeoutMs = 7500,
): Promise<Response> {
  // Keep the deadline active through response body consumption.
  const timeout = AbortSignal.timeout(timeoutMs);
  return fetch(url, { ...init, signal: AbortSignal.any([timeout, signal]) });
}

const unavailable = (title: unknown) =>
  typeof title === 'string' && /^\[?(?:private|deleted|unavailable) video\]?$/i.test(title.trim());

// =============================================================================
// TIER 1 (PRIMARY) — Official YouTube Data API v3 (10,000 free units/day)
// =============================================================================
async function fetchDurationsViaYouTubeApi(
  signal: AbortSignal,
  videoIds: string[],
  apiKey: string,
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const url =
      `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(chunk.join(','))}&key=${encodeURIComponent(apiKey)}`;
    const res = await fetchWithTimeout(signal, url).catch(() => null);
    if (!res?.ok || signal.aborted) break;
    const data = (await res.json().catch(() => ({}))) as {
      items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
    };
    for (const item of data.items ?? []) {
      if (item.id) {
        map.set(item.id, parseIso8601Duration(item.contentDetails?.duration));
      }
    }
  }
  return map;
}

async function extractTier1YouTubeApi(
  signal: AbortSignal,
  playlistId: string | null,
  videoId: string | null,
  apiKey: string,
  initialPageToken?: string,
): Promise<ExtractionResult | null> {
  try {
    if (playlistId) {
      const metaRes = await fetchWithTimeout(signal,
        `https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(apiKey)}`,
      );
      if (!metaRes.ok) return null;
      const metaJson = (await metaRes.json()) as {
        items?: Array<{
          snippet?: {
            title?: string;
            channelTitle?: string;
            thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
          };
        }>;
      };
      const metaSnippet = metaJson.items?.[0]?.snippet;
      const playlistTitle = metaSnippet?.title || 'YouTube Study Batch';
      const channelTitle = metaSnippet?.channelTitle || 'YouTube';
      let coverThumb =
        metaSnippet?.thumbnails?.high?.url ||
        metaSnippet?.thumbnails?.medium?.url ||
        '';

      const collected: Array<{
        youtubeId: string;
        title: string;
        thumbnailUrl: string;
      }> = [];
      const seen = new Set<string>();
      let pageToken: string | undefined = initialPageToken;
      let pagesFetched = 0;

      let totalExpected: number | null = null;
      const started = Date.now();
      const visited = new Set<string>();
      do {
        if (pageToken && visited.has(pageToken)) break;
        if (pageToken) visited.add(pageToken);
        pagesFetched++;
        const params = new URLSearchParams({
          part: 'snippet,contentDetails',
          playlistId,
          maxResults: '50',
          key: apiKey,
        });
        if (pageToken) params.set('pageToken', pageToken);

        const itemsRes = await fetchWithTimeout(signal,
          `https://www.googleapis.com/youtube/v3/playlistItems?${params.toString()}`,
        ).catch(() => null);
        if (!itemsRes?.ok || signal.aborted) break;
        const itemsJson = (await itemsRes.json().catch(() => ({}))) as {
          nextPageToken?: string;
          pageInfo?: { totalResults?: number };
          items?: Array<{
            snippet?: {
              title?: string;
              resourceId?: { videoId?: string };
              thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
            };
            contentDetails?: { videoId?: string };
          }>;
        };

        if (
          totalExpected === null &&
          typeof itemsJson.pageInfo?.totalResults === 'number' &&
          itemsJson.pageInfo.totalResults > 0
        ) {
          totalExpected = itemsJson.pageInfo.totalResults;
        }

        if (!Array.isArray(itemsJson?.items)) break;
        for (const item of itemsJson.items) {
          if (!item) continue;
          const vId =
            item.contentDetails?.videoId || item.snippet?.resourceId?.videoId;
          if (!vId || !VIDEO_ID_RE.test(vId) || seen.has(vId)) continue;
          const title = (typeof item.snippet?.title === 'string' && item.snippet.title.trim()) || `Lecture ${collected.length + 1}`;
          if (unavailable(title)) continue;
          seen.add(vId);
          collected.push({
            youtubeId: vId,
            title,
            thumbnailUrl:
              item.snippet?.thumbnails?.high?.url ||
              item.snippet?.thumbnails?.medium?.url ||
              `https://i.ytimg.com/vi/${vId}/hqdefault.jpg`,
          });
        }

        pageToken = itemsJson.nextPageToken;
        if (initialPageToken || pagesFetched >= 40 || Date.now() - started > 12_000) break;
      } while (pageToken && collected.length < 2000);

      if (collected.length === 0) return null;

      const durations = new Map<string, number>();
      for (let i = 0; i < collected.length && Date.now() - started < 15_000; i += 200) {
        await Promise.all([0, 50, 100, 150].map(async offset => {
          const ids = collected.slice(i + offset, i + offset + 50).map(v => v.youtubeId);
          const chunk = await fetchDurationsViaYouTubeApi(signal, ids, apiKey);
          for (const [id, duration] of chunk) durations.set(id, duration);
        }));
      }
      if (!coverThumb) coverThumb = collected[0].thumbnailUrl;

      const isPartial = Boolean(pageToken);
      return {
        title: playlistTitle,
        channelTitle,
        thumbnailUrl: coverThumb,
        isPlaylist: true,
        sourceTier: 'youtube-api-v3',
        videos: collected.map((v, idx) => ({
          youtubeId: v.youtubeId,
          title: v.title,
          durationSec: durations.get(v.youtubeId) ?? 0,
          position: idx,
          thumbnailUrl: v.thumbnailUrl,
        })),
        nextPageToken: pageToken ?? null,
        totalExpected,
        isPartial,
        warning: isPartial
          ? `Imported ${collected.length}${totalExpected ? ` of ${totalExpected}` : ''} lectures; resume to load remaining pages.`
          : null,
      };
    }

    if (videoId) {
      const res = await fetchWithTimeout(signal,
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(apiKey)}`,
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        items?: Array<{
          snippet?: {
            title?: string;
            channelTitle?: string;
            thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
          };
          contentDetails?: { duration?: string };
        }>;
      };
      const item = data.items?.[0];
      if (!item?.snippet?.title) return null;
      const thumb =
        item.snippet.thumbnails?.high?.url ||
        item.snippet.thumbnails?.medium?.url ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      return {
        title: item.snippet.title,
        channelTitle: item.snippet.channelTitle || 'YouTube',
        thumbnailUrl: thumb,
        isPlaylist: false,
        sourceTier: 'youtube-api-v3',
        videos: [
          {
            youtubeId: videoId,
            title: item.snippet.title,
            durationSec: parseIso8601Duration(item.contentDetails?.duration),
            position: 0,
            thumbnailUrl: thumb,
          },
        ],
        nextPageToken: null,
      };
    }
  } catch {
    return null;
  }
  return null;
}

// =============================================================================
// TIER 2 (ZERO-KEY FALLBACK) — Native YouTube HTML + InnerTube Continuation
// =============================================================================
function extractJsonBlock(html: string, marker: string): unknown | null {
  const idx = html.indexOf(marker);
  if (idx === -1) return null;
  const start = html.indexOf('{', idx + marker.length);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function findKeys(obj: unknown, targetKey: string, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (!obj || typeof obj !== 'object') return out;
  if (Array.isArray(obj)) {
    for (const item of obj) findKeys(item, targetKey, out);
    return out;
  }
  const rec = obj as Record<string, unknown>;
  for (const key of Object.keys(rec)) {
    const val = rec[key];
    if (key === targetKey && val && typeof val === 'object' && !Array.isArray(val)) {
      out.push(val as Record<string, unknown>);
    } else if (val && typeof val === 'object') {
      findKeys(val, targetKey, out);
    }
  }
  return out;
}

function findContinuationToken(obj: unknown): string | null {
  const cmds = findKeys(obj, 'continuationCommand');
  for (const cmd of cmds) {
    if (typeof cmd.token === 'string' && cmd.token.length > 20) {
      return cmd.token;
    }
  }
  return null;
}

function readRendererTitle(item: Record<string, unknown>, fallback: string): string {
  const titleObj = item.title as
    | { runs?: Array<{ text?: string }>; simpleText?: string }
    | undefined;
  if (Array.isArray(titleObj?.runs) && titleObj.runs[0]?.text) {
    return titleObj.runs[0].text;
  }
  if (typeof titleObj?.simpleText === 'string') {
    return titleObj.simpleText;
  }
  return fallback;
}

function readRendererDurationSec(item: Record<string, unknown>): number {
  if (typeof item.lengthSeconds === 'string' || typeof item.lengthSeconds === 'number') {
    const parsed = Number.parseInt(String(item.lengthSeconds), 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const lengthText = item.lengthText as { simpleText?: string; runs?: Array<{ text?: string }> } | undefined;
  if (typeof lengthText?.simpleText === 'string') {
    const sec = parseDurationText(lengthText.simpleText);
    if (sec > 0) return sec;
  }
  if (Array.isArray(lengthText?.runs) && lengthText.runs[0]?.text) {
    const sec = parseDurationText(lengthText.runs[0].text);
    if (sec > 0) return sec;
  }
  // Newer YouTube playlistVideoRenderer embeds duration inside thumbnailOverlays
  const overlays = item.thumbnailOverlays;
  if (Array.isArray(overlays)) {
    for (const overlay of overlays) {
      const ts = (overlay as { thumbnailOverlayTimeStatusRenderer?: { text?: { simpleText?: string; runs?: Array<{ text?: string }> } } })
        ?.thumbnailOverlayTimeStatusRenderer?.text;
      const raw = ts?.simpleText ?? ts?.runs?.[0]?.text;
      if (typeof raw === 'string') {
        const sec = parseDurationText(raw);
        if (sec > 0) return sec;
      }
    }
  }
  return 0;
}

async function extractTier2InnerTube(
  signal: AbortSignal,
  playlistId: string | null,
  videoId: string | null,
): Promise<ExtractionResult | null> {
  try {
    if (!playlistId && videoId) {
      const oembedRes = await fetchWithTimeout(signal,
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      );
      if (!oembedRes.ok) return null;
      const oembed = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      if (!oembed.title) return null;
      const thumb =
        oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      return {
        title: oembed.title,
        channelTitle: oembed.author_name || 'YouTube',
        thumbnailUrl: thumb,
        isPlaylist: false,
        sourceTier: 'innertube',
        videos: [
          {
            youtubeId: videoId,
            title: oembed.title,
            durationSec: 0,
            position: 0,
            thumbnailUrl: thumb,
          },
        ],
        nextPageToken: null,
      };
    }

    if (!playlistId) return null;
    const canonicalUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
    const htmlRes = await fetchWithTimeout(signal, canonicalUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!htmlRes.ok) return null;
    const html = await htmlRes.text();

    const ytInitialData =
      extractJsonBlock(html, 'var ytInitialData =') ||
      extractJsonBlock(html, 'ytInitialData =') ||
      extractJsonBlock(html, 'ytInitialData=');
    if (!ytInitialData) return null;

    const metaList = findKeys(ytInitialData, 'playlistMetadataRenderer');
    const microList = findKeys(ytInitialData, 'microformatDataRenderer');
    const playlistTitle =
      (typeof metaList[0]?.title === 'string' && metaList[0].title) ||
      (typeof microList[0]?.title === 'string' && microList[0].title) ||
      'YouTube Study Batch';

    const ownerList = findKeys(ytInitialData, 'playlistSidebarSecondaryInfoRenderer');
    const ownerTitle = ownerList[0]
      ? (findKeys(ownerList[0], 'videoOwnerRenderer')[0]?.title as {
          runs?: Array<{ text?: string }>;
        } | undefined)?.runs?.[0]?.text
      : undefined;

    const results: ExtractedVideo[] = [];
    const seen = new Set<string>();

    const pushRenderers = (renderers: Record<string, unknown>[]) => {
      for (const item of renderers) {
        const vId = typeof item.videoId === 'string' ? item.videoId : '';
        if (!vId || !VIDEO_ID_RE.test(vId) || seen.has(vId)) continue;
        const title = readRendererTitle(item, `Lecture ${results.length + 1}`);
        if (item.isPlayable === false || unavailable(title)) continue;
        seen.add(vId);
        results.push({
          youtubeId: vId,
          title,
          durationSec: readRendererDurationSec(item),
          position: results.length,
          thumbnailUrl: `https://i.ytimg.com/vi/${vId}/hqdefault.jpg`,
        });
        if (results.length >= 2500) break;
      }
    };

    pushRenderers(findKeys(ytInitialData, 'playlistVideoRenderer'));

    let continuationToken = findContinuationToken(ytInitialData);
    if (!continuationToken) {
      const rx = html.match(/"continuationCommand"\s*:\s*\{\s*"token"\s*:\s*"([^"]+)"/i);
      if (rx) continuationToken = rx[1];
    }

    const apiKeyMatch =
      html.match(/"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/i) ||
      html.match(/"innertubeApiKey"\s*:\s*"([^"]+)"/i);
    const innertubeApiKey = apiKeyMatch?.[1] ?? null;
    const clientVersionMatch =
      html.match(/"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"/i) ||
      html.match(/"clientVersion"\s*:\s*"([^"]+)"/i);
    const clientVersion = clientVersionMatch?.[1] ?? '2.20241101.01.00';

    if (continuationToken && innertubeApiKey && results.length < 2500) {
      const started = Date.now();
      let loops = 0;
      while (continuationToken && results.length < 2500 && loops < 60 && Date.now() - started < 12_000) {
        loops++;
        const browseRes = await fetchWithTimeout(signal,
          `https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(innertubeApiKey)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': USER_AGENT,
            },
            body: JSON.stringify({
              context: {
                client: {
                  clientName: 'WEB',
                  clientVersion,
                  originalUrl: canonicalUrl,
                  platform: 'DESKTOP',
                },
              },
              continuation: continuationToken,
            }),
          },
        ).catch(() => null);
        if (!browseRes?.ok) break;
        const cData = await browseRes.json().catch(() => null);
        if (!cData) break;
        const prevCount = results.length;
        pushRenderers(findKeys(cData, 'playlistVideoRenderer'));
        if (results.length === prevCount) break;
        continuationToken = findContinuationToken(cData);
      }
    }

    if (results.length === 0) return null;

    const isPartial = Boolean(continuationToken);
    return {
      title: playlistTitle,
      channelTitle: ownerTitle || 'YouTube',
      thumbnailUrl: results[0].thumbnailUrl,
      isPlaylist: true,
      sourceTier: 'innertube',
      videos: results,
      nextPageToken: null,
      totalExpected: null,
      isPartial,
      warning: isPartial
        ? `Imported ${results.length} lectures via zero-key fallback; configure YOUTUBE_API_KEY for full pagination beyond this cap.`
        : null,
    };
  } catch {
    return null;
  }
}

// =============================================================================
// TIER 3 (SECONDARY FALLBACK) — Dynamic Healthy Invidious Mirrors
// =============================================================================
function isSafePublicHost(host: string): boolean {
  if (!HOSTNAME_RE.test(host)) return false;
  const lower = host.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    /^\d+\.\d+\.\d+\.\d+$/.test(lower)
  ) {
    return false;
  }
  return true;
}

async function getHealthyInvidiousMirrors(signal: AbortSignal): Promise<string[]> {
  const defaults = [
    'https://yewtu.be',
    'https://inv.nadeko.net',
    'https://invidious.nerdvpn.de',
    'https://invidious.privacydev.net',
  ];
  try {
    const res = await fetchWithTimeout(signal, 'https://api.invidious.io/instances.json', {}, 5000);
    if (!res.ok) return defaults;
    const data = await res.json();
    const loaded: string[] = [];
    if (Array.isArray(data)) {
      for (const entry of data) {
        if (
          Array.isArray(entry) &&
          typeof entry[0] === 'string' &&
          isSafePublicHost(entry[0])
        ) {
          const meta = entry[1] as { api?: boolean; type?: string } | undefined;
          if (meta?.type === 'https' && meta?.api !== false) {
            loaded.push(`https://${entry[0]}`);
          }
        }
        if (loaded.length >= 8) break;
      }
    }
    return loaded.length > 0 ? Array.from(new Set([...loaded, ...defaults])) : defaults;
  } catch {
    return defaults;
  }
}

async function extractTier3Invidious(
  signal: AbortSignal,
  playlistId: string | null,
  videoId: string | null,
): Promise<ExtractionResult | null> {
  const mirrors = await getHealthyInvidiousMirrors(signal);

  for (const mirror of mirrors.slice(0, 6)) {
    if (signal.aborted) break;
    try {
      if (playlistId) {
        let page = 1;
        const firstRes = await fetchWithTimeout(signal,
          `${mirror}/api/v1/playlists/${encodeURIComponent(playlistId)}?page=1`,
          { headers: { 'User-Agent': USER_AGENT } },
          6000,
        );
        if (!firstRes.ok) continue;
        const firstData = (await firstRes.json()) as {
          title?: string;
          author?: string;
          videoCount?: number;
          videos?: Array<{ videoId?: string; title?: string; lengthSeconds?: number }>;
        };
        if (!Array.isArray(firstData.videos) || firstData.videos.length === 0) continue;

        const results: ExtractedVideo[] = [];
        const seen = new Set<string>();
        const totalExpected = firstData.videoCount ?? firstData.videos.length;

        const appendBatch = (
          items: Array<{ videoId?: string; title?: string; lengthSeconds?: number }>,
        ) => {
          for (const v of items) {
            if (!v?.videoId || unavailable(v.title) || !VIDEO_ID_RE.test(v.videoId) || seen.has(v.videoId)) continue;
            seen.add(v.videoId);
            results.push({
              youtubeId: v.videoId,
              title: v.title || `Lecture ${results.length + 1}`,
              durationSec: Number.isFinite(v.lengthSeconds) ? Number(v.lengthSeconds) : 0,
              position: results.length,
              thumbnailUrl: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
            });
          }
        };

        appendBatch(firstData.videos);

        while (results.length < totalExpected && results.length < 2500 && page < 60) {
          page++;
          const nextRes = await fetchWithTimeout(signal,
            `${mirror}/api/v1/playlists/${encodeURIComponent(playlistId)}?page=${page}`,
            { headers: { 'User-Agent': USER_AGENT } },
            6000,
          );
          if (!nextRes.ok) break;
          const nextData = (await nextRes.json()) as {
            videos?: Array<{ videoId?: string; title?: string; lengthSeconds?: number }>;
          };
          if (!Array.isArray(nextData.videos) || nextData.videos.length === 0) break;
          const before = results.length;
          appendBatch(nextData.videos);
          if (results.length === before) break;
        }

        if (results.length > 0) {
          const isPartial = results.length < totalExpected;
          return {
            title: firstData.title || 'YouTube Study Batch',
            channelTitle: firstData.author || 'YouTube',
            thumbnailUrl: results[0].thumbnailUrl,
            isPlaylist: true,
            sourceTier: 'invidious',
            videos: results,
            nextPageToken: null,
            totalExpected,
            isPartial,
            warning: isPartial
              ? `Imported ${results.length} of ${totalExpected} lectures via mirror fallback.`
              : null,
          };
        }
      } else if (videoId) {
        const res = await fetchWithTimeout(signal,
          `${mirror}/api/v1/videos/${encodeURIComponent(videoId)}`,
          { headers: { 'User-Agent': USER_AGENT } },
          6000,
        );
        if (!res.ok) continue;
        const data = (await res.json()) as {
          title?: string;
          author?: string;
          lengthSeconds?: number;
        };
        if (!data.title) continue;
        const thumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        return {
          title: data.title,
          channelTitle: data.author || 'YouTube',
          thumbnailUrl: thumb,
          isPlaylist: false,
          sourceTier: 'invidious',
          videos: [
            {
              youtubeId: videoId,
              title: data.title,
              durationSec: Number.isFinite(data.lengthSeconds) ? Number(data.lengthSeconds) : 0,
              position: 0,
              thumbnailUrl: thumb,
            },
          ],
          nextPageToken: null,
        };
      }
    } catch {
      continue;
    }
  }
  return null;
}

// =============================================================================
// EDGE FUNCTION ENTRYPOINT
// =============================================================================
Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return handleCorsPreflight(req);
  }

  const headers = buildCorsHeaders(req, {
    'Content-Type': 'application/json; charset=utf-8',
  });

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed. Send POST with { urlOrId }.' }),
      { status: 405, headers },
    );
  }

  const auth = await requireAuthenticatedUser(req, headers);
  if (auth.response) {
    return auth.response;
  }

  const rl = checkRateLimit(`ytpl:${auth.userId}`, 60, 60_000);
  if (!rl.allowed) {
    return new Response(
      JSON.stringify({ error: 'Too many requests. Please wait a moment.' }),
      {
        status: 429,
        headers: {
          ...headers,
          'Retry-After': String(rl.retryAfterSec),
        },
      },
    );
  }

  let body: { url?: unknown; urlOrId?: unknown; pageToken?: unknown };
  try {
    body = (await req.json()) as {
      url?: unknown;
      urlOrId?: unknown;
      pageToken?: unknown;
    };
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON request body.' }),
      { status: 400, headers },
    );
  }

  if (!body) return new Response(JSON.stringify({ error: 'Invalid request.' }), { status: 400, headers });
  const rawTarget =
    typeof body.urlOrId === 'string' && body.urlOrId.trim()
      ? body.urlOrId
      : typeof body.url === 'string' && body.url.trim()
        ? body.url
        : '';

  if (!rawTarget.trim()) {
    return new Response(
      JSON.stringify({ error: 'Provide a public YouTube playlist or video URL.' }),
      { status: 400, headers },
    );
  }

  const pageToken =
    typeof body.pageToken === 'string' && body.pageToken.trim()
      ? body.pageToken.trim()
      : undefined;

  const { playlistId, videoId } = parseYouTubeTarget(rawTarget);
  if (!playlistId && !videoId) {
    return new Response(
      JSON.stringify({
        error:
          'Unsupported link. Paste a valid public YouTube playlist URL, watch URL, youtu.be link, or ID.',
      }),
      { status: 400, headers },
    );
  }

  // Tier 1: Official YouTube Data API v3 (Primary when YOUTUBE_API_KEY secret is set)
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(23_000)]);
  const ytApiKey = Deno.env.get('YOUTUBE_API_KEY')?.trim();
  if (ytApiKey) {
    const tier1 = await extractTier1YouTubeApi(signal, playlistId, videoId, ytApiKey, pageToken);
    if (tier1) {
      return new Response(JSON.stringify(tier1), { status: 200, headers });
    }
  }

  if (pageToken || signal.aborted) {
    return new Response(JSON.stringify({ error: 'Playlist page unavailable. Retry the import to resume.' }),
      { status: signal.aborted ? 504 : 502, headers });
  }

  // Tier 2: Zero-Key Native YouTube HTML + InnerTube Continuation / oEmbed
  const tier2 = await extractTier2InnerTube(signal, playlistId, videoId);
  if (tier2) {
    return new Response(JSON.stringify(tier2), { status: 200, headers });
  }

  // Tier 3: Healthy Invidious Mirrors Fallback
  const tier3 = await extractTier3Invidious(signal, playlistId, videoId);
  if (tier3) {
    return new Response(JSON.stringify(tier3), { status: 200, headers });
  }

  // Tier 4 intentionally omitted — never fabricate fake video lists
  return new Response(
    JSON.stringify({
      error:
        'Could not extract this public YouTube playlist or video across YouTube API v3, InnerTube, and Invidious mirrors. Verify the playlist is public/unlisted and configure the free YOUTUBE_API_KEY Edge Function secret for guaranteed reliability.',
    }),
    { status: 502, headers },
  );
});
