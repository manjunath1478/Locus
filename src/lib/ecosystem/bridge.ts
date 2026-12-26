import type { NoteSourceBacklink } from '@/lib/noteStudioUtils';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { entry, micro, pulse } from '@/lib/studyPulse';
import { appendItemsToDexieCollection, resolveToolWorkspaceId } from '@/lib/toolCollections';
import { formatTimestamp } from '@/lib/youtube';
import { useRetentionStore, type StudyActivityKind } from '@/stores/retentionStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useLumiPresenceStore, type LumiEventType } from '@/stores/useLumiPresenceStore';
import { useScheduleStore } from '@/stores/useScheduleStore';

export type { NoteSourceBacklink };

export type StudyEventType =
  | 'lecture_complete'
  | 'focus_sprint'
  | 'flashcard_review'
  | 'bridge_flashcard'
  | 'bridge_planner'
  | 'bridge_note'
  | 'bridge_sticky';

export interface RecordStudyEventInput {
  type: StudyEventType;
  xp: number;
  minutes: number;
  entityId: string;
  title?: string;
  /** When caller already invoked recordStudyActivity separately, only emit pulse/Lumi updates. */
  pulseOnly?: boolean;
}

export function buildSourceBacklinkUrl(link: NoteSourceBacklink): string {
  if (link.sourceType === 'lecture') {
    const sec = Math.max(0, Math.floor(link.timestampSec || 0));
    return `/batches/${encodeURIComponent(link.batchId)}?v=${encodeURIComponent(link.lectureId)}&t=${sec}`;
  }
  const page = Math.max(1, Math.floor(link.pageNum || 1));
  return `/library?materialId=${encodeURIComponent(link.docId)}&page=${page}`;
}

export function formatSourceBacklinkLabel(link: NoteSourceBacklink): string {
  if (link.sourceType === 'lecture') {
    const label = link.title ? `${link.title} ` : 'Lecture ';
    return `${label}@ ${formatTimestamp(Math.max(0, link.timestampSec))}`;
  }
  return `${link.title || 'PDF'} · p.${Math.max(1, link.pageNum)}`;
}

function mapEventToRetentionKind(type: StudyEventType): StudyActivityKind {
  switch (type) {
    case 'lecture_complete':
      return 'lecture';
    case 'focus_sprint':
      return 'focus';
    case 'flashcard_review':
    case 'bridge_flashcard':
      return 'flashcard';
    case 'bridge_planner':
      return 'task';
    case 'bridge_note':
    case 'bridge_sticky':
    default:
      return 'feynman';
  }
}

function mapEventToLumiMood(type: StudyEventType): LumiEventType {
  switch (type) {
    case 'focus_sprint':
      return 'deep_focus';
    case 'flashcard_review':
    case 'bridge_flashcard':
      return 'flashcard_combo_3';
    case 'lecture_complete':
      return 'crown_salute';
    default:
      return 'lecture_note_spark';
  }
}

/**
 * Unified cross-ecosystem study ledger helper: updates Retention XP/streak,
 * Daily Goal / Revision Radar pulse DB, and Lumi mood smoothly.
 */
export async function recordStudyEvent(input: RecordStudyEventInput): Promise<void> {
  const { type, xp, minutes, entityId, title, pulseOnly } = input;

  if (!pulseOnly) {
    const retention = useRetentionStore.getState();
    const res = retention.recordStudyActivity({
      kind: mapEventToRetentionKind(type),
      amount: Math.max(1, minutes > 0 ? Math.min(3, Math.ceil(minutes / 15)) : 1),
    });
    const bonusXp = Math.max(0, Math.round(xp) - res.xpEarned);
    if (bonusXp > 0) {
      useRetentionStore.setState((s) => ({ xpTotal: s.xpTotal + bonusXp }));
    }
    useLumiPresenceStore.getState().emitLumiEvent(mapEventToLumiMood(type), 1500);
  }

  if (typeof indexedDB !== 'undefined') {
    const pulseKind =
      type === 'lecture_complete'
        ? 'lesson'
        : type === 'focus_sprint'
          ? 'run'
          : 'review';
    try {
      await pulse.events.put(
        entry(pulseKind, title || entityId, entityId, undefined, `${type}:${entityId}:${Date.now()}`),
      );
    } catch {
      // Ignore Dexie pulse write failure in restricted contexts
    }
  }

  if (typeof window !== 'undefined' && title) {
    micro(title);
  }
}

