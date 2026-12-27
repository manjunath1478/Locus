export interface ParsedYouTubeInput {
  playlistId: string | null;
  videoId: string | null;
  isValid: boolean;
  canonicalUrl: string | null;
}

const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Safely parses a YouTube playlist URL, watch URL, youtu.be short link,
 * or raw playlist/video ID without ever trusting arbitrary external hosts.
 */
export function parseYouTubeInput(rawInput: string): ParsedYouTubeInput {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { playlistId: null, videoId: null, isValid: false, canonicalUrl: null };
  }

  // Raw YouTube video ID (11 chars)
  if (VIDEO_ID_RE.test(trimmed)) {
    return {
      playlistId: null,
      videoId: trimmed,
      isValid: true,
      canonicalUrl: `https://www.youtube.com/watch?v=${trimmed}`,
    };
  }

  // Raw YouTube playlist ID (e.g. PL..., OLAK..., UU..., RD...)
  if (
    PLAYLIST_ID_RE.test(trimmed) &&
    !trimmed.includes('.') &&
    /^(PL|UU|LL|FL|OLAK|RD|WL)[a-zA-Z0-9_-]+$/.test(trimmed)
  ) {
    return {
      playlistId: trimmed,
      videoId: null,
      isValid: true,
      canonicalUrl: `https://www.youtube.com/playlist?list=${trimmed}`,
    };
  }

  let parsedUrl: URL;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    parsedUrl = new URL(withProtocol);
  } catch {
    return { playlistId: null, videoId: null, isValid: false, canonicalUrl: null };
  }

  const host = parsedUrl.hostname.toLowerCase().replace(/^www\./, '');
  const isAllowedHost =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com';

  if (!isAllowedHost) {
    return { playlistId: null, videoId: null, isValid: false, canonicalUrl: null };
  }

  const rawList = parsedUrl.searchParams.get('list');
  const playlistId = rawList && PLAYLIST_ID_RE.test(rawList) ? rawList : null;

  let videoId: string | null = null;
  if (host === 'youtu.be') {
    const segment = parsedUrl.pathname.split('/').filter(Boolean)[0] ?? '';
    if (VIDEO_ID_RE.test(segment)) {
      videoId = segment;
    }
  } else {
    const queryV = parsedUrl.searchParams.get('v');
    if (queryV && VIDEO_ID_RE.test(queryV)) {
      videoId = queryV;
    } else {
      const pathMatch = parsedUrl.pathname.match(
        /^\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})(?:\/|$)/,
      );
      if (pathMatch && VIDEO_ID_RE.test(pathMatch[1])) {
        videoId = pathMatch[1];
      }
    }
  }

  if (!playlistId && !videoId) {
    return { playlistId: null, videoId: null, isValid: false, canonicalUrl: null };
  }

  const canonicalUrl = playlistId
    ? `https://www.youtube.com/playlist?list=${playlistId}`
    : `https://www.youtube.com/watch?v=${videoId}`;

  return {
    playlistId,
    videoId,
    isValid: true,
    canonicalUrl,
  };
}

/**
 * Returns true for personalized/auto-generated YouTube mixes (`RD*`, `LL`, `WL`)
 * that YouTube Data API v3 cannot resolve as public playlists.
 */
export function isPersonalizedYouTubeMixId(
  playlistId: string | null | undefined,
): boolean {
  if (!playlistId) return false;
  return /^(RD|LL|WL)/i.test(playlistId.trim());
}

/**
 * Extracts a fallback single video ID from a Mix URL (`v=...`) or `RD<11-char-id>`.
 */
export function extractVideoIdFromMixOrUrl(rawInput: string): string | null {
  const parsed = parseYouTubeInput(rawInput);
  if (parsed.videoId) return parsed.videoId;
  const listId = parsed.playlistId?.trim() ?? '';
  const rdMatch = listId.match(/^RD([a-zA-Z0-9_-]{11})$/);
  if (rdMatch) return rdMatch[1];
  const rdPrefixMatch = listId.match(/^RD(?:MM|AMVM)?([a-zA-Z0-9_-]{11})$/);
  if (rdPrefixMatch) return rdPrefixMatch[1];
  return null;
}

/**
 * Strips YouTube hashtag clutter (#motivation, #shorts, etc.) and trailing
 * separators so course and lecture titles stay clean across LOCUS.
 */
