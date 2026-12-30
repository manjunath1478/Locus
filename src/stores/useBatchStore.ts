import { fetchPlaylist } from '@/lib/youtube/metaClient';
import { playlistAdditions } from '@/lib/youtube/metaParser';
import { isUuidString } from '@/lib/qaRules';
import {
  deleteRemoteCourse,
  reconcileCurriculum,
  syncBatchModulesAndPositions as writeCurriculum,
} from '@/lib/batchSync';
import { create } from 'zustand';
import { useRetentionStore } from '@/stores/retentionStore';
import {
  applyCanonicalPositionsToVideos,
  buildPlannerStudyBlocksForBatch,
  computeCourseCompletionStats,
  computeRecentCompletionVelocity,
  computeTargetDatePacing,
  getCanonicalOrderedVideos,
  reorderModulesList,
  reorderVideoAcrossModules,
  type BatchModule,
  type LectureTag,
} from '@/lib/batchifyEngine';
import {
  buildPersistedBatchSnapshot,
  isSchemaMigrationMissingError,
  loadScopedBatchSnapshot,
  saveScopedBatchSnapshot,
  type BatchSyncState,
  type MicroRecallEntry,
  type PersistedBatchSnapshot,
} from '@/lib/batchPersistence';
import { computeNextReview, type RevisionRating } from '@/lib/commandUtils';
import {
  offlineDb as d,
  getLocalVideoAsset,
  getLocalVideoAssetForVideo,
  saveLocalVideoAsset,
  updateLocalVideoAssetDuration,
} from '@/lib/dexie';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { buildRevisionDeepLink, cleanYouTubeTitle, getYouTubeThumbnail, parseYouTubeInput } from '@/lib/youtube';
import { useScheduleStore, type UpsertBatchBlocksSummary } from '@/stores/useScheduleStore';
import type {
  Batch,
  BatchModuleRecallRow,
  BatchModuleRow,
  BatchVideo,
  CourseDifficulty,
  PriorityLevel,
  RevisionQueueItem,
  RevisionSourceType,
  VideoNote,
} from '@/types/database';

export type { BatchSyncState, MicroRecallEntry } from '@/lib/batchPersistence';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB per-file cap

interface EdgeExtractedVideo {
  youtubeId: string;
  title: string;
  durationSec: number;
  position: number;
  thumbnailUrl: string;
}

interface EdgePlaylistResponse {
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  isPlaylist: boolean;
  sourceTier?: string;
  videos: EdgeExtractedVideo[];
  nextPageToken: string | null;
  totalExpected?: number | null;
  isPartial?: boolean;
  warning?: string | null;
  error?: string;
}

interface PendingSyncOp {
  id: string;
  label: string;
  run: () => Promise<{ error: { code?: string; message?: string; details?: string } | null }>;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function createStarterCohortData(userId: string): PersistedBatchSnapshot {
  const now = new Date().toISOString();

  const b1: Batch = {
    id: 'batch-dsa-core',
    user_id: userId,
    workspace_ids: ['ws-upgrade-yourself'],
    playlist_id: 'PL-LOCUS-DSA',
    title: 'Data Structures & Algorithms — Core Mastery',
    channel_title: 'freeCodeCamp · Computer Science',
    thumbnail_url: getYouTubeThumbnail('8hly31xKli0'),
    linked_folder_id: null,
    created_at: now,
    updated_at: now,
  };

  const b2: Batch = {
    id: 'batch-linear-algebra',
    user_id: userId,
    workspace_ids: ['ws-exam'],
    playlist_id: 'PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab',
    title: 'Essence of Linear Algebra — Exam Sprint',
    channel_title: '3Blue1Brown',
    thumbnail_url: getYouTubeThumbnail('fNk_zzaMoSs'),
    linked_folder_id: null,
    created_at: now,
    updated_at: now,
  };

  const b3: Batch = {
    id: 'batch-neural-cie',
    user_id: userId,
    workspace_ids: ['ws-cie', 'ws-exam'],
    playlist_id: 'PLZHQObOWTQDNU6R1_67000Dx_ZCJB-3pi',
    title: 'Neural Networks & Backpropagation — CIE Unit 3',
    channel_title: '3Blue1Brown',
    thumbnail_url: getYouTubeThumbnail('aircAruvnKk'),
    linked_folder_id: null,
    created_at: now,
    updated_at: now,
  };

  const videosByBatch: Record<string, BatchVideo[]> = {
    [b1.id]: [
      {
        id: 'vid-dsa-1',
        user_id: userId,
        batch_id: b1.id,
        source_type: 'youtube',
        youtube_id: '8hly31xKli0',
        storage_path: null,
        title: 'Algorithms & Data Structures — Full Foundations',
        position: 0,
        original_position: 0,
        duration_sec: 19320,
        last_watched_sec: 145,
        watched_seconds: 145,
        is_completed: false,
        linked_material_id: 'mat-dsa-cheatsheet',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'vid-dsa-2',
        user_id: userId,
        batch_id: b1.id,
        source_type: 'youtube',
        youtube_id: 'RBSGKlAvoiM',
        storage_path: null,
        title: 'Trees, Graphs & Dynamic Arrays — Visual Guide',
        position: 1,
        original_position: 1,
        duration_sec: 28800,
        last_watched_sec: 0,
        watched_seconds: 0,
        is_completed: false,
        linked_material_id: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'vid-dsa-3',
        user_id: userId,
        batch_id: b1.id,
        source_type: 'youtube',
        youtube_id: 'Ke90Tje7VS0',
        storage_path: null,
        title: 'React Architecture & State Modeling Patterns',
        position: 2,
        original_position: 2,
        duration_sec: 8720,
        last_watched_sec: 0,
        watched_seconds: 8720,
        is_completed: true,
        linked_material_id: null,
        created_at: now,
        updated_at: now,
      },
    ],
    [b2.id]: [
      {
        id: 'vid-la-1',
        user_id: userId,
        batch_id: b2.id,
        source_type: 'youtube',
        youtube_id: 'fNk_zzaMoSs',
        storage_path: null,
        title: 'Vectors, What Even Are They? — Chapter 1',
        position: 0,
        original_position: 0,
        duration_sec: 592,
        last_watched_sec: 120,
        watched_seconds: 120,
        is_completed: false,
        linked_material_id: 'mat-linear-algebra-notes',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'vid-la-2',
        user_id: userId,
        batch_id: b2.id,
        source_type: 'youtube',
        youtube_id: 'k7RM-ot2NWY',
        storage_path: null,
        title: 'Linear Combinations, Span & Basis Vectors',
        position: 1,
        original_position: 1,
        duration_sec: 599,
        last_watched_sec: 0,
        watched_seconds: 0,
        is_completed: false,
        linked_material_id: 'mat-linear-algebra-notes',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'vid-la-3',
        user_id: userId,
        batch_id: b2.id,
        source_type: 'youtube',
        youtube_id: 'kYB8IZa5AuE',
        storage_path: null,
        title: 'Linear Transformations and Matrices',
        position: 2,
        original_position: 2,
        duration_sec: 658,
        last_watched_sec: 0,
        watched_seconds: 0,
        is_completed: false,
        linked_material_id: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'vid-la-4',
        user_id: userId,
        batch_id: b2.id,
        source_type: 'youtube',
        youtube_id: 'PFDu9oVAE-g',
        storage_path: null,
        title: 'Eigenvectors and Eigenvalues — Exam Core',
        position: 3,
        original_position: 3,
        duration_sec: 1035,
        last_watched_sec: 0,
        watched_seconds: 0,
        is_completed: false,
        linked_material_id: 'mat-linear-algebra-notes',
        created_at: now,
        updated_at: now,
      },
    ],
    [b3.id]: [
      {
        id: 'vid-nn-1',
        user_id: userId,
        batch_id: b3.id,
        source_type: 'youtube',
        youtube_id: 'aircAruvnKk',
        storage_path: null,
        title: 'But What Is a Neural Network? — Deep Learning Ch. 1',
        position: 0,
        original_position: 0,
        duration_sec: 1153,
        last_watched_sec: 85,
        watched_seconds: 85,
        is_completed: false,
        linked_material_id: 'mat-nn-slides',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'vid-nn-2',
        user_id: userId,
        batch_id: b3.id,
        source_type: 'youtube',
        youtube_id: 'IHZwWFHWa-w',
        storage_path: null,
        title: 'Gradient Descent, How Neural Networks Learn',
        position: 1,
        original_position: 1,
        duration_sec: 1261,
        last_watched_sec: 0,
        watched_seconds: 0,
        is_completed: false,
        linked_material_id: 'mat-nn-slides',
        created_at: now,
        updated_at: now,
      },
    ],
  };

  const notesByVideo: Record<string, VideoNote[]> = {
    'vid-la-1': [
      {
        id: 'note-la-1',
        user_id: userId,
        batch_id: b2.id,
        video_id: 'vid-la-1',
        workspace_ids: ['ws-exam'],
        timestamp_sec: 120,
        content_md:
          '[2:00] Geometric intuition: treat vectors as arrows rooted at the origin before converting to coordinate tuples.',
        is_revision_flagged: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'note-la-2',
        user_id: userId,
        batch_id: b2.id,
        video_id: 'vid-la-1',
        workspace_ids: ['ws-exam'],
        timestamp_sec: 310,
        content_md:
          '[5:10] Vector addition tip-to-tail directly corresponds to component-wise numeric addition.',
        is_revision_flagged: false,
        created_at: now,
        updated_at: now,
      },
    ],
  };

  const revisionQueue: RevisionQueueItem[] = [
    {
      id: 'rev-la-1',
      user_id: userId,
      workspace_ids: ['ws-exam'],
      source_type: 'video_note',
      title: 'Vectors geometric vs numeric view',
      excerpt: 'Re-verify basis coordinates at 2:00 before End-Sem.',
      deep_link: '/batches/batch-linear-algebra?v=vid-la-1&t=120',
      priority: 'critical',
      next_review_at: now,
      mastery_level: 1,
      is_resolved: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'rev-la-pdf-3',
      user_id: userId,
      workspace_ids: ['ws-exam'],
      source_type: 'pdf_highlight',
      title: 'Rank-Nullity Theorem & Determinants — Page 3',
      excerpt:
        'rank(A) + nullity(A) = n. Check det(A) != 0 before inverting matrix transformations.',
      deep_link: '/library?materialId=mat-linear-algebra-notes&page=3',
      priority: 'high',
      next_review_at: now,
      mastery_level: 2,
      is_resolved: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'rev-nn-1',
      user_id: userId,
      workspace_ids: ['ws-cie', 'ws-exam'],
      source_type: 'video_note',
      title: 'Neural Network Layered Activations — Ch. 1',
      excerpt: 'Trace forward activation cache a^(l) and ReLU slope at 1:25.',
      deep_link: '/batches/batch-neural-cie?v=vid-nn-1&t=85',
      priority: 'high',
      next_review_at: now,
      mastery_level: 1,
      is_resolved: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'rev-dsa-pdf-2',
      user_id: userId,
      workspace_ids: ['ws-upgrade-yourself'],
      source_type: 'pdf_highlight',
      title: 'Dijkstra & Dynamic Programming Patterns — Page 2',
      excerpt: 'Min-heap Dijkstra runs in O((V + E) log V) for non-negative edge weights.',
      deep_link: '/library?materialId=mat-dsa-cheatsheet&page=2',
      priority: 'medium',
      next_review_at: now,
      mastery_level: 3,
      is_resolved: false,
      created_at: now,
      updated_at: now,
    },
  ];

  return {
    version: 2,
    ownerUserId: userId,
    batches: {
      [b2.id]: b2,
      [b3.id]: b3,
      [b1.id]: b1,
    },
    batchOrder: [b2.id, b3.id, b1.id],
    videosByBatch,
    notesByVideo,
    revisionQueue,
    upNextBatchIds: [],
    autoAdvanceUpNext: false,
    microRecallByModule: {},
    codingPracticeByBatch: {},
  };
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96);
}

function revokeObjectUrls(urlMap: Record<string, string>): void {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') {
    return;
  }
  for (const url of Object.values(urlMap)) {
    if (url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore already-revoked URL
      }
    }
  }
}

export interface SaveMicroRecallOptions {
  batchId: string;
  moduleId: string;
  moduleTitle?: string;
  prompt?: string;
  answer: string;
  confidence: number;
  workspaceIds?: string[];
  forceRevision?: boolean;
}

export interface SaveMicroRecallResult {
  entry: MicroRecallEntry;
  linkedNoteId: string | null;
  revisionItemId: string | null;
  queuedForRevision: boolean;
}

export interface PlaylistImportResult {
  batch: Batch | null;
  error: string | null;
  sourceTier?: string;
  isPartial?: boolean;
  totalExpected?: number | null;
  importedCount?: number;
  warning?: string | null;
}

export interface ResumePlaylistImportResult {
  addedCount: number;
  isPartial: boolean;
  warning: string | null;
  error: string | null;
}

interface BatchState {
  batches: Record<string, Batch>;
  batchOrder: string[];
  videosByBatch: Record<string, BatchVideo[]>;
  notesByVideo: Record<string, VideoNote[]>;
  revisionQueue: RevisionQueueItem[];
  upNextBatchIds: string[];
  autoAdvanceUpNext: boolean;
  microRecallByModule: Record<string, MicroRecallEntry>;
  codingPracticeByBatch: Record<string, number>;

  isLoaded: boolean;
  isLoading: boolean;
  secondaryHydrated: boolean;
  isDemoMode: boolean;
  ownerUserId: string | null;
  localVideoUrls: Record<string, string>;

  // Explicit Sync Telemetry & Graceful Fallback (B-02, B-04)
  syncState: BatchSyncState;
  syncError: string | null;
  migrationPending: boolean;
  pendingSyncCount: number;

  loadBatches: (userId: string, isDemoMode: boolean) => Promise<void>;
  ensureSecondaryBatchData: () => Promise<void>;
  resetBatches: () => void;
  retryPendingSync: () => Promise<void>;
  dismissSyncError: () => void;

  importYouTubeBatch: (
    urlOrId: string,
    workspaceIds: string[],
    onProgress?: (info: { fetchedCount: number; page: number }) => void,
    signal?: AbortSignal,
  ) => Promise<PlaylistImportResult>;
  syncPlaylist: (batchId: string) => Promise<number>;
  resumePlaylistImport: (batchId: string) => Promise<ResumePlaylistImportResult>;
  uploadLocalLecture: (
    file: File,
    title: string,
    workspaceIds: string[],
    targetBatchId?: string | null,
  ) => Promise<{
    batch: Batch | null;
    video: BatchVideo | null;
    error: string | null;
    warning?: string | null;
  }>;
  pinBatchToWorkspace: (batchId: string, workspaceId: string) => Promise<void>;
  deleteBatch: (batchId: string) => Promise<string | undefined>;

