import { formatSmartClock, formatSmartDuration } from '@/lib/durationFormat';

export type AmbientChannelId =
  | 'rain'
  | 'brown'
  | 'pink'
  | 'embers'
  | 'cafe'
  | 'breeze';

export type FocusSoundscapeId =
  | 'deep-work-drone'
  | 'rain-thunder'
  | 'binaural-alpha'
  | 'temple-tanpura';

export type RepeatMode = 'off' | 'all' | 'one';

export interface FocusSoundscapeMeta {
  id: FocusSoundscapeId;
  trackId: string;
  title: string;
  artist: string;
  subtitle: string;
  accentColor: string;
}

export const BUILTIN_FOCUS_SOUNDSCAPES: readonly FocusSoundscapeMeta[] = [
  {
    id: 'deep-work-drone',
    trackId: 'soundscape-deep-work-drone',
    title: 'Deep Work Drone',
    artist: 'LOCUS Web Audio · Offline',
    subtitle: 'Warm harmonic sub-drone with gentle filter breath',
    accentColor: '#8B5CF6',
  },
  {
    id: 'rain-thunder',
    trackId: 'soundscape-rain-thunder',
    title: 'Rain & Thunder',
    artist: 'LOCUS Web Audio · Offline',
    subtitle: 'Steady monsoon rainfall over distant rolling thunder',
    accentColor: '#38BDF8',
  },
  {
    id: 'binaural-alpha',
    trackId: 'soundscape-binaural-alpha',
    title: 'Binaural Alpha 10Hz',
    artist: 'LOCUS Web Audio · Offline',
    subtitle: '200Hz / 210Hz stereo carrier tuned for calm flow state',
    accentColor: '#10B981',
  },
  {
    id: 'temple-tanpura',
    trackId: 'soundscape-temple-tanpura',
    title: 'Temple Tanpura',
    artist: 'LOCUS Web Audio · Offline',
    subtitle: 'Meditative Sa–Pa–Sa resonant string overtone bed',
    accentColor: '#F59E0B',
  },
] as const;

export const FOCUS_SOUNDSCAPE_MAP: Record<FocusSoundscapeId, FocusSoundscapeMeta> = {
  'deep-work-drone': BUILTIN_FOCUS_SOUNDSCAPES[0],
  'rain-thunder': BUILTIN_FOCUS_SOUNDSCAPES[1],
  'binaural-alpha': BUILTIN_FOCUS_SOUNDSCAPES[2],
  'temple-tanpura': BUILTIN_FOCUS_SOUNDSCAPES[3],
};

export interface AmbientChannelMeta {
  id: AmbientChannelId;
  label: string;
  subtitle: string;
  accentColor: string;
  themePair?: string;
}

export const AMBIENT_CHANNELS: readonly AmbientChannelMeta[] = [
  {
    id: 'rain',
    label: 'Monsoon Rain',
    subtitle: 'Bandpass rainfall with soft droplet swells',
    accentColor: '#38BDF8',
  },
  {
    id: 'brown',
    label: 'Deep Brown Noise',
    subtitle: 'Integrated Brownian spectrum for deep focus',
    accentColor: '#A78BFA',
  },
  {
    id: 'pink',
    label: 'Warm Pink Noise',
    subtitle: 'Balanced 1/f Kellet noise masking distractions',
    accentColor: '#F472B6',
  },
  {
    id: 'embers',
    label: 'Torch Embers',
    subtitle: 'Warm hearth rumble & soft crackle impulses',
    accentColor: '#F59E0B',
    themePair: 'Baahubali & Ramayana',
  },
  {
    id: 'breeze',
    label: 'Night Breeze',
    subtitle: 'Slow LFO-swept lowpass evening wind',
    accentColor: '#34D399',
  },
  {id:'cafe',label:'Café',subtitle:'Soft voices and cups',accentColor:'#BD896A'},
] as const;

export interface AmbientPreset {
  id: string;
  name: string;
  description: string;
  mix: Record<AmbientChannelId, number>;
}

export const AMBIENT_PRESETS: readonly AmbientPreset[] = [
  {
    id: 'monsoon-focus',
    name: 'Monsoon Focus',
    description: 'Steady rain over warm brown noise',
    mix: { rain: 0.62, brown: 0.38, pink: 0, embers: 0, cafe: 0, breeze: 0.18 },
  },
  {
    id: 'mahishmati-hearth',
    name: 'Torchlit Study',
    description: 'Crackling embers with quiet night breeze',
    mix: { rain: 0, brown: 0.24, pink: 0, embers: 0.68, cafe: 0, breeze: 0.28 },
  },
  {
    id: 'deep-brown-lock',
    name: 'Deep Brown Lock',
    description: 'Pure low-end noise floor for heavy problem solving',
    mix: { rain: 0, brown: 0.72, pink: 0.22, embers: 0, cafe: 0, breeze: 0 },
  },
  {
    id: 'midnight-rain-hearth',
    name: 'Rain & Embers',
    description: 'Sheltered indoor warmth while storms roll outside',
    mix: { rain: 0.55, brown: 0.15, pink: 0, embers: 0.5, cafe: 0, breeze: 0.15 },
  },
] as const;

export interface ParsedMusicImport {
  sourceType: 'youtube' | 'supabase';
  isYouTubeMusic: boolean;
  title: string;
  artist: string;
  youtubeId: string | null;
  isPlaylist: boolean;
  playlistId: string | null;
  externalUrl: string | null;
  canonicalUrl: string | null;
  coverUrl: string | null;
}

export type ParseImportResult =
  | { ok: true; item: ParsedMusicImport }
  | { ok: false; error: string };

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;

/**
 * Normalizes both YouTube (`youtube.com`, `youtu.be`) and YouTube Music (`music.youtube.com`)
 * track and playlist URLs into canonical Video IDs and Playlist IDs, or parses direct audio URLs.
 */
