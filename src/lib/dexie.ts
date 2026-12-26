import Dexie, { type EntityTable } from 'dexie';
import type {
  AiEmbedding,
  CourseBlueprint,
  LessonStudyKit,
  LocalAiJob,
  QuoteFeedback,
  LumiCheckIn,
  TopicMastery,
} from '@/lib/local-ai/types';
import type { UniverseScope } from '@/features/universe/universeUtils';
import {
  classifyStorageError,
  type StorageWriteResult,
} from '@/lib/storageSafety';
import type { ThemeIconFileName } from '@/theme/iconRegistry';
import type { ToolType } from '@/types/database';

export interface CachedBlobRecord {
  storagePath: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  cachedAt: number;
}

export interface CustomThemeRecord {
  id: string;
  name: string;
  primaryHex: string;
  secondaryHex: string;
  greeting?: string;
  focusCta?: string;
  icons: Partial<Record<ThemeIconFileName, Blob>>;
  wallpaperBlob?: Blob | null;
  transitionImageBlob?: Blob | null;
  createdAt: number;
  updatedAt: number;
}

export interface ThemeTransitionOverrideRecord {
  themeId: string;
  imageBlob: Blob;
  updatedAt: number;
}

export interface LocalAudioTrackBlobRecord {
  id: string;
  title: string;
  artist: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
}

export type PersistedMusicSourceType =
  | 'ambient'
  | 'youtube'
  | 'youtube_music'
  | 'local'
  | 'supabase';

export interface PersistedMusicTrackRecord {
  id: string;
  title: string;
  artist: string;
  sourceType: PersistedMusicSourceType;
  youtubeId?: string | null;
  playlistId?: string | null;
  isPlaylist?: boolean;
  externalUrl?: string | null;
  coverUrl?: string | null;
  storagePath?: string | null;
  ambientId?: string | null;
  playlistTag?: string | null;
  durationSec?: number;
  createdAt: number;
  updatedAt: number;
}

export interface MusicPlaylistRecord {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  shellFinish?: 'smoked' | 'cream' | 'charcoal' | 'amber' | 'sage';
  createdAt: number;
  updatedAt: number;
}

export interface OfflineCacheStats {
  count: number;
  totalBytes: number;
  oldestCachedAt: number | null;
  newestCachedAt: number | null;
}

export interface VideoScreenshotRecord {
  id: string;
  userId: string;
  workspaceId: string;
  batchId: string;
  batchName: string;
  videoId: string;
  videoTitle: string;
  folderName: string;
  timestampSeconds: number;
  timestampLabel: string;
  imageBlob: Blob;
  caption: string;
  tags: string[];
  pinned: boolean;
  createdAt: number;
}

export interface QuoteQueueRecord {
  id: string;
  hash: string;
  bucketKey: string;
  text: string;
  author: string;
  source: 'quoteslate' | 'stoic' | 'dummyjson' | 'seed';
  fetchedAt: number;
}

export interface SeenQuoteRecord {
  hash: string;
  shownAt: number;
}

export interface StudyBackdropRecord {
  id: string;
  name: string;
  mediaType: 'image' | 'gif' | 'video';
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
}

export interface ToolCollectionRecord {
  id: string;
  toolType: ToolType;
  workspaceId: string;
  name: string;
  universeScope: UniverseScope;
  payloadJson: string;
  createdAt: number;
  updatedAt: number;
}

export interface NoteMediaRecord {
  id: string;
  noteId: string;
  kind: 'image' | 'sketch' | 'audio';
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  caption?: string;
  durationSec?: number;
  createdAt: number;
}

export interface DeskFramePhotoRecord {
  id: string;
  title: string;
  caption?: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  sortOrder: number;
  createdAt: number;
}

export interface CodeLabFileRecord {
  id: string;
  batchId: string;
  videoId: string;
  language: string;
  filename: string;
  code: string;
  stdin: string;
  updatedAt: number;
}

export interface CodeLabSnapshotRecord {
  id: string;
  fileId: string;
  label: string;
  language: string;
  code: string;
  createdAt: number;
}

export interface LocalVideoAssetRecord {
  id: string;
  userId: string;
  batchId: string;
  videoId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  blob: Blob;
  createdAt: number;
}