  updateVideoProgress: (
    batchId: string,
    videoId: string,
    lastWatchedSec: number,
    isCompleted?: boolean,
    options?: { silent?: boolean; watchedSeconds?: number; durationSec?: number },
  ) => Promise<void>;
  updateVideoDuration: (batchId: string, videoId: string, durationSec: number) => Promise<void>;
  toggleVideoComplete: (batchId: string, videoId: string) => Promise<void>;
  linkVideoMaterial: (
    batchId: string,
    videoId: string,
    materialId: string | null,
  ) => Promise<void>;

  addVideoNote: (params: {
    batchId: string;
    videoId: string;
    workspaceIds: string[];
    timestampSec: number;
    contentMd: string;
    isRevisionFlagged?: boolean;
  }) => Promise<VideoNote>;
  deleteVideoNote: (videoId: string, noteId: string) => Promise<void>;

  flagToRevisionQueue: (params: {
    batchId: string;
    videoId: string;
    videoTitle: string;
    workspaceIds: string[];
    timestampSec: number;
    excerpt?: string;
    priority?: PriorityLevel;
  }) => Promise<RevisionQueueItem>;

  addManualRevisionItem: (params: {
    title: string;
    excerpt?: string;
    deepLink?: string;
    sourceType?: RevisionSourceType;
    workspaceIds: string[];
    priority?: PriorityLevel;
  }) => Promise<RevisionQueueItem | null>;
  reviewRevisionItem: (
    itemId: string,
    rating: RevisionRating,
  ) => Promise<{ resolvedAllActive: boolean; intervalLabel: string }>;
  toggleResolveRevisionItem: (
    itemId: string,
  ) => Promise<{ isResolved: boolean; resolvedAllActive: boolean }>;
  updateRevisionPriority: (itemId: string, priority: PriorityLevel) => Promise<void>;
  deleteRevisionItem: (itemId: string) => Promise<void>;
  importRevisionItems: (
    workspaceId: string,
    items: Array<{
      title: string;
      excerpt?: string;
      priority: PriorityLevel;
      sourceType?: RevisionSourceType;
      deepLink?: string;
    }>,
    mode: 'merge' | 'replace',
  ) => Promise<number>;
  importBatches: (
    workspaceId: string,
    items: Array<{
      appendTo?: string;
      studioId?: string;
      title: string;
      channelTitle: string;
      playlistId?: string | null;
      lectures: Array<{
        studioId?: string;
        title: string;
        youtubeId?: string | null;
        durationSec: number;
      }>;
    }>,
    mode: 'merge' | 'replace',
  ) => Promise<number>;

  resolveVideoPlaybackUrl: (video: BatchVideo) => Promise<string | null>;

  // Batchify OTT queue, curriculum modules, reordering, pacing & micro-recall
  toggleUpNextBatch: (batchId: string) => void;
  reorderUpNextBatch: (batchId: string, direction: 'left' | 'right') => void;
  setAutoAdvanceUpNext: (enabled: boolean) => void;
  setBatchGoalAndObjective: (
    batchId: string,
    patch: {
      objective?: string | null;
      target_date?: string | null;
      instructor_note?: string | null;
      description?: string | null;
      difficulty?: CourseDifficulty | null;
      expected_outcomes?: string[] | null;
      thumbnail_url?: string | null;
    },
  ) => void;
  touchBatchLastAccessed: (batchId: string) => void;
  setBatchCurriculum: (
    batchId: string,
    payload: {
      objective?: string | null;
      targetDateIso?: string | null;
      modules: BatchModule[];
      tagsByVideoId?: Record<string, LectureTag>;
      titlesByVideoId?: Record<string, string>;
      skippedByVideoId?: Record<string, boolean>;
      durations?: Record<string, number>;
      title?: string;
    },
  ) => void;
  addModuleToBatch: (batchId: string, title: string) => BatchModule | null;
  renameModuleInBatch: (batchId: string, moduleId: string, title: string) => void;
  updateModuleInBatch: (
    batchId: string,
    moduleId: string,
    patch: {
      title?: string;
      summary?: string;
      objective?: string;
      prerequisites?: string[];
      recallPrompts?: string[];
      mastered?: boolean;
    },
  ) => void;
  toggleModuleMastered: (batchId: string, moduleId: string) => void;
  recordCodingPracticeSeconds: (batchId: string, deltaSeconds: number) => void;
  reorderModulesInBatch: (batchId: string, fromIndex: number, toIndex: number) => void;
  moveVideoToModule: (
    batchId: string,
    videoId: string,
    targetModuleId: string,
    targetIndex?: number,
  ) => void;
  resetBatchOrder: (batchId: string) => void;
  toggleVideoSkipped: (batchId: string, videoId: string) => void;
  setVideoTag: (batchId: string, videoId: string, tag: LectureTag | null) => void;
  saveMicroRecall: (
    moduleKeyOrOptions: string | SaveMicroRecallOptions,
    answer?: string,
    confidence?: number,
  ) => Promise<SaveMicroRecallResult>;
  syncBatchToPlanner: (
    batchId: string,
    workspaceId: string | null,
    options?: { ids?: Set<string>; budget?: number },
  ) => UpsertBatchBlocksSummary;
}

const pendingOpsMap = new Map<string, PendingSyncOp>();
let inFlightPrimaryKey: string | null = null;
let inFlightSecondaryKey: string | null = null;
let secondaryHydratedUserId: string | null = null;