export function parseImportLink(rawInput: string): ParseImportResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      error:
        'Paste a YouTube, YouTube Music (music.youtube.com), playlist URL, or direct audio URL.',
    };
  }

  // Explicitly reject Spotify links with clear guidance (zero 30s preview stubs)
  if (
    /spotify(?::|\/|\.com)/i.test(trimmed) ||
    trimmed.toLowerCase().startsWith('spotify:')
  ) {
    return {
      ok: false,
      error:
        'Spotify 30s previews are disabled in LOCUS. Paste a YouTube / YouTube Music URL or upload your MP3/WAV track directly.',
    };
  }

  // Accept raw 11-char YouTube video IDs
  if (VIDEO_ID_RE.test(trimmed)) {
    const canonical = `https://www.youtube.com/watch?v=${trimmed}`;
    return {
      ok: true,
      item: {
        sourceType: 'youtube',
        isYouTubeMusic: false,
        title: `YouTube Audio (${trimmed.slice(0, 6)}…)`,
        artist: 'YouTube Lo-Fi Queue',
        youtubeId: trimmed,
        isPlaylist: false,
        playlistId: null,
        externalUrl: canonical,
        canonicalUrl: canonical,
        coverUrl: `https://i.ytimg.com/vi/${trimmed}/mqdefault.jpg`,
      },
    };
  }

  // Accept raw YouTube / YouTube Music playlist IDs (PL..., OLAK..., RD..., UU...)
  if (
    PLAYLIST_ID_RE.test(trimmed) &&
    !trimmed.includes('.') &&
    /^(PL|UU|LL|FL|OLAK|RD|WL)[a-zA-Z0-9_-]+$/.test(trimmed)
  ) {
    const canonical = `https://www.youtube.com/playlist?list=${trimmed}`;
    return {
      ok: true,
      item: {
        sourceType: 'youtube',
        isYouTubeMusic: trimmed.startsWith('OLAK'),
        title: `YouTube Playlist (${trimmed.slice(0, 8)}…)`,
        artist: trimmed.startsWith('OLAK')
          ? 'YouTube Music Playlist'
          : 'YouTube Playlist Queue',
        youtubeId: null,
        isPlaylist: true,
        playlistId: trimmed,
        externalUrl: canonical,
        canonicalUrl: canonical,
        coverUrl: null,
      },
    };
  }

  let parsedUrl: URL;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    parsedUrl = new URL(withProtocol);
  } catch {
    return {
      ok: false,
      error:
        'Invalid link format. Paste a valid YouTube, YouTube Music, or direct audio URL.',
    };
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Only http:// and https:// links are supported.',
    };
  }

  const host = parsedUrl.hostname.toLowerCase();

  if (ALLOWED_YT_HOSTS.has(host)) {
    const isYouTubeMusic = host === 'music.youtube.com';
    const rawList = parsedUrl.searchParams.get('list');
    const listId =
      rawList && PLAYLIST_ID_RE.test(rawList) ? rawList : null;

    let videoId: string | null = null;
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      const segment = parsedUrl.pathname.split('/').filter(Boolean)[0] ?? '';
      if (VIDEO_ID_RE.test(segment)) {
        videoId = segment;
      }
    } else {
      const vParam = parsedUrl.searchParams.get('v');
      if (vParam && VIDEO_ID_RE.test(vParam)) {
        videoId = vParam;
      } else {
        const pathMatch = parsedUrl.pathname.match(
          /^\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})(?:\/|$)/,
        );
        if (pathMatch?.[1]) {
          videoId = pathMatch[1];
        }
      }
    }

    // Playlist-first URL (e.g. music.youtube.com/playlist?list=... or youtube.com/playlist?list=...)
    const isExplicitPlaylistPath = parsedUrl.pathname.startsWith('/playlist');

    if (isExplicitPlaylistPath && listId) {
      const canonical = `https://www.youtube.com/playlist?list=${listId}`;
      return {
        ok: true,
        item: {
          sourceType: 'youtube',
          isYouTubeMusic,
          title: isYouTubeMusic
            ? `YouTube Music Playlist (${listId.slice(0, 8)}…)`
            : `YouTube Playlist (${listId.slice(0, 8)}…)`,
          artist: isYouTubeMusic
            ? 'YouTube Music · Playlist'
            : 'YouTube · Playlist',
          youtubeId: null,
          isPlaylist: true,
          playlistId: listId,
          externalUrl: isYouTubeMusic
            ? `https://music.youtube.com/playlist?list=${listId}`
            : canonical,
          canonicalUrl: canonical,
          coverUrl: null,
        },
      };
    }

    if (videoId) {
      const canonical = `https://www.youtube.com/watch?v=${videoId}`;
      const external = isYouTubeMusic
        ? `https://music.youtube.com/watch?v=${videoId}${listId ? `&list=${listId}` : ''}`
        : listId
          ? `${canonical}&list=${listId}`
          : canonical;
      return {
        ok: true,
        item: {
          sourceType: 'youtube',
          isYouTubeMusic,
          title: isYouTubeMusic
            ? `YouTube Music Track (${videoId.slice(0, 6)}…)`
            : `YouTube Study Audio (${videoId.slice(0, 6)}…)`,
          artist: isYouTubeMusic
            ? listId
              ? 'YouTube Music · Playlist'
              : 'YouTube Music'
            : listId
              ? 'YouTube Playlist Mix'
              : 'YouTube Lo-Fi Queue',
          youtubeId: videoId,
          isPlaylist: Boolean(listId),
          playlistId: listId,
          externalUrl: external,
          canonicalUrl: canonical,
          coverUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        },
      };
    }

    if (listId) {
      const canonical = `https://www.youtube.com/playlist?list=${listId}`;
      return {
        ok: true,
        item: {
          sourceType: 'youtube',
          isYouTubeMusic,
          title: isYouTubeMusic
            ? `YouTube Music Playlist (${listId.slice(0, 8)}…)`
            : `YouTube Playlist (${listId.slice(0, 8)}…)`,
          artist: isYouTubeMusic
            ? 'YouTube Music · Playlist'
            : 'YouTube Playlist Queue',
          youtubeId: null,
          isPlaylist: true,
          playlistId: listId,
          externalUrl: isYouTubeMusic
            ? `https://music.youtube.com/playlist?list=${listId}`
            : canonical,
          canonicalUrl: canonical,
          coverUrl: null,
        },
      };
    }

    return {
      ok: false,
      error:
        'Could not find a valid YouTube or YouTube Music video or playlist ID in that URL.',
    };
  }

  // Direct web audio stream URL (.mp3, .wav, .ogg, .m4a, .aac)
  const pathname = parsedUrl.pathname;
  const rawName = pathname.split('/').filter(Boolean).pop() ?? 'Web Audio Track';
  const decodedName = decodeURIComponent(rawName)
    .replace(/\+/g, ' ')
    .replace(/\.(mp3|wav|ogg|m4a|aac|flac)$/i, '');

  return {
    ok: true,
    item: {
      sourceType: 'supabase',
      isYouTubeMusic: false,
      title: decodedName || 'Web Audio Stream',
      artist: host.replace(/^www\./, ''),
      youtubeId: null,
      isPlaylist: false,
      playlistId: null,
      externalUrl: parsedUrl.toString(),
      canonicalUrl: parsedUrl.toString(),
      coverUrl: null,
    },
  };
}

/* =============================================================================
   PORTABLE PLAYLIST EXPORT / IMPORT (.json & .m3u) + QUEUE HELPERS
   ============================================================================= */

export interface PortablePlaylistTrackEntry {
  id?: string;
  title: string;
  artist: string;
  sourceType: 'ambient' | 'youtube' | 'youtube_music' | 'local' | 'supabase';
  youtubeId?: string | null;
  playlistId?: string | null;
  externalUrl?: string | null;
  ambientId?: FocusSoundscapeId | null;
  coverUrl?: string | null;
  durationSec?: number;
}

export interface PortableLocusPlaylistV1 {
  schema: 'locus-playlist-v1';
  exportedAt: string;
  name: string;
  description: string;
  tracks: PortablePlaylistTrackEntry[];
}

