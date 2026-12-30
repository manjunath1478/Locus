import { getCanonicalOrderedVideos } from '@/lib/batchifyEngine';
import { getStickyStorageKeys, dispatchStickyWallChange, type StickyPaperColor, type WallStickyNote } from '@/features/sticky-walls/stickyWallUtils';
import { playgroundDb } from '@/features/ai-playground/playgroundDb';
import { makePlaygroundUuid } from '@/features/ai-playground/playgroundDb';
import type { Project } from '@/features/ai-playground/types';
import {
  getToolCollection,
  listToolCollectionsForWorkspace,
  offlineDb,
  saveToolCollection,
} from '@/lib/dexie';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { computeHabitStreaks } from '@/lib/habitUtils';
import { AMBIENT_PRESETS, type AmbientChannelId } from '@/lib/musicUtils';
import { stripNoteMetaHeader } from '@/lib/noteStudioUtils';
import { safeJsonParse } from '@/lib/utils';
import {
  classifyActionRisk,
  isDuplicateRecentMutation,
  markMutationExecuted,
  recordExecutedActionBatch,
  undoLastRecordedAction,
  type LumiRiskTier,
} from '@/lib/lumi/actionMemory';
import { findBestEntityMatch } from '@/lib/lumi/fuzzyMatch';
import { emitLumiBridge, highlightLumiTarget } from '@/lib/lumi/lumiDomBridge';
import { getUnifiedLanguageMeta } from '@/lib/code-studio/engineRouter';
import {
  addMinutesToHHMM,
  normalizePlannerDateInput,
  normalizePlannerTimeInput,
  saveToFlashcards,
  saveToLibraryNote,
  saveToPlannerBlock,
  saveToRevision,
  saveToStickyWall,
  saveToTasks,
} from '@/lib/ai/saveToLocusTools';
import { getToolCollectionRecord, removeToolCollectionRecord, saveToolCollectionRecord } from '@/lib/toolCollections';
import { useCodeStudioStore } from '@/stores/useCodeStudioStore';
import { prepareRoute } from '@/lib/lumi/navigation';
import {
  LUMI_ACCESSORIES,
  LUMI_ARCHETYPES,
  LUMI_AURA_PALETTES,
  LUMI_PERSONALITIES,
  LUMI_VOICE_LANGUAGES,
  useLumiPreferencesStore,
} from '@/stores/lumiPreferencesStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import type { PriorityLevel } from '@/types/database';

export type LumiModuleId =
  | 'navigation'
  | 'batchify'
  | 'player'
  | 'tasks'
  | 'planner'
  | 'habits'
  | 'focus'
  | 'sticky'
  | 'library'
  | 'revision'
  | 'flashcards'
  | 'quizzes'
  | 'code'
  | 'mindmap'
  | 'ai'
  | 'settings'
  | 'lumi';

export interface LumiExecutionContext {
  navigate: (href: string) => Promise<void> | void;
  workspaceId: string;
  userId: string;
}

export interface LumiActionExecutionResult {
  ok: boolean;
  message: string;
  targetPath?: string;
  highlightId?: string;
  entityId?: string;
  snapshot?: unknown;
  data?: Record<string, unknown>;
}

export interface LumiActionDefinition<TParams = Record<string, unknown>> {
  id: string;
  module: LumiModuleId;
  label: string;
  destructive?: boolean;
  requiresConfirm?: boolean;
  execute: (params: TParams, ctx: LumiExecutionContext) => Promise<LumiActionExecutionResult>;
  verify: (result: LumiActionExecutionResult, ctx: LumiExecutionContext) => Promise<boolean>;
  undo?: (snapshot: unknown, ctx: LumiExecutionContext) => Promise<void>;
}

export interface PlannedLumiAction {
  actionId: string;
  params: Record<string, unknown>;
  label?: string;
}

export type ActionStepStatus = 'pending' | 'running' | 'verified' | 'failed' | 'needs_confirm';

export interface ActionFeedStep {
  id: string;
  actionId: string;
  label: string;
  status: ActionStepStatus;
  detail?: string;
  targetPath?: string;
  highlightId?: string;
}

export interface ExecutedBatchReport {
  steps: ActionFeedStep[];
  allVerified: boolean;
  riskTier?: LumiRiskTier;
  partialFailureSummary?: string;
  skippedDuplicateCount?: number;
  pendingConfirmAction?: PlannedLumiAction;
  pendingConfirmSummary?: string;
  pendingRemainingActions?: PlannedLumiAction[];
  mutatedSummary?: string;
  viewRoute?: string;
  highlightId?: string;
  undoAll?: () => Promise<void>;
}

const VALID_ROUTE_MAP: Record<string, string> = {
  dashboard: '/',
  home: '/',
  '/': '/',
  '/dashboard': '/',
  batches: '/batches',
  batchify: '/batches',
  '/batches': '/batches',
  tasks: '/tasks',
  '/tasks': '/tasks',
  planner: '/planner',
  calendar: '/planner',
  schedule: '/planner',
  '/planner': '/planner',
  habits: '/habits',
  '/habits': '/habits',
  focus: '/focus',
  timer: '/focus',
  pomodoro: '/focus',
  '/focus': '/focus',
  study: '/study',
  'study mode': '/study',
  '/study': '/study',
  '/study-mode': '/study-mode',
  sticky: '/sticky-walls',
  'sticky walls': '/sticky-walls',
  '/sticky-walls': '/sticky-walls',
  library: '/library',
  notes: '/library',
  '/library': '/library',
  revision: '/revision',
  'revision queue': '/revision',
  '/revision': '/revision',
  code: '/code-studio',
  'code studio': '/code-studio',
  '/code': '/code-studio',
  '/code-studio': '/code-studio',
  ai: '/ai-studio',
  'ai studio': '/ai-studio',
  '/ai': '/ai-studio',
  '/ai-studio': '/ai-studio',
  analytics: '/analytics',
  '/analytics': '/analytics',
  music: '/music',
  '/music': '/music',
  tools: '/tools',
  '/tools': '/tools',
  flashcards: '/tools?tool=flashcards',
  whiteboard: '/tools?tool=whiteboard',
  formulas: '/tools?tool=formulas',
  goals: '/tools?tool=goals',
  mindmap: '/tools?tool=mindmaps',
  'mind map': '/tools?tool=mindmaps',
  mindmaps: '/tools?tool=mindmaps',
  quizzes: '/tools?tool=quizzes',
  settings: '/settings',
  '/settings': '/settings',
  notifications: '/notifications',
  '/notifications': '/notifications',
  standby: '/standby',
  '/standby': '/standby',
};

function resolveActiveWorkspace(ctx: LumiExecutionContext): string {
  const ws = ctx.workspaceId;
  if (ws && ws !== 'all') return ws;
  const order = useWorkspaceStore.getState().workspaceOrder;
  return order[0] || 'ws-exam';
}

function normalizeRouteTarget(raw: string): string | null {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (Object.hasOwn(VALID_ROUTE_MAP, lower)) {
    return VALID_ROUTE_MAP[lower];
  }
  if (
    /^\/(batches|library|planner|tasks|habits|focus|study|study-mode|sticky-walls|revision|code-studio|ai-studio|analytics|music|tools|settings|standby)(?:\/[\w-]+(?:\/(?:overview|roadmap|studio))?)?(?:\?[^#\s]+)?(?:#[\w-]+)?$/.test(
      trimmed,
    )
  ) {
    return trimmed;
  }
  return null;
}

function waitFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 16);
    }
  });
}