export const useBatchStore = create<BatchState>((set, get) => {
  const persistSnapshot = (overrides?: Partial<Omit<PersistedBatchSnapshot, 'version'>>) => {
    const s = get();
    const userId = overrides?.ownerUserId ?? s.ownerUserId;
    if (!userId) return;
    const snapshot = buildPersistedBatchSnapshot(s, overrides);
    const res = saveScopedBatchSnapshot(userId, s.isDemoMode, snapshot);
    if (!res.ok) {
      set({
        syncState: 'error',
        syncError: res.error,
      });
    }
  };

  const canSyncRemote = () => {
    const s = get();
    return Boolean(isSupabaseConfigured && !s.isDemoMode && s.ownerUserId);
  };

  const active = new Map<string, PendingSyncOp['run']>();
  const syncRemoteOp = async (
    opId: string,
    label: string,
    run: PendingSyncOp['run'],
  ): Promise<boolean> => {
    if (!canSyncRemote()) return true;
    const owner = get().ownerUserId;
    active.set(opId, run);
    // A newer write supersedes an older queued retry of this operation.
    if (pendingOpsMap.get(opId)?.run !== run) pendingOpsMap.delete(opId);
    const current = () => active.get(opId) === run && owner === get().ownerUserId && canSyncRemote();
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOffline) {
      pendingOpsMap.set(opId, { id: opId, label, run });
      set({
        syncState: 'offline',
        syncError: 'Offline — changes are saved locally and queued to sync.',
        pendingSyncCount: pendingOpsMap.size,
      });
      return false;
    }

    set({ syncState: 'saving' });
    try {
      const { error } = await run();
      if (!current()) return false;
      if (!error) {
        pendingOpsMap.delete(opId);
        set((s) => ({
          pendingSyncCount: pendingOpsMap.size,
          syncState:
            pendingOpsMap.size > 0
              ? 'error'
              : s.migrationPending
                ? 'migration-pending'
                : 'saved',
          syncError: pendingOpsMap.size > 0 ? s.syncError : null,
        }));
        return true;
      }

      if (isSchemaMigrationMissingError(error)) {
        pendingOpsMap.delete(opId);
        set({
          migrationPending: true,
          syncState: 'migration-pending',
          pendingSyncCount: pendingOpsMap.size,
        });
        return false;
      }

      pendingOpsMap.set(opId, { id: opId, label, run });
      set({
        syncState:
          typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error',
        syncError: `${label} failed to sync: ${error.message ?? 'Network error'}`,
        pendingSyncCount: pendingOpsMap.size,
      });
      return false;
    } catch (err) {
      if (!current()) return false;
      pendingOpsMap.set(opId, { id: opId, label, run });
      set({
        syncState:
          typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error',
        syncError: `${label} failed: ${err instanceof Error ? err.message : 'Unexpected network error'}`,
        pendingSyncCount: pendingOpsMap.size,
      });
      return false;
    } finally {
      if (current()) active.delete(opId);
    }
  };

  // Serialize replace operations, including retries, so a second save cannot
  // delete a first save's module IDs while its video chunks are in flight.
  const DELETED_COURSES_KEY = 'locus_deleted_courses_v1';
  const readDeleted = () => {
    const parsed: unknown = JSON.parse(localStorage.getItem(DELETED_COURSES_KEY) ?? '[]');
    if (!Array.isArray(parsed)) throw Error('Invalid course deletion queue.');
    return new Set(parsed.filter((v): v is string => typeof v === 'string'));
  };
  // Keep a session fence even after acknowledgement for reads started before the DELETE.
  const deletedCourses = new Set<string>();
  const writes = new Map<string, Promise<unknown>>();
  const serialize = async <T,>(id: string, run: () => Promise<T>) => {
    const next = (writes.get(id) ?? Promise.resolve()).catch(() => {}).then(run);
    writes.set(id, next);
    try { return await next; }
    finally { if (writes.get(id) === next) writes.delete(id); }
  };
  const queueDelete = (owner: string, id: string) => {
    const key = owner + ':' + id;
    deletedCourses.add(key);
    return syncRemoteOp('delete-course:' + id, 'Delete course', () => serialize(id, async () => {
      if (get().ownerUserId !== owner || !canSyncRemote() || !readDeleted().has(key)) return { error: null };
      await deleteRemoteCourse(supabase, id, owner);
      const pending = readDeleted();
      pending.delete(key);
      localStorage.setItem(DELETED_COURSES_KEY, JSON.stringify([...pending]));
      return { error: null };
    }));
  };
  const syncBatchModulesAndPositions = (batchId: string) => {
    const state = get(),
      batch = state.batches[batchId];
    if (!batch) return;
    const owner = state.ownerUserId;
    const plan = reconcileCurriculum(
      batchId,
      owner ?? '',
      batch.modules ?? [],
      state.videosByBatch[batchId] ?? [],
    );
    set({
      batches: { ...state.batches, [batchId]: { ...batch, modules: plan.normalizedModules } },
      videosByBatch: { ...state.videosByBatch, [batchId]: plan.videos },
    });
    persistSnapshot();
    if (!owner || !canSyncRemote()) return;
    void syncRemoteOp('curriculum:' + batchId, 'Save curriculum order', async () => {
      return serialize(batchId, async () => {
        const current = get(),
          latest = current.batches[batchId];
        if (!latest || current.ownerUserId !== owner || !canSyncRemote())
          return { error: null };
        return writeCurriculum(
          supabase,
          reconcileCurriculum(
            batchId,
            owner,
            latest.modules ?? [],
            current.videosByBatch[batchId] ?? [],
          ),
        );
      });
    });
  };

  return {
    batches: {},
    batchOrder: [],
    videosByBatch: {},
    notesByVideo: {},
    revisionQueue: [],
    upNextBatchIds: [],
    autoAdvanceUpNext: false,
    microRecallByModule: {},
    codingPracticeByBatch: {},
    isLoaded: false,
    isLoading: false,
    secondaryHydrated: false,
    isDemoMode: true,
    ownerUserId: null,
    localVideoUrls: {},
    syncState: 'idle',
    syncError: null,
    migrationPending: false,
    pendingSyncCount: 0,

    resetBatches: () => {
      revokeObjectUrls(get().localVideoUrls);
      pendingOpsMap.clear();
      active.clear();
      inFlightPrimaryKey = null;
      inFlightSecondaryKey = null;
      secondaryHydratedUserId = null;
      set({
        batches: {},
        batchOrder: [],
        videosByBatch: {},
        notesByVideo: {},
        revisionQueue: [],
        upNextBatchIds: [],
        autoAdvanceUpNext: false,
        microRecallByModule: {},
        codingPracticeByBatch: {},
        isLoaded: false,
        isLoading: false,
        secondaryHydrated: false,
        isDemoMode: true,
        ownerUserId: null,
        localVideoUrls: {},
        syncState: 'idle',
        syncError: null,
        migrationPending: false,
        pendingSyncCount: 0,
      });
    },

    dismissSyncError: () => {
      set((s) => ({
        syncError: null,
        syncState: s.migrationPending ? 'migration-pending' : 'idle',
      }));
    },

    retryPendingSync: async () => {
      const s = get();
      if (!canSyncRemote()) return;
      const ops = Array.from(pendingOpsMap.values());
      if (ops.length === 0) {
        if (s.ownerUserId) {
          await get().loadBatches(s.ownerUserId, false);
        }
        return;
      }
      for (const op of ops) {
        if (get().ownerUserId !== s.ownerUserId || pendingOpsMap.get(op.id) !== op) continue;
        await syncRemoteOp(op.id, op.label, op.run);
      }
    },

    ensureSecondaryBatchData: async () => {
      const state = get();
      if (!canSyncRemote() || !state.ownerUserId) {
        if (!state.secondaryHydrated) {
          set({ secondaryHydrated: true });
        }
        return;
      }
      const userId = state.ownerUserId;
      if (secondaryHydratedUserId === userId && state.secondaryHydrated) {
        return;
      }
      const reqKey = `secondary:${userId}`;
      if (inFlightSecondaryKey === reqKey) {
        return;
      }
      inFlightSecondaryKey = reqKey;

      try {
        const [notesRes, revRes, recallsRes] = await Promise.all([
          supabase
            .from('video_notes')
            .select(
              'id,user_id,batch_id,video_id,workspace_ids,timestamp_sec,content_md,is_revision_flagged,created_at,updated_at',
            )
            .eq('user_id', userId)
            .order('timestamp_sec', { ascending: true }),
          supabase
            .from('revision_queue')
            .select(
              'id,user_id,workspace_ids,source_type,title,excerpt,deep_link,priority,next_review_at,mastery_level,is_resolved,created_at,updated_at',
            )
            .eq('user_id', userId)
            .order('created_at', { ascending: false }),
          supabase
            .from('batch_module_recalls')
            .select(
              'id,user_id,batch_id,module_id,prompt,answer,confidence,linked_note_id,revision_item_id,created_at,updated_at',
            )
            .eq('user_id', userId),
        ]);

        if (get().ownerUserId !== userId || get().isDemoMode) {
          return;
        }

        const current = get();
        let migrationPending = current.migrationPending;

        const mergedRecalls: Record<string, MicroRecallEntry> = {
          ...current.microRecallByModule,
        };
        if (recallsRes.error) {
          if (isSchemaMigrationMissingError(recallsRes.error)) {
            migrationPending = true;
          }
        } else {
          for (const row of (recallsRes.data ?? []) as BatchModuleRecallRow[]) {
            const key = `${row.batch_id}:${row.module_id}`;
            mergedRecalls[key] = {
              answer: row.answer,
              confidence: row.confidence,
              prompt: row.prompt ?? undefined,
              linkedNoteId: row.linked_note_id,
              revisionItemId: row.revision_item_id,
              updatedAt: row.updated_at,
            };
          }
        }

        const notesByVideo: Record<string, VideoNote[]> = {};
        if (!notesRes.error) {
          for (const n of notesRes.data ?? []) {
            if (!notesByVideo[n.video_id]) notesByVideo[n.video_id] = [];
            notesByVideo[n.video_id]!.push(n);
          }
        }

        secondaryHydratedUserId = userId;
        set((s) => ({
          notesByVideo: notesRes.error ? s.notesByVideo : notesByVideo,
          revisionQueue: revRes.error ? s.revisionQueue : (revRes.data ?? []),
          microRecallByModule: mergedRecalls,
          secondaryHydrated: true,
          migrationPending,
          syncError: s.syncError ?? notesRes.error?.message ?? revRes.error?.message ?? null,
        }));
        persistSnapshot({ ownerUserId: userId });
      } finally {
        if (inFlightSecondaryKey === reqKey) {
          inFlightSecondaryKey = null;
        }
      }
    },

    loadBatches: async (userId, isDemoMode) => {
      const prevState = get();
      const accountChanged =
        prevState.ownerUserId !== null &&
        (prevState.ownerUserId !== userId || prevState.isDemoMode !== isDemoMode);

      if (accountChanged) {
        revokeObjectUrls(prevState.localVideoUrls);
        pendingOpsMap.clear();
        active.clear();
        inFlightPrimaryKey = null;
        inFlightSecondaryKey = null;
        secondaryHydratedUserId = null;
      }

      const effectiveDemo = !isSupabaseConfigured || isDemoMode;
      const primaryKey = `${userId}:${effectiveDemo ? 'demo' : 'live'}`;
      if (inFlightPrimaryKey === primaryKey) {
        return;
      }

      // Stage A: Immediate user-scoped local snapshot hydration (zero blank wait)
      const scopedCached = loadScopedBatchSnapshot(userId, effectiveDemo);

      if (effectiveDemo) {
        const next = scopedCached ?? createStarterCohortData(userId);
        secondaryHydratedUserId = userId;
        set({
          batches: next.batches,
          batchOrder: next.batchOrder,
          videosByBatch: next.videosByBatch,
          notesByVideo: next.notesByVideo,
          revisionQueue: next.revisionQueue,
          upNextBatchIds: next.upNextBatchIds,
          autoAdvanceUpNext: next.autoAdvanceUpNext,
          microRecallByModule: next.microRecallByModule,
          codingPracticeByBatch: next.codingPracticeByBatch ?? {},
          isDemoMode: true,
          ownerUserId: userId,
          localVideoUrls: accountChanged ? {} : prevState.localVideoUrls,
          isLoaded: true,
          isLoading: false,
          secondaryHydrated: true,
          syncState: 'idle',
          syncError: null,
          migrationPending: false,
          pendingSyncCount: 0,
        });
        persistSnapshot({ ownerUserId: userId });
        return;
      }

      let pendingDeletes: string[];
      try {
        pendingDeletes = [...readDeleted()].filter(k => k.startsWith(userId + ':'));
      } catch {
        set({ syncState: 'error', syncError: 'Cannot read pending course deletions. Check browser storage and retry sync.', isLoading: false });
        return;
      }
      inFlightPrimaryKey = primaryKey;
      for (const key of pendingDeletes) deletedCourses.add(key);
      if (scopedCached) {
        scopedCached.batchOrder = scopedCached.batchOrder.filter(id => !deletedCourses.has(userId + ':' + id));
        for (const id of Object.keys(scopedCached.batches)) {
          if (!deletedCourses.has(userId + ':' + id)) continue;
          delete scopedCached.batches[id];
          delete scopedCached.videosByBatch[id];
        }
      }

      // Stage A for authenticated live account: paint scoped cache immediately
      set({
        batches: scopedCached?.batches ?? {},
        batchOrder: scopedCached?.batchOrder ?? [],
        videosByBatch: scopedCached?.videosByBatch ?? {},
        notesByVideo: scopedCached?.notesByVideo ?? {},
        revisionQueue: scopedCached?.revisionQueue ?? [],
        upNextBatchIds: scopedCached?.upNextBatchIds ?? [],
        autoAdvanceUpNext: scopedCached?.autoAdvanceUpNext ?? false,
        microRecallByModule: scopedCached?.microRecallByModule ?? {},
        codingPracticeByBatch: scopedCached?.codingPracticeByBatch ?? {},
        localVideoUrls: accountChanged ? {} : prevState.localVideoUrls,
        isDemoMode: false,
        ownerUserId: userId,
        isLoaded: Boolean(scopedCached),
        isLoading: true,
        secondaryHydrated: false,
        syncState: 'loading',
        syncError: null,
      });

      try {
        for (const key of pendingDeletes) {
          if (get().ownerUserId !== userId || get().isDemoMode) return;
          await queueDelete(userId, key.slice(userId.length + 1));
        }
        // Stage B: Essential catalog & playback data only (non-blocking for notes/recalls/revision)
        // Supabase limits each result page. A single large playlist can exceed that limit.
        const fetchLectures = async () => {
          const videos: BatchVideo[] = [];
          const signal = AbortSignal.timeout(45_000);
          for (;;) {
            const page = await supabase.from('batch_videos').select('*')
              .eq('user_id', userId).order('position').order('id')
              .range(videos.length, videos.length + 499).abortSignal(signal);
            if (page.error) return page;
            videos.push(...page.data);
            if (page.data.length < 500 || get().ownerUserId !== userId) return { data: videos, error: null };
          }
        };
        const [batchesRes, videosRes, modulesRes] = await Promise.all([
          supabase
            .from('batches')
            .select('*')
            .eq('user_id', userId)
            .order('updated_at', { ascending: false }),
          fetchLectures(),
          supabase
            .from('batch_modules')
            .select('*')
            .eq('user_id', userId)
            .order('position', { ascending: true }),
        ]);

        // Ignore stale response if user switched accounts mid-flight
        if (get().ownerUserId !== userId || get().isDemoMode) {
          return;
        }

        const loadError = batchesRes.error ?? videosRes.error;
        if (loadError) {
          const missingSchema = isSchemaMigrationMissingError(loadError);
          const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
          set({
            isDemoMode: false,
            ownerUserId: userId,
            isLoaded: true,
            isLoading: false,
            migrationPending: missingSchema,
            syncState: missingSchema ? 'migration-pending' : isOffline ? 'offline' : 'error',
            syncError: missingSchema
              ? 'Database tables are awaiting migration — showing locally cached courses.'
              : `Could not sync courses from cloud: ${loadError.message}`,
          });
          return;
        }

        let migrationPending = false;
        const modulesByBatch: Record<string, BatchModule[]> = {};
        if (modulesRes.error) {
          if (isSchemaMigrationMissingError(modulesRes.error)) {
            migrationPending = true;
          }
        } else {
          for (const row of (modulesRes.data ?? []) as BatchModuleRow[]) {
            if (!modulesByBatch[row.batch_id]) modulesByBatch[row.batch_id] = [];
            const prompts = Array.isArray(row.recall_prompts)
              ? (row.recall_prompts as unknown[]).filter(
                  (p): p is string => typeof p === 'string',
                )
              : [];
            const prereqs = Array.isArray(row.prerequisites)
              ? (row.prerequisites as unknown[]).filter(
                  (p): p is string => typeof p === 'string' && p.trim().length > 0,
                )
              : undefined;
            modulesByBatch[row.batch_id]!.push({
              id: row.id,
              title: row.title,
              summary: row.summary ?? undefined,
              objective: row.objective ?? undefined,
              prerequisites: prereqs,
              recallPrompts: prompts,
              videoIds: Array.isArray(row.video_ids) ? row.video_ids : [],
              mastered: Boolean(row.mastered),
            });
          }
        }

        const batches: Record<string, Batch> = {};
        const batchOrder: string[] = [];
        for (const b of batchesRes.data ?? []) {
          if (deletedCourses.has(userId + ':' + b.id)) continue;
          const cachedBatch = scopedCached?.batches[b.id];
          const remoteMods = modulesByBatch[b.id];
          batches[b.id] = {
            ...b,
            description: b.description ?? cachedBatch?.description ?? null,
            difficulty: b.difficulty ?? cachedBatch?.difficulty ?? null,
            expected_outcomes:
              Array.isArray(b.expected_outcomes) && b.expected_outcomes.length > 0
                ? b.expected_outcomes
                : (cachedBatch?.expected_outcomes ?? null),
            last_accessed_at: [b.last_accessed_at,cachedBatch?.last_accessed_at].filter(Boolean).sort().at(-1) ?? null,
            objective: b.objective ?? cachedBatch?.objective ?? null,
            target_date: b.target_date ?? cachedBatch?.target_date ?? null,
            instructor_note: b.instructor_note ?? cachedBatch?.instructor_note ?? null,
            import_cursor: b.import_cursor ?? cachedBatch?.import_cursor ?? null,
            import_total_expected:
              b.import_total_expected ?? cachedBatch?.import_total_expected ?? null,
            import_is_partial: b.import_is_partial ?? cachedBatch?.import_is_partial ?? false,
            modules:
              remoteMods && remoteMods.length > 0
                ? remoteMods
                : (cachedBatch?.modules ?? b.modules ?? null),
          };
          batchOrder.push(b.id);
        }

        const videosByBatch: Record<string, BatchVideo[]> = {};
        const cachedVideosById = new Map<string, BatchVideo>();
        for (const list of Object.values(get().videosByBatch)) {
          for (const v of list) cachedVideosById.set(v.id, v);
        }
        for (const v of videosRes.data ?? []) {
          if (!batches[v.batch_id]) continue;
          const cachedVid = cachedVideosById.get(v.id);
          const mergedVideo: BatchVideo = {
            ...v,
            ...(cachedVid && Date.parse(cachedVid.updated_at) > Date.parse(v.updated_at)
              ? { last_watched_sec: cachedVid.last_watched_sec, updated_at: cachedVid.updated_at }
              : {}),
            completed_at: v.is_completed ? v.completed_at ?? cachedVid?.completed_at ?? v.updated_at : null,
            original_position:
              v.original_position ?? cachedVid?.original_position ?? v.position,
            watched_seconds: Math.max(v.watched_seconds ?? 0, cachedVid?.watched_seconds ?? 0),
            skipped: v.skipped ?? cachedVid?.skipped ?? false,
            tag: v.tag ?? cachedVid?.tag ?? null,
            module_id: v.module_id ?? cachedVid?.module_id ?? null,
            local_asset_id: v.local_asset_id ?? cachedVid?.local_asset_id ?? null,
          };
          if (!videosByBatch[v.batch_id]) videosByBatch[v.batch_id] = [];
          videosByBatch[v.batch_id]!.push(mergedVideo);
        }

        const validUpNext = (scopedCached?.upNextBatchIds ?? []).filter((id) =>
          Boolean(batches[id]),
        );

        set({
          batches,
          batchOrder,
          videosByBatch,
          upNextBatchIds: validUpNext,
          autoAdvanceUpNext: Boolean(scopedCached?.autoAdvanceUpNext),
          isDemoMode: false,
          ownerUserId: userId,
          isLoaded: true,
          isLoading: false,
          migrationPending,
          syncState: pendingOpsMap.size ? get().syncState : migrationPending ? 'migration-pending' : 'saved',
          syncError: pendingOpsMap.size ? get().syncError : modulesRes.error?.message ?? null,
        });
        persistSnapshot({ ownerUserId: userId });

        // Stage C: Deferred non-blocking secondary hydration for notes, revision queue, and recalls
        if (typeof window !== 'undefined') {
          const scheduleDeferred =
            typeof window.requestIdleCallback === 'function'
              ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 600 })
              : (cb: () => void) => window.setTimeout(cb, 120);
          scheduleDeferred(() => {
            if (get().ownerUserId === userId && !get().isDemoMode) {
              void get().ensureSecondaryBatchData();
            }
          });
        } else {
          void get().ensureSecondaryBatchData();
        }
      } finally {
        if (inFlightPrimaryKey === primaryKey) {
          inFlightPrimaryKey = null;
        }
      }
    },

    importYouTubeBatch: async (urlOrId, workspaceIds, onProgress, signal) => {
      const parsed = parseYouTubeInput(urlOrId);
      if (!parsed.isValid) {
        return {
          batch: null,
          error:
            'Paste a valid public YouTube playlist URL, watch link, youtu.be URL, or video/playlist ID.',
        };
      }

      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      let extracted: EdgePlaylistResponse | null = null;
      let edgeErrorMsg: string | null = null;
      let remainingCursor: string | null = null;
      let isPartial = false;
      let importWarning: string | null = null;
      let totalExpected: number | null = null;

      // Fetch once. The Edge Function batches pages and returns a resumable cursor.
      if (isSupabaseConfigured) {
        try {
          const { data, error } = await supabase.functions.invoke<EdgePlaylistResponse>(
            'youtube-playlist',
            { body: { urlOrId: urlOrId.trim() }, timeout: 30_000, signal },
          );
          if (!error && data && Array.isArray(data.videos) && data.videos.length > 0) {
            const seenIds = new Set<string>();
            const allVideos: EdgeExtractedVideo[] = [];
            const appendUnique = (items: EdgeExtractedVideo[]) => {
              let added = 0;
              for (const item of items) {
                if (!item?.youtubeId || seenIds.has(item.youtubeId)) continue;
                seenIds.add(item.youtubeId);
                allVideos.push({
                  ...item,
                  position: allVideos.length,
                });
                added += 1;
              }
              return added;
            };
            appendUnique(data.videos);
            totalExpected =
              typeof data.totalExpected === 'number' && data.totalExpected > 0
                ? data.totalExpected
                : null;
            onProgress?.({ fetchedCount: allVideos.length, page: 1 });

            remainingCursor = data.nextPageToken ?? null;
            isPartial = Boolean(data.isPartial || remainingCursor);
            importWarning = data.warning ?? (isPartial
              ? `Imported ${allVideos.length} lectures. Review the playlist for missing items.` : null);

            extracted = {
              ...data,
              videos: allVideos,
              nextPageToken: remainingCursor,
              totalExpected,
              isPartial,
              warning: importWarning,
            };
          } else if (data?.error) {
            edgeErrorMsg = data.error;
          }
        } catch {
          // Edge function may not be deployed yet in local preview
        }
      }

      // Graceful real-data fallback for single videos via official YouTube oEmbed (CORS-friendly)
      if (!signal?.aborted && !extracted && parsed.videoId) {
        try {
          const oembedRes = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${parsed.videoId}`)}&format=json`,
            { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000) },
          );
          if (oembedRes.ok) {
            const oembed = (await oembedRes.json()) as {
              title?: string;
              author_name?: string;
              thumbnail_url?: string;
            };
            const thumb = oembed.thumbnail_url || getYouTubeThumbnail(parsed.videoId);
            extracted = {
              title: oembed.title || 'YouTube Lecture',
              channelTitle: oembed.author_name || 'YouTube',
              thumbnailUrl: thumb,
              isPlaylist: false,
              sourceTier: 'oembed',
              videos: [
                {
                  youtubeId: parsed.videoId,
                  title: oembed.title || 'YouTube Lecture',
                  durationSec: 0,
                  position: 0,
                  thumbnailUrl: thumb,
                },
              ],
              nextPageToken: null,
            };
          }
        } catch {
          // Network offline or blocked
        }
      }

      if (signal?.aborted || state.ownerUserId !== get().ownerUserId)
        return { batch: null, error: 'Import cancelled.' };
      if (!extracted?.videos.length) {
        return {
          batch: null,
          error:
            edgeErrorMsg ??
            'Could not extract this playlist right now. Deploy the `youtube-playlist` Supabase Edge Function (and server-side YouTube key) for multi-video playlists, or paste a single YouTube video link.',
        };
      }

      const now = new Date().toISOString();
      const localBatchId = makeUuid();
      const targetWorkspaces = workspaceIds.length > 0 ? Array.from(new Set(workspaceIds)) : [];

      let createdBatch: Batch = {
        id: localBatchId,
        user_id: userId,
        workspace_ids: targetWorkspaces,
        playlist_id: parsed.playlistId,
        title: cleanYouTubeTitle(extracted.title) || extracted.title,
        channel_title: extracted.channelTitle,
        thumbnail_url: extracted.thumbnailUrl,
        linked_folder_id: null,
        import_cursor: remainingCursor,
        import_total_expected: totalExpected,
        import_is_partial: isPartial,
        created_at: now,
        updated_at: now,
      };

      let createdVideos: BatchVideo[] = extracted.videos.map((v, idx) => ({
        id: makeUuid(),
        user_id: userId,
        batch_id: localBatchId,
        source_type: 'youtube',
        youtube_id: v.youtubeId,
        storage_path: null,
        title: cleanYouTubeTitle(v.title) || v.title,
        position: v.position ?? idx,
        original_position: v.position ?? idx,
        duration_sec: v.durationSec > 0 ? v.durationSec : 0,
        last_watched_sec: 0,
        watched_seconds: 0,
        is_completed: false,
        linked_material_id: null,
        created_at: now,
        updated_at: now,
      }));

      if (canSyncRemote() && state.ownerUserId) {
        const baseInsert = {
          user_id: state.ownerUserId,
          workspace_ids: targetWorkspaces,
          playlist_id: parsed.playlistId,
          title: cleanYouTubeTitle(extracted.title) || extracted.title,
          channel_title: extracted.channelTitle,
          thumbnail_url: extracted.thumbnailUrl,
        };
        const extendedInsert = {
          ...baseInsert,
          import_cursor: remainingCursor,
          import_total_expected: totalExpected,
          import_is_partial: isPartial,
        };

        let savedBatchRes = await supabase
          .from('batches')
          .insert(extendedInsert)
          .select('*')
          .single();

        if (savedBatchRes.error && isSchemaMigrationMissingError(savedBatchRes.error)) {
          set({ migrationPending: true, syncState: 'migration-pending' });
          savedBatchRes = await supabase
            .from('batches')
            .insert(baseInsert)
            .select('*')
            .single();
        }

        if (savedBatchRes.error) {
          set({
            syncState: 'error',
            syncError: `Imported locally, but cloud save failed: ${savedBatchRes.error.message}`,
          });
        } else if (savedBatchRes.data) {
          createdBatch = {
            ...savedBatchRes.data,
            import_cursor: remainingCursor,
            import_total_expected: totalExpected,
            import_is_partial: isPartial,
          };
          createdVideos = createdVideos.map(v => ({ ...v, batch_id: createdBatch.id }));
          const rows = extracted.videos.map((v, idx) => ({
            id: createdVideos[idx].id,
            user_id: state.ownerUserId as string,
            batch_id: savedBatchRes.data.id,
            source_type: 'youtube' as const,
            youtube_id: v.youtubeId,
            title: v.title,
            position: v.position ?? idx,
            duration_sec: v.durationSec > 0 ? v.durationSec : 0,
          }));
          const savedAll: BatchVideo[] = [];
          for (let i = 0; i < rows.length; i += 200) {
            const chunk = rows.slice(i, i + 200);
            const { data: savedChunk, error: chunkErr } = await supabase
              .from('batch_videos')
              .insert(chunk)
              .select('*');
            if (chunkErr) {
              set({
                syncState: 'error',
                syncError: `Some lectures saved locally only: ${chunkErr.message}`,
              });
            }
            if (savedChunk && savedChunk.length > 0) {
              savedAll.push(
                ...savedChunk.map((row) => ({
                  ...row,
                  original_position: row.original_position ?? row.position,
                  watched_seconds: row.watched_seconds ?? 0,
                })),
              );
            }
          }
          if (savedAll.length > 0) {
            const saved = new Map(savedAll.map(v => [v.id, v]));
            createdVideos = createdVideos.map(v => saved.get(v.id) ?? v);
          }
        }
      }

      if (state.ownerUserId !== get().ownerUserId || state.isDemoMode !== get().isDemoMode)
        return { batch: null, error: 'Account changed. Refresh your courses.' };
      set((s) => ({
        batches: { [createdBatch.id]: createdBatch, ...s.batches },
        batchOrder: [createdBatch.id, ...s.batchOrder.filter((id) => id !== createdBatch.id)],
        videosByBatch: {
          ...s.videosByBatch,
          [createdBatch.id]: createdVideos,
        },
      }));
      persistSnapshot();

      return {
        batch: createdBatch,
        error: null,
        sourceTier: extracted.sourceTier,
        isPartial,
        totalExpected,
        importedCount: createdVideos.length,
        warning: importWarning,
      };
    },

    syncPlaylist: async (batchId) => {
      const playlistId = get().batches[batchId]?.playlist_id;
      const owner = get().ownerUserId;
      if (!playlistId) throw new Error('No playlist linked.');
      const incoming = await fetchPlaylist(playlistId);
      const state = get();
      if (state.ownerUserId !== owner || state.batches[batchId]?.playlist_id !== playlistId)
        throw new Error('Course changed during sync.');
      const existing = state.videosByBatch[batchId] ?? [];
      const start = existing.reduce((max,v)=>Math.max(max,v.position,v.original_position ?? 0),-1)+1;
      const now = new Date().toISOString();
      const added = playlistAdditions(existing,incoming).map((v,index): BatchVideo => ({
        id: makeUuid(), user_id: owner ?? 'local-guest', batch_id: batchId, source_type:'youtube',
        youtube_id:v.youtubeId, title:v.title, position:start+index, original_position:start+index,
        duration_sec:0, last_watched_sec:0, watched_seconds:0, is_completed:false,
        storage_path:null, linked_material_id:null, created_at:now, updated_at:now,
      }));
      if (!added.length) return 0;
      set({videosByBatch:{...state.videosByBatch,[batchId]:[...existing,...added]}});
      persistSnapshot();
      for (let i=0;i<added.length;i+=200) {
        const rows=added.slice(i,i+200);
        await syncRemoteOp('playlist:'+rows[0].id,'Save new playlist lessons',async()=>{
          if (get().ownerUserId !== owner || !get().batches[batchId]) return {error:null};
          const {error}=await serialize(batchId, async () =>
            supabase.from('batch_videos').upsert(rows,{onConflict:'id',ignoreDuplicates:true}));
          return {error};
        });
      }
      return added.length;
    },

    resumePlaylistImport: async (batchId) => {
      const state = get();
      const batch = state.batches[batchId];
      if (!batch || !batch.playlist_id) {
        return {
          addedCount: 0,
          isPartial: false,
          warning: null,
          error: 'This course does not have a resumable YouTube playlist source.',
        };
      }
      if (!isSupabaseConfigured) {
        return {
          addedCount: 0,
          isPartial: Boolean(batch.import_is_partial),
          warning: null,
          error: 'Supabase Edge Function is required to resume playlist pagination.',
        };
      }

      const existingVideos = state.videosByBatch[batchId] ?? [];
      const seenIds = new Set(
        existingVideos.map((v) => v.youtube_id).filter((id): id is string => Boolean(id)),
      );

      let cursor = batch.import_cursor ?? undefined;
      const newlyFetched: EdgeExtractedVideo[] = [];
      let nextCursor: string | null = null;
      let warning: string | null = null;

      try {
        let loops = 0;
        do {
          loops += 1;
          const res = await supabase.functions.invoke<EdgePlaylistResponse>(
            'youtube-playlist',
            {
              timeout: 30_000,
              body: {
                urlOrId: batch.playlist_id,
                ...(cursor ? { pageToken: cursor } : {}),
              },
            },
          );
          if (res.error || !res.data || !Array.isArray(res.data.videos)) {
            return {
              addedCount: 0,
              isPartial: true,
              warning: null,
              error:
                res.data?.error ??
                res.error?.message ??
                'Could not fetch remaining playlist lectures right now.',
            };
          }
          for (const item of res.data.videos) {
            if (!item?.youtubeId || seenIds.has(item.youtubeId)) continue;
            seenIds.add(item.youtubeId);
            newlyFetched.push(item);
          }
          nextCursor = res.data.nextPageToken ?? null;
          if (!nextCursor || nextCursor === cursor) {
            nextCursor = null;
            break;
          }
          cursor = nextCursor;
        } while (cursor && loops < 10);
      } catch (err) {
        return {
          addedCount: 0,
          isPartial: true,
          warning: null,
          error:
            err instanceof Error
              ? err.message
              : 'Network error while resuming playlist import.',
        };
      }

      const now = new Date().toISOString();
      const userId = state.ownerUserId ?? 'local-guest';
      if (state.ownerUserId !== get().ownerUserId || get().batches[batchId]?.playlist_id !== batch.playlist_id)
        return { addedCount: 0, isPartial: true, warning: null, error: 'Course changed during import.' };
      const basePos = existingVideos.length;
      let appendedVideos: BatchVideo[] = newlyFetched.map((v, idx) => ({
        id: makeUuid(),
        user_id: userId,
        batch_id: batchId,
        source_type: 'youtube',
        youtube_id: v.youtubeId,
        storage_path: null,
        title: v.title,
        position: basePos + idx,
        original_position: basePos + idx,
        duration_sec: v.durationSec > 0 ? v.durationSec : 0,
        last_watched_sec: 0,
        watched_seconds: 0,
        is_completed: false,
        linked_material_id: null,
        created_at: now,
        updated_at: now,
      }));

      if (appendedVideos.length > 0 && canSyncRemote() && state.ownerUserId) {
        const rows = appendedVideos.map((v) => ({
          id: v.id,
          user_id: state.ownerUserId as string,
          batch_id: batchId,
          source_type: 'youtube' as const,
          youtube_id: v.youtube_id,
          title: v.title,
          position: v.position,
          duration_sec: v.duration_sec,
        }));
        const savedAll: BatchVideo[] = [];
        for (let i = 0; i < rows.length; i += 200) {
          const { data: chunk, error } = await supabase
            .from('batch_videos')
            .insert(rows.slice(i, i + 200))
            .select('*');
          if (error) set({ syncState: 'error', syncError: 'Lectures saved locally. ' + error.message });
          if (chunk) {
            savedAll.push(
              ...chunk.map((r) => ({
                ...r,
                original_position: r.original_position ?? r.position,
                watched_seconds: r.watched_seconds ?? 0,
              })),
            );
          }
        }
        const saved = new Map(savedAll.map(v => [v.id, v]));
        appendedVideos = appendedVideos.map(v => saved.get(v.id) ?? v);
      }

      const stillPartial = Boolean(nextCursor);
      if (stillPartial) {
        warning = `Added ${appendedVideos.length} more lectures; additional pages remain.`;
      }

      set((s) => {
        const currBatch = s.batches[batchId];
        if (!currBatch) return s;
        return {
          batches: {
            ...s.batches,
            [batchId]: {
              ...currBatch,
              import_cursor: nextCursor,
              import_is_partial: stillPartial,
              updated_at: now,
            },
          },
          videosByBatch: {
            ...s.videosByBatch,
            [batchId]: [...(s.videosByBatch[batchId] ?? []), ...appendedVideos],
          },
        };
      });
      persistSnapshot();

      if (canSyncRemote()) {
        void syncRemoteOp(
          `batch-cursor:${batchId}`,
          'Update playlist import state',
          async () => {
            const res = await supabase
              .from('batches')
              .update({
                import_cursor: nextCursor,
                import_is_partial: stillPartial,
              })
              .eq('id', batchId);
            return { error: res.error };
          },
        );
      }

      return {
        addedCount: appendedVideos.length,
        isPartial: stillPartial,
        warning,
        error: null,
      };
    },

    uploadLocalLecture: async (file, title, workspaceIds, targetBatchId) => {
      if (!file.type.startsWith('video/')) {
        return {
          batch: null,
          video: null,
          error: 'Please choose a video file (.mp4, .webm, or .mov).',
        };
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        return {
          batch: null,
          video: null,
          error: 'File exceeds the 50 MB per-file limit.',
        };
      }

      const state = get();
      if (targetBatchId && !state.batches[targetBatchId])
        return { batch: null, video: null, error: 'Course unavailable. Refresh your courses.' };
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const cleanTitle =
        title.trim() || file.name.replace(/\.[^/.]+$/, '') || 'Personal Lecture';
      const safeName = `${Date.now()}-${sanitizeFilename(file.name)}`;
      const storagePath = `${userId}/videos/${safeName}`;
      const localUrl = URL.createObjectURL(file);

      if (canSyncRemote() && state.ownerUserId) {
        const { error: uploadErr } = await supabase.storage
          .from('locus-media')
          .upload(storagePath, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type,
          });
        if (uploadErr) {
          URL.revokeObjectURL(localUrl);
          return {
            batch: null,
            video: null,
            error: `Storage upload failed: ${uploadErr.message}`,
          };
        }
      }

      let targetBatch = targetBatchId ? state.batches[targetBatchId] : null;
      if (!targetBatch) {
        const newBatchId = makeUuid();
        targetBatch = {
          id: newBatchId,
          user_id: userId,
          workspace_ids: workspaceIds,
          playlist_id: null,
          title: cleanTitle,
          channel_title: 'Personal Storage Lecture',
          thumbnail_url: null,
          linked_folder_id: null,
          created_at: now,
          updated_at: now,
        };
        if (canSyncRemote() && state.ownerUserId) {
          const { data: savedBatch, error: batchErr } = await supabase
            .from('batches')
            .insert({
              user_id: state.ownerUserId,
              workspace_ids: workspaceIds,
              title: cleanTitle,
              channel_title: 'Personal Storage Lecture',
            })
            .select('*')
            .single();
          if (batchErr) {
            set({
              syncState: 'error',
              syncError: `Batch metadata cloud save failed: ${batchErr.message}`,
            });
          } else if (savedBatch) {
            targetBatch = savedBatch;
          }
        }
      }

      const existingVideos = state.videosByBatch[targetBatch.id] ?? [];
      const localVideoId = makeUuid();
      const localAssetId = `lva-${localVideoId}`;

      let createdVideo: BatchVideo = {
        id: localVideoId,
        user_id: userId,
        batch_id: targetBatch.id,
        source_type: 'supabase',
        youtube_id: null,
        storage_path: storagePath,
        title: cleanTitle,
        position: existingVideos.length,
        original_position: existingVideos.length,
        duration_sec: 0,
        last_watched_sec: 0,
        watched_seconds: 0,
        is_completed: false,
        local_asset_id: localAssetId,
        linked_material_id: null,
        created_at: now,
        updated_at: now,
      };

      if (canSyncRemote() && state.ownerUserId) {
        const baseVid = {
          user_id: state.ownerUserId,
          batch_id: targetBatch.id,
          source_type: 'supabase' as const,
          storage_path: storagePath,
          title: cleanTitle,
          position: existingVideos.length,
          duration_sec: 0,
        };
        let vidRes = await supabase
          .from('batch_videos')
          .insert({
            ...baseVid,
            original_position: existingVideos.length,
            local_asset_id: localAssetId,
          })
          .select('*')
          .single();

        if (vidRes.error && isSchemaMigrationMissingError(vidRes.error)) {
          set({ migrationPending: true, syncState: 'migration-pending' });
          vidRes = await supabase.from('batch_videos').insert(baseVid).select('*').single();
        }
        if (vidRes.data) {
          createdVideo = {
            ...vidRes.data,
            original_position: vidRes.data.original_position ?? existingVideos.length,
            watched_seconds: vidRes.data.watched_seconds ?? 0,
            local_asset_id: localAssetId,
          };
        }
      }

      // Persist binary video Blob in IndexedDB (Dexie v12) so playback survives full page reload (B-08)
      let storageWarning: string | null = null;
      const savedAsset = await saveLocalVideoAsset({
        id: localAssetId,
        userId,
        batchId: targetBatch.id,
        videoId: createdVideo.id,
        fileName: file.name,
        mimeType: file.type || 'video/mp4',
        sizeBytes: file.size,
        durationSec: 0,
        blob: file,
        createdAt: Date.now(),
      });
      if (!savedAsset.ok) {
        storageWarning = savedAsset.error;
        createdVideo = { ...createdVideo, local_asset_id: null };
      }

      if (get().ownerUserId !== state.ownerUserId || (targetBatchId && !get().batches[targetBatchId])) {
        URL.revokeObjectURL(localUrl);
        if (savedAsset.ok) await d.local_video_assets.delete(localAssetId);
        return { batch: null, video: null, error: 'Course or account changed during upload.' };
      }
      const finalBatch = get().batches[targetBatch.id] ?? targetBatch;
      set((s) => ({
        batches: { ...s.batches, [finalBatch.id]: finalBatch },
        batchOrder: s.batchOrder.includes(finalBatch.id)
          ? s.batchOrder
          : [finalBatch.id, ...s.batchOrder],
        videosByBatch: {
          ...s.videosByBatch,
          [finalBatch.id]: [...(s.videosByBatch[finalBatch.id] ?? []), createdVideo],
        },
        localVideoUrls: {
          ...s.localVideoUrls,
          [createdVideo.id]: localUrl,
        },
      }));
      persistSnapshot();

      return {
        batch: finalBatch,
        video: createdVideo,
        error: null,
        warning: storageWarning,
      };
    },

    pinBatchToWorkspace: async (batchId, workspaceId) => {
      const batch = get().batches[batchId];
      if (!batch || batch.workspace_ids.includes(workspaceId)) return;

      const nextWorkspaceIds = [...batch.workspace_ids, workspaceId];
      const updated: Batch = {
        ...batch,
        workspace_ids: nextWorkspaceIds,
        updated_at: new Date().toISOString(),
      };

      set((s) => ({
        batches: { ...s.batches, [batchId]: updated },
      }));
      persistSnapshot();

      await syncRemoteOp(`pin-batch:${batchId}`, 'Pin course to workspace', async () => {
        const res = await supabase
          .from('batches')
          .update({ workspace_ids: nextWorkspaceIds })
          .eq('id', batchId);
        return { error: res.error };
      });
    },

    deleteBatch: async (batchId) => {
      const state = get();
      const batch = state.batches[batchId];
      const owner = state.ownerUserId;
      if (!batch) throw Error('Course unavailable. Reload the course list.');
      const effectiveOwner = owner || batch.user_id || 'guest_default';
      const isLocalOnlyCourse =
        !isUuidString(batchId) ||
        !batch.user_id ||
        batch.user_id === 'guest_default' ||
        batch.user_id === 'demo-user';
      const remote = canSyncRemote() && !isLocalOnlyCourse;
      if (remote) {
        if (isUuidString(batch.user_id) && isUuidString(effectiveOwner) && batch.user_id !== effectiveOwner) {
          throw Error('Course belongs to another account. Refresh your courses.');
        }
        try {
          const pending = readDeleted();
          pending.add(effectiveOwner + ':' + batchId);
          localStorage.setItem(DELETED_COURSES_KEY, JSON.stringify([...pending]));
        } catch {
          throw Error('Cannot queue deletion. Free browser storage and retry. Your course is unchanged.');
        }
      }
      const latest = get();
      const videosToRemove = latest.videosByBatch[batchId] ?? [];
      const urlsToRevoke: Record<string, string> = {};
      for (const v of videosToRemove) {
        const u = latest.localVideoUrls[v.id];
        if (u) urlsToRevoke[v.id] = u;
      }
      revokeObjectUrls(urlsToRevoke);
      const removedIds = new Set(videosToRemove.map((v) => v.id));
      const removedKeys = new Set([batchId, ...removedIds]);
      for (const key of new Set([...pendingOpsMap.keys(), ...active.keys()])) {
        if (
          key
            .split(':')
            .slice(1)
            .some((id) => removedKeys.has(id))
        )
        {
          pendingOpsMap.delete(key);
          active.delete(key);
        }
      }

      set((s) => {
        const nextBatches = { ...s.batches };
        delete nextBatches[batchId];
        const notesByVideo = { ...s.notesByVideo };
        for (const id of removedIds) delete notesByVideo[id];
        const codingPracticeByBatch = { ...s.codingPracticeByBatch };
        delete codingPracticeByBatch[batchId];
        const nextVideos = { ...s.videosByBatch };
        delete nextVideos[batchId];
        const nextLocalUrls = { ...s.localVideoUrls };
        for (const v of videosToRemove) {
          delete nextLocalUrls[v.id];
        }
        return {
          batches: nextBatches,
          batchOrder: s.batchOrder.filter((id) => id !== batchId),
          notesByVideo,
          codingPracticeByBatch,
          pendingSyncCount: pendingOpsMap.size,
          microRecallByModule: Object.fromEntries(
            Object.entries(s.microRecallByModule).filter(
              ([key]) => !key.startsWith(batchId + ':'),
            ),
          ),
          revisionQueue: s.revisionQueue.filter(
            (item) => !Array.from(removedKeys).some((key) => item.deep_link.includes(key)),
          ),
          videosByBatch: nextVideos,
          upNextBatchIds: s.upNextBatchIds.filter((id) => id !== batchId),
          localVideoUrls: nextLocalUrls,
        };
      });
      persistSnapshot();

      const confirmation = remote ? queueDelete(effectiveOwner, batchId) : Promise.resolve(true);
      useScheduleStore.getState().upsertBatchGeneratedBlocks(batchId, []);

      // Purge only course-scoped browser caches (localStorage / sessionStorage)
      try {
        const playlistId =
          typeof batch.playlist_id === 'string' && batch.playlist_id.trim().length >= 10
            ? batch.playlist_id.trim()
            : '';
        const purgeStorage = (storage: Storage | undefined) => {
          if (!storage) return;
          const keysToRemove: string[] = [];
          for (let i = 0; i < storage.length; i += 1) {
            const k = storage.key(i);
            if (!k || k === DELETED_COURSES_KEY) continue;
            if (
              k.includes(batchId) ||
              (playlistId && k.includes(playlistId))
            ) {
              keysToRemove.push(k);
            }
          }
          for (const k of keysToRemove) storage.removeItem(k);
        };
        if (typeof window !== 'undefined') {
          purgeStorage(window.localStorage);
          purgeStorage(window.sessionStorage);
        }
      } catch {
        // Non-fatal storage cleanup
      }

      try {
        const embeddingIds = [batchId, ...removedIds];
        await d.transaction(
          'rw',
          [
            d.courseBlueprints,
            d.topicMastery,
            d.lessonStudyKits,
            d.local_video_assets,
            d.video_screenshots,
            d.code_lab_files,
            d.code_lab_snapshots,
            d.code_studio_workspaces,
            d.aiEmbeddings,
            d.localAiJobQueue,
          ],
          async () => {
            await d.courseBlueprints.delete(batchId);
            await d.topicMastery.where('batchId').equals(batchId).delete();
            await d.lessonStudyKits.where('batchId').equals(batchId).delete();
            await d.local_video_assets.where('batchId').equals(batchId).delete();
            await d.video_screenshots.where('batchId').equals(batchId).delete();
            const codeFiles = await d.code_lab_files.where('batchId').equals(batchId).toArray();
            if (codeFiles.length > 0) {
              const fileIds = codeFiles.map((f) => f.id);
              await d.code_lab_snapshots.where('fileId').anyOf(fileIds).delete();
              await d.code_lab_files.where('batchId').equals(batchId).delete();
            }
            await d.code_studio_workspaces.delete(batchId);
            if (embeddingIds.length > 0) {
              await d.aiEmbeddings.where('sourceId').anyOf(embeddingIds).delete();
            }
            await d.localAiJobQueue
              .filter(
                (job) =>
                  job.kind === 'course' &&
                  job.id.startsWith('studio:') &&
                  job.id.endsWith(':' + batchId),
              )
              .delete();
          },
        );
      } catch {
        return 'Course deleted. Some locally cached course data could not be removed.';
      }
      return await confirmation ? undefined : 'Deleted locally. Cloud deletion queued. Check your connection or account and retry sync.';
    },

    updateVideoProgress: async (batchId, videoId, lastWatchedSec, isCompleted, options) => {
      const s = get();
      const videos = s.videosByBatch[batchId];
      if (!videos) return;
      const floored = Math.max(0, Math.floor(lastWatchedSec));
      const incomingWatched =
        options?.watchedSeconds !== undefined && Number.isFinite(options.watchedSeconds)
          ? Math.max(0, Math.floor(options.watchedSeconds))
          : undefined;
      const incomingDuration =
        options?.durationSec !== undefined &&
        Number.isFinite(options.durationSec) &&
        options.durationSec > 0
          ? Math.round(options.durationSec)
          : undefined;

      let changed = false;
      let finalWatchedSeconds = 0;
      let finalDurationSec = 0;

      const nextVideos = videos.map((v) => {
        if (v.id !== videoId) return v;
        const nextDone = isCompleted !== undefined ? isCompleted : v.is_completed;
        const prevWatched = v.watched_seconds ?? 0;
        const nextWatched =
          incomingWatched !== undefined ? Math.max(prevWatched, incomingWatched) : prevWatched;
        const nextDuration =
          incomingDuration !== undefined && v.duration_sec <= 0
            ? incomingDuration
            : v.duration_sec;

        finalWatchedSeconds = nextWatched;
        finalDurationSec = nextDuration;

        if (
          v.last_watched_sec === floored &&
          v.is_completed === nextDone &&
          prevWatched === nextWatched &&
          v.duration_sec === nextDuration
        ) {
          return v;
        }
        changed = true;
        if (nextDone && !v.is_completed) {
          useRetentionStore.getState().recordStudyActivity({ kind: 'lecture', amount: 1 });
        }
        return {
          ...v,
          last_watched_sec: floored,
          watched_seconds: nextWatched,
          duration_sec: nextDuration,
          is_completed: nextDone,
          completed_at: nextDone ? (v.is_completed ? v.completed_at ?? v.updated_at : new Date().toISOString()) : null,
          updated_at: new Date().toISOString(),
        };
      });

      if (!changed) return;

      // Always update in-memory Zustand state alongside snapshot persistence so 15s checkpoints
      // are never overwritten with stale `last_watched_sec` when another action persists the store.
      set((curr) => ({
        videosByBatch: { ...curr.videosByBatch, [batchId]: nextVideos },
      }));
      persistSnapshot();

      if (canSyncRemote()) {
        const patch: Partial<BatchVideo> = { last_watched_sec: floored };
        if (isCompleted !== undefined) patch.is_completed = isCompleted;
        if (incomingDuration !== undefined && finalDurationSec > 0) {
          patch.duration_sec = finalDurationSec;
        }

        void syncRemoteOp(`progress:${videoId}`, 'Save lecture progress', async () => serialize('progress:' + videoId, async () => {
          if (!get().batches[batchId] || get().ownerUserId !== s.ownerUserId) return { error: null };
          const extendedPatch: Partial<BatchVideo> = {
            ...patch,
            watched_seconds: finalWatchedSeconds,
          };
          const firstRes = await supabase
            .from('batch_videos')
            .update(extendedPatch)
            .eq('id', videoId);
          if (firstRes.error && isSchemaMigrationMissingError(firstRes.error)) {
            set({ migrationPending: true, syncState: 'migration-pending' });
            const fallbackRes = await supabase
              .from('batch_videos')
              .update(patch)
              .eq('id', videoId);
            return { error: fallbackRes.error };
          }
          return { error: firstRes.error };
        }));
      }
    },

    updateVideoDuration: async (batchId, videoId, durationSec) => {
      if (!Number.isFinite(durationSec) || durationSec <= 0) return;
      const rounded = Math.round(durationSec);
      const s = get();
      const videos = s.videosByBatch[batchId];
      if (!videos) return;
      const target = videos.find((v) => v.id === videoId);
      if (!target) return;
      if (target.duration_sec > 0 && Math.abs(target.duration_sec - rounded) <= 2) {
        return;
      }

      const now = new Date().toISOString();
      const nextVideos = videos.map((v) =>
        v.id === videoId ? { ...v, duration_sec: rounded, updated_at: now } : v,
      );
      set((curr) => ({
        videosByBatch: { ...curr.videosByBatch, [batchId]: nextVideos },
      }));
      persistSnapshot();

      if (target.local_asset_id) {
        void updateLocalVideoAssetDuration(target.local_asset_id, rounded);
      }

      if (canSyncRemote()) {
        void syncRemoteOp(`duration:${videoId}`, 'Save lecture duration', async () => {
          const res = await supabase
            .from('batch_videos')
            .update({ duration_sec: rounded })
            .eq('id', videoId);
          return { error: res.error };
        });
      }
    },

    toggleVideoComplete: async (batchId, videoId) => {
      const videos = get().videosByBatch[batchId];
      const target = videos?.find((v) => v.id === videoId);
      if (!target) return;
      await get().updateVideoProgress(
        batchId,
        videoId,
        target.last_watched_sec,
        !target.is_completed,
      );
    },

    linkVideoMaterial: async (batchId, videoId, materialId) => {
      const videos = get().videosByBatch[batchId];
      if (!videos) return;
      const nextVideos = videos.map((v) =>
        v.id === videoId
          ? {
              ...v,
              linked_material_id: materialId,
              updated_at: new Date().toISOString(),
            }
          : v,
      );
      set((s) => ({
        videosByBatch: { ...s.videosByBatch, [batchId]: nextVideos },
      }));
      persistSnapshot();

      if (!isUuidString(videoId) || (materialId != null && !isUuidString(materialId))) {
        if (pendingOpsMap.delete('link-material:' + videoId))
          set((s) => ({
            pendingSyncCount: pendingOpsMap.size,
            syncState: pendingOpsMap.size
              ? s.syncState
              : s.migrationPending
                ? 'migration-pending'
                : 'saved',
            syncError: pendingOpsMap.size ? s.syncError : null,
          }));
        return;
      }
      await syncRemoteOp(`link-material:${videoId}`, 'Link PDF material', async () => {
        const res = await supabase
          .from('batch_videos')
          .update({ linked_material_id: materialId })
          .eq('id', videoId);
        return { error: res.error };
      });
    },

    addVideoNote: async ({
      batchId,
      videoId,
      workspaceIds,
      timestampSec,
      contentMd,
      isRevisionFlagged = false,
    }) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const flooredSec = Math.max(0, Math.floor(timestampSec));

      let created: VideoNote = {
        id: makeUuid(),
        user_id: userId,
        batch_id: batchId,
        video_id: videoId,
        workspace_ids: workspaceIds,
        timestamp_sec: flooredSec,
        content_md: contentMd.trim(),
        is_revision_flagged: isRevisionFlagged,
        created_at: now,
        updated_at: now,
      };

      if (canSyncRemote() && state.ownerUserId) {
        const { data, error } = await supabase
          .from('video_notes')
          .insert({
            id: created.id,
            user_id: state.ownerUserId,
            batch_id: batchId,
            video_id: videoId,
            workspace_ids: workspaceIds,
            timestamp_sec: flooredSec,
            content_md: created.content_md,
            is_revision_flagged: isRevisionFlagged,
          })
          .select('*')
          .single();
        if (error) {
          set({
            syncState: 'error',
            syncError: `Note saved locally; cloud sync failed: ${error.message}`,
          });
        } else if (data) {
          created = data;
        }
      }

      set((s) => {
        const existing = s.notesByVideo[videoId] ?? [];
        const sorted = [...existing, created].sort((a, b) => a.timestamp_sec - b.timestamp_sec);
        return {
          notesByVideo: { ...s.notesByVideo, [videoId]: sorted },
        };
      });
      persistSnapshot();
      return created;
    },

    deleteVideoNote: async (videoId, noteId) => {
      set((s) => ({
        notesByVideo: {
          ...s.notesByVideo,
          [videoId]: (s.notesByVideo[videoId] ?? []).filter((n) => n.id !== noteId),
        },
      }));
      persistSnapshot();

      await syncRemoteOp(`delete-note:${noteId}`, 'Delete note', async () => {
        const res = await supabase.from('video_notes').delete().eq('id', noteId);
        return { error: res.error };
      });
    },

    flagToRevisionQueue: async ({
      batchId,
      videoId,
      videoTitle,
      workspaceIds,
      timestampSec,
      excerpt,
      priority = 'high',
    }) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const deepLink = buildRevisionDeepLink(batchId, videoId, timestampSec);

      let item: RevisionQueueItem = {
        id: makeUuid(),
        user_id: userId,
        workspace_ids: workspaceIds,
        source_type: 'video_note',
        title: videoTitle,
        excerpt: excerpt?.trim() || `Flagged lecture concept at ${Math.floor(timestampSec)}s`,
        deep_link: deepLink,
        priority,
        next_review_at: now,
        mastery_level: 0,
        is_resolved: false,
        created_at: now,
        updated_at: now,
      };

      if (canSyncRemote() && state.ownerUserId) {
        const { data, error } = await supabase
          .from('revision_queue')
          .insert({
            id: item.id,
            user_id: state.ownerUserId,
            workspace_ids: workspaceIds,
            source_type: 'video_note',
            title: item.title,
            excerpt: item.excerpt,
            deep_link: deepLink,
            priority,
          })
          .select('*')
          .single();
        if (error) {
          set({
            syncState: 'error',
            syncError: `Revision item saved locally; cloud sync failed: ${error.message}`,
          });
        } else if (data) {
          item = data;
        }
      }

      set((s) => ({
        revisionQueue: [item, ...s.revisionQueue],
      }));
      persistSnapshot();
      return item;
    },

    addManualRevisionItem: async ({
      title,
      excerpt,
      deepLink = '/library',
      sourceType = 'manual',
      workspaceIds,
      priority = 'high',
    }) => {
      const trimmedTitle = title.trim();
      if (!trimmedTitle) return null;

      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const safeDeepLink = deepLink.trim().startsWith('/') ? deepLink.trim() : '/library';

      let item: RevisionQueueItem = {
        id: makeUuid(),
        user_id: userId,
        workspace_ids: workspaceIds,
        source_type: sourceType,
        title: trimmedTitle,
        excerpt: excerpt?.trim() || null,
        deep_link: safeDeepLink,
        priority,
        next_review_at: now,
        mastery_level: 0,
        is_resolved: false,
        created_at: now,
        updated_at: now,
      };

      if (canSyncRemote() && state.ownerUserId) {
        let res = await supabase
          .from('revision_queue')
          .insert({
            id: item.id,
            user_id: state.ownerUserId,
            workspace_ids: workspaceIds,
            source_type: sourceType,
            title: item.title,
            excerpt: item.excerpt,
            deep_link: safeDeepLink,
            priority,
          })
          .select('*')
          .single();
        if (res.error && sourceType === 'module_recall') {
          res = await supabase
            .from('revision_queue')
            .insert({
              id: item.id,
              user_id: state.ownerUserId,
              workspace_ids: workspaceIds,
              source_type: 'manual',
              title: item.title,
              excerpt: item.excerpt,
              deep_link: safeDeepLink,
              priority,
            })
            .select('*')
            .single();
        }
        if (res.data) item = res.data;
      }

      set((s) => ({
        revisionQueue: [item, ...s.revisionQueue],
      }));
      persistSnapshot();
      return item;
    },

    reviewRevisionItem: async (itemId, rating) => {
      const prevList = get().revisionQueue;
      const target = prevList.find((item) => item.id === itemId);
      if (!target) {
        return { resolvedAllActive: false, intervalLabel: '' };
      }

      const prevActiveCount = prevList.filter((i) => !i.is_resolved).length;
      const schedule = computeNextReview(target.mastery_level, rating);
      const now = new Date().toISOString();

      const nextList = prevList.map((item) =>
        item.id === itemId
          ? {
              ...item,
              mastery_level: schedule.masteryLevel,
              next_review_at: schedule.nextReviewAt,
              is_resolved: schedule.isResolved,
              updated_at: now,
            }
          : item,
      );

      set({ revisionQueue: nextList });
      persistSnapshot();

      await syncRemoteOp(`review-rev:${itemId}`, 'Update revision review', async () => {
        const res = await supabase
          .from('revision_queue')
          .update({
            mastery_level: schedule.masteryLevel,
            next_review_at: schedule.nextReviewAt,
            is_resolved: schedule.isResolved,
          })
          .eq('id', itemId);
        return { error: res.error };
      });

      const nextActiveCount = nextList.filter((i) => !i.is_resolved).length;
      return {
        resolvedAllActive: prevActiveCount > 0 && nextActiveCount === 0,
        intervalLabel: schedule.intervalLabel,
      };
    },

    toggleResolveRevisionItem: async (itemId) => {
      const prevList = get().revisionQueue;
      const target = prevList.find((item) => item.id === itemId);
      if (!target) {
        return { isResolved: false, resolvedAllActive: false };
      }

      const prevActiveCount = prevList.filter((i) => !i.is_resolved).length;
      const nextResolved = !target.is_resolved;
      const nextMastery = nextResolved ? 5 : Math.min(target.mastery_level, 3);
      const now = new Date().toISOString();

      const nextList = prevList.map((item) =>
        item.id === itemId
          ? {
              ...item,
              is_resolved: nextResolved,
              mastery_level: nextMastery,
              updated_at: now,
            }
          : item,
      );

      set({ revisionQueue: nextList });
      persistSnapshot();

      await syncRemoteOp(`resolve-rev:${itemId}`, 'Update revision status', async () => {
        const res = await supabase
          .from('revision_queue')
          .update({
            is_resolved: nextResolved,
            mastery_level: nextMastery,
          })
          .eq('id', itemId);
        return { error: res.error };
      });

      const nextActiveCount = nextList.filter((i) => !i.is_resolved).length;
      return {
        isResolved: nextResolved,
        resolvedAllActive: prevActiveCount > 0 && nextActiveCount === 0,
      };
    },

    updateRevisionPriority: async (itemId, priority) => {
      const now = new Date().toISOString();
      set((s) => ({
        revisionQueue: s.revisionQueue.map((item) =>
          item.id === itemId ? { ...item, priority, updated_at: now } : item,
        ),
      }));
      persistSnapshot();

      await syncRemoteOp(`prio-rev:${itemId}`, 'Update revision priority', async () => {
        const res = await supabase.from('revision_queue').update({ priority }).eq('id', itemId);
        return { error: res.error };
      });
    },

    deleteRevisionItem: async (itemId) => {
      set((s) => ({
        revisionQueue: s.revisionQueue.filter((item) => item.id !== itemId),
      }));
      persistSnapshot();

      await syncRemoteOp(`del-rev:${itemId}`, 'Delete revision item', async () => {
        const res = await supabase.from('revision_queue').delete().eq('id', itemId);
        return { error: res.error };
      });
    },

    importRevisionItems: async (workspaceId, items, mode) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();

      const createdList: RevisionQueueItem[] = items
        .filter((it) => it.title.trim().length > 0)
        .map((it) => ({
          id: makeUuid(),
          user_id: userId,
          workspace_ids: [workspaceId],
          source_type: it.sourceType ?? 'manual',
          title: it.title.trim(),
          excerpt: it.excerpt?.trim() || null,
          deep_link: it.deepLink?.startsWith('/') ? it.deepLink : '/library',
          priority: it.priority,
          next_review_at: now,
          mastery_level: 0,
          is_resolved: false,
          created_at: now,
          updated_at: now,
        }));

      if (createdList.length === 0) return 0;

      const removedIds: string[] = [];
      set((s) => {
        const kept =
          mode === 'replace'
            ? s.revisionQueue.filter((existing) => {
                if (existing.workspace_ids.includes(workspaceId)) {
                  removedIds.push(existing.id);
                  return false;
                }
                return true;
              })
            : s.revisionQueue;
        return {
          revisionQueue: [...createdList, ...kept],
        };
      });
      persistSnapshot();

      if (canSyncRemote() && state.ownerUserId) {
        await syncRemoteOp(`import-rev:${workspaceId}`, 'Import revision items', async () => {
          if (mode === 'replace' && removedIds.length > 0) {
            const del = await supabase.from('revision_queue').delete().in('id', removedIds);
            if (del.error) return { error: del.error };
          }
          const ins = await supabase.from('revision_queue').insert(
            createdList.map((item) => ({
              id: item.id,
              user_id: state.ownerUserId as string,
              workspace_ids: item.workspace_ids,
              source_type: item.source_type,
              title: item.title,
              excerpt: item.excerpt,
              deep_link: item.deep_link,
              priority: item.priority,
            })),
          );
          return { error: ins.error };
        });
      }

      return createdList.length;
    },

    importBatches: async (workspaceId, items, mode) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();

      const createdBatches: Batch[] = [];
      const createdVideosMap: Record<string, BatchVideo[]> = {};

      for (const item of items) {
        const title = item.title.trim();
        if (!title) continue;
        const existing = item.appendTo ? state.batches[item.appendTo] : undefined;
        if (item.appendTo && !existing) throw Error('Course unavailable. Refresh your courses.');
        const batchId = existing?.id ?? item.studioId ?? makeUuid();
        if (!state.isDemoMode && deletedCourses.has(userId + ':' + batchId))
          throw Error('This course was deleted. Import it as a new course.');
        const offset = existing ? (state.videosByBatch[batchId]?.length ?? 0) : 0;
        const firstYt = item.lectures.find((l) => l.youtubeId)?.youtubeId ?? null;
        const batch: Batch = existing ?? {
          id: batchId,
          user_id: userId,
          workspace_ids: [workspaceId],
          playlist_id: item.playlistId ?? null,
          title,
          channel_title: item.channelTitle.trim() || 'LOCUS Study Cohort',
          thumbnail_url: firstYt ? getYouTubeThumbnail(firstYt) : null,
          linked_folder_id: null,
          created_at: now,
          updated_at: now,
        };
        const videos: BatchVideo[] = item.lectures.map((lec, idx) => ({
          id: lec.studioId ?? makeUuid(),
          user_id: userId,
          batch_id: batchId,
          source_type: 'youtube',
          youtube_id: lec.youtubeId ?? null,
          storage_path: null,
          title: lec.title.trim() || `Lecture ${idx + 1}`,
          position: idx + offset,
          original_position: idx + offset,
          duration_sec: lec.durationSec > 0 ? lec.durationSec : 0,
          last_watched_sec: 0,
          watched_seconds: 0,
          is_completed: false,
          linked_material_id: null,
          created_at: now,
          updated_at: now,
        }));
        createdBatches.push(batch);
        createdVideosMap[batchId] = videos;
      }

      if (createdBatches.length === 0) return 0;

      const removedBatchIds: string[] = [];
      if (mode === 'replace' && canSyncRemote()) {
        const retained = new Set(createdBatches.map(b => b.id));
        const pending = readDeleted();
        for (const id of state.batchOrder) {
          if (!retained.has(id) && state.batches[id]?.workspace_ids.includes(workspaceId))
            pending.add(userId + ':' + id);
        }
        localStorage.setItem(DELETED_COURSES_KEY, JSON.stringify([...pending]));
      }
      set((s) => {
        const nextBatches: Record<string, Batch> = {};
        const nextOrder: string[] = [];
        const nextVideos: Record<string, BatchVideo[]> = {};

        if (mode === 'replace') {
          for (const id of s.batchOrder) {
            const b = s.batches[id];
            if (!b) continue;
            if (b.workspace_ids.includes(workspaceId)) {
              removedBatchIds.push(id);
            } else {
              nextBatches[id] = b;
              nextOrder.push(id);
              if (s.videosByBatch[id]) nextVideos[id] = s.videosByBatch[id]!;
            }
          }
        } else {
          Object.assign(nextBatches, s.batches);
          nextOrder.push(...s.batchOrder);
          Object.assign(nextVideos, s.videosByBatch);
        }

        const newIds: string[] = [];
        for (const b of createdBatches) {
          nextBatches[b.id] = b;
          nextVideos[b.id] = [...(nextVideos[b.id] ?? []), ...(createdVideosMap[b.id] ?? [])];
          if (!nextOrder.includes(b.id)) newIds.push(b.id);
        }

        return {
          batches: nextBatches,
          batchOrder: [...newIds, ...nextOrder],
          videosByBatch: nextVideos,
        };
      });
      persistSnapshot();

      if (canSyncRemote() && state.ownerUserId) {
        const retained = new Set(createdBatches.map(b => b.id));
        for (const id of removedBatchIds) if (!retained.has(id)) void queueDelete(userId, id);
        await syncRemoteOp(`import-batches:${workspaceId}:${createdBatches[0].id}`, 'Import courses', async () => {
          for (const b of createdBatches) {
            const result = await serialize(b.id, async () => {
              if (!get().batches[b.id] || get().ownerUserId !== state.ownerUserId || deletedCourses.has(userId + ':' + b.id)) return { error: null };
              if (!state.batches[b.id]) {
                const bRes = await supabase.from('batches').upsert({
                  id: b.id,
                  user_id: state.ownerUserId as string,
                  workspace_ids: b.workspace_ids,
                  playlist_id: b.playlist_id,
                  title: b.title,
                  channel_title: b.channel_title,
                  thumbnail_url: b.thumbnail_url,
                }, { onConflict: 'id', ignoreDuplicates: true });
                if (bRes.error) return { error: bRes.error };
              }
              const vids = createdVideosMap[b.id] ?? [];
              if (vids.length > 0) {
                const rows = vids.map((v) => ({
                  id: v.id,
                  user_id: state.ownerUserId as string,
                  batch_id: b.id,
                  source_type: v.source_type,
                  youtube_id: v.youtube_id,
                  title: v.title,
                  position: v.position,
                  duration_sec: v.duration_sec,
                }));
                for (let i = 0; i < rows.length; i += 200) {
                  const vRes = await supabase.from('batch_videos').upsert(rows.slice(i, i + 200), { onConflict: 'id', ignoreDuplicates: true });
                  if (vRes.error) return { error: vRes.error };
                }
              }
              return { error: null };
            });
            if (result.error) return result;
          }
          return { error: null };
        });
      }

      return createdBatches.length;
    },

    resolveVideoPlaybackUrl: async (video) => {
      const state = get();
      const existing = state.localVideoUrls[video.id];
      if (existing) return existing;

      // 1. Check persistent IndexedDB local video asset store (B-08)
      const userId = state.ownerUserId ?? 'local-guest';
      const localRecord = video.local_asset_id
        ? ((await getLocalVideoAsset(video.local_asset_id)) ??
          (await getLocalVideoAssetForVideo(userId, video.id)))
        : await getLocalVideoAssetForVideo(userId, video.id);

      if (localRecord?.blob) {
        const objectUrl = URL.createObjectURL(localRecord.blob);
        set((s) => ({
          localVideoUrls: {
            ...s.localVideoUrls,
            [video.id]: objectUrl,
          },
        }));
        if (localRecord.durationSec > 0 && video.duration_sec <= 0) {
          void get().updateVideoDuration(video.batch_id, video.id, localRecord.durationSec);
        }
        return objectUrl;
      }

      // 2. Fall back to Supabase Storage signed URL for remote uploaded lectures
      if (
        video.source_type === 'supabase' &&
        video.storage_path &&
        isSupabaseConfigured &&
        !state.isDemoMode
      ) {
        const { data, error } = await supabase.storage
          .from('locus-media')
          .createSignedUrl(video.storage_path, 3600);
        if (error) {
          set({
            syncState: 'error',
            syncError: `Could not open video stream: ${error.message}`,
          });
          return null;
        }
        return data?.signedUrl ?? null;
      }
      return null;
    },

    toggleUpNextBatch: (batchId) => {
      set((s) => {
        const exists = s.upNextBatchIds.includes(batchId);
        return {
          upNextBatchIds: exists
            ? s.upNextBatchIds.filter((id) => id !== batchId)
            : [batchId, ...s.upNextBatchIds],
        };
      });
      persistSnapshot();
    },

    reorderUpNextBatch: (batchId, direction) => {
      set((s) => {
        const idx = s.upNextBatchIds.indexOf(batchId);
        if (idx === -1) return s;
        const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= s.upNextBatchIds.length) return s;
        const next = [...s.upNextBatchIds];
        const [moved] = next.splice(idx, 1);
        if (!moved) return s;
        next.splice(targetIdx, 0, moved);
        return { upNextBatchIds: next };
      });
      persistSnapshot();
    },

    setAutoAdvanceUpNext: (enabled) => {
      set({ autoAdvanceUpNext: enabled });
      persistSnapshot();
    },

    setBatchGoalAndObjective: (batchId, patch) => {
      set((s) => {
        const batch = s.batches[batchId];
        if (!batch) return s;
        return {
          batches: {
            ...s.batches,
            [batchId]: {
              ...batch,
              ...(patch.objective !== undefined ? { objective: patch.objective } : {}),
              ...(patch.target_date !== undefined ? { target_date: patch.target_date } : {}),
              ...(patch.instructor_note !== undefined
                ? { instructor_note: patch.instructor_note }
                : {}),
              ...(patch.description !== undefined ? { description: patch.description } : {}),
              ...(patch.difficulty !== undefined ? { difficulty: patch.difficulty } : {}),
              ...(patch.expected_outcomes !== undefined
                ? { expected_outcomes: patch.expected_outcomes }
                : {}),
              ...(patch.thumbnail_url !== undefined
                ? { thumbnail_url: patch.thumbnail_url }
                : {}),
              updated_at: new Date().toISOString(),
            },
          },
        };
      });
      persistSnapshot();

      if (canSyncRemote()) {
        void syncRemoteOp(
          `batch-goal:${batchId}`,
          'Save course objective & target date',
          async () => {
            const res = await supabase.from('batches').update(patch).eq('id', batchId);
            return { error: res.error };
          },
        );
      }
    },

    touchBatchLastAccessed: (batchId) => {
      const now = new Date().toISOString();
      set((s) => {
        const batch = s.batches[batchId];
        if (!batch) return s;
        return {
          batches: {
            ...s.batches,
            [batchId]: {
              ...batch,
              last_accessed_at: now,
            },
          },
        };
      });
      persistSnapshot();
      if(canSyncRemote() && get().batches[batchId]) {
        void syncRemoteOp('access:'+batchId,'Save course activity',async()=>{
          const {error}=await supabase.from('batches').update({last_accessed_at:now}).eq('id',batchId);
          return {error};
        });
      }
    },

    setBatchCurriculum: (batchId, payload) => {
      set((s) => {
        const batch = s.batches[batchId];
        if (!batch) return s;
        const videos = s.videosByBatch[batchId] ?? [];
        const tags = payload.tagsByVideoId ?? {};
        const now = new Date().toISOString();

        const normalizedModules = reconcileCurriculum(
          batchId,
          '',
          payload.modules,
          [],
        ).normalizedModules;

        const taggedVideos = videos.map((v) => ({
          ...v,
          skipped: payload.skippedByVideoId?.[v.id] ?? v.skipped,
          duration_sec: payload.durations?.[v.id] ?? v.duration_sec,
          title: payload.titlesByVideoId?.[v.id] ?? v.title,
          ...(tags[v.id] ? { tag: tags[v.id] } : {}),
          updated_at: now,
        }));
        const canonicalVideos = applyCanonicalPositionsToVideos(
          normalizedModules,
          taggedVideos,
        );

        return {
          batches: {
            ...s.batches,
            [batchId]: {
              ...batch,
              ...(payload.objective !== undefined ? { objective: payload.objective } : {}),
              ...(payload.targetDateIso !== undefined
                ? { target_date: payload.targetDateIso }
                : {}),
              title: payload.title ?? batch.title,
              modules: normalizedModules,
              updated_at: now,
            },
          },
          videosByBatch: {
            ...s.videosByBatch,
            [batchId]: canonicalVideos,
          },
        };
      });
      persistSnapshot();

      if (canSyncRemote()) {
        const patch: Partial<Batch> = {};
        if (payload.title) patch.title = payload.title;
        if (payload.objective !== undefined) patch.objective = payload.objective;
        if (payload.targetDateIso !== undefined) patch.target_date = payload.targetDateIso;
        if (Object.keys(patch).length > 0) {
          void syncRemoteOp(`curriculum-goal:${batchId}`, 'Save course metadata', async () => {
            const res = await supabase.from('batches').update(patch).eq('id', batchId);
            return { error: res.error };
          });
        }
      }
      syncBatchModulesAndPositions(batchId);
    },

    addModuleToBatch: (batchId, title) => {
      const clean = title.trim();
      if (!clean) return null;
      const s0 = get();
      const batch = s0.batches[batchId];
      if (!batch) return null;
      const videos = s0.videosByBatch[batchId] ?? [];
      const existingModules = batch.modules ?? [];
      const created: BatchModule = {
        id: makeUuid(),
        title: clean,
        recallPrompts: [],
        videoIds: [],
      };
      // If this is the first explicit module, materialize a starter module holding existing videos
      const nextModules: BatchModule[] =
        existingModules.length === 0 && videos.length > 0
          ? [
              {
                id: makeUuid(),
                title: 'Module 1: Core Lectures',
                recallPrompts: [],
                videoIds: getCanonicalOrderedVideos(null, videos).map((v) => v.id),
              },
              created,
            ]
          : [...existingModules, created];

      set((s) => ({
        batches: {
          ...s.batches,
          [batchId]: {
            ...batch,
            modules: nextModules,
            updated_at: new Date().toISOString(),
          },
        },
        videosByBatch: {
          ...s.videosByBatch,
          [batchId]: applyCanonicalPositionsToVideos(
            nextModules,
            s.videosByBatch[batchId] ?? [],
          ),
        },
      }));
      persistSnapshot();
      syncBatchModulesAndPositions(batchId);
      return created;
    },

    renameModuleInBatch: (batchId, moduleId, title) => {
      const clean = title.trim();
      if (!clean) return;
      get().updateModuleInBatch(batchId, moduleId, { title: clean });
    },

    updateModuleInBatch: (batchId, moduleId, patch) => {
      set((s) => {
        const batch = s.batches[batchId];
        if (!batch) return s;
        const videos = s.videosByBatch[batchId] ?? [];
        const baseModules: BatchModule[] =
          batch.modules && batch.modules.length > 0
            ? batch.modules
            : moduleId === '__default__'
              ? [
                  {
                    id: makeUuid(),
                    title: 'Course Syllabus',
                    recallPrompts: [],
                    videoIds: getCanonicalOrderedVideos(null, videos).map((v) => v.id),
                  },
                ]
              : [];
        if (baseModules.length === 0) return s;

        const targetId =
          moduleId === '__default__' && (!batch.modules || batch.modules.length === 0)
            ? baseModules[0]!.id
            : moduleId;

        const nextModules = baseModules.map((m) => {
          if (m.id !== targetId) return m;
          return {
            ...m,
            ...(patch.title !== undefined && patch.title.trim()
              ? { title: patch.title.trim() }
              : {}),
            ...(patch.summary !== undefined
              ? { summary: patch.summary.trim() || undefined }
              : {}),
            ...(patch.objective !== undefined
              ? { objective: patch.objective.trim() || undefined }
              : {}),
            ...(patch.prerequisites !== undefined
              ? {
                  prerequisites: patch.prerequisites.map((p) => p.trim()).filter(Boolean),
                }
              : {}),
            ...(patch.recallPrompts !== undefined
              ? {
                  recallPrompts: patch.recallPrompts.map((p) => p.trim()).filter(Boolean),
                }
              : {}),
            ...(patch.mastered !== undefined ? { mastered: Boolean(patch.mastered) } : {}),
          };
        });

        return {
          batches: {
            ...s.batches,
            [batchId]: {
              ...batch,
              modules: nextModules,
              updated_at: new Date().toISOString(),
            },
          },
        };
      });
      persistSnapshot();
      syncBatchModulesAndPositions(batchId);
    },

    toggleModuleMastered: (batchId, moduleId) => {
      const batch = get().batches[batchId];
      if (!batch) return;
      const existing = batch.modules?.find((m) => m.id === moduleId);
      const nextMastered = existing ? !existing.mastered : true;
      get().updateModuleInBatch(batchId, moduleId, { mastered: nextMastered });
    },

    recordCodingPracticeSeconds: (batchId, deltaSeconds) => {
      const safeDelta = Math.round(deltaSeconds);
      if (!batchId || !Number.isFinite(safeDelta) || safeDelta <= 0) return;
      set((s) => ({
        codingPracticeByBatch: {
          ...s.codingPracticeByBatch,
          [batchId]: (s.codingPracticeByBatch[batchId] ?? 0) + safeDelta,
        },
      }));
      persistSnapshot();
    },

    reorderModulesInBatch: (batchId, fromIndex, toIndex) => {
      set((s) => {
        const batch = s.batches[batchId];
        if (!batch || !batch.modules || batch.modules.length < 2) return s;
        const nextModules = reorderModulesList(batch.modules, fromIndex, toIndex);
        const nextVideos = applyCanonicalPositionsToVideos(
          nextModules,
          s.videosByBatch[batchId] ?? [],
        );
        return {
          batches: {
            ...s.batches,
            [batchId]: {
              ...batch,
              modules: nextModules,
              updated_at: new Date().toISOString(),
            },
          },
          videosByBatch: {
            ...s.videosByBatch,
            [batchId]: nextVideos,
          },
        };
      });
      persistSnapshot();
      syncBatchModulesAndPositions(batchId);
    },

    moveVideoToModule: (batchId, videoId, targetModuleId, targetIndex) => {
      set((s) => {
        const batch = s.batches[batchId];
        const videos = s.videosByBatch[batchId] ?? [];
        if (!batch || videos.length === 0) return s;

        let workingModules: BatchModule[] = batch.modules ? [...batch.modules] : [];
        let resolvedTargetModuleId = targetModuleId;

        // Materialize a single real module if user reorders lectures inside default syllabus (B-20)
        if (workingModules.length === 0) {
          const defaultId = makeUuid();
          workingModules = [
            {
              id: defaultId,
              title: 'Course Syllabus',
              recallPrompts: [],
              videoIds: getCanonicalOrderedVideos(null, videos).map((v) => v.id),
            },
          ];
          if (targetModuleId === '__default__') {
            resolvedTargetModuleId = defaultId;
          }
        } else {
          // Ensure any previously unassigned videos are attached to the last module before reordering
          const assigned = new Set(workingModules.flatMap((m) => m.videoIds));
          const extras = videos.filter((v) => !assigned.has(v.id)).map((v) => v.id);
          if (extras.length > 0) {
            const lastIdx = workingModules.length - 1;
            workingModules[lastIdx] = {
              ...workingModules[lastIdx]!,
              videoIds: [...workingModules[lastIdx]!.videoIds, ...extras],
            };
          }
        }

        const nextModules = reorderVideoAcrossModules(
          workingModules,
          videoId,
          resolvedTargetModuleId,
          targetIndex,
        );
        const nextVideos = applyCanonicalPositionsToVideos(nextModules, videos);

        return {
          batches: {
            ...s.batches,
            [batchId]: {
              ...batch,
              modules: nextModules,
              updated_at: new Date().toISOString(),
            },
          },
          videosByBatch: {
            ...s.videosByBatch,
            [batchId]: nextVideos,
          },
        };
      });
      persistSnapshot();
      syncBatchModulesAndPositions(batchId);
    },

    resetBatchOrder: (batchId) => {
      set((s) => {
        const batch = s.batches[batchId];
        const videos = s.videosByBatch[batchId] ?? [];
        if (!batch || videos.length === 0) return s;

        const restoredVideos = [...videos]
          .sort(
            (a, b) => (a.original_position ?? a.position) - (b.original_position ?? b.position),
          )
          .map((v, idx) => ({
            ...v,
            position: idx,
            updated_at: new Date().toISOString(),
          }));

        const rankById = new Map(restoredVideos.map((v, idx) => [v.id, idx]));
        const nextModules = batch.modules
          ? batch.modules.map((m) => ({
              ...m,
              videoIds: [...m.videoIds].sort(
                (a, b) => (rankById.get(a) ?? 9999) - (rankById.get(b) ?? 9999),
              ),
            }))
          : null;

        return {
          batches: {
            ...s.batches,
            [batchId]: {
              ...batch,
              modules: nextModules,
              updated_at: new Date().toISOString(),
            },
          },
          videosByBatch: {
            ...s.videosByBatch,
            [batchId]: restoredVideos,
          },
        };
      });
      persistSnapshot();
      syncBatchModulesAndPositions(batchId);
    },

    toggleVideoSkipped: (batchId, videoId) => {
      let nextSkipped = false;
      set((s) => {
        const videos = s.videosByBatch[batchId];
        if (!videos) return s;
        const now = new Date().toISOString();
        return {
          videosByBatch: {
            ...s.videosByBatch,
            [batchId]: videos.map((v) => {
              if (v.id !== videoId) return v;
              nextSkipped = !v.skipped;
              return { ...v, skipped: nextSkipped, updated_at: now };
            }),
          },
        };
      });
      persistSnapshot();

      if (canSyncRemote()) {
        void syncRemoteOp(`skip:${videoId}`, 'Update skipped lecture', async () => {
          const res = await supabase
            .from('batch_videos')
            .update({ skipped: nextSkipped })
            .eq('id', videoId);
          return { error: res.error };
        });
      }
    },

    setVideoTag: (batchId, videoId, tag) => {
      set((s) => {
        const videos = s.videosByBatch[batchId];
        if (!videos) return s;
        const now = new Date().toISOString();
        return {
          videosByBatch: {
            ...s.videosByBatch,
            [batchId]: videos.map((v) =>
              v.id === videoId ? { ...v, tag, updated_at: now } : v,
            ),
          },
        };
      });
      persistSnapshot();

      if (canSyncRemote()) {
        void syncRemoteOp(`tag:${videoId}`, 'Update lecture tag', async () => {
          const res = await supabase.from('batch_videos').update({ tag }).eq('id', videoId);
          return { error: res.error };
        });
      }
    },

    saveMicroRecall: async (moduleKeyOrOptions, answerArg, confidenceArg) => {
      const state = get();
      const now = new Date().toISOString();
      let batchId = '';
      let moduleId = '';
      let moduleTitle = 'Module';
      let prompt = '';
      let answer = '';
      let confidence = 3;
      let forceRevision = false;
      let explicitWsIds: string[] | undefined;

      if (typeof moduleKeyOrOptions === 'string') {
        const [bPart, ...rest] = moduleKeyOrOptions.split(':');
        batchId = bPart ?? '';
        moduleId = rest.join(':') || '__default__';
        answer = (answerArg ?? '').trim();
        confidence = Math.max(1, Math.min(5, Math.round(confidenceArg ?? 3)));
      } else {
        batchId = moduleKeyOrOptions.batchId;
        moduleId = moduleKeyOrOptions.moduleId;
        moduleTitle = moduleKeyOrOptions.moduleTitle?.trim() || 'Module';
        prompt = moduleKeyOrOptions.prompt?.trim() || '';
        answer = moduleKeyOrOptions.answer.trim();
        confidence = Math.max(1, Math.min(5, Math.round(moduleKeyOrOptions.confidence)));
        forceRevision = Boolean(moduleKeyOrOptions.forceRevision);
        explicitWsIds = moduleKeyOrOptions.workspaceIds;
      }

      const recallKey = `${batchId}:${moduleId}`;
      const batch = state.batches[batchId];
      const existingRecall = state.microRecallByModule[recallKey];
      const wsIds =
        explicitWsIds && explicitWsIds.length > 0
          ? explicitWsIds
          : batch && batch.workspace_ids.length > 0
            ? batch.workspace_ids
            : ['ws-exam'];

      const modDef = batch?.modules?.find((m) => m.id === moduleId);
      if (modDef?.title) moduleTitle = modDef.title;
      const orderedVideos = getCanonicalOrderedVideos(
        batch?.modules,
        state.videosByBatch[batchId] ?? [],
      );
      const anchorVideo =
        orderedVideos.find((v) => modDef?.videoIds.includes(v.id)) ?? orderedVideos[0] ?? null;

      // 1. Upsert linked course note on the module's anchor lecture so recall lives in Notes (B-12)
      let linkedNoteId = existingRecall?.linkedNoteId ?? null;
      if (anchorVideo && answer) {
        const noteBody = `[Micro-Recall · ${moduleTitle} · Confidence ${confidence}/5] ${
          prompt ? `${prompt} — ` : ''
        }${answer}`;
        const existingNotes = state.notesByVideo[anchorVideo.id] ?? [];
        const existingNote = linkedNoteId
          ? existingNotes.find((n) => n.id === linkedNoteId)
          : undefined;

        if (existingNote) {
          const updatedNote: VideoNote = {
            ...existingNote,
            content_md: noteBody,
            is_revision_flagged: confidence <= 3 || forceRevision,
            updated_at: now,
          };
          set((s) => ({
            notesByVideo: {
              ...s.notesByVideo,
              [anchorVideo.id]: (s.notesByVideo[anchorVideo.id] ?? []).map((n) =>
                n.id === existingNote.id ? updatedNote : n,
              ),
            },
          }));
          if (canSyncRemote()) {
            void syncRemoteOp(
              `recall-note:${existingNote.id}`,
              'Update micro-recall note',
              async () => {
                const res = await supabase
                  .from('video_notes')
                  .update({
                    content_md: noteBody,
                    is_revision_flagged: updatedNote.is_revision_flagged,
                  })
                  .eq('id', existingNote.id);
                return { error: res.error };
              },
            );
          }
        } else {
          const createdNote = await get().addVideoNote({
            batchId,
            videoId: anchorVideo.id,
            workspaceIds: wsIds,
            timestampSec: 0,
            contentMd: noteBody,
            isRevisionFlagged: confidence <= 3 || forceRevision,
          });
          linkedNoteId = createdNote.id;
        }
      }

      // 2. Auto-queue deduplicated Revision Queue item when confidence <= 3 or explicit Send to Revision (B-12)
      const shouldQueueRevision = Boolean(answer) && (confidence <= 3 || forceRevision);
      let revisionItemId = existingRecall?.revisionItemId ?? null;
      let queuedForRevision = false;

      if (shouldQueueRevision && batch) {
        const deepLink = anchorVideo
          ? buildRevisionDeepLink(batchId, anchorVideo.id, 0)
          : `/batches/${encodeURIComponent(batchId)}`;
        const revTitle = `${batch.title} · ${moduleTitle} (Recall ${confidence}/5)`;
        const revExcerpt = prompt ? `${prompt} — ${answer}` : answer;
        const revPriority: PriorityLevel = confidence <= 2 ? 'critical' : 'high';

        const currentQueue = get().revisionQueue;
        const existingItem =
          (revisionItemId ? currentQueue.find((r) => r.id === revisionItemId) : undefined) ??
          currentQueue.find(
            (r) =>
              r.deep_link === deepLink &&
              r.title.includes(moduleTitle) &&
              (r.source_type === 'module_recall' || r.title.includes('(Recall')),
          );

        if (existingItem) {
          revisionItemId = existingItem.id;
          queuedForRevision = true;
          set((s) => ({
            revisionQueue: s.revisionQueue.map((item) =>
              item.id === existingItem.id
                ? {
                    ...item,
                    title: revTitle,
                    excerpt: revExcerpt,
                    priority: revPriority,
                    is_resolved: false,
                    next_review_at: now,
                    updated_at: now,
                  }
                : item,
            ),
          }));
          if (canSyncRemote()) {
            void syncRemoteOp(
              `recall-rev:${existingItem.id}`,
              'Update micro-recall revision item',
              async () => {
                const res = await supabase
                  .from('revision_queue')
                  .update({
                    title: revTitle,
                    excerpt: revExcerpt,
                    priority: revPriority,
                    is_resolved: false,
                    next_review_at: now,
                  })
                  .eq('id', existingItem.id);
                return { error: res.error };
              },
            );
          }
        } else {
          const added = await get().addManualRevisionItem({
            title: revTitle,
            excerpt: revExcerpt,
            deepLink,
            sourceType: 'module_recall',
            workspaceIds: wsIds,
            priority: revPriority,
          });
          if (added) {
            revisionItemId = added.id;
            queuedForRevision = true;
          }
        }
      }

      const entry: MicroRecallEntry = {
        answer,
        confidence,
        prompt: prompt || undefined,
        linkedNoteId,
        revisionItemId,
        updatedAt: now,
      };

      set((s) => ({
        microRecallByModule: {
          ...s.microRecallByModule,
          [recallKey]: entry,
        },
      }));
      persistSnapshot();

      // 3. Persist to Supabase `batch_module_recalls` (graceful fallback if migration 005 not pushed yet)
      if (canSyncRemote() && state.ownerUserId && isUuidString(batchId)) {
        const ownerId = state.ownerUserId;
        void syncRemoteOp(`recall:${recallKey}`, 'Save module micro-recall', async () => {
          const res = await supabase.from('batch_module_recalls').upsert(
            {
              user_id: ownerId,
              batch_id: batchId,
              module_id: moduleId,
              prompt: prompt || null,
              answer,
              confidence,
              linked_note_id: linkedNoteId && isUuidString(linkedNoteId) ? linkedNoteId : null,
              revision_item_id:
                revisionItemId && isUuidString(revisionItemId) ? revisionItemId : null,
            },
            { onConflict: 'user_id,batch_id,module_id' },
          );
          return { error: res.error };
        });
      }

      return {
        entry,
        linkedNoteId,
        revisionItemId,
        queuedForRevision,
      };
    },

    syncBatchToPlanner: (batchId, workspaceId, options) => {
      const state = get();
      const batch = state.batches[batchId];
      if (!batch) return { added: 0, updated: 0, removed: 0 };
      const videos = (state.videosByBatch[batchId] ?? []).filter(
        (v) => !options?.ids || options.ids.has(v.id),
      );
      const stats = computeCourseCompletionStats(videos);
      const targetIso =
        batch.target_date ?? new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
      const velocity = computeRecentCompletionVelocity(videos);
      const pacing = computeTargetDatePacing(
        stats.remainingCount,
        stats.remainingDurationSec,
        targetIso,
        new Date(),
        velocity,
      );

      const sched = useScheduleStore.getState();
      if (pacing.remainingLectures === 0) {
        return sched.upsertBatchGeneratedBlocks(batchId, []);
      }

      const daysCount = Math.max(
        1,
        Math.min(5, pacing.daysRemaining, pacing.remainingLectures),
      );
      const planned = buildPlannerStudyBlocksForBatch({
        batchId,
        courseTitle: batch.title,
        lecturesPerDay: pacing.lecturesPerDay,
        minsPerDay: Math.min(options?.budget ?? 180, pacing.minsPerDay),
        daysCount,
        existingBlocks: sched.blocks,
      });

      const resolvedWorkspaceId = workspaceId ?? batch.workspace_ids[0] ?? null;

      return sched.upsertBatchGeneratedBlocks(
        batchId,
        planned.map((blk) => ({
          title: blk.title,
          workspaceId: resolvedWorkspaceId,
          subjectTag: 'Batchify',
          recurrence: 'one-time' as const,
          date: blk.dateIso,
          daysOfWeek: [],
          startTime: blk.startTime,
          endTime: blk.endTime,
          linkedCountdownId: null,
          alarmChime: true,
          autoEnterStudyMode: true,
          sourceType: 'batchify' as const,
          sourceBatchId: batchId,
          sourceKey: blk.sourceKey,
        })),
      );
    },
  };
});

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    const state = useBatchStore.getState();
    if (state.pendingSyncCount || state.syncState === 'offline') void state.retryPendingSync();
  });
}