export function serializePlaylistToJson(
  playlist: { name: string; description?: string; trackIds: string[] },
  tracksById: Record<
    string,
    {
      id: string;
      title: string;
      artist: string | null;
      source_type: string;
      is_youtube_music?: boolean;
      youtube_id: string | null;
      playlist_id?: string | null;
      external_url?: string | null;
      ambient_id?: FocusSoundscapeId | null;
      cover_url: string | null;
      duration_sec?: number;
    }
  >,
): string {
  const entries: PortablePlaylistTrackEntry[] = [];

  for (const tid of playlist.trackIds) {
    const track = tracksById[tid];
    if (!track) continue;
    const resolvedSource: PortablePlaylistTrackEntry['sourceType'] =
      track.ambient_id
        ? 'ambient'
        : track.source_type === 'youtube' && track.is_youtube_music
          ? 'youtube_music'
          : track.source_type === 'youtube'
            ? 'youtube'
            : track.source_type === 'local'
              ? 'local'
              : 'supabase';

    entries.push({
      id: track.id,
      title: track.title,
      artist: track.artist ?? 'LOCUS Global Music',
      sourceType: resolvedSource,
      youtubeId: track.youtube_id ?? null,
      playlistId: track.playlist_id ?? null,
      externalUrl:
        track.external_url ??
        (track.youtube_id
          ? resolvedSource === 'youtube_music'
            ? `https://music.youtube.com/watch?v=${track.youtube_id}`
            : `https://www.youtube.com/watch?v=${track.youtube_id}`
          : null),
      ambientId: track.ambient_id ?? null,
      coverUrl: track.cover_url ?? null,
      durationSec: track.duration_sec ?? 0,
    });
  }

  const payload: PortableLocusPlaylistV1 = {
    schema: 'locus-playlist-v1',
    exportedAt: new Date().toISOString(),
    name: playlist.name.trim() || 'Untitled Playlist',
    description: (playlist.description ?? '').trim(),
    tracks: entries,
  };

  return JSON.stringify(payload, null, 2);
}

export type ParsePlaylistJsonResult =
  | {
      ok: true;
      name: string;
      description: string;
      tracks: PortablePlaylistTrackEntry[];
    }
  | { ok: false; error: string };

const VALID_SOUNDSCAPE_IDS = new Set<string>(
  BUILTIN_FOCUS_SOUNDSCAPES.map((s) => s.id),
);

export function parseImportedPlaylistJson(
  rawJson: string,
): ParsePlaylistJsonResult {
  const cleaned = rawJson.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { ok: false, error: 'Uploaded playlist file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON syntax. Upload a valid LOCUS mixtape .json file.',
    };
  }

  // Support bare track arrays, { tracks }, { playlist: { tracks } }, { items }, or { songs }
  let metaObj: Record<string, unknown> = {};
  let rawTrackList: unknown[] | null = null;

  if (Array.isArray(parsed)) {
    rawTrackList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const root = parsed as Record<string, unknown>;
    metaObj = root;

    if (Array.isArray(root.tracks)) {
      rawTrackList = root.tracks;
    } else if (Array.isArray(root.items)) {
      rawTrackList = root.items;
    } else if (Array.isArray(root.songs)) {
      rawTrackList = root.songs;
    } else if (root.playlist && typeof root.playlist === 'object') {
      const nested = root.playlist as Record<string, unknown>;
      metaObj = { ...root, ...nested };
      if (Array.isArray(nested.tracks)) {
        rawTrackList = nested.tracks;
      } else if (Array.isArray(nested.items)) {
        rawTrackList = nested.items;
      } else if (Array.isArray(nested.songs)) {
        rawTrackList = nested.songs;
      }
    }
  } else {
    return {
      ok: false,
      error: 'Mixtape JSON must be an object or an array of tracks.',
    };
  }

  if (!rawTrackList) {
    return {
      ok: false,
      error: 'Mixtape JSON is missing a valid "tracks" array.',
    };
  }

  const readStr = (
    obj: Record<string, unknown>,
    ...keys: string[]
  ): string | null => {
    for (const k of keys) {
      const val = obj[k];
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
    }
    return null;
  };

  const name =
    readStr(metaObj, 'name', 'title', 'playlistName', 'playlist_name') ??
    'Imported Mixtape';
  const description = readStr(metaObj, 'description', 'subtitle', 'notes') ?? '';

  const tracks: PortablePlaylistTrackEntry[] = [];
  for (const rawEntry of rawTrackList) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    const item = rawEntry as Record<string, unknown>;

    const rawSource =
      readStr(item, 'sourceType', 'source_type', 'unifiedSource', 'unified_source') ??
      'youtube';
    const normalizedSource = rawSource.toLowerCase();
    const sourceType: PortablePlaylistTrackEntry['sourceType'] =
      normalizedSource === 'ambient' ||
      normalizedSource === 'youtube' ||
      normalizedSource === 'youtube_music' ||
      normalizedSource === 'local' ||
      normalizedSource === 'supabase'
        ? normalizedSource
        : 'youtube';

    const ambientCandidate = readStr(item, 'ambientId', 'ambient_id');
    const rawAmbientId =
      ambientCandidate && VALID_SOUNDSCAPE_IDS.has(ambientCandidate)
        ? (ambientCandidate as FocusSoundscapeId)
        : null;

    const ytCandidate = readStr(item, 'youtubeId', 'youtube_id', 'videoId', 'video_id');
    const rawYoutubeId =
      ytCandidate && VIDEO_ID_RE.test(ytCandidate) ? ytCandidate : null;

    const plCandidate = readStr(item, 'playlistId', 'playlist_id');
    const rawPlaylistId =
      plCandidate && PLAYLIST_ID_RE.test(plCandidate) ? plCandidate : null;

    const rawExternal = readStr(
      item,
      'externalUrl',
      'external_url',
      'url',
      'href',
      'src',
    );

    // Recover youtubeId / playlistId / title from externalUrl if omitted
    let youtubeId = rawYoutubeId;
    let playlistId = rawPlaylistId;
    let isYtMusic =
      sourceType === 'youtube_music' ||
      item.isYouTubeMusic === true ||
      item.is_youtube_music === true;
    let parsedTitleFromUrl: string | null = null;

    if (rawExternal) {
      const link = parseImportLink(rawExternal);
      if (link.ok) {
        if (!youtubeId && link.item.youtubeId) {
          youtubeId = link.item.youtubeId;
        }
        if (!playlistId && link.item.playlistId) {
          playlistId = link.item.playlistId;
        }
        if (link.item.isYouTubeMusic) {
          isYtMusic = true;
        }
        parsedTitleFromUrl = link.item.title;
      }
    }

    const effectiveSource: PortablePlaylistTrackEntry['sourceType'] =
      rawAmbientId
        ? 'ambient'
        : youtubeId || playlistId
          ? isYtMusic
            ? 'youtube_music'
            : 'youtube'
          : sourceType;

    // Must have at least one playable reference (or local id)
    const hasPlayableRef = Boolean(
      rawAmbientId ||
        youtubeId ||
        playlistId ||
        (rawExternal && /^https?:\/\//i.test(rawExternal)) ||
        (effectiveSource === 'local' && readStr(item, 'id')),
    );
    if (!hasPlayableRef) continue;

    const explicitTitle = readStr(item, 'title', 'name', 'trackName', 'track_name');
    const fallbackTitle =
      parsedTitleFromUrl ??
      (rawAmbientId
        ? BUILTIN_FOCUS_SOUNDSCAPES.find((s) => s.id === rawAmbientId)?.title ??
          rawAmbientId
        : youtubeId
          ? `YouTube Track (${youtubeId})`
          : playlistId
            ? `YouTube Playlist (${playlistId})`
            : null);
    const title = explicitTitle ?? fallbackTitle;
    if (!title) continue;

    const artist =
      readStr(item, 'artist', 'author', 'channel') ??
      (rawAmbientId
        ? 'LOCUS Web Audio · Offline'
        : isYtMusic
          ? 'YouTube Music'
          : 'Imported Track');

    const coverUrl =
      readStr(item, 'coverUrl', 'cover_url', 'thumbnail', 'thumbnailUrl') ??
      (youtubeId
        ? `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`
        : null);

    const rawDuration =
      typeof item.durationSec === 'number'
        ? item.durationSec
        : typeof item.duration_sec === 'number'
          ? item.duration_sec
          : typeof item.duration === 'number'
            ? item.duration
            : 0;

    tracks.push({
      id: readStr(item, 'id') ?? undefined,
      title,
      artist,
      sourceType: effectiveSource,
      youtubeId,
      playlistId,
      externalUrl: rawExternal,
      ambientId: rawAmbientId,
      coverUrl,
      durationSec: Number.isFinite(rawDuration)
        ? Math.max(0, Math.floor(rawDuration))
        : 0,
    });
  }

  if (tracks.length === 0) {
    return {
      ok: false,
      error: 'No valid playable tracks found in this JSON file.',
    };
  }

  return {
    ok: true,
    name,
    description,
    tracks,
  };
}

