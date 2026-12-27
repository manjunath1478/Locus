import { validStream, shuffleBag } from '@/lib/qaRules';
import { create } from 'zustand';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { ambientAudio } from '@/lib/ambientAudio';
import {
  bulkSavePersistedMusicTracks,
  deleteLocalTrackBlob,
  deleteMusicPlaylist,
  deletePersistedMusicTrack,
  getCachedBlob,
  getLocalTrackBlob,
  listLocalTrackBlobs,
  listMusicPlaylists,
  listPersistedMusicTracks,
  removeCachedBlob,
  saveLocalTrackBlob,
  saveMusicPlaylist,
  savePersistedMusicTrack,
  type MusicPlaylistRecord,
  type PersistedMusicTrackRecord,
} from '@/lib/dexie';
import {
  BUILTIN_FOCUS_SOUNDSCAPES,
  clampUnit,
  LS_MUSIC_PLAYBACK_V2,
  parseImportedPlaylistJson,
  parseImportLink,
  parseSavedMusicPlaybackState,
  reconcileRestoredMusicPlayback,
  reorderTrackIds,
  resolveNextTrackId,
  serializeMusicPlaybackState,
  serializePlaylistToJson,
  serializePlaylistToM3u,
  slugifyPlaylistFilename,
  validateAudioUploadFile,
  type AmbientChannelId,
  type CassetteShellFinish,
  type FocusSoundscapeId,
  type ParsePlaylistJsonResult,
  type RepeatMode,
} from '@/lib/musicUtils';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { safeJsonParse } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import type { MusicTrack } from '@/types/database';

export type UnifiedMusicSource = 'ambient' | 'youtube' | 'youtube_music' | 'local' | 'supabase';

export interface GlobalMusicTrack extends MusicTrack {
  /** Unified high-level source classification for library filtering & playback */
  unified_source: UnifiedMusicSource;
  is_youtube_music?: boolean;
  ambient_id?: FocusSoundscapeId | null;
  accent_color?: string | null;
  external_url?: string | null;
  local_blob_url?: string | null;
  local_track_id?: string | null;
  is_offline_cached?: boolean;
  is_playlist?: boolean;
  playlist_id?: string | null;
  duration_sec?: number;
}

export interface MusicPlaylist extends MusicPlaylistRecord {}

export interface MusicEngineHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
}

export interface ImportTrackOutcome {
  ok: boolean;
  error?: string;
  notice?: string;
  track?: GlobalMusicTrack;
  importedCount?: number;
  skippedCount?: number;
  createdPlaylistId?: string | null;
}

interface EdgePlaylistVideo {
  youtubeId?: string;
  title?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  isPrivate?: boolean;
}

interface EdgePlaylistResponse {
  title?: string;
  channelTitle?: string;
  videos?: EdgePlaylistVideo[];
  skippedCount?: number;
  error?: string;
}

const DEFAULT_AMBIENT_VOLUMES: Record<AmbientChannelId, number> = {
  rain: 0,
  brown: 0,
  pink: 0,
  embers: 0,
  breeze: 0,
  cafe: 0,
};

const BUILTIN_SOUNDSCAPE_TRACKS: GlobalMusicTrack[] = BUILTIN_FOCUS_SOUNDSCAPES.map(
  (sc, index) => ({
    id: sc.trackId,
    user_id: 'global',
    title: sc.title,
    artist: sc.artist,
    source_type: 'supabase',
    unified_source: 'ambient',
    ambient_id: sc.id,
    accent_color: sc.accentColor,
    storage_path: null,
    youtube_id: null,
    cover_url: null,
    playlist_tag: 'Offline Soundscape',
    is_offline_cached: true,
    created_at: `2026-01-01T00:00:0${index}.000Z`,
    updated_at: `2026-01-01T00:00:0${index}.000Z`,
  }),
);

const STARTER_YOUTUBE_TRACKS: GlobalMusicTrack[] = [
  {
    id: 'starter-lofi-beats',
    user_id: 'global',
    title: 'Lofi Hip Hop Radio — Beats to Study & Focus',
    artist: 'Lofi Girl · YouTube',
    source_type: 'youtube',
    unified_source: 'youtube',
    is_youtube_music: false,
    storage_path: null,
    youtube_id: 'n61ULEU7CO0',
    external_url: 'https://www.youtube.com/watch?v=n61ULEU7CO0',
    cover_url: 'https://i.ytimg.com/vi/n61ULEU7CO0/mqdefault.jpg',
    playlist_tag: 'Lo-Fi Study',
    created_at: '2026-01-01T00:01:00.000Z',
    updated_at: '2026-01-01T00:01:00.000Z',
  },
  {
    id: 'starter-synthwave-focus',
    user_id: 'global',
    title: 'Synthwave Radio — Chill Beats to Code & Study',
    artist: 'Lofi Girl Synthwave · YouTube',
    source_type: 'youtube',
    unified_source: 'youtube',
    is_youtube_music: false,
    storage_path: null,
    youtube_id: '4xDzrJKXOOY',
    external_url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    cover_url: 'https://i.ytimg.com/vi/4xDzrJKXOOY/mqdefault.jpg',
    playlist_tag: 'Deep Coding',
    created_at: '2026-01-01T00:01:01.000Z',
    updated_at: '2026-01-01T00:01:01.000Z',
  },
  {
    id: 'starter-ambient-piano',
    user_id: 'global',
    title: 'Deep Focus Instrumental Piano for Exam Prep',
    artist: 'Classical Study · YouTube Music',
    source_type: 'youtube',
    unified_source: 'youtube_music',
    is_youtube_music: true,
    storage_path: null,
    youtube_id: 'WPni755-Krg',
    external_url: 'https://music.youtube.com/watch?v=WPni755-Krg',
    cover_url: 'https://i.ytimg.com/vi/WPni755-Krg/mqdefault.jpg',
    playlist_tag: 'Instrumental',
    created_at: '2026-01-01T00:01:02.000Z',
    updated_at: '2026-01-01T00:01:02.000Z',
  },
];

const LS_MUSIC_VOLUME = 'locus_music_vol';
const LS_MUSIC_AMBIENT = 'locus_music_ambient';
const LS_MUSIC_REPEAT = 'locus_music_repeat_v2';
const LS_MUSIC_SHUFFLE = 'locus_music_shuffle_v2';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function readVolume(): number {
  if (typeof window === 'undefined') return 0.7;
  const stored = window.localStorage.getItem(LS_MUSIC_VOLUME);
  if (stored === null || stored.trim() === '') return 0.7;
  const raw = Number(stored);
  return Number.isFinite(raw) ? clampUnit(raw) : 0.7;
}

function readRepeatMode(): RepeatMode {
  if (typeof window === 'undefined') return 'all';
  const raw = window.localStorage.getItem(LS_MUSIC_REPEAT);
  if (raw === 'off' || raw === 'all' || raw === 'one') return raw;
  return 'all';
}

function readBool(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  return safeJsonParse<boolean>(window.localStorage.getItem(key), fallback);
}

function readSavedAmbient(): {
  volumes: Record<AmbientChannelId, number>;
  master: number;
} {
  if (typeof window === 'undefined') {
    return { volumes: { ...DEFAULT_AMBIENT_VOLUMES }, master: 0.75 };
  }
  const parsed = safeJsonParse<{
    volumes?: Partial<Record<AmbientChannelId, number>>;
    master?: number;
  }>(window.localStorage.getItem(LS_MUSIC_AMBIENT), {});
  return {
    volumes: {
      rain: clampUnit(parsed.volumes?.rain ?? 0),
      brown: clampUnit(parsed.volumes?.brown ?? 0),
      pink: clampUnit(parsed.volumes?.pink ?? 0),
      embers: clampUnit(parsed.volumes?.embers ?? 0),
      cafe: clampUnit(parsed.volumes?.cafe ?? 0),
      breeze: clampUnit(parsed.volumes?.breeze ?? 0),
    },
    master: clampUnit(parsed.master ?? 0.75),
  };
}