export interface CodeStudioWorkspaceRecord {
  batchId: string;
  files: Record<
    string,
    { path: string; language: string; content: string; updatedAt: number }
  >;
  activeFilePath: string;
  openTabs: string[];
  stdin: string;
  gitEntries: Record<string, string>;
  updatedAt: number;
}

class LocusOfflineDatabase extends Dexie {
  aiEmbeddings!: EntityTable<AiEmbedding, 'id'>;
  courseBlueprints!: EntityTable<CourseBlueprint, 'batchId'>;
  lessonStudyKits!: EntityTable<LessonStudyKit, 'id'>;
  localAiJobQueue!: EntityTable<LocalAiJob, 'id'>;
  quoteFeedback!: EntityTable<QuoteFeedback, 'hash'>;
  lumiCheckIns!: EntityTable<LumiCheckIn, 'id'>;
  topicMastery!: EntityTable<TopicMastery, 'id'>;
  blobs!: EntityTable<CachedBlobRecord, 'storagePath'>;
  custom_themes!: EntityTable<CustomThemeRecord, 'id'>;
  local_tracks!: EntityTable<LocalAudioTrackBlobRecord, 'id'>;
  music_tracks!: EntityTable<PersistedMusicTrackRecord, 'id'>;
  music_playlists!: EntityTable<MusicPlaylistRecord, 'id'>;
  video_screenshots!: EntityTable<VideoScreenshotRecord, 'id'>;
  theme_transition_overrides!: EntityTable<ThemeTransitionOverrideRecord, 'themeId'>;
  quote_queue!: EntityTable<QuoteQueueRecord, 'id'>;
  seen_quotes!: EntityTable<SeenQuoteRecord, 'hash'>;
  study_backdrops!: EntityTable<StudyBackdropRecord, 'id'>;
  tool_collections!: EntityTable<ToolCollectionRecord, 'id'>;
  note_media!: EntityTable<NoteMediaRecord, 'id'>;
  desk_frame_photos!: EntityTable<DeskFramePhotoRecord, 'id'>;
  code_lab_files!: EntityTable<CodeLabFileRecord, 'id'>;
  code_lab_snapshots!: EntityTable<CodeLabSnapshotRecord, 'id'>;
  local_video_assets!: EntityTable<LocalVideoAssetRecord, 'id'>;
  code_studio_workspaces!: EntityTable<CodeStudioWorkspaceRecord, 'batchId'>;