export function serializePlaylistToM3u(
  playlist: { name: string; trackIds: string[] },
  tracksById: Record<
    string,
    {
      id: string;
      title: string;
      artist: string | null;
      source_type: string;
      is_youtube_music?: boolean;
      youtube_id: string | null;
      external_url?: string | null;
      ambient_id?: FocusSoundscapeId | null;
      duration_sec?: number;
    }
  >,
): string {
  const lines: string[] = [
    '#EXTM3U',
    `#PLAYLIST:${playlist.name.replace(/[\r\n]+/g, ' ').trim() || 'LOCUS Playlist'}`,
  ];

  for (const tid of playlist.trackIds) {
    const track = tracksById[tid];
    if (!track) continue;
    const dur =
      typeof track.duration_sec === 'number' && track.duration_sec > 0
        ? Math.floor(track.duration_sec)
        : -1;
    const cleanArtist = (track.artist ?? 'LOCUS').replace(/[\r\n]+/g, ' ');
    const cleanTitle = track.title.replace(/[\r\n]+/g, ' ');
    lines.push(`#EXTINF:${dur},${cleanArtist} - ${cleanTitle}`);

    if (track.ambient_id) {
      lines.push(`locus://soundscape/${track.ambient_id}`);
    } else if (track.youtube_id) {
      lines.push(
        track.is_youtube_music
          ? `https://music.youtube.com/watch?v=${track.youtube_id}`
          : `https://www.youtube.com/watch?v=${track.youtube_id}`,
      );
    } else if (track.external_url) {
      lines.push(track.external_url);
    } else {
      lines.push(`locus://local-track/${track.id}`);
    }
  }

  return `${lines.join('\n')}\n`;
}

export function reorderTrackIds(
  trackIds: string[],
  fromIndex: number,
  toIndex: number,
): string[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= trackIds.length ||
    toIndex >= trackIds.length ||
    fromIndex === toIndex
  ) {
    return trackIds;
  }
  const next = [...trackIds];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}

export function resolveNextTrackId(
  queueIds: string[],
  activeTrackId: string | null,
  isShuffle: boolean,
  repeatMode: RepeatMode,
  randomFn: () => number = Math.random,
): string | null {
  if (queueIds.length === 0) return null;

  if (repeatMode === 'one' && activeTrackId && queueIds.includes(activeTrackId)) {
    return activeTrackId;
  }

  if (isShuffle && queueIds.length > 1) {
    const candidates = queueIds.filter((id) => id !== activeTrackId);
    const idx = Math.floor(
      Math.max(0, Math.min(0.999999, randomFn())) * candidates.length,
    );
    return candidates[idx] ?? queueIds[0] ?? null;
  }

  const currentIdx = activeTrackId ? queueIds.indexOf(activeTrackId) : -1;
  if (currentIdx === -1) {
    return queueIds[0] ?? null;
  }

  const nextIdx = currentIdx + 1;
  if (nextIdx < queueIds.length) {
    return queueIds[nextIdx] ?? null;
  }

  // End of queue: wrap when repeatMode === 'all', stop when repeatMode === 'off'
  return repeatMode === 'all' ? (queueIds[0] ?? null) : null;
}

export function slugifyPlaylistFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'locus-playlist'
  );
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function countActiveAmbientChannels(
  volumes: Record<AmbientChannelId, number>,
): number {
  let count = 0;
  for (const key of Object.keys(volumes) as AmbientChannelId[]) {
    if ((volumes[key] ?? 0) > 0.005) {
      count += 1;
    }
  }
  return count;
}

export const MAX_FINITE_TRACK_SEC = 24 * 60 * 60; // >24h indicates a live stream

export function formatTrackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  if (seconds > MAX_FINITE_TRACK_SEC) {
    return 'LIVE';
  }
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function formatTotalDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return 'Live & Ambient';
  }
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
  }
  if (mins > 0) {
    return `${mins} min`;
  }
  return `${secs} sec`;
}

export interface QuickFocusStreamPreset {
  id: string;
  label: string;
  subtitle: string;
  sourceLabel: 'YouTube' | 'YT Music' | 'MP3';
  url: string;
}

export const QUICK_FOCUS_STREAMS: readonly QuickFocusStreamPreset[] = [
  {
    id: 'lofi-girl-radio',
    label: 'Lofi Hip Hop Radio',
    subtitle: 'Chill Study Beats Mix',
    sourceLabel: 'YouTube',
    url: 'https://www.youtube.com/watch?v=n61ULEU7CO0',
  },
  {
    id: 'synthwave-coding',
    label: 'Synthwave Coding Radio',
    subtitle: 'Late-Night Deep Work',
    sourceLabel: 'YouTube',
    url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
  },
  {
    id: 'classical-exam-piano',
    label: 'Classical Focus Piano',
    subtitle: 'Calm Instrumental Mix',
    sourceLabel: 'YT Music',
    url: 'https://music.youtube.com/watch?v=WPni755-Krg',
  },
  {
    id: 'ambient-space-focus',
    label: 'Deep Space Ambient',
    subtitle: 'Minimalist Focus Drone',
    sourceLabel: 'YouTube',
    url: 'https://www.youtube.com/watch?v=S_MOd40zlYU',
  },
] as const;

export function formatClockTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  return formatSmartClock(Math.ceil(seconds));
}

export const LS_MUSIC_PLAYBACK_V2 = 'locus_music_playback_v2';

export interface SavedMusicPlaybackState {
  activePlaylistId: string | null;
  viewedPlaylistId: string | null;
  activeTrackId: string | null;
  currentTimeSec: number;
  queueTrackIds: string[];
  isShuffled: boolean;
  repeatMode: RepeatMode;
}