function parseDueAtParam(rawDue?: unknown): string | null {
  if (typeof rawDue !== 'string' || !rawDue.trim()) return null;
  const s = rawDue.trim().toLowerCase();
  const now = new Date();
  if (s === 'today') {
    now.setHours(21, 0, 0, 0);
    return now.toISOString();
  }
  if (s === 'tomorrow') {
    now.setDate(now.getDate() + 1);
    now.setHours(18, 0, 0, 0);
    return now.toISOString();
  }
  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const wdIdx = weekdays.indexOf(s);
  if (wdIdx >= 0) {
    const delta = (wdIdx - now.getDay() + 7) % 7 || 7;
    now.setDate(now.getDate() + delta);
    now.setHours(18, 0, 0, 0);
    return now.toISOString();
  }
  const parsed = Date.parse(rawDue);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

const STICKY_COLOR_MAP: Record<string, StickyPaperColor> = {
  yellow: 'yellow',
  amber: 'yellow',
  blue: 'blue',
  cyan: 'blue',
  pink: 'pink',
  rose: 'pink',
  red: 'pink',
  green: 'green',
  emerald: 'green',
  purple: 'purple',
  violet: 'purple',
  orange: 'orange',
};

const ACTION_DEFINITIONS: Record<string, LumiActionDefinition<any>> = {
  'nav.go': {
    id: 'nav.go',
    module: 'navigation',
    label: 'Navigate',
    async execute(params: { path?: string; target?: string }, ctx) {
      const candidate = String(params.path || params.target || '').trim();
      const target = normalizeRouteTarget(candidate);
      if (!target) {
        return { ok: false, message: `Unknown route "${candidate}"` };
      }
      const prevPath = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/';
      prepareRoute(target);
      await ctx.navigate(target);
      await waitFrame();
      return {
        ok: true,
        message: `Opened ${target}`,
        targetPath: target,
        snapshot: prevPath,
      };
    },
    async verify(res) {
      if (!res.ok || !res.targetPath) return false;
      const expectedPath = res.targetPath.split(/[?#]/)[0];
      if (typeof window === 'undefined') return true;
      return window.location.pathname === expectedPath;
    },
    async undo(snapshot, ctx) {
      if (typeof snapshot === 'string' && snapshot) {
        prepareRoute(snapshot);
        await ctx.navigate(snapshot);
      }
    },
  },

  'batchify.openCourse': {
    id: 'batchify.openCourse',
    module: 'batchify',
    label: 'Open course',
    async execute(params: { courseQuery?: string; batchId?: string }, ctx) {
      const store = useBatchStore.getState();
      const courses = Object.values(store.batches);
      const batch = params.batchId
        ? store.batches[params.batchId]
        : findBestEntityMatch(String(params.courseQuery || ''), courses, (b) => b.title, 0.5)?.item;
      if (!batch) {
        return { ok: false, message: `Course "${params.courseQuery || ''}" not found` };
      }
      const targetPath = `/batches/${batch.id}/overview`;
      prepareRoute(targetPath);
      await ctx.navigate(targetPath);
      await waitFrame();
      return {
        ok: true,
        message: `Opened ${batch.title}`,
        targetPath,
        entityId: batch.id,
        highlightId: batch.id,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      if (typeof window === 'undefined') return true;
      return window.location.pathname.includes(`/batches/${res.entityId}`);
    },
  },

  'batchify.playLesson': {
    id: 'batchify.playLesson',
    module: 'batchify',
    label: 'Open & play lesson',
    async execute(
      params: { courseQuery?: string; batchId?: string; lessonNumber?: number; lessonQuery?: string },
      ctx,
    ) {
      const store = useBatchStore.getState();
      const courses = Object.values(store.batches);
      const activeTrack = usePlayerStore.getState().activeTrack;
      let batch = params.batchId
        ? store.batches[params.batchId]
        : params.courseQuery
          ? findBestEntityMatch(params.courseQuery, courses, (b) => b.title, 0.45)?.item
          : activeTrack
            ? store.batches[activeTrack.batchId]
            : courses[0];

      if (!batch) {
        return { ok: false, message: `Course "${params.courseQuery || ''}" not found` };
      }
      const ordered = getCanonicalOrderedVideos(
        batch.modules,
        store.videosByBatch[batch.id] ?? [],
      );
      if (!ordered.length) {
        return { ok: false, message: `${batch.title} has no lessons yet` };
      }

      let video = ordered[0];
      if (typeof params.lessonNumber === 'number' && params.lessonNumber >= 1) {
        video = ordered[params.lessonNumber - 1] ?? ordered[0];
      } else if (params.lessonQuery) {
        video =
          findBestEntityMatch(params.lessonQuery, ordered, (v) => v.title, 0.45)?.item ??
          ordered.find((v) => !v.is_completed) ??
          ordered[0];
      } else {
        video = ordered.find((v) => !v.is_completed) ?? ordered[0];
      }

      const targetPath = `/batches/${batch.id}?v=${video.id}&autoplay=1`;
      prepareRoute(targetPath);
      await ctx.navigate(targetPath);
      await waitFrame();
      usePlayerStore.getState().play();
      await emitLumiBridge('player:play', {});
      return {
        ok: true,
        message: `Playing ${video.title}`,
        targetPath,
        entityId: video.id,
        data: { batchId: batch.id, videoId: video.id, batchTitle: batch.title, lessonTitle: video.title },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.batchId || !res.data?.videoId) return false;
      if (typeof window === 'undefined') return true;
      const pathOk = window.location.pathname === `/batches/${String(res.data.batchId)}`;
      const active = usePlayerStore.getState().activeTrack;
      return pathOk && (!active || active.batchId === res.data.batchId);
    },
  },

  'batchify.markLessonComplete': {
    id: 'batchify.markLessonComplete',
    module: 'batchify',
    label: 'Mark lesson complete',
    async execute(params: { batchId?: string; videoId?: string }) {
      const player = usePlayerStore.getState();
      const batchId = params.batchId ?? player.activeTrack?.batchId;
      const videoId = params.videoId ?? player.activeTrack?.videoId;
      if (!batchId || !videoId) {
        return { ok: false, message: 'Open a lesson first' };
      }
      const store = useBatchStore.getState();
      const list = store.videosByBatch[batchId] ?? [];
      const target = list.find((v) => v.id === videoId);
      if (!target) return { ok: false, message: 'Active lesson not found' };
      const wasCompleted = target.is_completed;
      if (!wasCompleted) {
        await store.toggleVideoComplete(batchId, videoId);
      }
      return {
        ok: true,
        message: `Marked "${target.title}" complete`,
        entityId: videoId,
        snapshot: { batchId, videoId, wasCompleted },
        data: { batchId, videoId },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.batchId || !res.data?.videoId) return false;
      const list = useBatchStore.getState().videosByBatch[String(res.data.batchId)] ?? [];
      return Boolean(list.find((v) => v.id === res.data?.videoId)?.is_completed);
    },
    async undo(snapshot: any) {
      if (snapshot && !snapshot.wasCompleted) {
        await useBatchStore.getState().toggleVideoComplete(snapshot.batchId, snapshot.videoId);
      }
    },
  },

  'batchify.importPlaylist': {
    id: 'batchify.importPlaylist',
    module: 'batchify',
    label: 'Import YouTube playlist',
    async execute(params: { url?: string }, ctx) {
      const url = String(params.url || '').trim();
      if (!url) return { ok: false, message: 'Provide a YouTube playlist URL' };
      const wsId = resolveActiveWorkspace(ctx);
      const result = await useBatchStore.getState().importYouTubeBatch(url, [wsId]);
      if (!result.batch) {
        return { ok: false, message: result.error || 'Could not import playlist' };
      }
      const targetPath = `/batches/${result.batch.id}/overview`;
      prepareRoute(targetPath);
      await ctx.navigate(targetPath);
      return {
        ok: true,
        message: `Imported ${result.batch.title}`,
        targetPath,
        entityId: result.batch.id,
        snapshot: result.batch.id,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return Boolean(useBatchStore.getState().batches[res.entityId]);
    },
  },

  'player.play': {
    id: 'player.play',
    module: 'player',
    label: 'Resume playback',
    async execute() {
      const track = usePlayerStore.getState().activeTrack;
      if (!track) return { ok: false, message: 'Open a lesson first' };
      usePlayerStore.getState().play();
      await emitLumiBridge('player:play', {});
      return { ok: true, message: `Playing ${track.title}`, entityId: track.videoId };
    },
    async verify(res) {
      return Boolean(res.ok && usePlayerStore.getState().activeTrack);
    },
  },

  'player.pause': {
    id: 'player.pause',
    module: 'player',
    label: 'Pause playback',
    async execute() {
      const track = usePlayerStore.getState().activeTrack;
      if (!track) return { ok: false, message: 'Open a lesson first' };
      usePlayerStore.getState().pause();
      await emitLumiBridge('player:pause', {});
      return { ok: true, message: 'Playback paused', entityId: track.videoId };
    },
    async verify(res) {
      return Boolean(res.ok && !usePlayerStore.getState().isPlaying);
    },
  },

  'player.seek': {
    id: 'player.seek',
    module: 'player',
    label: 'Seek video',
    async execute(params: { seconds?: number; deltaSec?: number }) {
      const player = usePlayerStore.getState();
      if (!player.activeTrack) return { ok: false, message: 'Open a lesson first' };
      const prev = player.currentTime;
      const targetSec =
        typeof params.seconds === 'number'
          ? Math.max(0, params.seconds)
          : Math.max(0, prev + Number(params.deltaSec || 0));
      player.seekTo(targetSec);
      await emitLumiBridge('player:seek', { seconds: targetSec });
      return {
        ok: true,
        message: `Seeked to ${Math.floor(targetSec / 60)}:${String(Math.floor(targetSec % 60)).padStart(2, '0')}`,
        snapshot: prev,
        data: { targetSec },
      };
    },
    async verify(res) {
      return Boolean(res.ok && usePlayerStore.getState().activeTrack);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'number') {
        usePlayerStore.getState().seekTo(snapshot);
      }
    },
  },

  'player.setSpeed': {
    id: 'player.setSpeed',
    module: 'player',
    label: 'Set playback speed',
    async execute(params: { rate?: number }) {
      const player = usePlayerStore.getState();
      const rate = Math.max(0.5, Math.min(2, Number(params.rate) || 1));
      const prev = player.playbackRate;
      player.setPlaybackRate(rate);
      await emitLumiBridge('player:setSpeed', { rate });
      return { ok: true, message: `Speed set to ${rate}×`, snapshot: prev, data: { rate } };
    },
    async verify(res) {
      return Boolean(res.ok && usePlayerStore.getState().playbackRate === res.data?.rate);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'number') usePlayerStore.getState().setPlaybackRate(snapshot);
    },
  },

  'player.bookmark': {
    id: 'player.bookmark',
    module: 'player',
    label: 'Save timestamp bookmark',
    async execute(params: { note?: string; timestampSec?: number }) {
      const player = usePlayerStore.getState();
      const track = player.activeTrack;
      if (!track) return { ok: false, message: 'Open a lesson before bookmarking' };
      const sec = Math.max(0, Math.floor(params.timestampSec ?? player.currentTime));
      const noteText = String(params.note || '').trim() || `Key moment @ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
      const batches = useBatchStore.getState();
      const batch = batches.batches[track.batchId];
      const created = await batches.addVideoNote({
        batchId: track.batchId,
        videoId: track.videoId,
        workspaceIds: batch?.workspace_ids ?? ['ws-exam'],
        timestampSec: sec,
        contentMd: noteText,
        isRevisionFlagged: true,
      });
      await emitLumiBridge('player:bookmark', { note: noteText, timestampSec: sec });
      highlightLumiTarget(created.id);
      return {
        ok: true,
        message: `Bookmarked "${noteText}"`,
        entityId: created.id,
        highlightId: created.id,
        snapshot: { videoId: track.videoId, noteId: created.id },
        data: { videoId: track.videoId, noteId: created.id },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.videoId || !res.data?.noteId) return false;
      const notes = useBatchStore.getState().notesByVideo[String(res.data.videoId)] ?? [];
      return notes.some((n) => n.id === res.data?.noteId);
    },
    async undo(snapshot: any) {
      if (snapshot?.videoId && snapshot?.noteId) {
        await useBatchStore.getState().deleteVideoNote(snapshot.videoId, snapshot.noteId);
      }
    },
  },

  'player.toggleCodeAlong': {
    id: 'player.toggleCodeAlong',
    module: 'player',
    label: 'Toggle Code-Along',
    async execute(params: { open?: boolean }) {
      const bridgeRes = await emitLumiBridge('player:toggleCodeAlong', { open: params.open });
      if (!bridgeRes.acknowledged) {
        return { ok: false, message: 'Open a Batchify lesson first' };
      }
      return { ok: true, message: 'Opened Code-Along panel' };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'player.nextLesson': {
    id: 'player.nextLesson',
    module: 'player',
    label: 'Next lesson',
    async execute(_params, ctx) {
      const track = usePlayerStore.getState().activeTrack;
      if (!track) return { ok: false, message: 'Open a lesson first' };
      const store = useBatchStore.getState();
      const ordered = getCanonicalOrderedVideos(
        store.batches[track.batchId]?.modules,
        store.videosByBatch[track.batchId] ?? [],
      );
      const idx = ordered.findIndex((v) => v.id === track.videoId);
      const next = idx >= 0 ? ordered[idx + 1] : undefined;
      if (!next) return { ok: false, message: 'Already at the last lesson' };
      const targetPath = `/batches/${track.batchId}?v=${next.id}&autoplay=1`;
      prepareRoute(targetPath);
      await ctx.navigate(targetPath);
      await emitLumiBridge('player:nextLesson', {});
      return {
        ok: true,
        message: `Advancing to ${next.title}`,
        targetPath,
        entityId: next.id,
        data: { batchId: track.batchId, videoId: next.id },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.batchId) return false;
      return typeof window === 'undefined' || window.location.pathname === `/batches/${String(res.data.batchId)}`;
    },
  },

  'tasks.create': {
    id: 'tasks.create',
    module: 'tasks',
    label: 'Add task',
    requiresConfirm: true,
    async execute(
      params: { title?: string; priority?: PriorityLevel; dueAt?: string; subjectTag?: string },
      ctx,
    ) {
      const title = String(params.title || '').trim();
      if (!title) return { ok: false, message: 'Task title is empty' };
      const wsId = resolveActiveWorkspace(ctx);
      const dueAt = parseDueAtParam(params.dueAt);
      const res = await saveToTasks({
        workspaceId: wsId,
        tasks: [
          {
            title,
            priority: params.priority ?? 'medium',
            dueDate: dueAt,
            subject: params.subjectTag,
          },
        ],
      });
      if (!res.ok) return { ok: false, message: res.error };
      const createdId = res.itemIds[0]!;
      highlightLumiTarget(createdId);
      return {
        ok: true,
        message: res.summary,
        targetPath: '/tasks',
        entityId: createdId,
        highlightId: createdId,
        snapshot: createdId,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return Boolean(useCommandStore.getState().tasksById[res.entityId]);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'string') {
        await useCommandStore.getState().deleteTask(snapshot);
      }
    },
  },

  'tasks.complete': {
    id: 'tasks.complete',
    module: 'tasks',
    label: 'Complete task',
    async execute(params: { id?: string; query?: string }) {
      const store = useCommandStore.getState();
      const incomplete = Object.values(store.tasksById).filter((t) => !t.is_done);
      const task = params.id
        ? store.tasksById[params.id]
        : findBestEntityMatch(String(params.query || ''), incomplete, (t) => t.title, 0.5)?.item;
      if (!task) return { ok: false, message: `Task "${params.query || ''}" not found` };
      if (!task.is_done) {
        await store.toggleTaskDone(task.id);
      }
      highlightLumiTarget(task.id);
      return {
        ok: true,
        message: `Completed "${task.title}"`,
        targetPath: '/tasks',
        entityId: task.id,
        highlightId: task.id,
        snapshot: { id: task.id, prevDone: task.is_done },
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return Boolean(useCommandStore.getState().tasksById[res.entityId]?.is_done);
    },
    async undo(snapshot: any) {
      if (snapshot?.id && !snapshot.prevDone) {
        const cur = useCommandStore.getState().tasksById[snapshot.id];
        if (cur?.is_done) await useCommandStore.getState().toggleTaskDone(snapshot.id);
      }
    },
  },

  'tasks.delete': {
    id: 'tasks.delete',
    module: 'tasks',
    label: 'Delete task',
    destructive: true,
    async execute(params: { id?: string; query?: string }) {
      const store = useCommandStore.getState();
      const all = Object.values(store.tasksById);
      const task = params.id
        ? store.tasksById[params.id]
        : findBestEntityMatch(String(params.query || ''), all, (t) => t.title, 0.55)?.item;
      if (!task) return { ok: false, message: 'Task not found' };
      await store.deleteTask(task.id);
      return {
        ok: true,
        message: `Deleted "${task.title}"`,
        entityId: task.id,
        snapshot: task,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return !useCommandStore.getState().tasksById[res.entityId];
    },
    async undo(snapshot: any) {
      if (snapshot?.title) {
        await useCommandStore.getState().createTask({
          workspaceId: snapshot.workspace_id,
          title: snapshot.title,
          notes: snapshot.notes,
          priority: snapshot.priority ?? 'medium',
          dueAt: snapshot.due_at,
        });
      }
    },
  },

  'tasks.rescheduleOverdue': {
    id: 'tasks.rescheduleOverdue',
    module: 'tasks',
    label: 'Reschedule overdue tasks',
    async execute(params: { dueAt?: string }, ctx) {
      const wsId = resolveActiveWorkspace(ctx);
      const store = useCommandStore.getState();
      const overdue = Object.values(store.tasksById).filter(
        (t) =>
          !t.is_done &&
          (ctx.workspaceId === 'all' || t.workspace_id === wsId) &&
          t.due_at &&
          Date.parse(t.due_at) < Date.now(),
      );
      if (!overdue.length) return { ok: false, message: 'No overdue tasks to reschedule' };
      const targetDue = parseDueAtParam(params.dueAt ?? 'tomorrow') ?? parseDueAtParam('tomorrow')!;
      const prevMap = overdue.map((t) => ({ id: t.id, title: t.title, notes: t.notes, prevDue: t.due_at }));
      for (const item of overdue) {
        await store.editTaskDetails(item.id, {
          title: item.title,
          notes: item.notes,
          due_at: targetDue,
        });
      }
      return {
        ok: true,
        message: `Rescheduled ${overdue.length} overdue task${overdue.length === 1 ? '' : 's'}`,
        targetPath: '/tasks',
        snapshot: { prevMap, targetDue },
        data: { ids: overdue.map((t) => t.id), targetDue },
      };
    },
    async verify(res) {
      if (!res.ok || !Array.isArray(res.data?.ids)) return false;
      const store = useCommandStore.getState();
      return (res.data.ids as string[]).every((id) => store.tasksById[id]?.due_at === res.data?.targetDue);
    },
    async undo(snapshot: any) {
      if (!snapshot?.prevMap) return;
      const store = useCommandStore.getState();
      for (const item of snapshot.prevMap) {
        await store.editTaskDetails(item.id, {
          title: item.title,
          notes: item.notes,
          due_at: item.prevDue,
        });
      }
    },
  },

  'tasks.edit': {
    id: 'tasks.edit',
    module: 'tasks',
    label: 'Edit task',
    requiresConfirm: true,
    async execute(params: { id?: string; query?: string; title?: string; priority?: PriorityLevel; dueAt?: string }) {
      const store = useCommandStore.getState();
      const all = Object.values(store.tasksById);
      const task = params.id
        ? store.tasksById[params.id]
        : findBestEntityMatch(String(params.query || ''), all, (t) => t.title, 0.55)?.item;
      if (!task) return { ok: false, message: 'Task not found' };
      const nextTitle = params.title?.trim() || task.title;
      const nextDue = params.dueAt ? parseDueAtParam(params.dueAt) : task.due_at;
      await store.editTaskDetails(task.id, {
        title: nextTitle,
        notes: task.notes,
        priority: params.priority ?? task.priority,
        due_at: nextDue,
      });
      highlightLumiTarget(task.id);
      return {
        ok: true,
        message: `Updated "${nextTitle}"`,
        targetPath: '/tasks',
        entityId: task.id,
        highlightId: task.id,
        snapshot: task,
        data: { nextTitle },
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return useCommandStore.getState().tasksById[res.entityId]?.title === res.data?.nextTitle;
    },
    async undo(snapshot: any) {
      if (snapshot?.id) {
        await useCommandStore.getState().editTaskDetails(snapshot.id, {
          title: snapshot.title,
          notes: snapshot.notes,
          priority: snapshot.priority,
          due_at: snapshot.due_at,
        });
      }
    },
  },

  'planner.createBlock': {
    id: 'planner.createBlock',
    module: 'planner',
    label: 'Schedule planner block',
    requiresConfirm: true,
    async execute(
      params: { title?: string; date?: string; startTime?: string; endTime?: string; durationMins?: number; subjectTag?: string },
      ctx,
    ) {
      const res = await saveToPlannerBlock({
        title: String(params.title || 'Study Block').trim(),
        date: params.date,
        startTime: params.startTime,
        endTime: params.endTime,
        durationMins: params.durationMins,
        subject: params.subjectTag,
        workspaceId: resolveActiveWorkspace(ctx),
      });
      if (!res.ok) return { ok: false, message: res.error };
      const blockId = res.itemIds[0]!;
      highlightLumiTarget(blockId);
      return {
        ok: true,
        message: res.summary,
        targetPath: '/planner',
        entityId: blockId,
        highlightId: blockId,
        snapshot: blockId,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return useScheduleStore.getState().blocks.some((b) => b.id === res.entityId);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'string') useScheduleStore.getState().deleteBlock(snapshot);
    },
  },

  'planner.editBlock': {
    id: 'planner.editBlock',
    module: 'planner',
    label: 'Edit planner block',
    requiresConfirm: true,
    async execute(
      params: {
        id?: string;
        query?: string;
        title?: string;
        date?: string;
        startTime?: string;
        endTime?: string;
        durationMins?: number;
        subjectTag?: string;
      },
    ) {
      const store = useScheduleStore.getState();
      const block = params.id
        ? store.blocks.find((b) => b.id === params.id)
        : findBestEntityMatch(String(params.query || params.title || ''), store.blocks, (b) => b.title, 0.45)?.item;
      if (!block) return { ok: false, message: 'Schedule block not found' };
      const nextDate = params.date ? normalizePlannerDateInput(params.date) : block.date;
      const nextStart = params.startTime
        ? (normalizePlannerTimeInput(params.startTime) ?? block.startTime)
        : block.startTime;
      const parsedEnd = params.endTime ? normalizePlannerTimeInput(params.endTime) : null;
      const duration =
        typeof params.durationMins === 'number' && Number.isFinite(params.durationMins) && params.durationMins >= 10
          ? Math.min(480, Math.round(params.durationMins))
          : 60;
      const nextEnd =
        parsedEnd && parsedEnd > nextStart
          ? parsedEnd
          : params.startTime || params.durationMins
            ? addMinutesToHHMM(nextStart, duration)
            : block.endTime > nextStart
              ? block.endTime
              : addMinutesToHHMM(nextStart, 60);
      const nextTitle = params.title?.trim() || block.title;
      const nextSubject = params.subjectTag?.trim() || block.subjectTag;
      store.updateBlock(block.id, {
        title: nextTitle,
        date: nextDate,
        startTime: nextStart,
        endTime: nextEnd,
        subjectTag: nextSubject,
      });
      highlightLumiTarget(block.id);
      return {
        ok: true,
        message: `Updated "${nextTitle}" (${nextDate} ${nextStart}–${nextEnd})`,
        targetPath: '/planner',
        entityId: block.id,
        highlightId: block.id,
        snapshot: block,
        data: { nextTitle, nextStart, nextEnd, nextDate },
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      const updated = useScheduleStore.getState().blocks.find((b) => b.id === res.entityId);
      return Boolean(updated && updated.title === res.data?.nextTitle);
    },
    async undo(snapshot: any) {
      if (snapshot?.id) {
        useScheduleStore.getState().updateBlock(snapshot.id, {
          title: snapshot.title,
          date: snapshot.date,
          startTime: snapshot.startTime,
          endTime: snapshot.endTime,
          subjectTag: snapshot.subjectTag,
        });
      }
    },
  },

  'planner.deleteBlock': {
    id: 'planner.deleteBlock',
    module: 'planner',
    label: 'Delete planner block',
    destructive: true,
    async execute(params: { id?: string; query?: string }) {
      const store = useScheduleStore.getState();
      const block = params.id
        ? store.blocks.find((b) => b.id === params.id)
        : findBestEntityMatch(String(params.query || ''), store.blocks, (b) => b.title, 0.5)?.item;
      if (!block) return { ok: false, message: 'Schedule block not found' };
      store.deleteBlock(block.id);
      return { ok: true, message: `Removed "${block.title}"`, entityId: block.id, snapshot: block };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return !useScheduleStore.getState().blocks.some((b) => b.id === res.entityId);
    },
    async undo(snapshot: any) {
      if (snapshot?.title) {
        useScheduleStore.getState().addBlock({
          title: snapshot.title,
          workspaceId: snapshot.workspaceId ?? null,
          subjectTag: snapshot.subjectTag ?? 'Study',
          recurrence: snapshot.recurrence ?? 'one-time',
          date: snapshot.date ?? toLocalIsoDate(),
          daysOfWeek: snapshot.daysOfWeek ?? [],
          startTime: snapshot.startTime ?? '18:00',
          endTime: snapshot.endTime ?? '19:00',
          linkedCountdownId: null,
          alarmChime: false,
          autoEnterStudyMode: false,
        });
      }
    },
  },

  'planner.autoSchedule': {
    id: 'planner.autoSchedule',
    module: 'planner',
    label: 'Auto-schedule pending tasks',
    requiresConfirm: true,
    async execute(_params, ctx) {
      const wsId = resolveActiveWorkspace(ctx);
      const pending = Object.values(useCommandStore.getState().tasksById)
        .filter((t) => !t.is_done && (ctx.workspaceId === 'all' || t.workspace_id === wsId))
        .slice(0, 3);
      if (!pending.length) return { ok: false, message: 'No pending tasks to schedule' };
      const schedule = useScheduleStore.getState();
      const today = toLocalIsoDate();
      const slots = [
        ['16:00', '17:00'],
        ['18:00', '19:00'],
        ['20:00', '21:00'],
      ];
      const createdIds: string[] = [];
      pending.forEach((task, idx) => {
        const [startTime, endTime] = slots[idx % slots.length];
        const b = schedule.addBlock({
          title: task.title.slice(0, 48),
          workspaceId: wsId,
          subjectTag: 'Auto-Plan',
          recurrence: 'one-time',
          date: today,
          daysOfWeek: [],
          startTime,
          endTime,
          linkedCountdownId: null,
          alarmChime: false,
          autoEnterStudyMode: false,
        });
        createdIds.push(b.id);
      });
      return {
        ok: true,
        message: `Auto-scheduled ${createdIds.length} focus blocks today`,
        targetPath: '/planner',
        highlightId: createdIds[0],
        snapshot: createdIds,
        data: { createdIds },
      };
    },
    async verify(res) {
      if (!res.ok || !Array.isArray(res.data?.createdIds)) return false;
      const blocks = useScheduleStore.getState().blocks;
      return (res.data.createdIds as string[]).every((id) => blocks.some((b) => b.id === id));
    },
    async undo(snapshot) {
      if (Array.isArray(snapshot)) {
        const schedule = useScheduleStore.getState();
        snapshot.forEach((id) => schedule.deleteBlock(String(id)));
      }
    },
  },

  'habits.create': {
    id: 'habits.create',
    module: 'habits',
    label: 'Create habit',
    requiresConfirm: true,
    async execute(
      params: {
        title?: string;
        targetPerWeek?: number;
        category?: 'Study' | 'Focus' | 'Health' | 'Skills';
        reminderTime?: string | null;
        targetValue?: number;
        unit?: string;
      },
      ctx,
    ) {
      const title = String(params.title || '').trim();
      if (!title) return { ok: false, message: 'Habit name is empty' };
      const reminder = params.reminderTime ? normalizePlannerTimeInput(params.reminderTime) : null;
      const targetPerWeek = Math.min(7, Math.max(1, Math.round(Number(params.targetPerWeek) || 7)));
      const created = await useHabitStore.getState().createHabit({
        title,
        workspaceId: resolveActiveWorkspace(ctx),
        targetPerWeek,
        category: params.category,
        reminderTime: reminder,
        targetValue: typeof params.targetValue === 'number' && params.targetValue > 0 ? params.targetValue : undefined,
        unit: params.unit?.trim() || undefined,
        habitMode: typeof params.targetValue === 'number' && params.targetValue > 1 ? 'quantitative' : 'binary',
        frequencyType: targetPerWeek === 7 ? 'daily' : 'weekly_target',
      });
      if (!created) return { ok: false, message: 'Could not create habit' };
      highlightLumiTarget(created.id);
      return {
        ok: true,
        message: `Added habit "${created.title}" (${targetPerWeek}×/wk)`,
        targetPath: '/habits',
        entityId: created.id,
        highlightId: created.id,
        snapshot: created.id,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return useHabitStore.getState().habits.some((h) => h.id === res.entityId && !h.archived);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'string') {
        await useHabitStore.getState().archiveHabit(snapshot);
      }
    },
  },

  'habits.edit': {
    id: 'habits.edit',
    module: 'habits',
    label: 'Edit habit',
    requiresConfirm: true,
    async execute(
      params: {
        id?: string;
        query?: string;
        title?: string;
        targetPerWeek?: number;
        reminderTime?: string | null;
        category?: 'Study' | 'Focus' | 'Health' | 'Skills';
      },
    ) {
      const store = useHabitStore.getState();
      const active = store.habits.filter((h) => !h.archived);
      const habit = params.id
        ? active.find((h) => h.id === params.id)
        : findBestEntityMatch(String(params.query || params.title || ''), active, (h) => h.title, 0.45)?.item;
      if (!habit) return { ok: false, message: 'Habit not found' };
      const nextTitle = params.title?.trim() || habit.title;
      const nextTarget = params.targetPerWeek
        ? Math.min(7, Math.max(1, Math.round(Number(params.targetPerWeek))))
        : habit.target_per_week;
      const nextReminder =
        params.reminderTime !== undefined
          ? params.reminderTime
            ? normalizePlannerTimeInput(params.reminderTime)
            : null
          : habit.reminder_time;
      await store.updateHabit(habit.id, {
        title: nextTitle,
        target_per_week: nextTarget,
        reminder_time: nextReminder,
        ...(params.category ? { category: params.category } : {}),
      });
      highlightLumiTarget(habit.id);
      return {
        ok: true,
        message: `Updated habit "${nextTitle}" (${nextTarget}×/wk)`,
        targetPath: '/habits',
        entityId: habit.id,
        highlightId: habit.id,
        snapshot: habit,
        data: { nextTitle },
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      const h = useHabitStore.getState().habits.find((x) => x.id === res.entityId);
      return Boolean(h && h.title === res.data?.nextTitle);
    },
    async undo(snapshot: any) {
      if (snapshot?.id) {
        await useHabitStore.getState().updateHabit(snapshot.id, {
          title: snapshot.title,
          target_per_week: snapshot.target_per_week,
          reminder_time: snapshot.reminder_time,
          category: snapshot.category,
        });
      }
    },
  },

  'habits.delete': {
    id: 'habits.delete',
    module: 'habits',
    label: 'Delete habit',
    destructive: true,
    async execute(params: { id?: string; query?: string }) {
      const store = useHabitStore.getState();
      const active = store.habits.filter((h) => !h.archived);
      const habit = params.id
        ? active.find((h) => h.id === params.id)
        : findBestEntityMatch(String(params.query || ''), active, (h) => h.title, 0.45)?.item;
      if (!habit) return { ok: false, message: 'Habit not found' };
      await store.archiveHabit(habit.id);
      return {
        ok: true,
        message: `Removed habit "${habit.title}"`,
        targetPath: '/habits',
        entityId: habit.id,
        snapshot: habit.id,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      const h = useHabitStore.getState().habits.find((x) => x.id === res.entityId);
      return Boolean(!h || h.archived);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'string') {
        await useHabitStore.getState().updateHabit(snapshot, { archived: false });
      }
    },
  },

  'habits.toggleToday': {
    id: 'habits.toggleToday',
    module: 'habits',
    label: 'Toggle habit today',
    async execute(params: { id?: string; query?: string }) {
      const store = useHabitStore.getState();
      const active = store.habits.filter((h) => !h.archived);
      const habit = params.id
        ? active.find((h) => h.id === params.id)
        : params.query
          ? findBestEntityMatch(params.query, active, (h) => h.title, 0.45)?.item
          : active[0];
      if (!habit) return { ok: false, message: `Habit "${params.query || ''}" not found` };
      const today = toLocalIsoDate();
      const wasDone = (store.logsByHabitId[habit.id] ?? []).includes(today);
      await store.toggleHabitDate(habit.id, today);
      highlightLumiTarget(habit.id);
      return {
        ok: true,
        message: `${wasDone ? 'Unchecked' : 'Checked off'} "${habit.title}"`,
        targetPath: '/habits',
        entityId: habit.id,
        highlightId: habit.id,
        snapshot: { id: habit.id, today, wasDone },
        data: { id: habit.id, today, expectedDone: !wasDone },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.id) return false;
      const logs = useHabitStore.getState().logsByHabitId[String(res.data.id)] ?? [];
      return logs.includes(String(res.data.today)) === Boolean(res.data.expectedDone);
    },
    async undo(snapshot: any) {
      if (snapshot?.id) {
        await useHabitStore.getState().toggleHabitDate(snapshot.id, snapshot.today);
      }
    },
  },

  'habits.logProgress': {
    id: 'habits.logProgress',
    module: 'habits',
    label: 'Log habit progress',
    async execute(params: { query?: string; value?: number; delta?: number }) {
      const store = useHabitStore.getState();
      const active = store.habits.filter((h) => !h.archived);
      const habit = params.query
        ? findBestEntityMatch(params.query, active, (h) => h.title, 0.45)?.item
        : active[0];
      if (!habit) return { ok: false, message: 'Habit not found' };
      const today = toLocalIsoDate();
      const prevVal = store.valuesByHabitId[habit.id]?.[today] ?? 0;
      if (typeof params.value === 'number') {
        await store.setHabitDailyValue(habit.id, params.value, today);
      } else {
        await store.stepHabitDailyValue(habit.id, params.delta ?? 1, today);
      }
      const nextVal = useHabitStore.getState().valuesByHabitId[habit.id]?.[today] ?? 0;
      highlightLumiTarget(habit.id);
      return {
        ok: true,
        message: `Logged ${nextVal} ${habit.unit} for "${habit.title}"`,
        targetPath: '/habits',
        entityId: habit.id,
        highlightId: habit.id,
        snapshot: { id: habit.id, today, prevVal },
        data: { id: habit.id, today, nextVal },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.id) return false;
      const cur = useHabitStore.getState().valuesByHabitId[String(res.data.id)]?.[String(res.data.today)];
      return cur === res.data.nextVal;
    },
    async undo(snapshot: any) {
      if (snapshot?.id) {
        await useHabitStore.getState().setHabitDailyValue(snapshot.id, snapshot.prevVal, snapshot.today);
      }
    },
  },

  'habits.getStreak': {
    id: 'habits.getStreak',
    module: 'habits',
    label: 'Check habit streaks',
    async execute(params: { query?: string }) {
      const store = useHabitStore.getState();
      const active = store.habits.filter((h) => !h.archived);
      if (!active.length) return { ok: false, message: 'No habits tracked yet' };
      const target = params.query
        ? findBestEntityMatch(params.query, active, (h) => h.title, 0.45)?.item
        : undefined;
      if (target) {
        const stats = computeHabitStreaks(
          store.logsByHabitId[target.id] ?? [],
          toLocalIsoDate(),
          store.freezeDatesByHabitId[target.id] ?? [],
        );
        return {
          ok: true,
          message: `"${target.title}" is at a ${stats.currentStreak}-day streak`,
          data: { streak: stats.currentStreak, best: stats.bestStreak },
        };
      }
      const best = active
        .map((h) => ({
          title: h.title,
          streak: computeHabitStreaks(
            store.logsByHabitId[h.id] ?? [],
            toLocalIsoDate(),
            store.freezeDatesByHabitId[h.id] ?? [],
          ).currentStreak,
        }))
        .sort((a, b) => b.streak - a.streak)[0];
      return {
        ok: true,
        message: `Top streak: "${best.title}" at ${best.streak} days`,
        data: { top: best },
      };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'focus.start': {
    id: 'focus.start',
    module: 'focus',
    label: 'Start focus timer',
    async execute(params: { minutes?: number; label?: string }) {
      const pomo = usePomodoroStore.getState();
      const prev = { isRunning: pomo.isRunning, timeLeftSec: pomo.timeLeftSec, mode: pomo.mode };
      const mins = Math.max(1, Math.min(180, Math.round(Number(params.minutes) || 25)));
      pomo.setCustomTimer(mins);
      if (params.label) {
        pomo.startPrepSprint(params.label);
      } else {
        pomo.start();
      }
      return {
        ok: true,
        message: `Started ${mins}-minute focus timer${params.label ? ` for ${params.label}` : ''}`,
        targetPath: '/focus',
        snapshot: prev,
      };
    },
    async verify(res) {
      return Boolean(res.ok && usePomodoroStore.getState().isRunning);
    },
    async undo(snapshot: any) {
      const pomo = usePomodoroStore.getState();
      if (!snapshot?.isRunning) pomo.pause();
    },
  },

  'focus.pause': {
    id: 'focus.pause',
    module: 'focus',
    label: 'Pause focus timer',
    async execute() {
      const pomo = usePomodoroStore.getState();
      pomo.pause();
      return { ok: true, message: 'Focus timer paused' };
    },
    async verify(res) {
      return Boolean(res.ok && !usePomodoroStore.getState().isRunning);
    },
  },

  'focus.reset': {
    id: 'focus.reset',
    module: 'focus',
    label: 'Reset focus timer',
    async execute() {
      usePomodoroStore.getState().reset();
      return { ok: true, message: 'Focus timer reset' };
    },
    async verify(res) {
      return Boolean(res.ok && !usePomodoroStore.getState().isRunning);
    },
  },

  'focus.toggleZen': {
    id: 'focus.toggleZen',
    module: 'focus',
    label: 'Toggle Zen mode',
    async execute(params: { zen?: boolean }, ctx) {
      if (typeof window !== 'undefined' && window.location.pathname !== '/focus') {
        prepareRoute('/focus');
        await ctx.navigate('/focus');
        await waitFrame();
      }
      await emitLumiBridge('focus:toggleZen', { zen: params.zen });
      return { ok: true, message: 'Toggled Zen Mode', targetPath: '/focus' };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'focus.soundscape': {
    id: 'focus.soundscape',
    module: 'focus',
    label: 'Control ambient soundscape',
    async execute(params: { sound?: string; volume?: number; stop?: boolean }) {
      const music = useMusicStore.getState();
      const prevVolumes = { ...music.ambientVolumes };
      const q = String(params.sound || '').toLowerCase();
      if (params.stop || q === 'stop' || q === 'off' || q === 'silence' || q === 'mute') {
        music.silenceAmbient();
        return { ok: true, message: 'Silenced ambient soundscape', snapshot: prevVolumes, data: { stopped: true } };
      }
      const vol = Math.max(0.1, Math.min(1, Number(params.volume) || 0.55));
      const channelMap: Record<string, AmbientChannelId> = {
        rain: 'rain',
        monsoon: 'rain',
        brown: 'brown',
        pink: 'pink',
        fire: 'embers',
        embers: 'embers',
        cafe: 'cafe',
        coffee: 'cafe',
        breeze: 'breeze',
        wind: 'breeze',
      };
      const directChannel = Object.entries(channelMap).find(([k]) => q.includes(k))?.[1];
      if (directChannel) {
        music.setAmbientChannel(directChannel, vol);
        return {
          ok: true,
          message: `Enabled ${directChannel} ambient sound`,
          snapshot: prevVolumes,
          data: { channel: directChannel },
        };
      }
      const preset = findBestEntityMatch(q || 'monsoon', AMBIENT_PRESETS, (p) => p.name, 0.35)?.item ?? AMBIENT_PRESETS[0];
      music.applyAmbientPreset(preset.mix);
      return {
        ok: true,
        message: `Playing "${preset.name}" soundscape`,
        snapshot: prevVolumes,
        data: { preset: preset.name },
      };
    },
    async verify(res) {
      if (!res.ok) return false;
      const vols = useMusicStore.getState().ambientVolumes;
      const total = Object.values(vols).reduce((s, n) => s + n, 0);
      return res.data?.stopped ? total === 0 : total > 0;
    },
    async undo(snapshot: any) {
      if (snapshot) {
        useMusicStore.getState().applyAmbientPreset(snapshot);
      }
    },
  },

  'sticky.create': {
    id: 'sticky.create',
    module: 'sticky',
    label: 'Pin sticky note',
    requiresConfirm: true,
    async execute(params: { text?: string; color?: string }, ctx) {
      const text = String(params.text || '').trim();
      if (!text) return { ok: false, message: 'Sticky note text is empty' };
      const wsId = resolveActiveWorkspace(ctx);
      const color = STICKY_COLOR_MAP[String(params.color || 'yellow').toLowerCase()] ?? 'yellow';
      const res = await saveToStickyWall({
        content: text,
        color,
        pinned: true,
        workspaceId: wsId,
        userId: ctx.userId || 'guest_default',
      });
      if (!res.ok) return { ok: false, message: res.error };
      const noteId = res.itemIds[0]!;
      highlightLumiTarget(noteId);
      return {
        ok: true,
        message: `Pinned sticky "${text.slice(0, 32)}"`,
        targetPath: '/sticky-walls',
        entityId: noteId,
        highlightId: noteId,
        snapshot: { notesKey: res.notesKey, noteId },
        data: { notesKey: res.notesKey, noteId },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.notesKey || !res.data?.noteId) return false;
      if (typeof window === 'undefined') return true;
      const list = safeJsonParse<WallStickyNote[]>(window.localStorage.getItem(String(res.data.notesKey)), []);
      return list.some((n) => n.id === res.data?.noteId);
    },
    async undo(snapshot: any) {
      if (typeof window !== 'undefined' && snapshot?.notesKey && snapshot?.noteId) {
        const list = safeJsonParse<WallStickyNote[]>(window.localStorage.getItem(snapshot.notesKey), []);
        window.localStorage.setItem(
          snapshot.notesKey,
          JSON.stringify(list.filter((n) => n.id !== snapshot.noteId)),
        );
        dispatchStickyWallChange();
        await emitLumiBridge('sticky:refresh', {});
      }
    },
  },

  'sticky.edit': {
    id: 'sticky.edit',
    module: 'sticky',
    label: 'Edit sticky note',
    requiresConfirm: true,
    async execute(params: { id?: string; query?: string; text?: string; color?: string }, ctx) {
      const wsId = resolveActiveWorkspace(ctx);
      const { notesKey } = getStickyStorageKeys(ctx.userId || 'guest_default', wsId);
      if (typeof window === 'undefined') return { ok: false, message: 'Storage unavailable' };
      const list = safeJsonParse<WallStickyNote[]>(window.localStorage.getItem(notesKey), []);
      const target = params.id
        ? list.find((n) => n.id === params.id)
        : findBestEntityMatch(String(params.query || ''), list, (n) => n.text, 0.4)?.item;
      if (!target) return { ok: false, message: 'Sticky note not found' };
      const nextText = params.text?.trim() || target.text;
      const nextColor = params.color
        ? (STICKY_COLOR_MAP[String(params.color).toLowerCase()] ?? target.color)
        : target.color;
      const updated = list.map((n) => (n.id === target.id ? { ...n, text: nextText, color: nextColor } : n));
      window.localStorage.setItem(notesKey, JSON.stringify(updated));
      dispatchStickyWallChange();
      await emitLumiBridge('sticky:refresh', {});
      return {
        ok: true,
        message: `Updated sticky "${nextText.slice(0, 32)}"`,
        targetPath: '/sticky-walls',
        entityId: target.id,
        snapshot: { notesKey, prev: target },
        data: { notesKey, nextText },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.notesKey || !res.entityId) return false;
      if (typeof window === 'undefined') return true;
      const list = safeJsonParse<WallStickyNote[]>(window.localStorage.getItem(String(res.data.notesKey)), []);
      return list.some((n) => n.id === res.entityId && n.text === res.data?.nextText);
    },
    async undo(snapshot: any) {
      if (typeof window !== 'undefined' && snapshot?.notesKey && snapshot?.prev) {
        const list = safeJsonParse<WallStickyNote[]>(window.localStorage.getItem(snapshot.notesKey), []);
        window.localStorage.setItem(
          snapshot.notesKey,
          JSON.stringify(list.map((n) => (n.id === snapshot.prev.id ? snapshot.prev : n))),
        );
        dispatchStickyWallChange();
        await emitLumiBridge('sticky:refresh', {});
      }
    },
  },

  'sticky.archive': {
    id: 'sticky.archive',
    module: 'sticky',
    label: 'Archive sticky note',
    destructive: true,
    async execute(params: { query?: string; id?: string }, ctx) {
      const wsId = resolveActiveWorkspace(ctx);
      const { notesKey } = getStickyStorageKeys(ctx.userId || 'guest_default', wsId);
      const list = safeJsonParse<WallStickyNote[]>(
        typeof window !== 'undefined' ? window.localStorage.getItem(notesKey) : null,
        [],
      );
      const target = params.id
        ? list.find((n) => n.id === params.id)
        : findBestEntityMatch(String(params.query || ''), list, (n) => n.text, 0.4)?.item;
      if (!target) return { ok: false, message: 'Sticky note not found' };
      const next = list.filter((n) => n.id !== target.id);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(notesKey, JSON.stringify(next));
      }
      dispatchStickyWallChange();
      await emitLumiBridge('sticky:refresh', {});
      return {
        ok: true,
        message: `Archived sticky "${target.text.slice(0, 28)}"`,
        snapshot: { notesKey, removed: target },
        data: { notesKey, removedId: target.id },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.notesKey) return false;
      if (typeof window === 'undefined') return true;
      const list = safeJsonParse<WallStickyNote[]>(window.localStorage.getItem(String(res.data.notesKey)), []);
      return !list.some((n) => n.id === res.data?.removedId);
    },
    async undo(snapshot: any) {
      if (typeof window !== 'undefined' && snapshot?.notesKey && snapshot?.removed) {
        const list = safeJsonParse<WallStickyNote[]>(window.localStorage.getItem(snapshot.notesKey), []);
        window.localStorage.setItem(snapshot.notesKey, JSON.stringify([...list, snapshot.removed]));
        dispatchStickyWallChange();
        await emitLumiBridge('sticky:refresh', {});
      }
    },
  },

  'sticky.toTask': {
    id: 'sticky.toTask',
    module: 'sticky',
    label: 'Convert sticky to task',
    async execute(params: { query?: string; id?: string }, ctx) {
      const wsId = resolveActiveWorkspace(ctx);
      const { notesKey } = getStickyStorageKeys(ctx.userId || 'guest_default', wsId);
      const list = safeJsonParse<WallStickyNote[]>(
        typeof window !== 'undefined' ? window.localStorage.getItem(notesKey) : null,
        [],
      );
      const target = params.id
        ? list.find((n) => n.id === params.id)
        : params.query
          ? findBestEntityMatch(params.query, list, (n) => n.text, 0.4)?.item
          : list[0];
      if (!target) return { ok: false, message: 'Sticky note not found' };
      const created = await useCommandStore.getState().createTask({
        workspaceId: wsId,
        title: target.text.slice(0, 120),
        priority: target.priority === 'High' ? 'high' : 'medium',
      });
      if (!created) return { ok: false, message: 'Could not convert sticky to task' };
      highlightLumiTarget(created.id);
      return {
        ok: true,
        message: `Converted sticky into task "${created.title}"`,
        targetPath: '/tasks',
        entityId: created.id,
        highlightId: created.id,
        snapshot: created.id,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return Boolean(useCommandStore.getState().tasksById[res.entityId]);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'string') await useCommandStore.getState().deleteTask(snapshot);
    },
  },

  'library.openNote': {
    id: 'library.openNote',
    module: 'library',
    label: 'Open note or PDF',
    async execute(params: { query?: string; materialId?: string }, ctx) {
      const lib = useLibraryStore.getState();
      const materials = Object.values(lib.materialsById);
      const mat = params.materialId
        ? lib.materialsById[params.materialId]
        : findBestEntityMatch(String(params.query || ''), materials, (m) => m.title, 0.45)?.item;
      if (!mat) return { ok: false, message: `Note "${params.query || ''}" not found` };
      lib.setActiveMaterialId(mat.id);
      const targetPath = `/library?materialId=${mat.id}`;
      prepareRoute(targetPath);
      await ctx.navigate(targetPath);
      return {
        ok: true,
        message: `Opened "${mat.title}"`,
        targetPath,
        entityId: mat.id,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return (
        useLibraryStore.getState().activeMaterialId === res.entityId &&
        (typeof window === 'undefined' || window.location.pathname === '/library')
      );
    },
  },

  'library.createNote': {
    id: 'library.createNote',
    module: 'library',
    label: 'Create study note',
    requiresConfirm: true,
    async execute(params: { title?: string; content?: string }, ctx) {
      const title = String(params.title || 'Lumi Study Note').trim();
      const contentMd = String(params.content || `# ${title}\n\n- `).trim();
      const wsId = resolveActiveWorkspace(ctx);
      const res = await saveToLibraryNote({
        title,
        content: contentMd,
        workspaceId: wsId,
        openImmediately: true,
      });
      if (!res.ok) return { ok: false, message: res.error };
      const createdId = res.itemIds[0]!;
      return {
        ok: true,
        message: res.summary,
        targetPath: res.targetRoute,
        entityId: createdId,
        highlightId: createdId,
        snapshot: createdId,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return Boolean(useLibraryStore.getState().materialsById[res.entityId]);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'string') {
        await useLibraryStore.getState().trashNote(snapshot);
      }
    },
  },

  'library.renameNote': {
    id: 'library.renameNote',
    module: 'library',
    label: 'Rename study note',
    requiresConfirm: true,
    async execute(params: { id?: string; query?: string; title?: string }) {
      const lib = useLibraryStore.getState();
      const notes = Object.values(lib.materialsById).filter((m) => m.file_type === 'note');
      const target = params.id
        ? lib.materialsById[params.id]
        : findBestEntityMatch(String(params.query || ''), notes, (m) => m.title, 0.45)?.item;
      const nextTitle = String(params.title || '').trim();
      if (!target || !nextTitle) return { ok: false, message: 'Note or new title missing' };
      const prevTitle = target.title;
      await lib.updateMarkdownNote(target.id, { title: nextTitle });
      return {
        ok: true,
        message: `Renamed "${prevTitle}" to "${nextTitle}"`,
        targetPath: '/library',
        entityId: target.id,
        snapshot: { id: target.id, prevTitle },
        data: { nextTitle },
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return useLibraryStore.getState().materialsById[res.entityId]?.title === res.data?.nextTitle;
    },
    async undo(snapshot: any) {
      if (snapshot?.id && snapshot?.prevTitle) {
        await useLibraryStore.getState().updateMarkdownNote(snapshot.id, { title: snapshot.prevTitle });
      }
    },
  },

  'library.appendBullets': {
    id: 'library.appendBullets',
    module: 'library',
    label: 'Append bullets to note',
    async execute(params: { query?: string; bullets?: string[] | string }) {
      const lib = useLibraryStore.getState();
      const notes = Object.values(lib.materialsById).filter((m) => m.file_type === 'note');
      const target =
        (params.query && findBestEntityMatch(params.query, notes, (m) => m.title, 0.45)?.item) ||
        (lib.activeMaterialId ? lib.materialsById[lib.activeMaterialId] : undefined) ||
        notes[0];
      if (!target || target.file_type !== 'note') {
        return { ok: false, message: 'No Markdown note found to append to' };
      }
      const rawList = Array.isArray(params.bullets)
        ? params.bullets
        : String(params.bullets || '')
            .split(/[;.\n]/)
            .map((s) => s.trim())
            .filter(Boolean);
      if (!rawList.length) return { ok: false, message: 'No bullet points provided' };
      const prevContent = target.content_md ?? '';
      const appendBlock = '\n' + rawList.map((b) => `- ${b}`).join('\n');
      const nextContent = stripNoteMetaHeader(prevContent) ? prevContent + appendBlock : prevContent + appendBlock;
      await lib.updateMarkdownNote(target.id, { contentMd: nextContent });
      return {
        ok: true,
        message: `Appended ${rawList.length} bullet${rawList.length === 1 ? '' : 's'} to "${target.title}"`,
        targetPath: `/library?materialId=${target.id}`,
        entityId: target.id,
        snapshot: { id: target.id, prevContent },
        data: { id: target.id, marker: rawList[0] },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.id) return false;
      const mat = useLibraryStore.getState().materialsById[String(res.data.id)];
      return Boolean(mat?.content_md?.includes(String(res.data.marker)));
    },
    async undo(snapshot: any) {
      if (snapshot?.id) {
        await useLibraryStore.getState().updateMarkdownNote(snapshot.id, {
          contentMd: snapshot.prevContent,
        });
      }
    },
  },

  'revision.openDue': {
    id: 'revision.openDue',
    module: 'revision',
    label: 'Open Revision Queue',
    async execute(_params, ctx) {
      prepareRoute('/revision');
      await ctx.navigate('/revision');
      return { ok: true, message: 'Opened Revision Queue', targetPath: '/revision' };
    },
    async verify(res) {
      return Boolean(res.ok && (typeof window === 'undefined' || window.location.pathname === '/revision'));
    },
  },

  'revision.markReviewed': {
    id: 'revision.markReviewed',
    module: 'revision',
    label: 'Mark topic reviewed',
    async execute(params: { query?: string; id?: string }) {
      const store = useBatchStore.getState();
      const active = store.revisionQueue.filter((r) => !r.is_resolved);
      const item = params.id
        ? active.find((r) => r.id === params.id)
        : params.query
          ? findBestEntityMatch(params.query, active, (r) => r.title, 0.4)?.item
          : active[0];
      if (!item) return { ok: false, message: 'No matching active revision topic found' };
      const outcome = await store.reviewRevisionItem(item.id, 'good');
      return {
        ok: true,
        message: `Reviewed "${item.title}" (${outcome.intervalLabel})`,
        targetPath: '/revision',
        entityId: item.id,
        data: { id: item.id, prevUpdated: item.updated_at },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.id) return false;
      const item = useBatchStore.getState().revisionQueue.find((r) => r.id === res.data?.id);
      return Boolean(item && item.updated_at !== res.data.prevUpdated);
    },
  },

  'revision.addTopic': {
    id: 'revision.addTopic',
    module: 'revision',
    label: 'Add topic to Revision Queue',
    async execute(params: { title?: string; excerpt?: string }, ctx) {
      const title = String(params.title || '').trim();
      if (!title) return { ok: false, message: 'Topic title is empty' };
      const wsId = resolveActiveWorkspace(ctx);
      const res = await saveToRevision({
        topic: title,
        notes: params.excerpt,
        workspaceId: wsId,
      });
      if (!res.ok) return { ok: false, message: res.error };
      const createdId = res.itemIds[0]!;
      return {
        ok: true,
        message: res.summary,
        targetPath: '/revision',
        entityId: createdId,
        snapshot: createdId,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      return useBatchStore.getState().revisionQueue.some((r) => r.id === res.entityId);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'string') {
        await useBatchStore.getState().deleteRevisionItem(snapshot);
      }
    },
  },

  'flashcards.create': {
    id: 'flashcards.create',
    module: 'flashcards',
    label: 'Create flashcards',
    async execute(
      params: {
        deckTitle?: string;
        deck?: string;
        cards?: Array<{ front: string; back: string }>;
        rawMarkdown?: string;
      },
      ctx,
    ) {
      const wsId = resolveActiveWorkspace(ctx);
      const deckTitle = String(
        params.deckTitle || params.deck || 'Lumi Flashcards',
      ).trim();
      const res = await saveToFlashcards({
        workspaceId: wsId,
        deckTitle,
        cards: Array.isArray(params.cards) ? params.cards : undefined,
        rawMarkdown: params.rawMarkdown,
      });
      if (!res.ok) return { ok: false, message: res.error };
      return {
        ok: true,
        message: res.summary,
        targetPath: res.targetRoute,
        entityId: res.itemIds[0],
        highlightId: res.collectionId,
        snapshot: { collectionId: res.collectionId, cardIds: res.itemIds },
        data: { collectionId: res.collectionId, cardIds: res.itemIds },
      };
    },
    async verify(res) {
      if (!res.ok || !res.data?.collectionId) return false;
      const rec = await getToolCollectionRecord(String(res.data.collectionId));
      if (!rec) return false;
      const cardIds = Array.isArray(res.data.cardIds)
        ? (res.data.cardIds as string[])
        : [];
      const payload = safeJsonParse<{ cards?: Array<{ id: string }> }>(
        rec.payloadJson,
        { cards: [] },
      );
      const storedIds = new Set((payload.cards ?? []).map((c) => c.id));
      return cardIds.length > 0 && cardIds.every((id) => storedIds.has(id));
    },
    async undo(snapshot: any) {
      if (!snapshot?.collectionId) return;
      const rec = await getToolCollectionRecord(String(snapshot.collectionId));
      if (!rec) return;
      const savedSet = new Set<string>(snapshot.cardIds ?? []);
      const payload = safeJsonParse<{ cards?: Array<{ id: string }> }>(
        rec.payloadJson,
        { cards: [] },
      );
      const remaining = (payload.cards ?? []).filter((c) => !savedSet.has(c.id));
      if (remaining.length === 0) {
        await removeToolCollectionRecord(rec.id);
      } else {
        await saveToolCollectionRecord({
          ...rec,
          payloadJson: JSON.stringify({ ...payload, cards: remaining }),
          updatedAt: Date.now(),
        });
      }
    },
  },

  'revision.startFeynman': {
    id: 'revision.startFeynman',
    module: 'revision',
    label: 'Start Feynman recall session',
    async execute(params: { topic?: string }, ctx) {
      const topic =
        String(params.topic || '').trim() ||
        usePlayerStore.getState().activeTrack?.title ||
        'the current topic';
      const prompt = `Guide me in a Feynman active-recall voice drill on "${topic}". Ask me to explain it simply, then pinpoint my exact conceptual gap.`;
      const targetPath = `/ai-studio?prompt=${encodeURIComponent(prompt)}`;
      prepareRoute('/ai-studio');
      await ctx.navigate(targetPath);
      return {
        ok: true,
        message: `Started Feynman recall for ${topic}`,
        targetPath: '/ai-studio',
      };
    },
    async verify(res) {
      return Boolean(res.ok && (typeof window === 'undefined' || window.location.pathname === '/ai-studio'));
    },
  },

  'code.openLanguage': {
    id: 'code.openLanguage',
    module: 'code',
    label: 'Open Code Studio language',
    async execute(params: { language?: string }, ctx) {
      const rawLang = String(params.language || 'python').trim().toLowerCase();
      const meta = getUnifiedLanguageMeta(rawLang);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('lumi-code-lang', meta.id);
        if (meta.id === 'cpp') sessionStorage.setItem('lumi-cpp', '1');
      }
      useCodeStudioStore.getState().openSnippet({
        language: meta.id,
        code: meta.starterCode,
        autoRun: false,
      });
      prepareRoute('/code-studio');
      await ctx.navigate('/code-studio');
      await waitFrame();
      await emitLumiBridge('code:loadLanguage', { language: meta.id });
      return {
        ok: true,
        message: `Opened ${meta.label} in Code Studio`,
        targetPath: '/code-studio',
      };
    },
    async verify(res) {
      return Boolean(res.ok && (typeof window === 'undefined' || window.location.pathname === '/code-studio'));
    },
  },

  'code.switchMode': {
    id: 'code.switchMode',
    module: 'code',
    label: 'Switch Code Studio mode',
    async execute(params: { mode?: 'compiler' | 'livecodes' | 'monaco' | 'codemirror' }) {
      const mode = params.mode ?? 'compiler';
      const bridgeRes = await emitLumiBridge('code:switchMode', { mode });
      if (!bridgeRes.acknowledged) {
        return { ok: false, message: 'Open Code Studio first' };
      }
      return { ok: true, message: `Switched Code Studio to ${mode}` };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'code.loadStarter': {
    id: 'code.loadStarter',
    module: 'code',
    label: 'Load starter template',
    async execute(params: { language?: string }) {
      const bridgeRes = await emitLumiBridge('code:loadStarter', { language: params.language });
      if (!bridgeRes.acknowledged) {
        return { ok: false, message: 'Open Code Studio first' };
      }
      return { ok: true, message: 'Loaded starter template' };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'code.run': {
    id: 'code.run',
    module: 'code',
    label: 'Run code',
    async execute() {
      const bridgeRes = await emitLumiBridge('code:run', {});
      const handledLegacy = !window.dispatchEvent(new Event('lumi-run', { cancelable: true }));
      if (!bridgeRes.acknowledged && !handledLegacy) {
        return { ok: false, message: 'Open Code Studio first' };
      }
      return { ok: true, message: 'Running code' };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'mindmap.addNode': {
    id: 'mindmap.addNode',
    module: 'mindmap',
    label: 'Add mind map node',
    async execute(params: { label?: string; parentQuery?: string }, ctx) {
      const label = String(params.label || '').trim();
      if (!label) return { ok: false, message: 'Node label is empty' };
      const wsId = resolveActiveWorkspace(ctx);
      const collections = await listToolCollectionsForWorkspace('mindmaps', wsId);
      const activeCol = collections[0];
      const newId = `n-lumi-${Date.now().toString(36)}`;
      if (activeCol) {
        const parsed = safeJsonParse<{ nodes: Array<{ id: string; label: string; parentId: string | null; x: number; y: number }> }>(
          activeCol.payloadJson,
          { nodes: [] },
        );
        const nodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
        const parent =
          (params.parentQuery && findBestEntityMatch(params.parentQuery, nodes, (n) => n.label, 0.45)?.item) ||
          nodes[0];
        const angle = (nodes.length * 1.15) % (Math.PI * 2);
        const newNode = {
          id: newId,
          label,
          parentId: parent ? parent.id : null,
          x: parent ? Math.max(70, Math.min(730, Math.round(parent.x + Math.cos(angle) * 165))) : 380,
          y: parent ? Math.max(50, Math.min(370, Math.round(parent.y + Math.sin(angle) * 115))) : 185,
        };
        await saveToolCollection({
          ...activeCol,
          payloadJson: JSON.stringify({ nodes: [...nodes, newNode] }),
          updatedAt: Date.now(),
        });
        await emitLumiBridge('mindmap:addNode', { label, parentQuery: params.parentQuery, parentId: parent?.id });
        return {
          ok: true,
          message: `Added node "${label}" to Mind Map`,
          targetPath: '/tools?tool=mindmaps',
          entityId: newId,
          highlightId: newId,
          snapshot: { colId: activeCol.id, prevJson: activeCol.payloadJson },
          data: { colId: activeCol.id, nodeId: newId },
        };
      }
      const bridgeRes = await emitLumiBridge('mindmap:addNode', { label, parentQuery: params.parentQuery });
      if (!bridgeRes.acknowledged) {
        return { ok: false, message: 'Open Mind Maps first to create a map' };
      }
      return { ok: true, message: `Added "${label}" to Mind Map` };
    },
    async verify(res) {
      if (!res.ok) return false;
      if (res.data?.colId && res.data?.nodeId) {
        const col = await getToolCollection(String(res.data.colId));
        return Boolean(col?.payloadJson.includes(String(res.data.nodeId)));
      }
      return true;
    },
    async undo(snapshot: any) {
      if (snapshot?.colId && snapshot?.prevJson) {
        const col = await getToolCollection(snapshot.colId);
        if (col) {
          await saveToolCollection({ ...col, payloadJson: snapshot.prevJson, updatedAt: Date.now() });
        }
      }
    },
  },

  'mindmap.focusNode': {
    id: 'mindmap.focusNode',
    module: 'mindmap',
    label: 'Focus mind map node',
    async execute(params: { query?: string }) {
      const q = String(params.query || '').trim();
      const res = await emitLumiBridge('mindmap:focusNode', { query: q });
      if (!res.acknowledged) return { ok: false, message: 'Open a Mind Map first' };
      return { ok: true, message: `Focused "${q}" on Mind Map` };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'mindmap.fitView': {
    id: 'mindmap.fitView',
    module: 'mindmap',
    label: 'Fit mind map view',
    async execute() {
      const res = await emitLumiBridge('mindmap:fitView', {});
      if (!res.acknowledged) return { ok: false, message: 'Open a Mind Map first' };
      return { ok: true, message: 'Fit mind map to screen' };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'ai.createProject': {
    id: 'ai.createProject',
    module: 'ai',
    label: 'Create AI Studio project',
    async execute(params: { name?: string; instructions?: string }, ctx) {
      const name = String(params.name || 'Study Project').trim();
      const wsId = resolveActiveWorkspace(ctx);
      const project: Project = {
        id: makePlaygroundUuid(),
        userId: ctx.userId || 'local-user',
        workspace: wsId,
        name,
        instructions: params.instructions || '',
        course: '',
        folders: [],
        files: [],
        updatedAt: new Date().toISOString(),
      };
      await playgroundDb.projects.put(project);
      prepareRoute('/ai-studio');
      await ctx.navigate('/ai-studio');
      await emitLumiBridge('ai:selectProject', { projectId: project.id });
      return {
        ok: true,
        message: `Created AI project "${name}"`,
        targetPath: '/ai-studio',
        entityId: project.id,
        snapshot: project.id,
      };
    },
    async verify(res) {
      if (!res.ok || !res.entityId) return false;
      const found = await playgroundDb.projects.get(res.entityId);
      return Boolean(found);
    },
    async undo(snapshot) {
      if (typeof snapshot === 'string') {
        await playgroundDb.projects.delete(snapshot);
      }
    },
  },

  'ai.switchLane': {
    id: 'ai.switchLane',
    module: 'ai',
    label: 'Switch AI Studio lane',
    async execute(params: { lane?: 'fast' | 'deep' | 'standard' }, ctx) {
      const lane = params.lane ?? 'fast';
      if (typeof window !== 'undefined' && window.location.pathname !== '/ai-studio') {
        prepareRoute('/ai-studio');
        await ctx.navigate('/ai-studio');
        await waitFrame();
      }
      await emitLumiBridge('ai:setLane', { lane });
      return { ok: true, message: `Switched AI Studio to ${lane} lane`, targetPath: '/ai-studio' };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'ai.extractActions': {
    id: 'ai.extractActions',
    module: 'ai',
    label: 'Extract study actions from notes',
    async execute(_params, ctx) {
      const wsId = resolveActiveWorkspace(ctx);
      const notes = Object.values(useLibraryStore.getState().materialsById)
        .filter((m) => m.file_type === 'note' && (ctx.workspaceId === 'all' || m.workspace_ids.includes(wsId)))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      const latest = notes[0];
      if (!latest) return { ok: false, message: 'No study notes found to extract from' };
      const body = stripNoteMetaHeader(latest.content_md);
      const candidateLines = body
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*#\d.\s]+/, '').trim())
        .filter((l) => l.length >= 6 && l.length <= 90)
        .slice(0, 2);
      if (!candidateLines.length) return { ok: false, message: 'No actionable lines found in recent note' };
      const createdIds: string[] = [];
      for (const line of candidateLines) {
        const t = await useCommandStore.getState().createTask({
          workspaceId: wsId,
          title: line,
          priority: 'medium',
        });
        if (t) createdIds.push(t.id);
      }
      return {
        ok: true,
        message: `Extracted ${createdIds.length} task${createdIds.length === 1 ? '' : 's'} from "${latest.title}"`,
        targetPath: '/tasks',
        highlightId: createdIds[0],
        snapshot: createdIds,
        data: { createdIds },
      };
    },
    async verify(res) {
      if (!res.ok || !Array.isArray(res.data?.createdIds)) return false;
      const byId = useCommandStore.getState().tasksById;
      return (res.data.createdIds as string[]).every((id) => Boolean(byId[id]));
    },
    async undo(snapshot) {
      if (Array.isArray(snapshot)) {
        for (const id of snapshot) {
          await useCommandStore.getState().deleteTask(String(id));
        }
      }
    },
  },

  'settings.setTheme': {
    id: 'settings.setTheme',
    module: 'settings',
    label: 'Switch color theme',
    async execute(params: { mode?: 'light' | 'dark' | 'extra-dark' }) {
      const prev = useThemeStore.getState().colorMode;
      const target = params.mode === 'light' ? 'light' : 'extra-dark';
      useThemeStore.getState().setColorMode(target);
      // runIrisTransition commits colorMode inside a rAF / ViewTransition callback
      for (let i = 0; i < 18; i += 1) {
        if (useThemeStore.getState().colorMode === target) break;
        await new Promise((r) => setTimeout(r, 35));
      }
      highlightLumiTarget('settings-theme-toggle');
      return {
        ok: true,
        message: target === 'light' ? 'Switched to True Light mode' : 'Switched to OLED Dark mode',
        snapshot: prev,
        data: { target },
      };
    },
    async verify(res) {
      return Boolean(res.ok && useThemeStore.getState().colorMode === res.data?.target);
    },
    async undo(snapshot: any) {
      if (snapshot === 'light' || snapshot === 'extra-dark') {
        useThemeStore.getState().setColorMode(snapshot);
      }
    },
  },

  'ui.openCmdK': {
    id: 'ui.openCmdK',
    module: 'settings',
    label: 'Open Command Palette',
    async execute() {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('locus:open-command-palette'));
      }
      await emitLumiBridge('ui:openCmdK', {});
      return { ok: true, message: 'Opened Command Palette' };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'lumi.setAvatar': {
    id: 'lumi.setAvatar',
    module: 'lumi',
    label: 'Change Lumi avatar',
    async execute(params: { archetype?: string; accessory?: string }) {
      const prefs = useLumiPreferencesStore.getState();
      const prev = { archetype: prefs.archetype, accessory: prefs.accessory };
      const changes: string[] = [];
      if (params.archetype) {
        const match = findBestEntityMatch(params.archetype, LUMI_ARCHETYPES, (a) => a.label, 0.45)?.item;
        if (match) {
          prefs.setArchetype(match.id);
          changes.push(match.label);
        }
      }
      if (params.accessory) {
        const match = findBestEntityMatch(params.accessory, LUMI_ACCESSORIES, (a) => a.label, 0.45)?.item;
        if (match) {
          prefs.setAccessory(match.id);
          changes.push(match.label);
        }
      }
      if (!changes.length) return { ok: false, message: 'Unknown Lumi avatar style' };
      return { ok: true, message: `Updated Lumi to ${changes.join(' · ')}`, snapshot: prev };
    },
    async verify(res) {
      return res.ok;
    },
    async undo(snapshot: any) {
      if (snapshot?.archetype) useLumiPreferencesStore.getState().setArchetype(snapshot.archetype);
      if (snapshot?.accessory) useLumiPreferencesStore.getState().setAccessory(snapshot.accessory);
    },
  },

  'lumi.setAura': {
    id: 'lumi.setAura',
    module: 'lumi',
    label: 'Change Lumi aura',
    async execute(params: { aura?: string }) {
      const prefs = useLumiPreferencesStore.getState();
      const prev = prefs.aura;
      const match = findBestEntityMatch(String(params.aura || ''), LUMI_AURA_PALETTES, (a) => a.label, 0.45)?.item;
      if (!match) return { ok: false, message: `Aura "${params.aura || ''}" not found` };
      prefs.setAura(match.id);
      return { ok: true, message: `Changed aura to ${match.label}`, snapshot: prev, data: { aura: match.id } };
    },
    async verify(res) {
      return Boolean(res.ok && useLumiPreferencesStore.getState().aura === res.data?.aura);
    },
    async undo(snapshot: any) {
      if (snapshot) useLumiPreferencesStore.getState().setAura(snapshot);
    },
  },

  'lumi.setLanguage': {
    id: 'lumi.setLanguage',
    module: 'lumi',
    label: 'Switch Lumi voice language',
    async execute(params: { language?: string }) {
      const prefs = useLumiPreferencesStore.getState();
      const prev = prefs.voiceLanguage;
      const q = String(params.language || '').toLowerCase();
      const match =
        LUMI_VOICE_LANGUAGES.find(
          (l) => l.id === q || l.shortLabel.toLowerCase() === q || l.label.toLowerCase().includes(q),
        ) ?? findBestEntityMatch(q, LUMI_VOICE_LANGUAGES, (l) => l.label, 0.45)?.item;
      if (!match) return { ok: false, message: `Language "${params.language || ''}" not supported` };
      prefs.setVoiceLanguage(match.id);
      return { ok: true, message: `Voice language set to ${match.label}`, snapshot: prev, data: { id: match.id } };
    },
    async verify(res) {
      return Boolean(res.ok && useLumiPreferencesStore.getState().voiceLanguage === res.data?.id);
    },
    async undo(snapshot: any) {
      if (snapshot) useLumiPreferencesStore.getState().setVoiceLanguage(snapshot);
    },
  },

  'lumi.setPersonality': {
    id: 'lumi.setPersonality',
    module: 'lumi',
    label: 'Switch Lumi personality',
    async execute(params: { personality?: string }) {
      const prefs = useLumiPreferencesStore.getState();
      const prev = prefs.personality;
      const match = findBestEntityMatch(String(params.personality || ''), LUMI_PERSONALITIES, (p) => p.label, 0.45)?.item;
      if (!match) return { ok: false, message: `Personality "${params.personality || ''}" not found` };
      prefs.setPersonality(match.id);
      return { ok: true, message: `Personality set to ${match.label}`, snapshot: prev, data: { id: match.id } };
    },
    async verify(res) {
      return Boolean(res.ok && useLumiPreferencesStore.getState().personality === res.data?.id);
    },
    async undo(snapshot: any) {
      if (snapshot) useLumiPreferencesStore.getState().setPersonality(snapshot);
    },
  },

  'lumi.setVoiceRate': {
    id: 'lumi.setVoiceRate',
    module: 'lumi',
    label: 'Set Lumi speech speed',
    async execute(params: { rate?: number }) {
      const prefs = useLumiPreferencesStore.getState();
      const prev = prefs.speechRate;
      const rate = Number(params.rate);
      if (!Number.isFinite(rate)) return { ok: false, message: 'Invalid speed' };
      prefs.setSpeechRate(rate);
      return {
        ok: true,
        message: `Speech speed set to ${useLumiPreferencesStore.getState().speechRate}×`,
        snapshot: prev,
      };
    },
    async verify(res) {
      return res.ok;
    },
    async undo(snapshot: any) {
      if (typeof snapshot === 'number') useLumiPreferencesStore.getState().setSpeechRate(snapshot);
    },
  },

  'inspect.workspace': {
    id: 'inspect.workspace',
    module: 'lumi',
    label: 'Check live workspace state',
    async execute() {
      const today = toLocalIsoDate();
      const habits = useHabitStore.getState().habits.filter((h) => !h.archived);
      const blocks = useScheduleStore
        .getState()
        .blocks.filter((b) => b.recurrence === 'recurring' || b.date >= today);
      const tasks = Object.values(useCommandStore.getState().tasksById).filter((t) => !t.is_done);
      const exams = useCountdownStore.getState().items.filter((e) => e.target_date >= today);
      return {
        ok: true,
        message: `${tasks.length} open tasks · ${habits.length} habits · ${blocks.length} planner blocks · ${exams.length} upcoming exams`,
        data: {
          tasks: tasks.length,
          habits: habits.length,
          blocks: blocks.length,
          exams: exams.length,
        },
      };
    },
    async verify(res) {
      return res.ok;
    },
  },

  'lumi.undoLast': {
    id: 'lumi.undoLast',
    module: 'lumi',
    label: 'Undo last action',
    async execute() {
      const res = await undoLastRecordedAction();
      return { ok: res.ok, message: res.message };
    },
    async verify(res) {
      return res.ok;
    },
  },
};

export function getActionDefinition(actionId: string): LumiActionDefinition<any> | undefined {
  return ACTION_DEFINITIONS[actionId];
}

export function listAvailableActionIds(): string[] {
  return Object.keys(ACTION_DEFINITIONS);
}

export function createExecutionContext(
  navigate: (href: string) => Promise<void> | void,
): LumiExecutionContext {
  return {
    navigate,
    workspaceId: useWorkspaceStore.getState().activeWorkspaceId || 'ws-exam',
    userId: useAuthStore.getState().user?.id ?? 'guest_default',
  };
}

export function formatPendingActionSummary(
  item: PlannedLumiAction,
  def: LumiActionDefinition<any>,
): string {
  const p = item.params ?? {};
  const title = typeof p.title === 'string' && p.title.trim() ? p.title.trim() : '';
  const query = typeof p.query === 'string' && p.query.trim() ? p.query.trim() : '';
  switch (item.actionId) {
    case 'habits.create':
      return `Create habit "${title || 'New habit'}" (${Math.min(7, Math.max(1, Math.round(Number(p.targetPerWeek) || 7)))}×/week)`;
    case 'habits.edit':
      return `Update habit "${query || title || 'selected habit'}"${title ? ` → "${title}"` : ''}${p.targetPerWeek ? ` (${p.targetPerWeek}×/week)` : ''}`;
    case 'habits.delete':
      return `Delete habit "${query || title || 'selected habit'}"`;
    case 'planner.createBlock': {
      const date = normalizePlannerDateInput(typeof p.date === 'string' ? p.date : undefined);
      const start = normalizePlannerTimeInput(typeof p.startTime === 'string' ? p.startTime : undefined) ?? '18:00';
      const parsedEnd = normalizePlannerTimeInput(typeof p.endTime === 'string' ? p.endTime : undefined);
      const dur = typeof p.durationMins === 'number' && p.durationMins >= 10 ? p.durationMins : 60;
      const end = parsedEnd && parsedEnd > start ? parsedEnd : addMinutesToHHMM(start, dur);
      return `Schedule "${title || 'Study Block'}" on ${date} (${start}–${end})`;
    }
    case 'planner.editBlock':
      return `Update planner block "${query || title || 'selected block'}"${p.startTime ? ` to ${p.startTime}` : ''}${p.date ? ` on ${p.date}` : ''}`;
    case 'planner.deleteBlock':
      return `Delete planner block "${query || title || 'selected block'}"`;
    case 'tasks.create':
      return `Create task "${title || 'New task'}"${p.priority ? ` (${p.priority})` : ''}`;
    case 'tasks.edit':
      return `Update task "${query || title || 'selected task'}"${title ? ` → "${title}"` : ''}`;
    case 'tasks.delete':
      return `Delete task "${query || title || 'selected task'}"`;
    case 'sticky.create':
      return `Pin sticky note "${String(p.text || '').trim().slice(0, 40)}"`;
    case 'sticky.edit':
      return `Edit sticky note "${query || String(p.text || '').trim().slice(0, 32)}"`;
    case 'library.createNote':
      return `Create note "${title || 'Lumi Study Note'}"`;
    case 'library.renameNote':
      return `Rename note "${query || 'selected note'}" → "${title}"`;
    default:
      return item.label || def.label;
  }
}

/**
 * Runs an ordered array of actions sequentially through the Verification Gate,
 * pausing cleanly before destructive or mutating actions until confirmed.
 */
export async function executeLumiActions(
  planned: PlannedLumiAction[],
  ctx: LumiExecutionContext,
  options: {
    onStepUpdate?: (steps: ActionFeedStep[]) => void;
    allowDestructive?: boolean;
    confirmMutations?: boolean;
    bypassIdempotency?: boolean;
  } = {},
): Promise<ExecutedBatchReport> {
  const steps: ActionFeedStep[] = planned.map((item, idx) => {
    const def = getActionDefinition(item.actionId);
    return {
      id: `step-${idx}-${item.actionId}`,
      actionId: item.actionId,
      label: item.label || def?.label || item.actionId,
      status: 'pending',
    };
  });

  const undoStack: Array<() => Promise<void>> = [];
  let lastMutationSummary: string | undefined;
  let lastViewRoute: string | undefined;
  let lastHighlightId: string | undefined;
  let mutatedCount = 0;
  let skippedDuplicateCount = 0;
  let highestRisk: LumiRiskTier = 'instant';

  options.onStepUpdate?.([...steps]);

  for (let i = 0; i < planned.length; i += 1) {
    const item = planned[i];
    const def = getActionDefinition(item.actionId);
    if (!def) {
      steps[i] = { ...steps[i], status: 'failed', detail: `Unknown action "${item.actionId}"` };
      options.onStepUpdate?.([...steps]);
      continue;
    }

    const risk = classifyActionRisk(def);
    if (risk === 'confirm') highestRisk = 'confirm';
    else if (risk === 'undoable' && highestRisk === 'instant') highestRisk = 'undoable';

    const needsGate = Boolean(def.destructive || (options.confirmMutations && def.requiresConfirm));
    if (needsGate && !options.allowDestructive) {
      const summary = formatPendingActionSummary(item, def);
      steps[i] = {
        ...steps[i],
        label: summary,
        status: 'needs_confirm',
        detail: `Confirm: ${summary}`,
      };
      options.onStepUpdate?.([...steps]);
      return {
        steps,
        allVerified: false,
        riskTier: 'confirm',
        pendingConfirmAction: { ...item, label: summary },
        pendingConfirmSummary: summary,
        pendingRemainingActions: planned.slice(i + 1),
      };
    }

    if (
      !options.bypassIdempotency &&
      def.undo &&
      isDuplicateRecentMutation(item.actionId, item.params ?? {}, ctx.workspaceId)
    ) {
      skippedDuplicateCount += 1;
      steps[i] = {
        ...steps[i],
        status: 'verified',
        detail: 'Already done just now (skipped duplicate)',
      };
      options.onStepUpdate?.([...steps]);
      continue;
    }

    steps[i] = { ...steps[i], status: 'running' };
    options.onStepUpdate?.([...steps]);

    try {
      const execResult = await def.execute(item.params, ctx);
      if (!execResult.ok) {
        steps[i] = { ...steps[i], status: 'failed', detail: execResult.message };
        options.onStepUpdate?.([...steps]);
        continue;
      }

      const verified = await def.verify(execResult, ctx);
      if (!verified) {
        steps[i] = {
          ...steps[i],
          status: 'failed',
          detail: 'State verification check failed',
        };
        options.onStepUpdate?.([...steps]);
        continue;
      }

      steps[i] = {
        ...steps[i],
        status: 'verified',
        detail: execResult.message,
        targetPath: execResult.targetPath,
        highlightId: execResult.highlightId,
      };
      options.onStepUpdate?.([...steps]);

      if (execResult.targetPath) lastViewRoute = execResult.targetPath;
      if (execResult.highlightId) lastHighlightId = execResult.highlightId;

      if (def.undo) {
        markMutationExecuted(item.actionId, item.params ?? {}, ctx.workspaceId);
        const snap = execResult.snapshot;
        const undoFn = def.undo;
        undoStack.push(() => undoFn(snap, ctx));
        mutatedCount += 1;
        lastMutationSummary = execResult.message;
      }
    } catch (error) {
      steps[i] = {
        ...steps[i],
        status: 'failed',
        detail: error instanceof Error ? error.message : String(error),
      };
      options.onStepUpdate?.([...steps]);
    }
  }

  const allVerified = steps.every((s) => s.status === 'verified');
  const verifiedSteps = steps.filter((s) => s.status === 'verified');
  const failedSteps = steps.filter((s) => s.status === 'failed');
  const partialFailureSummary =
    verifiedSteps.length > 0 && failedSteps.length > 0
      ? `Done: ${verifiedSteps.map((s) => s.detail || s.label).join(', ')}. Could not finish: ${failedSteps.map((s) => s.detail || s.label).join('; ')}.`
      : undefined;

  const undoAll =
    undoStack.length > 0
      ? async () => {
          while (undoStack.length) {
            const fn = undoStack.pop()!;
            await fn();
          }
        }
      : undefined;

  const mutatedSummary =
    mutatedCount > 1 ? `${mutatedCount} changes applied` : lastMutationSummary;

  if (undoAll && mutatedSummary) {
    recordExecutedActionBatch({
      actionIds: planned.map((p) => p.actionId),
      summary: mutatedSummary,
      viewRoute: lastViewRoute,
      undo: undoAll,
    });
  }

  return {
    steps,
    allVerified,
    riskTier: highestRisk,
    partialFailureSummary,
    skippedDuplicateCount: skippedDuplicateCount > 0 ? skippedDuplicateCount : undefined,
    mutatedSummary,
    viewRoute: lastViewRoute,
    highlightId: lastHighlightId,
    undoAll,
  };
}

// Keep unused offlineDb import referenced cleanly for future Dexie queries if needed
void offlineDb;