  constructor() {
    super('locus_offline_db');
    this.version(1).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
    });
    this.version(2).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
    });
    this.version(3).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
    });
    this.version(4).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
    });
    this.version(5).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
      theme_transition_overrides: '&themeId, updatedAt',
    });
    this.version(6).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
      theme_transition_overrides: '&themeId, updatedAt',
      quote_queue: '&id, hash, bucketKey, fetchedAt',
      seen_quotes: '&hash, shownAt',
    });
    this.version(7).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
      theme_transition_overrides: '&themeId, updatedAt',
      quote_queue: '&id, hash, bucketKey, fetchedAt',
      seen_quotes: '&hash, shownAt',
      study_backdrops: '&id, name, mediaType, createdAt',
    });
    this.version(8).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
      theme_transition_overrides: '&themeId, updatedAt',
      quote_queue: '&id, hash, bucketKey, fetchedAt',
      seen_quotes: '&hash, shownAt',
      study_backdrops: '&id, name, mediaType, createdAt',
      tool_collections:
        '&id, toolType, workspaceId, universeScope, updatedAt, [toolType+workspaceId]',
    });
    this.version(9).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
      theme_transition_overrides: '&themeId, updatedAt',
      quote_queue: '&id, hash, bucketKey, fetchedAt',
      seen_quotes: '&hash, shownAt',
      study_backdrops: '&id, name, mediaType, createdAt',
      tool_collections:
        '&id, toolType, workspaceId, universeScope, updatedAt, [toolType+workspaceId]',
      note_media: '&id, noteId, kind, createdAt, [noteId+kind]',
    });
    this.version(10).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
      theme_transition_overrides: '&themeId, updatedAt',
      quote_queue: '&id, hash, bucketKey, fetchedAt',
      seen_quotes: '&hash, shownAt',
      study_backdrops: '&id, name, mediaType, createdAt',
      tool_collections:
        '&id, toolType, workspaceId, universeScope, updatedAt, [toolType+workspaceId]',
      note_media: '&id, noteId, kind, createdAt, [noteId+kind]',
      desk_frame_photos: '&id, sortOrder, createdAt',
    });
    this.version(11).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
      theme_transition_overrides: '&themeId, updatedAt',
      quote_queue: '&id, hash, bucketKey, fetchedAt',
      seen_quotes: '&hash, shownAt',
      study_backdrops: '&id, name, mediaType, createdAt',
      tool_collections:
        '&id, toolType, workspaceId, universeScope, updatedAt, [toolType+workspaceId]',
      note_media: '&id, noteId, kind, createdAt, [noteId+kind]',
      desk_frame_photos: '&id, sortOrder, createdAt',
      code_lab_files: '&id, batchId, videoId, language, updatedAt, [batchId+videoId]',
      code_lab_snapshots: '&id, fileId, createdAt',
    });
    this.version(12).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
      theme_transition_overrides: '&themeId, updatedAt',
      quote_queue: '&id, hash, bucketKey, fetchedAt',
      seen_quotes: '&hash, shownAt',
      study_backdrops: '&id, name, mediaType, createdAt',
      tool_collections:
        '&id, toolType, workspaceId, universeScope, updatedAt, [toolType+workspaceId]',
      note_media: '&id, noteId, kind, createdAt, [noteId+kind]',
      desk_frame_photos: '&id, sortOrder, createdAt',
      code_lab_files: '&id, batchId, videoId, language, updatedAt, [batchId+videoId]',
      code_lab_snapshots: '&id, fileId, createdAt',
      local_video_assets:
        '&id, userId, batchId, videoId, createdAt, [userId+videoId], [userId+batchId]',
    });
    this.version(13).stores({
      blobs: '&storagePath, mimeType, sizeBytes, cachedAt',
      custom_themes: '&id, name, createdAt, updatedAt',
      local_tracks: '&id, title, createdAt',
      music_tracks: '&id, sourceType, createdAt, updatedAt',
      music_playlists: '&id, name, createdAt, updatedAt',
      video_screenshots:
        '&id, userId, workspaceId, batchId, videoId, folderName, timestampSeconds, pinned, createdAt, [userId+videoId], [userId+workspaceId]',
      theme_transition_overrides: '&themeId, updatedAt',
      quote_queue: '&id, hash, bucketKey, fetchedAt',
      seen_quotes: '&hash, shownAt',
      study_backdrops: '&id, name, mediaType, createdAt',
      tool_collections:
        '&id, toolType, workspaceId, universeScope, updatedAt, [toolType+workspaceId]',
      note_media: '&id, noteId, kind, createdAt, [noteId+kind]',
      desk_frame_photos: '&id, sortOrder, createdAt',
      code_lab_files: '&id, batchId, videoId, language, updatedAt, [batchId+videoId]',
      code_lab_snapshots: '&id, fileId, createdAt',
      local_video_assets:
        '&id, userId, batchId, videoId, createdAt, [userId+videoId], [userId+batchId]',
      code_studio_workspaces: '&batchId, updatedAt',
    });
    // Dexie inherits all unchanged v13 stores and their indexes.
    this.version(14).stores({
      aiEmbeddings: 'id, sourceType, sourceId, workspaceId, updatedAt',
      courseBlueprints: 'batchId, updatedAt',
      lessonStudyKits: 'id, batchId, videoId, generatedAt',
      localAiJobQueue: 'id, status, updatedAt',
      quoteFeedback: 'hash, status, updatedAt',
      lumiCheckIns: 'id, moodTag, createdAt',
      topicMastery: 'id, batchId, status, nextReviewAt, updatedAt',
    });
  }
}

export const offlineDb = new LocusOfflineDatabase();

export async function cacheBlob(
  storagePath: string,
  blob: Blob,
  mimeType?: string,
): Promise<CachedBlobRecord> {
  const record: CachedBlobRecord = {
    storagePath,
    blob,
    mimeType: mimeType ?? (blob.type || 'application/octet-stream'),
    sizeBytes: blob.size,
    cachedAt: Date.now(),
  };

  await offlineDb.blobs.put(record);
  return record;
}