export function serializeMusicPlaybackState(
  state: SavedMusicPlaybackState,
): string {
  const payload: SavedMusicPlaybackState = {
    activePlaylistId:
      typeof state.activePlaylistId === 'string' && state.activePlaylistId.trim()
        ? state.activePlaylistId
        : null,
    viewedPlaylistId:
      typeof state.viewedPlaylistId === 'string' && state.viewedPlaylistId.trim()
        ? state.viewedPlaylistId
        : null,
    activeTrackId:
      typeof state.activeTrackId === 'string' && state.activeTrackId.trim()
        ? state.activeTrackId
        : null,
    currentTimeSec:
      typeof state.currentTimeSec === 'number' &&
      Number.isFinite(state.currentTimeSec) &&
      state.currentTimeSec >= 0
        ? Math.floor(state.currentTimeSec)
        : 0,
    queueTrackIds: Array.isArray(state.queueTrackIds)
      ? state.queueTrackIds.filter((id): id is string => typeof id === 'string')
      : [],
    isShuffled: Boolean(state.isShuffled),
    repeatMode:
      state.repeatMode === 'off' ||
      state.repeatMode === 'all' ||
      state.repeatMode === 'one'
        ? state.repeatMode
        : 'all',
  };
  return JSON.stringify(payload);
}

export function parseSavedMusicPlaybackState(
  raw: string | null | undefined,
): SavedMusicPlaybackState | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedMusicPlaybackState>;
    if (!parsed || typeof parsed !== 'object') return null;
    const repeatMode: RepeatMode =
      parsed.repeatMode === 'off' ||
      parsed.repeatMode === 'all' ||
      parsed.repeatMode === 'one'
        ? parsed.repeatMode
        : 'all';
    return {
      activePlaylistId:
        typeof parsed.activePlaylistId === 'string' &&
        parsed.activePlaylistId.trim()
          ? parsed.activePlaylistId
          : null,
      viewedPlaylistId:
        typeof parsed.viewedPlaylistId === 'string' &&
        parsed.viewedPlaylistId.trim()
          ? parsed.viewedPlaylistId
          : null,
      activeTrackId:
        typeof parsed.activeTrackId === 'string' && parsed.activeTrackId.trim()
          ? parsed.activeTrackId
          : null,
      currentTimeSec:
        typeof parsed.currentTimeSec === 'number' &&
        Number.isFinite(parsed.currentTimeSec) &&
        parsed.currentTimeSec >= 0
          ? Math.floor(parsed.currentTimeSec)
          : 0,
      queueTrackIds: Array.isArray(parsed.queueTrackIds)
        ? parsed.queueTrackIds.filter((id): id is string => typeof id === 'string')
        : [],
      isShuffled: Boolean(parsed.isShuffled),
      repeatMode,
    };
  } catch {
    return null;
  }
}

export function reconcileRestoredMusicPlayback(
  saved: SavedMusicPlaybackState | null,
  tracksById: Record<string, unknown>,
  playlistsById: Record<string, { trackIds: string[] }>,
  fallbackTrackOrder: readonly string[],
): {
  activePlaylistId: string | null;
  viewedPlaylistId: string | null;
  activeTrackId: string | null;
  currentTimeSec: number;
} {
  if (!saved) {
    return {
      activePlaylistId: null,
      viewedPlaylistId: null,
      activeTrackId: fallbackTrackOrder[0] ?? null,
      currentTimeSec: 0,
    };
  }

  const activePlaylistId =
    saved.activePlaylistId && playlistsById[saved.activePlaylistId]
      ? saved.activePlaylistId
      : null;

  const viewedPlaylistId =
    saved.viewedPlaylistId && playlistsById[saved.viewedPlaylistId]
      ? saved.viewedPlaylistId
      : saved.viewedPlaylistId === null
        ? null
        : activePlaylistId;

  if (saved.activeTrackId && tracksById[saved.activeTrackId]) {
    return {
      activePlaylistId,
      viewedPlaylistId,
      activeTrackId: saved.activeTrackId,
      currentTimeSec: Math.max(0, saved.currentTimeSec),
    };
  }

  const playlistFirstValid = activePlaylistId
    ? playlistsById[activePlaylistId].trackIds.find((id) => Boolean(tracksById[id]))
    : undefined;
  const queueFirstValid = saved.queueTrackIds.find((id) =>
    Boolean(tracksById[id]),
  );
  const resolvedTrackId =
    playlistFirstValid ?? queueFirstValid ?? fallbackTrackOrder[0] ?? null;

  return {
    activePlaylistId,
    viewedPlaylistId,
    activeTrackId: resolvedTrackId,
    currentTimeSec: 0,
  };
}

export const MIN_CUSTOM_TIMER_MINS = 1;
export const MAX_CUSTOM_TIMER_MINS = 240;

export function clampCustomTimerMins(value: number): number {
  if (!Number.isFinite(value)) return 25;
  return Math.max(
    MIN_CUSTOM_TIMER_MINS,
    Math.min(MAX_CUSTOM_TIMER_MINS, Math.round(value)),
  );
}

export type PomodoroModeId =
  | 'pomodoro'
  | 'deep-work'
  | 'deep-session'
  | 'marathon'
  | 'sprint'
  | 'short-break'
  | 'long-break'
  | 'animedoro'
  | 'stopwatch'
  | 'custom';

export interface PomodoroModeMeta {
  id: PomodoroModeId;
  label: string;
  shortLabel: string;
  durationSec: number;
  durationMins: number;
  isBreak: boolean;
  isStopwatch?: boolean;
}

export const POMODORO_MODES: readonly PomodoroModeMeta[] = [
  {
    id: 'sprint',
    label: 'Sprint',
    shortLabel: formatSmartDuration(15),
    durationSec: 15 * 60,
    durationMins: 15,
    isBreak: false,
  },
  {
    id: 'pomodoro',
    label: 'Pomodoro',
    shortLabel: formatSmartDuration(25),
    durationSec: 25 * 60,
    durationMins: 25,
    isBreak: false,
  },
  {
    id: 'deep-work',
    label: 'Deep Work',
    shortLabel: formatSmartDuration(50),
    durationSec: 50 * 60,
    durationMins: 50,
    isBreak: false,
  },
  {
    id: 'deep-session',
    label: 'Focus Hour',
    shortLabel: formatSmartDuration(60),
    durationSec: 60 * 60,
    durationMins: 60,
    isBreak: false,
  },
  {
    id: 'marathon',
    label: 'Deep Block',
    shortLabel: formatSmartDuration(90),
    durationSec: 90 * 60,
    durationMins: 90,
    isBreak: false,
  },
  {
    id: 'short-break',
    label: 'Short Break',
    shortLabel: formatSmartDuration(5),
    durationSec: 5 * 60,
    durationMins: 5,
    isBreak: true,
  },
  {
    id: 'long-break',
    label: 'Long Break',
    shortLabel: formatSmartDuration(15),
    durationSec: 15 * 60,
    durationMins: 15,
    isBreak: true,
  },
] as const;

const MODE_BY_ID = Object.fromEntries(
  POMODORO_MODES.map((m) => [m.id, m]),
) as Record<
  | 'sprint'
  | 'pomodoro'
  | 'deep-work'
  | 'deep-session'
  | 'marathon'
  | 'short-break'
  | 'long-break',
  PomodoroModeMeta
>;