function buildStarterTracks(): {
  tracksById: Record<string, GlobalMusicTrack>;
  trackOrder: string[];
} {
  const tracksById: Record<string, GlobalMusicTrack> = {};
  const trackOrder: string[] = [];

  for (const t of [...BUILTIN_SOUNDSCAPE_TRACKS, ...STARTER_YOUTUBE_TRACKS]) {
    tracksById[t.id] = t;
    trackOrder.push(t.id);
  }

  return { tracksById, trackOrder };
}

function toPersistedTrackRecord(track: GlobalMusicTrack): PersistedMusicTrackRecord {
  const now = Date.now();
  return {
    id: track.id,
    title: track.title,
    artist: track.artist ?? 'LOCUS Global Music',
    sourceType: track.unified_source,
    youtubeId: track.youtube_id ?? null,
    playlistId: track.playlist_id ?? null,
    isPlaylist: Boolean(track.is_playlist),
    externalUrl: track.external_url ?? null,
    coverUrl: track.cover_url ?? null,
    storagePath: track.storage_path ?? null,
    ambientId: track.ambient_id ?? null,
    playlistTag: track.playlist_tag ?? null,
    durationSec: track.duration_sec ?? 0,
    createdAt: Date.parse(track.created_at) || now,
    updatedAt: now,
  };
}

function fromPersistedTrackRecord(
  rec: PersistedMusicTrackRecord,
  userId: string,
): GlobalMusicTrack {
  const isYt = rec.sourceType === 'youtube' || rec.sourceType === 'youtube_music';
  return {
    id: rec.id,
    user_id: userId,
    title: rec.title,
    artist: rec.artist,
    source_type: isYt ? 'youtube' : 'supabase',
    unified_source: rec.sourceType,
    is_youtube_music: rec.sourceType === 'youtube_music',
    ambient_id: (rec.ambientId as FocusSoundscapeId | null) ?? null,
    storage_path: rec.storagePath ?? null,
    local_track_id: rec.sourceType === 'local' ? rec.id : null,
    youtube_id: rec.youtubeId ?? null,
    playlist_id: rec.playlistId ?? null,
    is_playlist: Boolean(rec.isPlaylist),
    external_url: rec.externalUrl ?? null,
    cover_url:
      rec.coverUrl ??
      (rec.youtubeId ? `https://i.ytimg.com/vi/${rec.youtubeId}/mqdefault.jpg` : null),
    playlist_tag: rec.playlistTag ?? null,
    is_offline_cached: rec.sourceType === 'local' || rec.sourceType === 'ambient',
    duration_sec: rec.durationSec ?? 0,
    created_at: new Date(rec.createdAt).toISOString(),
    updated_at: new Date(rec.updatedAt).toISOString(),
  };
}