export async function getCachedBlob(
  storagePath: string,
): Promise<CachedBlobRecord | undefined> {
  return offlineDb.blobs.get(storagePath);
}

export async function removeCachedBlob(storagePath: string): Promise<void> {
  await offlineDb.blobs.delete(storagePath);
}

/**
 * Evicts the oldest cached blobs until total stored bytes are at or below maxBytes.
 * Returns the number of evicted records.
 */
export async function evictOldestBlobs(maxBytes: number): Promise<number> {
  const records = await offlineDb.blobs.orderBy('cachedAt').toArray();
  let totalBytes = records.reduce((sum, item) => sum + item.sizeBytes, 0);

  if (totalBytes <= maxBytes) {
    return 0;
  }

  const keysToDelete: string[] = [];
  for (const record of records) {
    if (totalBytes <= maxBytes) {
      break;
    }
    keysToDelete.push(record.storagePath);
    totalBytes -= record.sizeBytes;
  }

  if (keysToDelete.length > 0) {
    await offlineDb.blobs.bulkDelete(keysToDelete);
  }

  return keysToDelete.length;
}

export async function getCacheStats(): Promise<OfflineCacheStats> {
  const records = await offlineDb.blobs.orderBy('cachedAt').toArray();

  if (records.length === 0) {
    return {
      count: 0,
      totalBytes: 0,
      oldestCachedAt: null,
      newestCachedAt: null,
    };
  }

  let totalBytes = 0;
  for (const record of records) {
    totalBytes += record.sizeBytes;
  }

  return {
    count: records.length,
    totalBytes,
    oldestCachedAt: records[0]?.cachedAt ?? null,
    newestCachedAt: records[records.length - 1]?.cachedAt ?? null,
  };
}

export async function clearOfflineCache(): Promise<void> {
  await offlineDb.blobs.clear();
}

/* =============================================================================
   CUSTOM USER THEMES (IndexedDB — Dexie.js `custom_themes` table)
   ============================================================================= */

export async function saveCustomTheme(
  record: CustomThemeRecord,
): Promise<CustomThemeRecord> {
  await offlineDb.custom_themes.put(record);
  return record;
}

export async function listCustomThemes(): Promise<CustomThemeRecord[]> {
  return offlineDb.custom_themes.orderBy('createdAt').reverse().toArray();
}

export async function getCustomTheme(
  id: string,
): Promise<CustomThemeRecord | undefined> {
  return offlineDb.custom_themes.get(id);
}

export async function deleteCustomTheme(id: string): Promise<void> {
  await offlineDb.custom_themes.delete(id);
}

/* =============================================================================
   GLOBAL MUSIC STUDIO & PLAYLISTS (IndexedDB — Dexie.js v3)
   ============================================================================= */

export async function saveLocalTrackBlob(
  record: LocalAudioTrackBlobRecord,
): Promise<LocalAudioTrackBlobRecord> {
  await offlineDb.local_tracks.put(record);
  return record;
}

export async function getLocalTrackBlob(
  id: string,
): Promise<LocalAudioTrackBlobRecord | undefined> {
  return offlineDb.local_tracks.get(id);
}

export async function listLocalTrackBlobs(): Promise<LocalAudioTrackBlobRecord[]> {
  return offlineDb.local_tracks.orderBy('createdAt').reverse().toArray();
}

export async function deleteLocalTrackBlob(id: string): Promise<void> {
  await offlineDb.local_tracks.delete(id);
}

export async function savePersistedMusicTrack(
  record: PersistedMusicTrackRecord,
): Promise<PersistedMusicTrackRecord> {
  await offlineDb.music_tracks.put(record);
  return record;
}

export async function bulkSavePersistedMusicTracks(
  records: PersistedMusicTrackRecord[],
): Promise<void> {
  if (records.length === 0) return;
  await offlineDb.music_tracks.bulkPut(records);
}

export async function listPersistedMusicTracks(): Promise<
  PersistedMusicTrackRecord[]
> {
  return offlineDb.music_tracks.orderBy('createdAt').reverse().toArray();
}

export async function deletePersistedMusicTrack(id: string): Promise<void> {
  await offlineDb.music_tracks.delete(id);
}

export async function saveMusicPlaylist(
  record: MusicPlaylistRecord,
): Promise<MusicPlaylistRecord> {
  await offlineDb.music_playlists.put(record);
  return record;
}