export const STUDY_TIMER_MODES: readonly PomodoroModeMeta[] = [
  MODE_BY_ID.pomodoro,
  MODE_BY_ID['deep-work'],
  MODE_BY_ID['deep-session'],
  MODE_BY_ID.marathon,
  {
    id: 'animedoro',
    label: 'Animedoro',
    shortLabel: formatSmartDuration(40),
    durationSec: 40 * 60,
    durationMins: 40,
    isBreak: false,
  },
  {
    id: 'short-break',
    label: 'Break',
    shortLabel: formatSmartDuration(5),
    durationSec: 5 * 60,
    durationMins: 5,
    isBreak: true,
  },
  {
    id: 'stopwatch',
    label: 'Stopwatch',
    shortLabel: 'Up',
    durationSec: 0,
    durationMins: 0,
    isBreak: false,
    isStopwatch: true,
  },
] as const;

export const POMODORO_MODE_MAP: Record<PomodoroModeId, PomodoroModeMeta> = {
  sprint: MODE_BY_ID.sprint,
  pomodoro: MODE_BY_ID.pomodoro,
  'deep-work': MODE_BY_ID['deep-work'],
  'deep-session': MODE_BY_ID['deep-session'],
  marathon: MODE_BY_ID.marathon,
  'short-break': MODE_BY_ID['short-break'],
  'long-break': MODE_BY_ID['long-break'],
  animedoro: STUDY_TIMER_MODES[4],
  stopwatch: STUDY_TIMER_MODES[6],
  custom: {
    id: 'custom',
    label: 'Custom',
    shortLabel: formatSmartDuration(25),
    durationSec: 25 * 60,
    durationMins: 25,
    isBreak: false,
  },
};

export function getEffectiveModeMeta(
  mode: PomodoroModeId,
  customDurationMins: number = 25,
): PomodoroModeMeta {
  if (mode === 'custom') {
    const mins = clampCustomTimerMins(customDurationMins);
    return {
      id: 'custom',
      label: 'Custom',
      shortLabel: formatSmartDuration(mins),
      durationSec: mins * 60,
      durationMins: mins,
      isBreak: false,
    };
  }
  return POMODORO_MODE_MAP[mode] ?? POMODORO_MODE_MAP.pomodoro;
}

export function computeRemainingSeconds(
  targetEndTimestamp: number | null,
  fallbackRemainingSec: number,
  nowMs: number = Date.now(),
): number {
  if (targetEndTimestamp === null) {
    return Math.max(0, Math.floor(fallbackRemainingSec));
  }
  const diffMs = targetEndTimestamp - nowMs;
  if (diffMs <= 0) {
    return 0;
  }
  return Math.ceil(diffMs / 1000);
}

export interface WidgetPosition {
  x: number;
  y: number;
}

export function clampWidgetPosition(
  pos: WidgetPosition,
  widgetWidth: number,
  widgetHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 12,
  bottomReserve?: number,
): WidgetPosition {
  const effectiveBottom =
    bottomReserve !== undefined
      ? bottomReserve
      : viewportWidth >= 1024
        ? 18
        : 86;
  const maxX = Math.max(margin, viewportWidth - widgetWidth - margin);
  const maxY = Math.max(
    margin,
    viewportHeight - widgetHeight - Math.max(margin, effectiveBottom),
  );
  return {
    x: Math.round(Math.max(margin, Math.min(pos.x, maxX))),
    y: Math.round(Math.max(margin, Math.min(pos.y, maxY))),
  };
}

export const MAX_AUDIO_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB Supabase Free cap

export function validateAudioUploadFile(
  file: { name: string; size: number; type: string },
): { ok: true; ext: string } | { ok: false; error: string } {
  if (file.size <= 0) {
    return { ok: false, error: 'Selected audio file is empty.' };
  }
  if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
    return {
      ok: false,
      error: 'Audio files must be 50 MB or smaller on the Supabase Free tier.',
    };
  }
  const extMatch = file.name.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch?.[1] ?? 'mp3';
  const validExt = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'webm'].includes(ext);
  const validMime = file.type.startsWith('audio/');
  if (!validExt && !validMime) {
    return {
      ok: false,
      error: 'Unsupported format. Please upload an MP3, WAV, OGG, or M4A track.',
    };
  }
  return { ok: true, ext };
}

/* =============================================================================
   CALM DUAL-COLOR COVER EXTRACTION (Top Bar Option 1 Music Capsule)
   ============================================================================= */

export interface CapsuleDualPalette {
  primaryHue: number;
  secondaryHue: number;
  baseLight: string;
  baseDark: string;
  borderLight: string;
  borderDark: string;
  strokeLight: string;
  strokeDark: string;
}

const COVER_PALETTE_CACHE = new Map<string, CapsuleDualPalette>();

function normalizeHue(hue: number): number {
  if (!Number.isFinite(hue)) return 215;
  return ((Math.round(hue) % 360) + 360) % 360;
}

export function rgbToHsl(
  r: number,
  g: number,
  b: number,
): { h: number; s: number; l: number } {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return { h: 0, s: 0, l };
  }

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / delta) % 6;
  } else if (max === gn) {
    h = (bn - rn) / delta + 2;
  } else {
    h = (rn - gn) / delta + 4;
  }

  return { h: normalizeHue(h * 60), s, l };
}

export function hexToHue(hex: string | null | undefined): number | null {
  if (!hex) return null;
  const cleaned = hex.trim().replace(/^#/, '');
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => `${c}${c}`)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const { h, s } = rgbToHsl(r, g, b);
  return s < 0.08 ? null : h;
}

/**
 * Generates calm, non-distracting dual hues (18%–32% saturation base tint
 * + soft distinct secondary perimeter stroke) for Light and OLED Extra Dark modes.
 */
export function deriveDualPaletteFromHues(
  primaryHueInput: number,
  secondaryHueInput?: number,
): CapsuleDualPalette {
  const primaryHue = normalizeHue(primaryHueInput);
  const rawSecondary =
    secondaryHueInput !== undefined
      ? normalizeHue(secondaryHueInput)
      : normalizeHue(primaryHue + 135);

  const hueGap = Math.min(
    Math.abs(primaryHue - rawSecondary),
    360 - Math.abs(primaryHue - rawSecondary),
  );
  const secondaryHue =
    hueGap < 42 ? normalizeHue(primaryHue + 135) : rawSecondary;

  return {
    primaryHue,
    secondaryHue,
    baseLight: `hsla(${primaryHue}, 24%, 92%, 0.90)`,
    baseDark: `hsla(${primaryHue}, 24%, 13%, 0.88)`,
    borderLight: `hsla(${primaryHue}, 22%, 76%, 0.65)`,
    borderDark: `hsla(${primaryHue}, 24%, 28%, 0.65)`,
    strokeLight: `hsl(${secondaryHue}, 44%, 44%)`,
    strokeDark: `hsl(${secondaryHue}, 48%, 68%)`,
  };
}

export function deriveCalmFallbackPalette(
  seed: string,
  accentHex?: string | null,
): CapsuleDualPalette {
  const accentHue = hexToHue(accentHex);
  if (accentHue !== null) {
    return deriveDualPaletteFromHues(accentHue, normalizeHue(accentHue + 140));
  }

  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const calmAnchorHues = [215, 160, 34, 248, 195, 342, 138, 28];
  const idx = Math.abs(hash) % calmAnchorHues.length;
  const primary = calmAnchorHues[idx] ?? 215;
  const secondary = calmAnchorHues[(idx + 3) % calmAnchorHues.length] ?? 34;
  return deriveDualPaletteFromHues(primary, secondary);
}