export function cleanYouTubeTitle(raw: string | null | undefined): string {
  if (!raw) return '';
  const stripped = raw
    .replace(/(?:^|\s)#[\p{L}\p{N}_-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[\s|·—–/-]+$/g, '')
    .trim();
  return stripped || raw.replace(/#/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Parses YouTube Data API v3 ISO-8601 durations (e.g. "PT1H23M45S", "PT12M5S", "PT48S")
 * into whole seconds.
 */
export function parseIso8601Duration(iso: string | null | undefined): number {
  if (!iso || typeof iso !== 'string') {
    return 0;
  }
  const match = iso.trim().match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) {
    return 0;
  }
  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const minutes = match[2] ? Number.parseInt(match[2], 10) : 0;
  const seconds = match[3] ? Number.parseInt(match[3], 10) : 0;
  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Parses colon-formatted duration strings ("1:05:12" or "14:30") into seconds.
 */
export function parseDurationText(text: string | null | undefined): number {
  if (!text || typeof text !== 'string') {
    return 0;
  }
  const parts = text
    .trim()
    .split(':')
    .map((segment) => Number.parseInt(segment, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) {
    return 0;
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 1) {
    return parts[0];
  }
  return 0;
}

/**
 * Formats seconds cleanly as MM:SS or H:MM:SS for player telemetry and [MM:SS] note stamps.
 */
export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Honest duration formatter that never mislabels unknown/unloaded durations as "0:00" (B-15).
 */
export function formatDurationLabel(
  seconds: number | null | undefined,
  unknownLabel = 'Duration pending',
): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return unknownLabel;
  }
  return formatTimestamp(seconds);
}

/**
 * Computes genuine watched playback delta between two consecutive playback ticks,
 * ignoring manual seeks, scrubs, or backward jumps so scrubbing to 95% cannot fake completion (B-09).
 */
export function accumulateWatchedDelta(
  prevSec: number | null,
  nextSec: number,
  maxContinuousStepSec = 2.5,
): number {
  if (
    prevSec === null ||
    !Number.isFinite(prevSec) ||
    !Number.isFinite(nextSec)
  ) {
    return 0;
  }
  const delta = nextSec - prevSec;
  if (delta <= 0 || delta > maxContinuousStepSec) {
    return 0;
  }
  return delta;
}

/**
 * Returns true when playback crosses the 90% auto-completion threshold.
 * When `watchedSec` is supplied, also enforces genuine watched-time coverage (>= 80% of duration)
 * so scrubbing straight to the end never triggers false completion (B-09).
 */
export function shouldAutoComplete(
  currentSec: number,
  durationSec: number,
  watchedSec?: number,
): boolean {
  if (!Number.isFinite(currentSec) || !Number.isFinite(durationSec) || durationSec <= 0) {
    return false;
  }
  const reachedPosition = currentSec / durationSec >= 0.9;
  if (!reachedPosition) return false;
  if (watchedSec === undefined) {
    return true;
  }
  if (!Number.isFinite(watchedSec) || watchedSec <= 0) {
    return false;
  }
  const minRequiredWatched =
    durationSec <= 15 ? durationSec * 0.7 : durationSec * 0.8;
  return watchedSec >= minRequiredWatched;
}

/**
 * Evaluates auto-completion for both mid-playback ticks and natural `ended` events
 * using genuine accumulated watch time (B-09).
 */
export function shouldAutoCompleteWithWatchTime(params: {
  currentSec: number;
  durationSec: number;
  watchedSec: number;
  ended?: boolean;
}): boolean {
  const { currentSec, durationSec, watchedSec, ended = false } = params;
  if (!Number.isFinite(watchedSec) || watchedSec <= 0) {
    return false;
  }
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    // Unknown duration: only auto-complete on natural `ended` after meaningful playback
    return ended && watchedSec >= 10;
  }
  if (ended) {
    const endedMinWatched =
      durationSec <= 15 ? durationSec * 0.65 : durationSec * 0.75;
    return watchedSec >= endedMinWatched;
  }
  return shouldAutoComplete(currentSec, durationSec, watchedSec);
}

/**
 * Computes whether an active A-B concept loop should wrap back to point A.
 */
export function resolveAbLoopTarget(
  currentSec: number,
  loopA: number | null,
  loopB: number | null,
): number | null {
  if (loopA === null || loopB === null) {
    return null;
  }
  const start = Math.min(loopA, loopB);
  const end = Math.max(loopA, loopB);
  if (end - start < 0.5) {
    return null;
  }
  if (currentSec >= end - 0.15) {
    return start;
  }
  return null;
}

/**
 * Determines whether to intercept playback ~0.5s before YouTube's ENDED state
 * so LOCUS can show its clean Up Next / Replay overlay instead of YouTube's grid.
 */
export function shouldInterceptEndScreen(
  currentSec: number,
  durationSec: number,
): boolean {
  if (!Number.isFinite(currentSec) || !Number.isFinite(durationSec) || durationSec < 4) {
    return false;
  }
  return durationSec - currentSec <= 0.65 && currentSec > 1;
}

/**
 * Builds canonical deep-link for Exam Revision Queue items pointing to an exact lecture second.
 */
export function buildRevisionDeepLink(
  batchId: string,
  videoId: string,
  currentSec: number,
): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(currentSec) ? currentSec : 0));
  return `/batches/${encodeURIComponent(batchId)}?v=${encodeURIComponent(videoId)}&t=${sec}`;
}

/**
 * Builds a safe YouTube watch URL for the bottom-right attribution badge.
 */
export function buildYouTubeWatchUrl(youtubeId: string, currentSec = 0): string {
  if (!VIDEO_ID_RE.test(youtubeId)) {
    return 'https://www.youtube.com';
  }
  const sec = Math.max(0, Math.floor(Number.isFinite(currentSec) ? currentSec : 0));
  return sec > 0
    ? `https://www.youtube.com/watch?v=${youtubeId}&t=${sec}s`
    : `https://www.youtube.com/watch?v=${youtubeId}`;
}

export function getYouTubeThumbnail(
  youtubeId: string,
  quality: 'hqdefault' | 'mqdefault' | 'maxresdefault' = 'hqdefault',
): string {
  if (!VIDEO_ID_RE.test(youtubeId)) {
    return '';
  }
  return `https://i.ytimg.com/vi/${youtubeId}/${quality}.jpg`;
}