export async function listMusicPlaylists(): Promise<MusicPlaylistRecord[]> {
  return offlineDb.music_playlists.orderBy('createdAt').toArray();
}

export async function deleteMusicPlaylist(id: string): Promise<void> {
  await offlineDb.music_playlists.delete(id);
}

/* =============================================================================
   SMART LECTURE FRAME SCREENSHOTS (IndexedDB ONLY — Dexie.js v4)
   Zero Supabase Storage or Postgres blob uploads.
   ============================================================================= */

export async function saveVideoScreenshot(
  record: VideoScreenshotRecord,
): Promise<VideoScreenshotRecord> {
  await offlineDb.video_screenshots.put(record);
  return record;
}

export async function listVideoScreenshotsForUser(
  userId: string,
): Promise<VideoScreenshotRecord[]> {
  const rows = await offlineDb.video_screenshots
    .where('userId')
    .equals(userId)
    .toArray();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

export async function listVideoScreenshotsForVideo(
  userId: string,
  videoId: string,
): Promise<VideoScreenshotRecord[]> {
  const rows = await offlineDb.video_screenshots
    .where('[userId+videoId]')
    .equals([userId, videoId])
    .toArray();
  return rows.sort((a, b) => a.timestampSeconds - b.timestampSeconds);
}

export async function updateVideoScreenshotRecord(
  id: string,
  patch: Partial<Pick<VideoScreenshotRecord, 'caption' | 'tags' | 'pinned'>>,
): Promise<void> {
  await offlineDb.video_screenshots.update(id, patch);
}

export async function deleteVideoScreenshotRecord(id: string): Promise<void> {
  await offlineDb.video_screenshots.delete(id);
}

/* =============================================================================
   UNIVERSE SWITCH TRANSITION IMAGE OVERRIDES (IndexedDB ONLY — Dexie.js v5)
   Zero Supabase Storage uploads — compressed WebP blobs stored strictly locally.
   ============================================================================= */

export async function saveThemeTransitionOverride(
  themeId: string,
  imageBlob: Blob,
): Promise<ThemeTransitionOverrideRecord> {
  const record: ThemeTransitionOverrideRecord = {
    themeId,
    imageBlob,
    updatedAt: Date.now(),
  };
  await offlineDb.theme_transition_overrides.put(record);
  return record;
}

export async function getThemeTransitionOverride(
  themeId: string,
): Promise<ThemeTransitionOverrideRecord | undefined> {
  return offlineDb.theme_transition_overrides.get(themeId);
}

export async function listThemeTransitionOverrides(): Promise<
  ThemeTransitionOverrideRecord[]
> {
  return offlineDb.theme_transition_overrides.toArray();
}

export async function deleteThemeTransitionOverride(
  themeId: string,
): Promise<void> {
  await offlineDb.theme_transition_overrides.delete(themeId);
}

/* =============================================================================
   MOTIVATIONAL QUOTE QUEUE & SEEN HISTORY (IndexedDB — Dexie.js v6)
   ============================================================================= */

export async function listQueuedQuotes(): Promise<QuoteQueueRecord[]> {
  return offlineDb.quote_queue.orderBy('fetchedAt').toArray();
}

export async function enqueueQuoteRecords(
  records: QuoteQueueRecord[],
): Promise<void> {
  if (records.length === 0) return;
  await offlineDb.quote_queue.bulkPut(records);
}

export async function removeQueuedQuote(id: string): Promise<void> {
  await offlineDb.quote_queue.delete(id);
}

export async function listSeenQuotes(): Promise<SeenQuoteRecord[]> {
  return offlineDb.seen_quotes.toArray();
}

export async function markQuoteHashSeen(hash: string): Promise<void> {
  await offlineDb.seen_quotes.put({
    hash,
    shownAt: Date.now(),
  });
}

export async function clearAllQuoteData(): Promise<void> {
  await offlineDb.transaction(
    'rw',
    offlineDb.quote_queue,
    offlineDb.seen_quotes,
    async () => {
      await offlineDb.quote_queue.clear();
      await offlineDb.seen_quotes.clear();
    },
  );
}

/* =============================================================================
   CINEMATIC STUDY MODE CUSTOM BACKDROPS (IndexedDB ONLY — Dexie.js v7)
   Local images, GIFs, and short looping videos — never uploaded to cloud storage.
   ============================================================================= */

export async function saveStudyBackdrop(
  record: StudyBackdropRecord,
): Promise<StudyBackdropRecord> {
  await offlineDb.study_backdrops.put(record);
  return record;
}

export async function listStudyBackdrops(): Promise<StudyBackdropRecord[]> {
  return offlineDb.study_backdrops.orderBy('createdAt').reverse().toArray();
}

export async function getStudyBackdrop(
  id: string,
): Promise<StudyBackdropRecord | undefined> {
  return offlineDb.study_backdrops.get(id);
}

export async function deleteStudyBackdrop(id: string): Promise<void> {
  await offlineDb.study_backdrops.delete(id);
}

/* =============================================================================
   MULTI-FILE TOOL COLLECTIONS (IndexedDB — Dexie.js v8)
   Stores named decks, formula sheets, quizzes, study plans, goal boards,
   mind maps, and whiteboards per workspace and universe scope.
   ============================================================================= */

export async function listToolCollectionsForWorkspace(
  toolType: ToolType,
  workspaceId: string,
): Promise<ToolCollectionRecord[]> {
  const rows = await offlineDb.tool_collections
    .where('[toolType+workspaceId]')
    .equals([toolType, workspaceId])
    .toArray();
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function listAllToolCollectionsForType(
  toolType: ToolType,
): Promise<ToolCollectionRecord[]> {
  const rows = await offlineDb.tool_collections
    .where('toolType')
    .equals(toolType)
    .toArray();
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function getToolCollection(
  id: string,
): Promise<ToolCollectionRecord | undefined> {
  return offlineDb.tool_collections.get(id);
}

export async function saveToolCollection(
  record: ToolCollectionRecord,
): Promise<ToolCollectionRecord> {
  await offlineDb.tool_collections.put(record);
  return record;
}

export async function deleteToolCollection(id: string): Promise<void> {
  await offlineDb.tool_collections.delete(id);
}

/* =============================================================================
   NOTES STUDIO LOCAL MEDIA (IndexedDB ONLY — Dexie.js v9)
   Inline images, handwriting sketches, and voice memos stay 100% local (₹0/mo).
   ============================================================================= */

export async function saveNoteMedia(
  record: NoteMediaRecord,
): Promise<NoteMediaRecord> {
  await offlineDb.note_media.put(record);
  return record;
}

export async function getNoteMedia(
  id: string,
): Promise<NoteMediaRecord | undefined> {
  return offlineDb.note_media.get(id);
}

export async function listNoteMediaForNote(
  noteId: string,
): Promise<NoteMediaRecord[]> {
  const rows = await offlineDb.note_media
    .where('noteId')
    .equals(noteId)
    .toArray();
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function deleteNoteMedia(id: string): Promise<void> {
  await offlineDb.note_media.delete(id);
}

export async function deleteAllNoteMediaForNote(noteId: string): Promise<void> {
  await offlineDb.note_media.where('noteId').equals(noteId).delete();
}

/* =============================================================================
   Desk Frame Multi-Photo Gallery Helpers (Offline IndexedDB)
   ============================================================================= */

export async function saveDeskFramePhoto(
  record: DeskFramePhotoRecord,
): Promise<DeskFramePhotoRecord> {
  await offlineDb.desk_frame_photos.put(record);
  return record;
}

export async function listDeskFramePhotos(): Promise<DeskFramePhotoRecord[]> {
  const rows = await offlineDb.desk_frame_photos.toArray();
  return rows.sort(
    (a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt,
  );
}

export async function reorderDeskFramePhotos(
  orderedIds: readonly string[],
): Promise<void> {
  await offlineDb.transaction('rw', offlineDb.desk_frame_photos, async () => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      const id = orderedIds[i];
      if (!id) continue;
      await offlineDb.desk_frame_photos.update(id, { sortOrder: i });
    }
  });
}

export async function deleteDeskFramePhoto(id: string): Promise<void> {
  await offlineDb.desk_frame_photos.delete(id);
}

/* =============================================================================
   COURSE CODE LAB SANDBOX (IndexedDB — Dexie.js v11)
   ============================================================================= */

export async function getCodeLabFile(
  id: string,
): Promise<CodeLabFileRecord | undefined> {
  return offlineDb.code_lab_files.get(id);
}

export async function saveCodeLabFile(
  record: CodeLabFileRecord,
): Promise<CodeLabFileRecord> {
  await offlineDb.code_lab_files.put(record);
  return record;
}

export async function listCodeLabFilesForBatch(
  batchId: string,
): Promise<CodeLabFileRecord[]> {
  const rows = await offlineDb.code_lab_files
    .where('batchId')
    .equals(batchId)
    .toArray();
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveCodeLabSnapshot(
  record: CodeLabSnapshotRecord,
): Promise<CodeLabSnapshotRecord> {
  await offlineDb.code_lab_snapshots.put(record);
  return record;
}

export async function listCodeLabSnapshots(
  fileId: string,
): Promise<CodeLabSnapshotRecord[]> {
  const rows = await offlineDb.code_lab_snapshots
    .where('fileId')
    .equals(fileId)
    .toArray();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

/* =============================================================================
   PERSISTENT LOCAL LECTURE VIDEO ASSETS (IndexedDB — Dexie.js v12, B-08)
   Stores uploaded lecture video Blobs locally so playback survives page reloads.
   ============================================================================= */

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { name?: string; inner?: { name?: string } };
  const name = rec.name ?? rec.inner?.name ?? '';
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    name.includes('Quota')
  );
}

export async function saveLocalVideoAsset(
  record: LocalVideoAssetRecord,
): Promise<{ ok: true; record: LocalVideoAssetRecord } | { ok: false; quotaExceeded: boolean; error: string }> {
  try {
    await offlineDb.local_video_assets.put(record);
    return { ok: true, record };
  } catch (err) {
    const quotaExceeded = isQuotaExceededError(err);
    const message = quotaExceeded
      ? 'Browser storage quota exceeded — this video will play temporarily in this session only.'
      : err instanceof Error
        ? err.message
        : 'Could not save video locally.';
    return { ok: false, quotaExceeded, error: message };
  }
}

export async function getLocalVideoAsset(
  id: string,
): Promise<LocalVideoAssetRecord | undefined> {
  try {
    return await offlineDb.local_video_assets.get(id);
  } catch {
    return undefined;
  }
}

export async function getLocalVideoAssetForVideo(
  userId: string,
  videoId: string,
): Promise<LocalVideoAssetRecord | undefined> {
  try {
    const scoped = await offlineDb.local_video_assets
      .where('[userId+videoId]')
      .equals([userId, videoId])
      .first();
    if (scoped) return scoped;
    return await offlineDb.local_video_assets
      .where('videoId')
      .equals(videoId)
      .first();
  } catch {
    return undefined;
  }
}

export async function updateLocalVideoAssetDuration(
  id: string,
  durationSec: number,
): Promise<void> {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return;
  try {
    await offlineDb.local_video_assets.update(id, {
      durationSec: Math.round(durationSec),
    });
  } catch {
    // Non-fatal local metadata update
  }
}

export async function deleteLocalVideoAsset(id: string): Promise<void> {
  try {
    await offlineDb.local_video_assets.delete(id);
  } catch {
    // Non-fatal cleanup
  }
}

export async function deleteLocalVideoAssetsForBatch(
  batchId: string,
): Promise<void> {
  try {
    await offlineDb.local_video_assets.where('batchId').equals(batchId).delete();
  } catch {
    // Non-fatal cleanup
  }
}

/* =============================================================================
   BATCHIFY CODE STUDIO MULTI-FILE WORKSPACES (IndexedDB — Dexie.js v13)
   ============================================================================= */

export async function getCodeStudioWorkspaceRecord(
  batchId: string,
): Promise<CodeStudioWorkspaceRecord | undefined> {
  try {
    return await offlineDb.code_studio_workspaces.get(batchId);
  } catch {
    return undefined;
  }
}

export async function saveCodeStudioWorkspaceRecord(
  record: CodeStudioWorkspaceRecord,
): Promise<StorageWriteResult> {
  try {
    await offlineDb.code_studio_workspaces.put(record);
    return { ok: true };
  } catch (err) {
    return classifyStorageError(err);
  }
}