/**
 * Pure pixel bucketing over RGBA buffers (e.g. offscreen 32x32 canvas) to pick
 * two distinct calm hues from cover art without distracting neon saturation.
 */
export function extractDualPaletteFromPixels(
  pixels: Uint8ClampedArray | number[],
): CapsuleDualPalette | null {
  const BIN_COUNT = 12;
  const weights = new Float64Array(BIN_COUNT);
  const hueSums = new Float64Array(BIN_COUNT);

  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const a = pixels[i + 3] ?? 255;
    if (a < 128) continue;
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    const { h, s, l } = rgbToHsl(r, g, b);
    // Ignore near-black, near-white, or pure grayscale pixels
    if (s < 0.14 || l < 0.1 || l > 0.92) continue;
    const bin = Math.floor(h / 30) % BIN_COUNT;
    const weight = (0.35 + s) * (1 - Math.abs(l - 0.52));
    weights[bin] += weight;
    hueSums[bin] += h * weight;
  }

  let primaryBin = -1;
  let primaryWeight = 0;
  for (let b = 0; b < BIN_COUNT; b += 1) {
    if (weights[b] > primaryWeight) {
      primaryWeight = weights[b];
      primaryBin = b;
    }
  }

  if (primaryBin === -1 || primaryWeight <= 0) {
    return null;
  }

  const primaryHue = hueSums[primaryBin] / primaryWeight;

  // Pick a distinct secondary bin at least 60deg (2 bins) away from primary
  let secondaryBin = -1;
  let secondaryWeight = 0;
  for (let b = 0; b < BIN_COUNT; b += 1) {
    const binDist = Math.min(
      Math.abs(b - primaryBin),
      BIN_COUNT - Math.abs(b - primaryBin),
    );
    if (binDist < 2) continue;
    if (weights[b] > secondaryWeight) {
      secondaryWeight = weights[b];
      secondaryBin = b;
    }
  }

  const secondaryHue =
    secondaryBin !== -1 && secondaryWeight > primaryWeight * 0.12
      ? hueSums[secondaryBin] / secondaryWeight
      : normalizeHue(primaryHue + 138);

  return deriveDualPaletteFromHues(primaryHue, secondaryHue);
}

/**
 * Samples a track cover image on a tiny offscreen 32x32 canvas (`crossOrigin = 'anonymous'`)
 * with deterministic calm fallback whenever CORS or image loading blocks pixel reads.
 */
export async function extractCoverDualPalette(
  imageUrl: string | null | undefined,
  seed: string,
  accentHex?: string | null,
): Promise<CapsuleDualPalette> {
  const fallback = deriveCalmFallbackPalette(seed, accentHex);
  if (!imageUrl || typeof document === 'undefined' || typeof Image === 'undefined') {
    return fallback;
  }

  const cacheKey = `${imageUrl}::${accentHex ?? ''}`;
  const cached = COVER_PALETTE_CACHE.get(cacheKey);
  if (cached) return cached;

  return new Promise<CapsuleDualPalette>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const finish = (palette: CapsuleDualPalette) => {
      COVER_PALETTE_CACHE.set(cacheKey, palette);
      resolve(palette);
    };

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32).data;
        const extracted = extractDualPaletteFromPixels(data);
        finish(extracted ?? fallback);
      } catch {
        // SecurityError when remote host lacks CORS headers
        finish(fallback);
      }
    };

    img.onerror = () => finish(fallback);
    img.src = imageUrl;
  });
}

/**
 * Computes normalized 0–100 playback percentage for the Option 1 Music Capsule perimeter ring.
 */
export function computePlaybackProgressPercent(
  currentTimeSec: number,
  durationSec: number,
  isAmbientOrLive: boolean,
  isPlaying: boolean,
): number {
  if (isAmbientOrLive) {
    if (!isPlaying) return 0;
    // Gentle deterministic breathing sweep for infinite ambient soundscapes
    const cycle = (Math.max(0, currentTimeSec) % 60) / 60;
    return Math.round((20 + cycle * 80) * 10) / 10;
  }
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return 0;
  }
  const safeCurrent = Math.max(0, Number.isFinite(currentTimeSec) ? currentTimeSec : 0);
  return Math.max(0, Math.min(100, Math.round((safeCurrent / durationSec) * 1000) / 10));
}

/* =============================================================================
   CASSETTE-UNIVERSE PHYSICS, SHELL FINISHES & MECHANICAL COUNTER HELPERS
   ============================================================================= */

export type CassetteShellFinish = 'smoked' | 'cream' | 'charcoal' | 'amber' | 'sage';

export interface CassetteShellStyle {
  id: CassetteShellFinish;
  label: string;
  subtitle: string;
  shellBgLight: string;
  shellBgDark: string;
  shellBorderLight: string;
  shellBorderDark: string;
  recessBgLight: string;
  recessBgDark: string;
  labelPaperLight: string;
  labelPaperDark: string;
  labelInkLight: string;
  labelInkDark: string;
  swatch: string;
  accentStripe: string;
}