function triggerFileDownload(content: string, filename: string, mime: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

interface MusicStoreState {
  // Normalized 100% global unified library (NEVER workspace-scoped)
  tracksById: Record<string, GlobalMusicTrack>;
  trackOrder: string[];
  activeTrackId: string | null;

  // Custom Playlists (persisted in Dexie `music_playlists`)
  playlistsById: Record<string, MusicPlaylist>;
  playlistOrder: string[];
  /** `null` = All Library Tracks queue; string = specific custom playlist queue */
  activePlaylistId: string | null;
  /** `null` = All Library Tracks view; string = browsed playlist in Music Studio */
  viewedPlaylistId: string | null;

  isHydrated: boolean;
  isLoading: boolean;
  uploadError: string | null;

  // Playback state
  isPlaying: boolean;
  volume: number;
  isMuted: boolean;
  bag: string[];
  history: string[];
  bagKey: string;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  /** Kept in sync with repeatMode === 'one' for backwards compatibility */
  isLoop: boolean;

  // Isolated 1s progress ticks (subscribe atomically!)
  currentTime: number;
  duration: number;

  // Offline Procedural Ambient Mixer state (5-channel mixer layered under tracks)
  ambientVolumes: Record<AmbientChannelId, number>;
  ambientMasterVolume: number;
  isAmbientPaused: boolean;

  // Compliant >=200x200px YouTube IFrame host slot registry
  ytSlotIslandEl: HTMLElement | null;
  ytSlotStudioEl: HTMLElement | null;

  // Imperative singleton engine handle
  engine: MusicEngineHandle | null;

  // Actions
  loadTracks: (userId: string, isDemoMode: boolean) => Promise<void>;
  registerEngine: (engine: MusicEngineHandle | null) => void;
  setYtSlotElement: (slot: 'island' | 'studio', el: HTMLElement | null) => void;
  syncProgress: (currentTime: number, duration?: number) => void;
  setPlayingState: (isPlaying: boolean) => void;

  getActiveQueueIds: () => string[];
  selectTrack: (trackId: string, autoPlay?: boolean, playlistContextId?: string | null) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  toggleLoop: () => void;

  // Track ingestion & deletion
  importTrackFromUrl: (
    rawUrl: string,
    customTitle?: string,
    targetPlaylistId?: string | null,
  ) => Promise<ImportTrackOutcome>;
  uploadAudioFile: (
    file: File,
    targetPlaylistId?: string | null,
  ) => Promise<{ ok: boolean; error?: string; track?: GlobalMusicTrack }>;
  deleteTrack: (trackId: string) => Promise<void>;
  resolveTrackAudioUrl: (track: GlobalMusicTrack) => Promise<string | null>;

  // Custom Playlist Manager
  setActivePlaylist: (playlistId: string | null) => void;
  setViewedPlaylist: (playlistId: string | null) => void;
  persistPlaybackSnapshot: () => void;
  createPlaylist: (
    name: string,
    description?: string,
    initialTrackIds?: string[],
    shellFinish?: CassetteShellFinish,
  ) => Promise<MusicPlaylist>;
  renamePlaylist: (playlistId: string, name: string, description?: string) => Promise<void>;
  updatePlaylistShellFinish: (
    playlistId: string,
    shellFinish: CassetteShellFinish,
  ) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  toggleTrackInPlaylist: (playlistId: string, trackId: string) => Promise<boolean>;
  reorderPlaylistTrack: (
    playlistId: string,
    fromIndex: number,
    toIndex: number,
  ) => Promise<void>;

  // Portable Playlist Export & Import
  exportPlaylistJson: (playlistId: string) => string | null;
  exportPlaylistM3u: (playlistId: string) => string | null;
  importPlaylistFromJson: (rawJson: string) => Promise<{
    ok: boolean;
    error?: string;
    playlist?: MusicPlaylist;
    addedTracks?: number;
    skippedCount?: number;
  }>;
  importMixtapeFromParsedJson: (parsed: ParsePlaylistJsonResult) => Promise<{
    ok: boolean;
    error?: string;
    playlist?: MusicPlaylist;
    addedTracks?: number;
    skippedCount?: number;
  }>;

  // Ambient Mixer actions
  setAmbientChannel: (channel: AmbientChannelId, volume: number) => void;
  setAmbientMaster: (volume: number) => void;
  applyAmbientPreset: (mix: Partial<Record<AmbientChannelId, number>>) => void;
  toggleAmbientPause: () => void;
  silenceAmbient: () => void;

  clearUploadError: () => void;
}

const initialTracks = buildStarterTracks();
const initialAmbient = readSavedAmbient();
const initialPlayback =
  typeof window !== 'undefined'
    ? parseSavedMusicPlaybackState(window.localStorage.getItem(LS_MUSIC_PLAYBACK_V2))
    : null;
const initialRepeat = initialPlayback?.repeatMode ?? readRepeatMode();
const initialShuffle =
  initialPlayback !== null ? initialPlayback.isShuffled : readBool(LS_MUSIC_SHUFFLE, false);

let lastPersistedSec = -1;
let lastPersistedEpoch = 0;
let lastPersistedTrackId: string | null = null;
let userInteractedBeforeHydration = false;

function writePlaybackToStorage(state: {
  activePlaylistId: string | null;
  viewedPlaylistId: string | null;
  activeTrackId: string | null;
  currentTime: number;
  getActiveQueueIds: () => string[];
  isShuffle: boolean;
  repeatMode: RepeatMode;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = serializeMusicPlaybackState({
      activePlaylistId: state.activePlaylistId,
      viewedPlaylistId: state.viewedPlaylistId,
      activeTrackId: state.activeTrackId,
      currentTimeSec: state.currentTime,
      queueTrackIds: state.getActiveQueueIds(),
      isShuffled: state.isShuffle,
      repeatMode: state.repeatMode,
    });
    debouncedStorage.setItem(LS_MUSIC_PLAYBACK_V2, serialized);
    lastPersistedSec = Math.floor(state.currentTime);
    lastPersistedEpoch = Date.now();
    lastPersistedTrackId = state.activeTrackId;
  } catch {
    // Ignore storage quota errors
  }
}

export const useMusicStore = create<MusicStoreState>((set, get) => ({
  tracksById: initialTracks.tracksById,
  trackOrder: initialTracks.trackOrder,
  activeTrackId:
    initialPlayback?.activeTrackId && initialTracks.tracksById[initialPlayback.activeTrackId]
      ? initialPlayback.activeTrackId
      : (initialTracks.trackOrder[0] ?? null),

  playlistsById: {},
  playlistOrder: [],
  activePlaylistId: initialPlayback?.activePlaylistId ?? null,
  viewedPlaylistId: initialPlayback?.viewedPlaylistId ?? null,

  isHydrated: false,
  isLoading: false,
  uploadError: null,

  isPlaying: false,
  volume: readVolume(),
  isMuted: false,
  bag: [],
  history: [],
  bagKey: '',
  isShuffle: initialShuffle,
  repeatMode: initialRepeat,
  isLoop: initialRepeat === 'one',

  currentTime: initialPlayback?.currentTimeSec ?? 0,
  duration: 0,

  ambientVolumes: initialAmbient.volumes,
  ambientMasterVolume: initialAmbient.master,
  isAmbientPaused: false,

  ytSlotIslandEl: null,
  ytSlotStudioEl: null,

  engine: null,

  loadTracks: async (userId, isDemoMode) => {
    if (get().isHydrated) {
      return;
    }

    set({ isLoading: true });
    const nextById: Record<string, GlobalMusicTrack> = {};
    const nextOrder: string[] = [];

    const appendTrack = (track: GlobalMusicTrack) => {
      if (!nextById[track.id]) {
        nextById[track.id] = track;
        nextOrder.push(track.id);
      }
    };

    try {
      // 1. Hydrate IndexedDB Dexie `music_tracks`, `local_tracks`, and `music_playlists`
      const [persistedTracks, localBlobs, persistedPlaylists] = await Promise.all([
        listPersistedMusicTracks().catch(() => []),
        listLocalTrackBlobs().catch(() => []),
        listMusicPlaylists().catch(() => []),
      ]);

      const localBlobIds = new Set(localBlobs.map((b) => b.id));

      for (const rec of persistedTracks) {
        const track = fromPersistedTrackRecord(rec, userId);
        if (localBlobIds.has(rec.id)) {
          track.is_offline_cached = true;
          track.local_track_id = rec.id;
        }
        appendTrack(track);
      }

      // Ensure any local audio blob without a metadata row still appears in library
      for (const blobRec of localBlobs) {
        if (!nextById[blobRec.id]) {
          appendTrack({
            id: blobRec.id,
            user_id: userId,
            title: blobRec.title,
            artist: blobRec.artist || 'Local Audio Library',
            source_type: 'supabase',
            unified_source: 'local',
            local_track_id: blobRec.id,
            storage_path: null,
            youtube_id: null,
            cover_url: null,
            playlist_tag: 'Local Audio',
            is_offline_cached: true,
            created_at: new Date(blobRec.createdAt).toISOString(),
            updated_at: new Date(blobRec.createdAt).toISOString(),
          });
        }
      }

      // 2. Merge Supabase remote tracks if authenticated & configured
      if (!isDemoMode && isSupabaseConfigured) {
        try {
          const { data } = await supabase
            .from('music_tracks')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });

          if (data) {
            for (const row of data as MusicTrack[]) {
              if (!nextById[row.id]) {
                let isCached = false;
                if (row.storage_path) {
                  const cached = await getCachedBlob(row.storage_path).catch(() => undefined);
                  isCached = Boolean(cached);
                }
                const isYtMusic = Boolean(row.artist?.toLowerCase().includes('youtube music'));
                appendTrack({
                  ...row,
                  unified_source:
                    row.source_type === 'youtube'
                      ? isYtMusic
                        ? 'youtube_music'
                        : 'youtube'
                      : 'supabase',
                  is_youtube_music: isYtMusic,
                  is_offline_cached: isCached,
                });
              }
            }
          }
        } catch {
          // Keep Dexie library cleanly if offline or unauthenticated
        }
      }

      // 3. Always include the 4 built-in offline Focus Soundscapes & starter YouTube tracks
      for (const sc of BUILTIN_SOUNDSCAPE_TRACKS) {
        appendTrack(sc);
      }
      for (const starter of STARTER_YOUTUBE_TRACKS) {
        appendTrack(starter);
      }

      // 4. Hydrate custom playlists from Dexie (seed a helpful starter playlist on first boot only if none exist)
      const playlistsById: Record<string, MusicPlaylist> = {};
      const playlistOrder: string[] = [];

      if (persistedPlaylists.length > 0) {
        for (const pl of persistedPlaylists) {
          playlistsById[pl.id] = {
            ...pl,
            trackIds: pl.trackIds.filter((tid) => Boolean(nextById[tid])),
          };
          playlistOrder.push(pl.id);
        }
      } else {
        const now = Date.now();
        const defaultPlaylist: MusicPlaylist = {
          id: 'pl-exam-calm',
          name: 'Exam Calm',
          description: 'Offline focus soundscapes & chill lo-fi for deep sessions',
          trackIds: [
            'soundscape-deep-work-drone',
            'soundscape-rain-thunder',
            'starter-lofi-beats',
          ],
          shellFinish: 'smoked',
          createdAt: now,
          updatedAt: now,
        };
        playlistsById[defaultPlaylist.id] = defaultPlaylist;
        playlistOrder.push(defaultPlaylist.id);
        void saveMusicPlaylist(defaultPlaylist).catch(() => undefined);
      }

      set((s) => {
        if (userInteractedBeforeHydration || s.isPlaying) {
          const validActivePl =
            s.activePlaylistId && playlistsById[s.activePlaylistId] ? s.activePlaylistId : null;
          const validViewedPl =
            s.viewedPlaylistId && playlistsById[s.viewedPlaylistId] ? s.viewedPlaylistId : null;
          return {
            tracksById: nextById,
            trackOrder: nextOrder,
            playlistsById,
            playlistOrder,
            activePlaylistId: validActivePl,
            viewedPlaylistId: validViewedPl,
            activeTrackId:
              s.activeTrackId && nextById[s.activeTrackId]
                ? s.activeTrackId
                : (nextOrder[0] ?? null),
            isHydrated: true,
            isLoading: false,
          };
        }

        const savedSnapshot =
          typeof window !== 'undefined'
            ? parseSavedMusicPlaybackState(window.localStorage.getItem(LS_MUSIC_PLAYBACK_V2))
            : null;
        const restored = reconcileRestoredMusicPlayback(
          savedSnapshot,
          nextById,
          playlistsById,
          nextOrder,
        );
        const restoredTrack = restored.activeTrackId ? nextById[restored.activeTrackId] : null;
        const restoredRepeat = savedSnapshot?.repeatMode ?? s.repeatMode;
        const restoredShuffle = savedSnapshot !== null ? savedSnapshot.isShuffled : s.isShuffle;

        return {
          tracksById: nextById,
          trackOrder: nextOrder,
          playlistsById,
          playlistOrder,
          activePlaylistId: restored.activePlaylistId,
          viewedPlaylistId: restored.viewedPlaylistId,
          activeTrackId: restored.activeTrackId,
          currentTime: restored.currentTimeSec,
          duration: restoredTrack?.duration_sec ?? 0,
          isShuffle: restoredShuffle,
          repeatMode: restoredRepeat,
          isLoop: restoredRepeat === 'one',
          isHydrated: true,
          isLoading: false,
        };
      });
    } catch {
      set({ isHydrated: true, isLoading: false });
    }
  },

  registerEngine: (engine) => set({ engine }),

  setYtSlotElement: (slot, el) =>
    set((s) => {
      const nextIslandEl = slot === 'island' ? el : s.ytSlotIslandEl;
      const nextStudioEl = slot === 'studio' ? el : s.ytSlotStudioEl;

      if (typeof document !== 'undefined') {
        const wrapperEl = document.getElementById('locus-global-yt-wrapper');
        const parkingEl = document.getElementById('locus-global-yt-parking');
        const activeTrack = s.activeTrackId ? (s.tracksById[s.activeTrackId] ?? null) : null;
        const isYt = Boolean(
          activeTrack &&
            activeTrack.source_type === 'youtube' &&
            (activeTrack.youtube_id || activeTrack.playlist_id),
        );
        const desiredParent = isYt ? (nextIslandEl ?? nextStudioEl ?? parkingEl) : parkingEl;

        if (
          wrapperEl &&
          desiredParent &&
          wrapperEl.parentElement !== desiredParent &&
          wrapperEl.isConnected &&
          desiredParent.isConnected
        ) {
          const parentWithMove = desiredParent as unknown as {
            moveBefore?: (node: Node, child: Node | null) => void;
          };
          if (typeof parentWithMove.moveBefore === 'function') {
            try {
              parentWithMove.moveBefore(wrapperEl, null);
            } catch {
              // Ignore if moveBefore is rejected; GlobalAudioEngine fallback handles it
            }
          }
        }
      }

      if (slot === 'island') {
        if (s.ytSlotIslandEl === el) return s;
        return { ytSlotIslandEl: el };
      }
      if (s.ytSlotStudioEl === el) return s;
      return { ytSlotStudioEl: el };
    }),

  syncProgress: (currentTime, duration) => {
    const curState = get();
    const nextDuration =
      duration !== undefined && Number.isFinite(duration) && duration > 0
        ? duration
        : curState.duration;
    set({ currentTime, duration: nextDuration });

    const now = Date.now();
    const floored = Math.floor(currentTime);
    if (
      curState.isPlaying &&
      (curState.activeTrackId !== lastPersistedTrackId ||
        now - lastPersistedEpoch >= 5000 ||
        Math.abs(floored - lastPersistedSec) >= 5)
    ) {
      writePlaybackToStorage(get());
    }
  },

  setPlayingState: (isPlaying) => set({ isPlaying }),

  getActiveQueueIds: () => {
    const { activePlaylistId, playlistsById, trackOrder, tracksById } = get();
    if (activePlaylistId && playlistsById[activePlaylistId]) {
      const ids = playlistsById[activePlaylistId].trackIds.filter((id) =>
        Boolean(tracksById[id]),
      );
      if (ids.length > 0) return ids;
    }
    return trackOrder;
  },

  selectTrack: (trackId, autoPlay = true, playlistContextId) => {
    const track = get().tracksById[trackId];
    if (!track) return;
    userInteractedBeforeHydration = true;
    set((s) => ({
      bag: s.bag.filter((id) => id !== trackId),
      history:
        s.activeTrackId && s.activeTrackId !== trackId
          ? [s.activeTrackId, ...s.history].slice(0, 20)
          : s.history,
      activeTrackId: trackId,
      activePlaylistId:
        playlistContextId !== undefined ? playlistContextId : s.activePlaylistId,
      currentTime: 0,
      duration: track.duration_sec ?? 0,
      isPlaying: autoPlay,
    }));
    writePlaybackToStorage(get());
    if (autoPlay) {
      get().engine?.play();
    }
  },

  play: () => {
    userInteractedBeforeHydration = true;
    const { activeTrackId, getActiveQueueIds } = get();
    const queue = getActiveQueueIds();
    if (!activeTrackId && queue.length > 0) {
      set({ activeTrackId: queue[0], isPlaying: true });
    } else {
      set({ isPlaying: true });
    }
    writePlaybackToStorage(get());
    get().engine?.play();
  },

  pause: () => {
    set({ isPlaying: false });
    get().engine?.pause();
    writePlaybackToStorage(get());
  },

  togglePlay: () => {
    if (get().isPlaying) {
      get().pause();
    } else {
      get().play();
    }
  },

  nextTrack: () => {
    const { activeTrackId, isShuffle, repeatMode, getActiveQueueIds } = get();
    const queue = getActiveQueueIds();
    let nextId: string | null | undefined;
    if (isShuffle && repeatMode !== 'one') {
      const key = JSON.stringify(queue);
      const initial = key !== get().bagKey;
      const bag = initial ? shuffleBag(queue, activeTrackId, true) : get().bag;
      const nextBag =
        !bag.length && repeatMode === 'all' ? shuffleBag(queue, activeTrackId, false) : bag;
      nextId = nextBag[0];
      set({ bagKey: nextId ? key : '', bag: nextBag });
    } else nextId = resolveNextTrackId(queue, activeTrackId, false, repeatMode);
    if (!nextId) {
      get().pause();
      return;
    }
    if (nextId === activeTrackId && repeatMode === 'one') {
      get().seekTo(0);
      get().play();
      return;
    }
    get().selectTrack(nextId, true);
  },

  prevTrack: () => {
    const { activeTrackId, currentTime, getActiveQueueIds } = get();
    const queue = getActiveQueueIds();
    if (queue.length === 0) return;
    if (currentTime > 4) {
      get().seekTo(0);
      return;
    }
    const currentIdx = activeTrackId ? queue.indexOf(activeTrackId) : 0;
    const safeIdx = currentIdx < 0 ? 0 : currentIdx;
    const prevIdx = (safeIdx - 1 + queue.length) % queue.length;
    const prevId = queue[prevIdx];
    if (prevId) {
      get().selectTrack(prevId, true);
    }
  },

  seekTo: (seconds) => {
    const dur = get().duration;
    const clamped = dur > 0 ? Math.max(0, Math.min(seconds, dur)) : Math.max(0, seconds);
    set({ currentTime: clamped });
    get().engine?.seekTo(clamped);
    writePlaybackToStorage(get());
  },

  setVolume: (volume) => {
    const clamped = clampUnit(volume);
    const muted = clamped === 0;
    set({ volume: clamped, isMuted: muted });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LS_MUSIC_VOLUME, String(clamped));
    }
    get().engine?.setVolume(clamped);
    get().engine?.setMuted(muted);
  },

  toggleMute: () => {
    const nextMuted = !get().isMuted;
    set({ isMuted: nextMuted });
    get().engine?.setMuted(nextMuted);
  },

  toggleShuffle: () => {
    set((s) => {
      const next = !s.isShuffle;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LS_MUSIC_SHUFFLE, JSON.stringify(next));
      }
      return { isShuffle: next, bagKey: '', bag: [] };
    });
    writePlaybackToStorage(get());
  },

  cycleRepeatMode: () => {
    set((s) => {
      const next: RepeatMode =
        s.repeatMode === 'off' ? 'all' : s.repeatMode === 'all' ? 'one' : 'off';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LS_MUSIC_REPEAT, next);
      }
      return { repeatMode: next, isLoop: next === 'one' };
    });
    writePlaybackToStorage(get());
  },

  toggleLoop: () => {
    get().cycleRepeatMode();
  },

  importTrackFromUrl: async (rawUrl, customTitle, targetPlaylistId = null) => {
    if (!validStream(rawUrl)) return { ok: false, error: 'Enter a valid HTTP or HTTPS URL' };
    const parsed = parseImportLink(rawUrl);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const { user, isDemoMode } = useAuthStore.getState();
    const uid = user?.id ?? 'guest';
    const nowIso = new Date().toISOString();
    const item = parsed.item;

    // 1. If a YouTube or YouTube Music playlist URL is pasted, extract items via deployed `youtube-playlist` Edge Function
    if (item.sourceType === 'youtube' && item.playlistId) {
      let extracted: EdgePlaylistResponse | null = null;
      if (isSupabaseConfigured) {
        try {
          const targetUrl = item.canonicalUrl ?? rawUrl.trim();
          const { data, error } = await supabase.functions.invoke<EdgePlaylistResponse>(
            'youtube-playlist',
            {
              body: {
                url: targetUrl,
                urlOrId: targetUrl,
              },
            },
          );
          if (!error && data && Array.isArray(data.videos) && data.videos.length > 0) {
            extracted = data;
          }
        } catch {
          // Graceful fallback below
        }
      }

      if (extracted?.videos && extracted.videos.length > 0) {
        let skippedCount = extracted.skippedCount ?? 0;
        const importedTracks: GlobalMusicTrack[] = [];
        const existingTracks = get().tracksById;

        for (const vid of extracted.videos) {
          const vidId = vid.youtubeId?.trim();
          const lowerTitle = (vid.title ?? '').toLowerCase();
          if (
            !vidId ||
            vid.isPrivate ||
            lowerTitle === 'private video' ||
            lowerTitle === 'deleted video'
          ) {
            skippedCount += 1;
            continue;
          }

          // Reuse existing track if same YouTube ID is already in library
          const existingMatch = Object.values(existingTracks).find(
            (t) => t.youtube_id === vidId,
          );
          if (existingMatch) {
            importedTracks.push(existingMatch);
            continue;
          }

          const newId = makeId('yt');
          const track: GlobalMusicTrack = {
            id: newId,
            user_id: uid,
            title: vid.title?.trim() || `YouTube Track (${vidId.slice(0, 6)}…)`,
            artist: item.isYouTubeMusic
              ? `${extracted.channelTitle || 'YouTube Music'} · YouTube Music`
              : extracted.channelTitle || 'YouTube Playlist',
            source_type: 'youtube',
            unified_source: item.isYouTubeMusic ? 'youtube_music' : 'youtube',
            is_youtube_music: item.isYouTubeMusic,
            storage_path: null,
            youtube_id: vidId,
            cover_url: vid.thumbnailUrl || `https://i.ytimg.com/vi/${vidId}/mqdefault.jpg`,
            playlist_tag: item.isYouTubeMusic ? 'YouTube Music' : 'YouTube Playlist',
            external_url: item.isYouTubeMusic
              ? `https://music.youtube.com/watch?v=${vidId}`
              : `https://www.youtube.com/watch?v=${vidId}`,
            is_playlist: false,
            playlist_id: item.playlistId,
            duration_sec: vid.durationSec ?? 0,
            created_at: nowIso,
            updated_at: nowIso,
          };
          importedTracks.push(track);
        }

        if (importedTracks.length > 0) {
          const newOnly = importedTracks.filter((t) => !existingTracks[t.id]);
          if (newOnly.length > 0) {
            await bulkSavePersistedMusicTracks(newOnly.map(toPersistedTrackRecord)).catch(
              () => undefined,
            );
          }

          set((s) => {
            const nextById = { ...s.tracksById };
            const addedIds: string[] = [];
            for (const t of newOnly) {
              nextById[t.id] = t;
              addedIds.push(t.id);
            }
            return {
              tracksById: nextById,
              trackOrder: [...addedIds, ...s.trackOrder],
            };
          });

          const importedIds = importedTracks.map((t) => t.id);
          let createdPlaylistId: string | null = targetPlaylistId ?? null;
          if (targetPlaylistId && get().playlistsById[targetPlaylistId]) {
            for (const tid of importedIds) {
              await get().addTrackToPlaylist(targetPlaylistId, tid);
            }
          } else {
            const plName =
              customTitle?.trim() ||
              extracted.title?.trim() ||
              (item.isYouTubeMusic ? 'YouTube Music Mix' : 'YouTube Playlist');
            const createdPl = await get().createPlaylist(
              plName,
              item.isYouTubeMusic ? 'Imported from YouTube Music' : 'Imported from YouTube',
              importedIds,
            );
            createdPlaylistId = createdPl.id;
          }

          get().selectTrack(importedTracks[0].id, true, createdPlaylistId);

          const skippedNote =
            skippedCount > 0
              ? ` (${skippedCount} private or unavailable item${skippedCount === 1 ? '' : 's'} skipped.)`
              : '';
          return {
            ok: true,
            track: importedTracks[0],
            importedCount: importedTracks.length,
            skippedCount,
            createdPlaylistId,
            notice: `Imported ${importedTracks.length} track${importedTracks.length === 1 ? '' : 's'} from ${item.isYouTubeMusic ? 'YouTube Music' : 'YouTube'}${skippedNote}`,
          };
        }
      }
    }

    // 2. Single track (try `youtube-playlist` Edge Function first for rich duration + title, fallback to oEmbed)
    let resolvedTitle = customTitle?.trim() || item.title;
    let resolvedArtist = item.artist;
    let resolvedCover = item.coverUrl;
    let resolvedDurationSec = 0;
    let fallbackNotice: string | undefined;

    if (item.sourceType === 'youtube' && item.youtubeId) {
      let edgeResolved = false;
      if (isSupabaseConfigured) {
        try {
          const targetUrl = item.canonicalUrl ?? rawUrl.trim();
          const { data, error } = await supabase.functions.invoke<EdgePlaylistResponse>(
            'youtube-playlist',
            {
              body: {
                url: targetUrl,
                urlOrId: targetUrl,
              },
            },
          );
          const firstVid = data?.videos?.[0];
          if (!error && (firstVid || data?.title)) {
            if (!customTitle?.trim() && (firstVid?.title || data?.title)) {
              resolvedTitle = (firstVid?.title || data?.title || resolvedTitle).trim();
            }
            if (data?.channelTitle) {
              resolvedArtist = item.isYouTubeMusic
                ? `${data.channelTitle} · YouTube Music`
                : data.channelTitle;
            }
            if (firstVid?.thumbnailUrl) {
              resolvedCover = firstVid.thumbnailUrl;
            }
            if (typeof firstVid?.durationSec === 'number' && firstVid.durationSec > 0) {
              resolvedDurationSec = firstVid.durationSec;
            }
            edgeResolved = true;
          }
        } catch {
          // Graceful fallback to YouTube oEmbed
        }
      }

      if (!edgeResolved && !customTitle?.trim()) {
        try {
          const oembedRes = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(
              `https://www.youtube.com/watch?v=${item.youtubeId}`,
            )}&format=json`,
          );
          if (oembedRes.ok) {
            const data = (await oembedRes.json()) as {
              title?: string;
              author_name?: string;
              thumbnail_url?: string;
            };
            if (data.title) resolvedTitle = data.title;
            if (data.author_name) {
              resolvedArtist = item.isYouTubeMusic
                ? `${data.author_name} · YouTube Music`
                : data.author_name;
            }
            if (data.thumbnail_url) resolvedCover = data.thumbnail_url;
          }
        } catch {
          // Offline or CORS fallback: use normalized title/thumb
        }
      }
    }

    if (item.isPlaylist && item.playlistId) {
      fallbackNotice = item.youtubeId
        ? 'Imported via embedded playlist fallback (private or uploaded YouTube Music items are automatically skipped by YouTube).'
        : 'Added embedded playlist container (private or uploaded YouTube Music items cannot be streamed externally).';
    }

    const id = makeId(item.isYouTubeMusic ? 'ytm' : 'trk');
    const newTrack: GlobalMusicTrack = {
      id,
      user_id: uid,
      title: resolvedTitle,
      artist: resolvedArtist,
      source_type: item.sourceType,
      unified_source:
        item.sourceType === 'youtube'
          ? item.isYouTubeMusic
            ? 'youtube_music'
            : 'youtube'
          : 'supabase',
      is_youtube_music: item.isYouTubeMusic,
      storage_path: null,
      youtube_id: item.youtubeId,
      cover_url: resolvedCover,
      playlist_tag: item.isYouTubeMusic
        ? 'YouTube Music'
        : item.isPlaylist
          ? 'YouTube Playlist'
          : 'Imported',
      external_url: item.externalUrl,
      is_playlist: item.isPlaylist,
      playlist_id: item.playlistId,
      duration_sec: resolvedDurationSec,
      created_at: nowIso,
      updated_at: nowIso,
    };

    await savePersistedMusicTrack(toPersistedTrackRecord(newTrack)).catch(() => undefined);

    set((s) => ({
      tracksById: { ...s.tracksById, [id]: newTrack },
      trackOrder: [id, ...s.trackOrder],
      activeTrackId: id,
      isPlaying: true,
      currentTime: 0,
      duration: resolvedDurationSec,
    }));

    if (targetPlaylistId && get().playlistsById[targetPlaylistId]) {
      await get().addTrackToPlaylist(targetPlaylistId, id);
    }

    if (user && !isDemoMode && isSupabaseConfigured) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(newTrack.id);
        await supabase.from('music_tracks').insert({
          ...(isUuid ? { id: newTrack.id } : {}),
          user_id: user.id,
          title: newTrack.title,
          artist: newTrack.artist,
          source_type: newTrack.source_type,
          storage_path: newTrack.storage_path,
          youtube_id: newTrack.youtube_id,
          cover_url: newTrack.cover_url,
          playlist_tag: newTrack.playlist_tag,
        });
      } catch {
        // Keep optimistic Dexie track locally
      }
    }

    return {
      ok: true,
      track: newTrack,
      importedCount: 1,
      notice: fallbackNotice,
    };
  },

  uploadAudioFile: async (file, targetPlaylistId = null) => {
    set({ uploadError: null });
    const check = validateAudioUploadFile(file);
    if (!check.ok) {
      set({ uploadError: check.error });
      return { ok: false, error: check.error };
    }

    const { user, isDemoMode } = useAuthStore.getState();
    const uid = user?.id ?? 'guest';
    const id = makeId('local');
    const storagePath = `${uid}/audio/${id}.${check.ext}`;
    const cleanTitle = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Track';
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    // Store raw audio Blob inside Dexie `local_tracks` table (zero localStorage quota usage)
    await saveLocalTrackBlob({
      id,
      title: cleanTitle,
      artist: 'Local Audio · Offline',
      mimeType: file.type || 'audio/mpeg',
      sizeBytes: file.size,
      blob: file,
      createdAt: now,
    }).catch(() => undefined);

    const localBlobUrl = URL.createObjectURL(file);

    const newTrack: GlobalMusicTrack = {
      id,
      user_id: uid,
      title: cleanTitle,
      artist: 'Local Audio · Offline',
      source_type: 'supabase',
      unified_source: 'local',
      storage_path: storagePath,
      local_track_id: id,
      youtube_id: null,
      cover_url: null,
      playlist_tag: 'Local Audio',
      local_blob_url: localBlobUrl,
      is_offline_cached: true,
      created_at: nowIso,
      updated_at: nowIso,
    };

    await savePersistedMusicTrack(toPersistedTrackRecord(newTrack)).catch(() => undefined);

    if (user && !isDemoMode && isSupabaseConfigured) {
      try {
        const { error: uploadErr } = await supabase.storage
          .from('locus-media')
          .upload(storagePath, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type || 'audio/mpeg',
          });

        if (!uploadErr) {
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
          await supabase.from('music_tracks').insert({
            ...(isUuid ? { id } : {}),
            user_id: user.id,
            title: cleanTitle,
            artist: 'Local Audio · Offline',
            source_type: 'supabase',
            storage_path: storagePath,
            youtube_id: null,
            cover_url: null,
            playlist_tag: 'Local Audio',
          });
        }
      } catch {
        // Offline Dexie blob still plays seamlessly
      }
    }

    set((s) => ({
      tracksById: { ...s.tracksById, [id]: newTrack },
      trackOrder: [id, ...s.trackOrder],
      activeTrackId: id,
      isPlaying: true,
      currentTime: 0,
      duration: 0,
    }));

    if (targetPlaylistId && get().playlistsById[targetPlaylistId]) {
      await get().addTrackToPlaylist(targetPlaylistId, id);
    }

    return { ok: true, track: newTrack };
  },

  deleteTrack: async (trackId) => {
    const existing = get().tracksById[trackId];
    if (!existing || existing.unified_source === 'ambient') return;

    if (existing.local_blob_url) {
      URL.revokeObjectURL(existing.local_blob_url);
    }
    if (existing.local_track_id) {
      await deleteLocalTrackBlob(existing.local_track_id).catch(() => undefined);
    }
    if (existing.storage_path) {
      await removeCachedBlob(existing.storage_path).catch(() => undefined);
    }
    await deletePersistedMusicTrack(trackId).catch(() => undefined);

    const affectedPlaylists: MusicPlaylist[] = [];

    set((s) => {
      const nextById = { ...s.tracksById };
      delete nextById[trackId];
      const nextOrder = s.trackOrder.filter((id) => id !== trackId);
      const nextActive = s.activeTrackId === trackId ? (nextOrder[0] ?? null) : s.activeTrackId;

      const nextPlaylists = { ...s.playlistsById };
      for (const plId of s.playlistOrder) {
        const pl = nextPlaylists[plId];
        if (pl && pl.trackIds.includes(trackId)) {
          const updated: MusicPlaylist = {
            ...pl,
            trackIds: pl.trackIds.filter((id) => id !== trackId),
            updatedAt: Date.now(),
          };
          nextPlaylists[plId] = updated;
          affectedPlaylists.push(updated);
        }
      }

      return {
        tracksById: nextById,
        trackOrder: nextOrder,
        playlistsById: nextPlaylists,
        activeTrackId: nextActive,
        isPlaying: s.activeTrackId === trackId ? false : s.isPlaying,
      };
    });

    for (const pl of affectedPlaylists) {
      await saveMusicPlaylist(pl).catch(() => undefined);
    }

    const { user, isDemoMode } = useAuthStore.getState();
    if (user && !isDemoMode && isSupabaseConfigured && !trackId.startsWith('starter-')) {
      try {
        await supabase.from('music_tracks').delete().eq('id', trackId);
        if (existing.storage_path) {
          await supabase.storage.from('locus-media').remove([existing.storage_path]);
        }
      } catch {
        // ignore network delete failure
      }
    }
  },

  resolveTrackAudioUrl: async (track) => {
    if (track.local_blob_url) {
      return track.local_blob_url;
    }

    // 1. Check Dexie `local_tracks` table first
    const localLookupId = track.local_track_id ?? track.id;
    const localRec = await getLocalTrackBlob(localLookupId).catch(() => undefined);
    if (localRec?.blob) {
      const url = URL.createObjectURL(localRec.blob);
      set((s) => ({
        tracksById: {
          ...s.tracksById,
          [track.id]: {
            ...track,
            local_blob_url: url,
            is_offline_cached: true,
          },
        },
      }));
      return url;
    }

    // 2. Fallback to legacy Dexie `blobs` cache or Supabase signed URL
    if (track.storage_path) {
      const cached = await getCachedBlob(track.storage_path).catch(() => undefined);
      if (cached?.blob) {
        const url = URL.createObjectURL(cached.blob);
        set((s) => ({
          tracksById: {
            ...s.tracksById,
            [track.id]: {
              ...track,
              local_blob_url: url,
              is_offline_cached: true,
            },
          },
        }));
        return url;
      }

      if (isSupabaseConfigured) {
        try {
          const { data } = await supabase.storage
            .from('locus-media')
            .createSignedUrl(track.storage_path, 3600);
          if (data?.signedUrl) {
            return data.signedUrl;
          }
        } catch {
          // fallback
        }
      }
    }

    return track.external_url ?? null;
  },

  /* ===========================================================================
     CUSTOM PLAYLIST MANAGER
     =========================================================================== */

  setActivePlaylist: (playlistId) => {
    userInteractedBeforeHydration = true;
    set({ activePlaylistId: playlistId });
    writePlaybackToStorage(get());
  },

  setViewedPlaylist: (playlistId) => {
    userInteractedBeforeHydration = true;
    set({ viewedPlaylistId: playlistId });
    writePlaybackToStorage(get());
  },

  persistPlaybackSnapshot: () => {
    writePlaybackToStorage(get());
  },

  createPlaylist: async (
    name,
    description = '',
    initialTrackIds = [],
    shellFinish = 'smoked',
  ) => {
    const now = Date.now();
    const cleanName = name.trim() || 'Untitled Mixtape';
    const validTracks = Array.from(new Set(initialTrackIds)).filter((tid) =>
      Boolean(get().tracksById[tid]),
    );

    const record: MusicPlaylist = {
      id: makeId('pl'),
      name: cleanName,
      description: description.trim(),
      trackIds: validTracks,
      shellFinish,
      createdAt: now,
      updatedAt: now,
    };

    await saveMusicPlaylist(record).catch(() => undefined);

    set((s) => ({
      playlistsById: { ...s.playlistsById, [record.id]: record },
      playlistOrder: [...s.playlistOrder, record.id],
    }));

    return record;
  },

  renamePlaylist: async (playlistId, name, description) => {
    const existing = get().playlistsById[playlistId];
    const trimmed = name.trim();
    if (!existing || !trimmed) return;

    const updated: MusicPlaylist = {
      ...existing,
      name: trimmed,
      description: description !== undefined ? description.trim() : existing.description,
      updatedAt: Date.now(),
    };

    await saveMusicPlaylist(updated).catch(() => undefined);

    set((s) => ({
      playlistsById: { ...s.playlistsById, [playlistId]: updated },
    }));
  },

  updatePlaylistShellFinish: async (playlistId, shellFinish) => {
    const existing = get().playlistsById[playlistId];
    if (!existing) return;

    const updated: MusicPlaylist = {
      ...existing,
      shellFinish,
      updatedAt: Date.now(),
    };

    await saveMusicPlaylist(updated).catch(() => undefined);

    set((s) => ({
      playlistsById: { ...s.playlistsById, [playlistId]: updated },
    }));
  },

  deletePlaylist: async (playlistId) => {
    if (!get().playlistsById[playlistId]) return;
    await deleteMusicPlaylist(playlistId).catch(() => undefined);

    set((s) => {
      const nextById = { ...s.playlistsById };
      delete nextById[playlistId];
      return {
        playlistsById: nextById,
        playlistOrder: s.playlistOrder.filter((id) => id !== playlistId),
        activePlaylistId: s.activePlaylistId === playlistId ? null : s.activePlaylistId,
        viewedPlaylistId: s.viewedPlaylistId === playlistId ? null : s.viewedPlaylistId,
      };
    });
    writePlaybackToStorage(get());
  },

  addTrackToPlaylist: async (playlistId, trackId) => {
    const existing = get().playlistsById[playlistId];
    if (!existing || !get().tracksById[trackId]) return;
    if (existing.trackIds.includes(trackId)) return;

    const updated: MusicPlaylist = {
      ...existing,
      trackIds: [...existing.trackIds, trackId],
      updatedAt: Date.now(),
    };

    await saveMusicPlaylist(updated).catch(() => undefined);

    set((s) => ({
      playlistsById: { ...s.playlistsById, [playlistId]: updated },
    }));
  },

  removeTrackFromPlaylist: async (playlistId, trackId) => {
    const existing = get().playlistsById[playlistId];
    if (!existing || !existing.trackIds.includes(trackId)) return;

    const updated: MusicPlaylist = {
      ...existing,
      trackIds: existing.trackIds.filter((id) => id !== trackId),
      updatedAt: Date.now(),
    };

    await saveMusicPlaylist(updated).catch(() => undefined);

    set((s) => ({
      playlistsById: { ...s.playlistsById, [playlistId]: updated },
    }));
  },

  toggleTrackInPlaylist: async (playlistId, trackId) => {
    const existing = get().playlistsById[playlistId];
    if (!existing) return false;
    if (existing.trackIds.includes(trackId)) {
      await get().removeTrackFromPlaylist(playlistId, trackId);
      return false;
    }
    await get().addTrackToPlaylist(playlistId, trackId);
    return true;
  },

  reorderPlaylistTrack: async (playlistId, fromIndex, toIndex) => {
    const existing = get().playlistsById[playlistId];
    if (!existing) return;
    const reordered = reorderTrackIds(existing.trackIds, fromIndex, toIndex);
    if (reordered === existing.trackIds) return;

    const updated: MusicPlaylist = {
      ...existing,
      trackIds: reordered,
      updatedAt: Date.now(),
    };

    await saveMusicPlaylist(updated).catch(() => undefined);

    set((s) => ({
      playlistsById: { ...s.playlistsById, [playlistId]: updated },
    }));
  },

  /* ===========================================================================
     PORTABLE PLAYLIST EXPORT (.json & .m3u) & IMPORT (.json)
     =========================================================================== */

  exportPlaylistJson: (playlistId) => {
    const playlist = get().playlistsById[playlistId];
    if (!playlist) return null;
    const json = serializePlaylistToJson(playlist, get().tracksById);
    const filename = `${slugifyPlaylistFilename(playlist.name)}.locus-playlist.json`;
    triggerFileDownload(json, filename, 'application/json;charset=utf-8');
    return json;
  },

  exportPlaylistM3u: (playlistId) => {
    const playlist = get().playlistsById[playlistId];
    if (!playlist) return null;
    const m3u = serializePlaylistToM3u(playlist, get().tracksById);
    const filename = `${slugifyPlaylistFilename(playlist.name)}.m3u`;
    triggerFileDownload(m3u, filename, 'audio/x-mpegurl;charset=utf-8');
    return m3u;
  },

  importPlaylistFromJson: async (rawJson) => {
    const parsed = parseImportedPlaylistJson(rawJson);
    return get().importMixtapeFromParsedJson(parsed);
  },

  importMixtapeFromParsedJson: async (parsed) => {
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const { user } = useAuthStore.getState();
    const uid = user?.id ?? 'guest';
    const nowIso = new Date().toISOString();
    const existingTracks = get().tracksById;
    const newTracksToPersist: GlobalMusicTrack[] = [];
    const playlistTrackIds: string[] = [];
    const seenTrackIds = new Set<string>();
    let skippedCount = 0;

    const pushUnique = (id: string) => {
      if (!seenTrackIds.has(id)) {
        seenTrackIds.add(id);
        playlistTrackIds.push(id);
      }
    };

    for (const entry of parsed.tracks) {
      if (entry.ambientId) {
        const canonicalId = `soundscape-${entry.ambientId}`;
        if (existingTracks[canonicalId]) {
          pushUnique(canonicalId);
          continue;
        }
      }

      if (entry.id && existingTracks[entry.id]) {
        pushUnique(entry.id);
        continue;
      }
      if (entry.youtubeId) {
        const existingYt = Object.values(existingTracks).find(
          (t) => t.youtube_id === entry.youtubeId,
        );
        if (existingYt) {
          pushUnique(existingYt.id);
          continue;
        }
      }
      if (entry.externalUrl) {
        const existingExt = Object.values(existingTracks).find(
          (t) => t.external_url === entry.externalUrl,
        );
        if (existingExt) {
          pushUnique(existingExt.id);
          continue;
        }
      }

      if (entry.sourceType === 'local' && !entry.externalUrl) {
        skippedCount += 1;
        continue;
      }

      const isYt = entry.sourceType === 'youtube' || entry.sourceType === 'youtube_music';
      const newId = makeId(entry.sourceType === 'youtube_music' ? 'ytm' : 'imp');
      const track: GlobalMusicTrack = {
        id: newId,
        user_id: uid,
        title: entry.title,
        artist: entry.artist,
        source_type: isYt ? 'youtube' : 'supabase',
        unified_source: entry.sourceType,
        is_youtube_music: entry.sourceType === 'youtube_music',
        storage_path: null,
        youtube_id: entry.youtubeId ?? null,
        playlist_id: entry.playlistId ?? null,
        external_url: entry.externalUrl ?? null,
        cover_url:
          entry.coverUrl ??
          (entry.youtubeId ? `https://i.ytimg.com/vi/${entry.youtubeId}/mqdefault.jpg` : null),
        playlist_tag: parsed.name,
        duration_sec: entry.durationSec ?? 0,
        created_at: nowIso,
        updated_at: nowIso,
      };
      newTracksToPersist.push(track);
      pushUnique(newId);
    }

    if (playlistTrackIds.length === 0) {
      return {
        ok: false,
        error:
          skippedCount > 0
            ? 'All tracks in this JSON were device-local audio files not available on this browser.'
            : 'No valid playable tracks found in this JSON file.',
      };
    }

    if (newTracksToPersist.length > 0) {
      await bulkSavePersistedMusicTracks(newTracksToPersist.map(toPersistedTrackRecord)).catch(
        () => undefined,
      );

      set((s) => {
        const nextById = { ...s.tracksById };
        const addedIds: string[] = [];
        for (const t of newTracksToPersist) {
          nextById[t.id] = t;
          addedIds.push(t.id);
        }
        return {
          tracksById: nextById,
          trackOrder: [...addedIds, ...s.trackOrder],
        };
      });
    }

    const createdPlaylist = await get().createPlaylist(
      parsed.name,
      parsed.description,
      playlistTrackIds,
    );
    set({
      activePlaylistId: createdPlaylist.id,
      viewedPlaylistId: createdPlaylist.id,
    });

    const firstTrackId = playlistTrackIds[0];
    if (firstTrackId) {
      get().selectTrack(firstTrackId, false, createdPlaylist.id);
    }

    return {
      ok: true,
      playlist: createdPlaylist,
      addedTracks: playlistTrackIds.length,
      skippedCount,
    };
  },

  /* ===========================================================================
     OFFLINE PROCEDURAL AMBIENT MIXER (5-channel overlay)
     =========================================================================== */

  setAmbientChannel: (channel, volume) => {
    const clamped = clampUnit(volume);
    ambientAudio.setChannelVolume(channel, clamped);
    if (clamped > 0.001 && get().isAmbientPaused) {
      ambientAudio.resumeAll();
    }
    set((s) => {
      const nextVolumes = { ...s.ambientVolumes, [channel]: clamped };
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          LS_MUSIC_AMBIENT,
          JSON.stringify({
            volumes: nextVolumes,
            master: s.ambientMasterVolume,
          }),
        );
      }
      return {
        ambientVolumes: nextVolumes,
        isAmbientPaused: clamped > 0.001 ? false : s.isAmbientPaused,
      };
    });
  },

  setAmbientMaster: (volume) => {
    const clamped = clampUnit(volume);
    ambientAudio.setMasterVolume(clamped);
    set((s) => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          LS_MUSIC_AMBIENT,
          JSON.stringify({ volumes: s.ambientVolumes, master: clamped }),
        );
      }
      return { ambientMasterVolume: clamped };
    });
  },

  applyAmbientPreset: (preset) => {
    const mix = { ...DEFAULT_AMBIENT_VOLUMES, ...preset };
    ambientAudio.resumeAll();
    for (const [ch, val] of Object.entries(mix) as [AmbientChannelId, number][]) {
      ambientAudio.setChannelVolume(ch, val);
    }
    set((s) => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          LS_MUSIC_AMBIENT,
          JSON.stringify({ volumes: mix, master: s.ambientMasterVolume }),
        );
      }
      return {
        ambientVolumes: { ...mix },
        isAmbientPaused: false,
      };
    });
  },

  toggleAmbientPause: () => {
    const { isAmbientPaused, ambientVolumes } = get();
    const hasActive = (Object.values(ambientVolumes) as number[]).some((v) => v > 0.005);

    if (!hasActive) {
      const quickMix: Record<AmbientChannelId, number> = {
        rain: 0.55,
        brown: 0.35,
        pink: 0,
        embers: 0,
        breeze: 0,
        cafe: 0,
      };
      get().applyAmbientPreset(quickMix);
      return;
    }

    if (isAmbientPaused) {
      ambientAudio.resumeAll();
      set({ isAmbientPaused: false });
    } else {
      ambientAudio.pauseAll();
      set({ isAmbientPaused: true });
    }
  },

  silenceAmbient: () => {
    for (const ch of Object.keys(DEFAULT_AMBIENT_VOLUMES) as AmbientChannelId[]) {
      ambientAudio.setChannelVolume(ch, 0);
    }
    set((s) => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          LS_MUSIC_AMBIENT,
          JSON.stringify({
            volumes: DEFAULT_AMBIENT_VOLUMES,
            master: s.ambientMasterVolume,
          }),
        );
      }
      return {
        ambientVolumes: { ...DEFAULT_AMBIENT_VOLUMES },
        isAmbientPaused: false,
      };
    });
  },

  clearUploadError: () => set({ uploadError: null }),
}));