export async function sendLectureItemToFlashcard(params: {
  workspaceId: string;
  batchId: string;
  lectureId: string;
  lectureTitle: string;
  timestampSec: number;
  front: string;
  back: string;
}): Promise<void> {
  const resolvedWs = resolveToolWorkspaceId(params.workspaceId);
  const backlink: NoteSourceBacklink = {
    sourceType: 'lecture',
    batchId: params.batchId,
    lectureId: params.lectureId,
    timestampSec: Math.max(0, Math.floor(params.timestampSec)),
    title: params.lectureTitle,
  };
  await appendItemsToDexieCollection('flashcards', resolvedWs, 'cards', [
    {
      id: `fc-lec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      deck: params.lectureTitle.slice(0, 32),
      front: params.front.trim(),
      back: `${params.back.trim()}\n\nSource: ${formatSourceBacklinkLabel(backlink)}`,
      confidence: 'new',
      sourceBacklink: backlink,
    },
  ]);
  await recordStudyEvent({
    type: 'bridge_flashcard',
    xp: 8,
    minutes: 1,
    entityId: params.lectureId,
    title: `Flashcard saved · ${formatTimestamp(params.timestampSec)}`,
  });
}

export async function sendLectureItemToPlanner(params: {
  workspaceId: string;
  batchId: string;
  lectureId: string;
  lectureTitle: string;
  timestampSec: number;
  topicTitle: string;
}): Promise<void> {
  const resolvedWs = resolveToolWorkspaceId(params.workspaceId);
  const now = new Date();
  const startMin = Math.ceil((now.getHours() * 60 + now.getMinutes() + 15) / 30) * 30;
  const clampedStart = Math.min(22 * 60, Math.max(6 * 60, startMin));
  const endMin = Math.min(23 * 60, clampedStart + 30);
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  useScheduleStore.getState().addBlock({
    title: `Revise: ${params.topicTitle.slice(0, 64)}`,
    workspaceId: resolvedWs,
    subjectTag: `${params.lectureTitle.slice(0, 28)} @ ${formatTimestamp(params.timestampSec)}`,
    recurrence: 'one-time',
    date: toLocalIsoDate(now),
    daysOfWeek: [],
    startTime: fmt(clampedStart),
    endTime: fmt(endMin),
    linkedCountdownId: null,
    alarmChime: false,
    autoEnterStudyMode: false,
    sourceType: 'batchify',
    sourceBatchId: params.batchId,
    sourceKey: `lec:${params.lectureId}:${Math.floor(params.timestampSec)}`,
  });

  await recordStudyEvent({
    type: 'bridge_planner',
    xp: 6,
    minutes: 1,
    entityId: params.lectureId,
    title: 'Added lecture review block to Planner',
  });
}

export async function sendLectureItemToNote(params: {
  workspaceId: string;
  batchId: string;
  lectureId: string;
  lectureTitle: string;
  timestampSec: number;
  title: string;
  contentMd: string;
}): Promise<void> {
  const resolvedWs = resolveToolWorkspaceId(params.workspaceId);
  const backlink: NoteSourceBacklink = {
    sourceType: 'lecture',
    batchId: params.batchId,
    lectureId: params.lectureId,
    timestampSec: Math.max(0, Math.floor(params.timestampSec)),
    title: params.lectureTitle,
  };
  const url = buildSourceBacklinkUrl(backlink);
  const fullBody = `${params.contentMd.trim()}\n\n> Lecture Source: [${formatSourceBacklinkLabel(backlink)}](${url})`;

  await useLibraryStore.getState().createMarkdownNote({
    title: params.title.trim() || `${params.lectureTitle} · ${formatTimestamp(params.timestampSec)}`,
    folderId: null,
    workspaceIds: [resolvedWs],
    contentMd: fullBody,
    meta: {
      tags: ['lecture-note'],
      sourceBacklink: backlink,
    },
    openImmediately: false,
  });

  await recordStudyEvent({
    type: 'bridge_note',
    xp: 10,
    minutes: 1,
    entityId: params.lectureId,
    title: 'Saved to Library Notes with timestamp back-link',
  });
}

export async function sendPdfSnippetToFlashcard(params: {
  workspaceId: string;
  docId: string;
  docTitle: string;
  pageNum: number;
  snippet: string;
}): Promise<void> {
  const resolvedWs = resolveToolWorkspaceId(params.workspaceId);
  const backlink: NoteSourceBacklink = {
    sourceType: 'pdf',
    docId: params.docId,
    pageNum: Math.max(1, params.pageNum),
    title: params.docTitle,
  };
  const clean = params.snippet.trim();
  await appendItemsToDexieCollection('flashcards', resolvedWs, 'cards', [
    {
      id: `fc-pdf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      deck: params.docTitle.slice(0, 32),
      front: `From ${params.docTitle} (p.${backlink.pageNum}): ${clean.slice(0, 85)}${clean.length > 85 ? '…' : ''}`,
      back: clean,
      confidence: 'new',
      sourceBacklink: backlink,
    },
  ]);

  await recordStudyEvent({
    type: 'bridge_flashcard',
    xp: 8,
    minutes: 1,
    entityId: params.docId,
    title: `Flashcard created from p.${backlink.pageNum}`,
  });
}

export async function sendPdfSnippetToStickyWall(params: {
  workspaceId: string;
  docId: string;
  docTitle: string;
  pageNum: number;
  snippet: string;
}): Promise<void> {
  const resolvedWs = resolveToolWorkspaceId(params.workspaceId);
  const backlink: NoteSourceBacklink = {
    sourceType: 'pdf',
    docId: params.docId,
    pageNum: Math.max(1, params.pageNum),
    title: params.docTitle,
  };
  const clean = params.snippet.trim();
  await useCommandStore.getState().createSticky({
    workspaceId: resolvedWs,
    title: `${params.docTitle.slice(0, 36)} · p.${backlink.pageNum}`,
    body: `${clean}\n\nRef: ${buildSourceBacklinkUrl(backlink)}`,
    colorToken: 'amber',
    colStatus: 'todo',
  });

  await recordStudyEvent({
    type: 'bridge_sticky',
    xp: 8,
    minutes: 1,
    entityId: params.docId,
    title: `Pinned p.${backlink.pageNum} to Sticky Wall`,
  });
}