export const CASSETTE_SHELL_FINISHES: readonly CassetteShellStyle[] = [
  {
    id: 'smoked',
    label: 'Smoked Acrylic',
    subtitle: 'Translucent obsidian polycarbonate shell',
    shellBgLight: 'linear-gradient(155deg, rgba(226, 232, 240, 0.92), rgba(203, 213, 225, 0.86))',
    shellBgDark: 'linear-gradient(155deg, rgba(26, 28, 34, 0.96), rgba(12, 14, 18, 0.98))',
    shellBorderLight: 'rgba(100, 116, 139, 0.34)',
    shellBorderDark: 'rgba(255, 255, 255, 0.14)',
    recessBgLight: 'rgba(15, 23, 42, 0.08)',
    recessBgDark: 'rgba(0, 0, 0, 0.52)',
    labelPaperLight: '#F6F4EE',
    labelPaperDark: '#171920',
    labelInkLight: '#1E2430',
    labelInkDark: '#ECEEF3',
    swatch: '#475569',
    accentStripe: '#6366F1',
  },
  {
    id: 'cream',
    label: 'Vintage Cream',
    subtitle: 'Warm archival studio shell',
    shellBgLight: 'linear-gradient(155deg, #F5EFE2, #E9DFC9)',
    shellBgDark: 'linear-gradient(155deg, #2B271F, #1A1712)',
    shellBorderLight: 'rgba(146, 122, 84, 0.34)',
    shellBorderDark: 'rgba(232, 216, 184, 0.2)',
    recessBgLight: 'rgba(92, 74, 48, 0.09)',
    recessBgDark: 'rgba(0, 0, 0, 0.5)',
    labelPaperLight: '#FCF9F2',
    labelPaperDark: '#231F18',
    labelInkLight: '#2A2319',
    labelInkDark: '#F2EAD9',
    swatch: '#D8C7A6',
    accentStripe: '#B87333',
  },
  {
    id: 'charcoal',
    label: 'Matte Charcoal',
    subtitle: 'Pro-grade Type-II chrome cassette',
    shellBgLight: 'linear-gradient(155deg, #3A3F4B, #252932)',
    shellBgDark: 'linear-gradient(155deg, #191B20, #0B0C0F)',
    shellBorderLight: 'rgba(255, 255, 255, 0.16)',
    shellBorderDark: 'rgba(255, 255, 255, 0.12)',
    recessBgLight: 'rgba(0, 0, 0, 0.36)',
    recessBgDark: 'rgba(0, 0, 0, 0.65)',
    labelPaperLight: '#ECEEF2',
    labelPaperDark: '#16181D',
    labelInkLight: '#181A20',
    labelInkDark: '#E6E9F0',
    swatch: '#272B35',
    accentStripe: '#8B95A8',
  },
  {
    id: 'amber',
    label: 'Warm Amber',
    subtitle: 'Tinted late-night desk edition',
    shellBgLight: 'linear-gradient(155deg, #F5E4CC, #E7C9A2)',
    shellBgDark: 'linear-gradient(155deg, #2D2014, #18100A)',
    shellBorderLight: 'rgba(180, 108, 42, 0.34)',
    shellBorderDark: 'rgba(217, 130, 43, 0.28)',
    recessBgLight: 'rgba(120, 62, 16, 0.1)',
    recessBgDark: 'rgba(0, 0, 0, 0.54)',
    labelPaperLight: '#FBF5EA',
    labelPaperDark: '#21170F',
    labelInkLight: '#33200E',
    labelInkDark: '#F5E4CC',
    swatch: '#C27A38',
    accentStripe: '#D9822B',
  },
  {
    id: 'sage',
    label: 'Botanical Sage',
    subtitle: 'Calm matte library edition',
    shellBgLight: 'linear-gradient(155deg, #E2EBE4, #C9DBCE)',
    shellBgDark: 'linear-gradient(155deg, #16221B, #0C130F)',
    shellBorderLight: 'rgba(67, 117, 86, 0.32)',
    shellBorderDark: 'rgba(116, 179, 140, 0.24)',
    recessBgLight: 'rgba(34, 70, 48, 0.1)',
    recessBgDark: 'rgba(0, 0, 0, 0.52)',
    labelPaperLight: '#F4F8F4',
    labelPaperDark: '#131D17',
    labelInkLight: '#1A2D22',
    labelInkDark: '#E2EFE6',
    swatch: '#5B8C6E',
    accentStripe: '#4E8A68',
  },
] as const;

export function resolveCassetteShellStyle(
  finish?: CassetteShellFinish | null,
): CassetteShellStyle {
  return (
    CASSETTE_SHELL_FINISHES.find((item) => item.id === finish) ??
    CASSETTE_SHELL_FINISHES[0]
  );
}

/**
 * Computes physically believable supply (left) and take-up (right) magnetic tape radii.
 * As progressPct advances from 0 -> 100, left supply reel shrinks smoothly from maxRadius -> minRadius
 * while right take-up reel expands proportionally from minRadius -> maxRadius (area-conserving spool physics).
 */
export function computeTapeSpoolRadii(
  progressPct: number,
  minRadius = 11,
  maxRadius = 25,
): { leftRadius: number; rightRadius: number; clampedPct: number } {
  const safeMin = Math.max(4, Math.min(minRadius, maxRadius));
  const safeMax = Math.max(safeMin, maxRadius);
  const clampedPct = Number.isFinite(progressPct)
    ? Math.max(0, Math.min(100, progressPct))
    : 0;
  const t = clampedPct / 100;
  const minSq = safeMin * safeMin;
  const maxSq = safeMax * safeMax;
  const leftRadius = Math.sqrt(maxSq - t * (maxSq - minSq));
  const rightRadius = Math.sqrt(minSq + t * (maxSq - minSq));

  return {
    leftRadius: Math.round(leftRadius * 100) / 100,
    rightRadius: Math.round(rightRadius * 100) / 100,
    clampedPct,
  };
}

/**
 * Formats a crisp 4-digit mechanical tape counter (e.g. `02:14` / `04:05` or `∞∞:∞∞` for ambient).
 */
export function formatCassetteCounter(
  currentSec: number,
  durationSec: number,
  isAmbientOrLive: boolean,
): { elapsed: string; total: string } {
  const safeCurrent = Math.max(0, Math.floor(Number.isFinite(currentSec) ? currentSec : 0));
  const cMins = Math.floor(safeCurrent / 60);
  const cSecs = safeCurrent % 60;
  const elapsed = `${String(cMins).padStart(2, '0')}:${String(cSecs).padStart(2, '0')}`;

  if (isAmbientOrLive || !Number.isFinite(durationSec) || durationSec <= 0) {
    return { elapsed, total: isAmbientOrLive ? 'LIVE' : '--:--' };
  }
  const safeDur = Math.max(0, Math.floor(durationSec));
  const dMins = Math.floor(safeDur / 60);
  const dSecs = safeDur % 60;
  const total = `${String(dMins).padStart(2, '0')}:${String(dSecs).padStart(2, '0')}`;
  return { elapsed, total };
}

/**
 * Derives classic analog tape length badge (`C-60` or `C-90`) from mixtape track count & duration.
 */
export function computeTapeLengthBadge(
  trackCount: number,
  totalSec = 0,
): 'C-60' | 'C-90' {
  if (totalSec > 3600 || trackCount >= 8) {
    return 'C-90';
  }
  return 'C-60';
}

export function buildMusicAiPrompt(params?: {
  mood?: string;
  durationMins?: number;
  existingPlaylistNames?: readonly string[];
}): string {
  const mood = params?.mood?.trim() || 'Calm deep-focus study session';
  const durationMins = params?.durationMins ?? 90;
  const existingNote =
    params?.existingPlaylistNames && params.existingPlaylistNames.length > 0
      ? `Avoid duplicating these existing mixtapes: ${params.existingPlaylistNames.join(', ')}.`
      : '';

  return [
    `Generate a study mixtape playlist JSON for LOCUS Cassette Deck.`,
    `Theme / Mood: ${mood} (~${durationMins} mins).`,
    existingNote,
    `Use real public YouTube / YouTube Music watch URLs or built-in LOCUS offline ambient IDs ("deep-work-drone", "rain-thunder", "binaural-alpha", "temple-tanpura").`,
    `Return ONLY valid JSON matching schema "locus-playlist-v1":`,
    `{`,
    `  "schema": "locus-playlist-v1",`,
    `  "name": "Late Night Calculus Mix",`,
    `  "description": "Warm instrumental & brown-noise focus tape",`,
    `  "tracks": [`,
    `    {`,
    `      "title": "Lofi Hip Hop Radio — Beats to Study",`,
    `      "artist": "Lofi Girl · YouTube",`,
    `      "sourceType": "youtube",`,
    `      "externalUrl": "https://www.youtube.com/watch?v=jfKfPfyJRdk",`,
    `      "durationSec": 3600`,
    `    },`,
    `    {`,
    `      "title": "Binaural Alpha 10Hz",`,
    `      "artist": "LOCUS Web Audio · Offline",`,
    `      "sourceType": "ambient",`,
    `      "ambientId": "binaural-alpha"`,
    `    }`,
    `  ]`,
    `}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function parseAiMixtapeImport(rawText: string): ParsePlaylistJsonResult {
  const stripped = rawText
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/,\s*([}\]])/g, '$1')
    .trim();

  return parseImportedPlaylistJson(stripped);
}



