import { create } from 'zustand';
import {
  deleteVideoScreenshotRecord,
  listVideoScreenshotsForUser,
  saveVideoScreenshot,
  updateVideoScreenshotRecord,
  type VideoScreenshotRecord,
} from '@/lib/dexie';
import {
  formatCaptureTimestamp,
  sanitizeVideoFolderName,
} from '@/features/video-screenshots/screenshotUtils';
import { useLibraryStore } from '@/stores/useLibraryStore';
import type { Folder } from '@/types/database';

export interface PendingTutorFrameHandoff {
  id: string;
  videoId: string;
  batchId: string;
  timestampSeconds: number;
  timestampLabel: string;
  caption: string;
  blob: Blob;
  promptHint?: string;
}

interface VideoScreenshotsState {
  screenshots: VideoScreenshotRecord[];
  loadedUserId: string | null;
  pendingTutorFrame: PendingTutorFrameHandoff | null;

  loadScreenshots: (userId: string) => Promise<void>;
  ensureVideoLibraryFolder: (params: {
    videoTitle: string;
    workspaceIds: string[];
  }) => Promise<Folder | null>;
  addScreenshot: (params: {
    userId: string;
    workspaceId: string;
    workspaceIds: string[];
    batchId: string;
    batchName: string;
    videoId: string;
    videoTitle: string;
    timestampSeconds: number;
    imageBlob: Blob;
    caption?: string;
    tags?: string[];
  }) => Promise<VideoScreenshotRecord>;
  updateCaption: (id: string, caption: string) => Promise<void>;
  togglePin: (id: string) => Promise<void>;
  deleteScreenshot: (id: string) => Promise<void>;
  queueFrameForAiTutor: (handoff: PendingTutorFrameHandoff) => void;
  consumePendingTutorFrame: () => PendingTutorFrameHandoff | null;
}

function makeScreenshotId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useVideoScreenshotsStore = create<VideoScreenshotsState>(
  (set, get) => ({
    screenshots: [],
    loadedUserId: null,
    pendingTutorFrame: null,

    loadScreenshots: async (userId) => {
      const safeUser = userId || 'local-user';
      try {
        const rows = await listVideoScreenshotsForUser(safeUser);
        set({ screenshots: rows, loadedUserId: safeUser });
      } catch {
        set({ screenshots: [], loadedUserId: safeUser });
      }
    },

    ensureVideoLibraryFolder: async ({ videoTitle, workspaceIds }) => {
      const folderName = sanitizeVideoFolderName(videoTitle);
      const lib = useLibraryStore.getState();
      const existing = Object.values(lib.foldersById).find(
        (f) => f.name.trim().toLowerCase() === folderName.toLowerCase(),
      );
      if (existing) return existing;

      const safeWs = workspaceIds.length > 0 ? workspaceIds : ['ws-exam'];
      return lib.createFolder({
        name: folderName,
        parentId: null,
        workspaceIds: safeWs,
        color: '#8B5CF6',
      });
    },

    addScreenshot: async ({
      userId,
      workspaceId,
      workspaceIds,
      batchId,
      batchName,
      videoId,
      videoTitle,
      timestampSeconds,
      imageBlob,
      caption = '',
      tags = [],
    }) => {
      const safeUser = userId || 'local-user';
      const safeSec = Math.max(0, Math.floor(timestampSeconds));
      const folderName = sanitizeVideoFolderName(videoTitle);
      const record: VideoScreenshotRecord = {
        id: makeScreenshotId(),
        userId: safeUser,
        workspaceId: workspaceId || workspaceIds[0] || 'ws-exam',
        batchId,
        batchName: batchName || 'Batchify Course',
        videoId,
        videoTitle,
        folderName,
        timestampSeconds: safeSec,
        timestampLabel: formatCaptureTimestamp(safeSec),
        imageBlob,
        caption: caption.trim(),
        tags,
        pinned: false,
        createdAt: Date.now(),
      };

      // Persist strictly locally in Dexie.js IndexedDB (ZERO Supabase Storage uploads)
      await saveVideoScreenshot(record);
      set((prev) => ({
        screenshots: [record, ...prev.screenshots.filter((s) => s.id !== record.id)],
        loadedUserId: safeUser,
      }));

      // Auto-create matching `[Video Name]` folder in LOCUS Library
      void get().ensureVideoLibraryFolder({
        videoTitle: folderName,
        workspaceIds: workspaceIds.length > 0 ? workspaceIds : [record.workspaceId],
      });

      return record;
    },

    updateCaption: async (id, caption) => {
      const trimmed = caption.trim();
      await updateVideoScreenshotRecord(id, { caption: trimmed });
      set((prev) => ({
        screenshots: prev.screenshots.map((s) =>
          s.id === id ? { ...s, caption: trimmed } : s,
        ),
      }));
    },

    togglePin: async (id) => {
      const current = get().screenshots.find((s) => s.id === id);
      if (!current) return;
      const nextPinned = !current.pinned;
      await updateVideoScreenshotRecord(id, { pinned: nextPinned });
      set((prev) => ({
        screenshots: prev.screenshots.map((s) =>
          s.id === id ? { ...s, pinned: nextPinned } : s,
        ),
      }));
    },

    deleteScreenshot: async (id) => {
      await deleteVideoScreenshotRecord(id);
      set((prev) => ({
        screenshots: prev.screenshots.filter((s) => s.id !== id),
      }));
    },

    queueFrameForAiTutor: (handoff) => {
      set({ pendingTutorFrame: handoff });
    },

    consumePendingTutorFrame: () => {
      const current = get().pendingTutorFrame;
      if (current) {
        set({ pendingTutorFrame: null });
      }
      return current;
    },
  }),
);
