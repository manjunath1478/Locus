import { create } from 'zustand';
import {
  computeScheduleDurationMins,
  isBlockReadyToStart,
  makeOccurrenceKey,
  toLocalIsoFromDate,
  type ScheduleBlock,
  type ScheduleBlockStatus,
  type ScheduleDayOfWeek,
  type ScheduleRecurrenceKind,
} from '@/lib/scheduleUtils';
import { safeLocalStorageWrite } from '@/lib/storageSafety';

const STORAGE_PREFIX = 'locus_regain_schedule_v1_';

interface PersistedSchedulePayload {
  blocks: ScheduleBlock[];
  statusByOccurrence: Record<string, ScheduleBlockStatus>;
  activeStreak: number;
  lastCompletedIsoDate: string | null;
}

export interface CreateScheduleBlockInput {
  title: string;
  workspaceId: string | null;
  subjectTag: string;
  recurrence: ScheduleRecurrenceKind;
  date: string;
  daysOfWeek: ScheduleDayOfWeek[];
  startTime: string;
  endTime: string;
  linkedCountdownId: string | null;
  alarmChime: boolean;
  autoEnterStudyMode: boolean;
  sourceType?: 'batchify';
  sourceBatchId?: string;
  sourceKey?: string;
}

export interface UpsertBatchBlocksSummary {
  added: number;
  updated: number;
  removed: number;
}

interface ScheduleState {
  storageKey: string;
  hydrated: boolean;
  blocks: ScheduleBlock[];
  statusByOccurrence: Record<string, ScheduleBlockStatus>;
  activeStreak: number;
  lastCompletedIsoDate: string | null;
  readyBlock: { block: ScheduleBlock; occurrenceDate: string } | null;
  notifiedKeys: Record<string, true>;
  storageError: string | null;
  selectedDateIso: string;

  setSelectedDateIso: (iso: string) => void;
  hydrateForUser: (userId: string, isDemoMode: boolean) => void;
  dismissStorageError: () => void;
  addBlock: (input: CreateScheduleBlockInput) => ScheduleBlock;
  upsertBatchGeneratedBlocks: (
    batchId: string,
    incoming: readonly CreateScheduleBlockInput[],
  ) => UpsertBatchBlocksSummary;
  updateBlock: (
    blockId: string,
    patch: Partial<CreateScheduleBlockInput>,
  ) => void;
  deleteBlock: (blockId: string) => void;
  setOccurrenceStatus: (
    blockId: string,
    isoDate: string,
    status: ScheduleBlockStatus,
    options?: { resetStreak?: boolean },
  ) => void;
  dismissReadyBanner: () => void;
  checkDueBlocks: (now?: Date, soundEnabled?: boolean) => void;
}

function createSeedScheduleBlocks(todayIso: string): ScheduleBlock[] {
  return [
    {
      id: 'seed-sched-morning',
      title: 'Deep Problem Solving Sprint',
      workspaceId: null,
      subjectTag: 'Core Theory',
      recurrence: 'recurring',
      date: todayIso,
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: '08:00',
      endTime: '09:30',
      linkedCountdownId: null,
      alarmChime: true,
      autoEnterStudyMode: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'seed-sched-afternoon',
      title: 'Active Recall & Practice Set',
      workspaceId: null,
      subjectTag: 'Practice',
      recurrence: 'recurring',
      date: todayIso,
      daysOfWeek: [1, 3, 5, 6],
      startTime: '15:00',
      endTime: '16:15',
      linkedCountdownId: null,
      alarmChime: true,
      autoEnterStudyMode: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'seed-sched-evening',
      title: 'Night Revision & Synthesis',
      workspaceId: null,
      subjectTag: 'Revision',
      recurrence: 'one-time',
      date: todayIso,
      daysOfWeek: [],
      startTime: '20:30',
      endTime: '21:30',
      linkedCountdownId: null,
      alarmChime: true,
      autoEnterStudyMode: false,
      createdAt: new Date().toISOString(),
    },
  ];
}

function readPersisted(key: string): PersistedSchedulePayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSchedulePayload>;
    if (!parsed || !Array.isArray(parsed.blocks)) return null;
    return {
      blocks: parsed.blocks,
      statusByOccurrence: parsed.statusByOccurrence ?? {},
      activeStreak:
        typeof parsed.activeStreak === 'number' && parsed.activeStreak >= 0
          ? parsed.activeStreak
          : 0,
      lastCompletedIsoDate:
        typeof parsed.lastCompletedIsoDate === 'string'
          ? parsed.lastCompletedIsoDate
          : null,
    };
  } catch {
    return null;
  }
}

function writePersisted(
  key: string,
  payload: PersistedSchedulePayload,
): string | null {
  const res = safeLocalStorageWrite(key, JSON.stringify(payload));
  return res.ok ? null : res.message;
}

/**
 * Calm dual-harmonic Web Audio chime (gentle bell triad, zero harsh alarm sound).
 */
export function playGentleScheduleChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 soft calm triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.95);
    });
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // Ignore autoplay restrictions
  }
}

export const useScheduleStore = create<ScheduleState>((set, get) => ({
  storageKey: `${STORAGE_PREFIX}guest`,
  hydrated: false,
  blocks: [],
  statusByOccurrence: {},
  activeStreak: 0,
  lastCompletedIsoDate: null,
  readyBlock: null,
  notifiedKeys: {},
  storageError: null,
  selectedDateIso: toLocalIsoFromDate(new Date()),

  setSelectedDateIso: (iso) => set({ selectedDateIso: iso }),

  dismissStorageError: () => set({ storageError: null }),

  hydrateForUser: (userId, isDemoMode) => {
    const key = `${STORAGE_PREFIX}${userId || 'guest'}`;
    const saved = readPersisted(key);
    if (saved) {
      set({
        storageKey: key,
        hydrated: true,
        blocks: saved.blocks,
        statusByOccurrence: saved.statusByOccurrence,
        activeStreak: saved.activeStreak,
        lastCompletedIsoDate: saved.lastCompletedIsoDate,
        storageError: null,
      });
      return;
    }

    const todayIso = toLocalIsoFromDate(new Date());
    const initialBlocks = isDemoMode ? createSeedScheduleBlocks(todayIso) : [];
    const initialStreak = isDemoMode ? 4 : 0;
    const payload: PersistedSchedulePayload = {
      blocks: initialBlocks,
      statusByOccurrence: {},
      activeStreak: initialStreak,
      lastCompletedIsoDate: null,
    };
    const err = writePersisted(key, payload);
    set({
      storageKey: key,
      hydrated: true,
      blocks: initialBlocks,
      statusByOccurrence: {},
      activeStreak: initialStreak,
      lastCompletedIsoDate: null,
      storageError: err,
    });
  },

  addBlock: (input) => {
    const created: ScheduleBlock = {
      id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: input.title.trim() || 'Focus Block',
      workspaceId: input.workspaceId,
      subjectTag: input.subjectTag.trim() || 'Focus',
      recurrence: input.recurrence,
      date: input.date,
      daysOfWeek:
        input.recurrence === 'one-time'
          ? []
          : input.daysOfWeek.length > 0
            ? input.daysOfWeek
            : ([1, 2, 3, 4, 5] as ScheduleDayOfWeek[]),
      startTime: input.startTime,
      endTime: input.endTime,
      linkedCountdownId: input.linkedCountdownId,
      alarmChime: input.alarmChime,
      autoEnterStudyMode: input.autoEnterStudyMode,
      createdAt: new Date().toISOString(),
      ...(input.sourceType ? { sourceType: input.sourceType } : {}),
      ...(input.sourceBatchId ? { sourceBatchId: input.sourceBatchId } : {}),
      ...(input.sourceKey ? { sourceKey: input.sourceKey } : {}),
    };

    const nextBlocks = [...get().blocks, created].sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    );
    const { storageKey, statusByOccurrence, activeStreak, lastCompletedIsoDate } =
      get();
    writePersisted(storageKey, {
      blocks: nextBlocks,
      statusByOccurrence,
      activeStreak,
      lastCompletedIsoDate,
    });
    set({ blocks: nextBlocks });
    return created;
  },

  upsertBatchGeneratedBlocks: (batchId, incoming) => {
    const state = get();
    const existingBySourceKey = new Map<string, ScheduleBlock>();
    for (const blk of state.blocks) {
      if (
        blk.sourceType === 'batchify' &&
        blk.sourceBatchId === batchId &&
        blk.sourceKey
      ) {
        existingBySourceKey.set(blk.sourceKey, blk);
      }
    }

    const incomingKeys = new Set<string>();
    const keptOtherBlocks: ScheduleBlock[] = [];
    let removed = 0;

    for (const blk of state.blocks) {
      const isOwnedByBatch =
        blk.sourceType === 'batchify' && blk.sourceBatchId === batchId;
      if (!isOwnedByBatch) {
        keptOtherBlocks.push(blk);
        continue;
      }
      // Preserve already completed generated blocks as study history
      const occKey = makeOccurrenceKey(blk.id, blk.date);
      if (state.statusByOccurrence[occKey] === 'ended') {
        keptOtherBlocks.push(blk);
        if (blk.sourceKey) incomingKeys.add(blk.sourceKey);
      }
    }

    const nextOwnedBlocks: ScheduleBlock[] = [];
    let added = 0;
    let updated = 0;

    for (const item of incoming) {
      const key =
        item.sourceKey ?? `batchify:${batchId}:${item.date}`;
      if (incomingKeys.has(key)) continue;
      incomingKeys.add(key);

      const prev = existingBySourceKey.get(key);
      if (prev) {
        const changed =
          prev.title !== (item.title.trim() || 'Focus Block') ||
          prev.workspaceId !== item.workspaceId ||
          prev.date !== item.date ||
          prev.startTime !== item.startTime ||
          prev.endTime !== item.endTime;
        nextOwnedBlocks.push({
          ...prev,
          title: item.title.trim() || 'Focus Block',
          workspaceId: item.workspaceId,
          subjectTag: item.subjectTag.trim() || 'Batchify',
          recurrence: item.recurrence,
          date: item.date,
          daysOfWeek: item.recurrence === 'one-time' ? [] : item.daysOfWeek,
          startTime: item.startTime,
          endTime: item.endTime,
          alarmChime: item.alarmChime,
          autoEnterStudyMode: item.autoEnterStudyMode,
          sourceType: 'batchify',
          sourceBatchId: batchId,
          sourceKey: key,
        });
        if (changed) updated += 1;
      } else {
        nextOwnedBlocks.push({
          id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: item.title.trim() || 'Focus Block',
          workspaceId: item.workspaceId,
          subjectTag: item.subjectTag.trim() || 'Batchify',
          recurrence: item.recurrence,
          date: item.date,
          daysOfWeek: item.recurrence === 'one-time' ? [] : item.daysOfWeek,
          startTime: item.startTime,
          endTime: item.endTime,
          linkedCountdownId: item.linkedCountdownId,
          alarmChime: item.alarmChime,
          autoEnterStudyMode: item.autoEnterStudyMode,
          createdAt: new Date().toISOString(),
          sourceType: 'batchify',
          sourceBatchId: batchId,
          sourceKey: key,
        });
        added += 1;
      }
    }

    for (const [prevKey] of existingBySourceKey) {
      if (!incomingKeys.has(prevKey)) {
        removed += 1;
      }
    }

    const nextBlocks = [...keptOtherBlocks, ...nextOwnedBlocks].sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    );

    writePersisted(state.storageKey, {
      blocks: nextBlocks,
      statusByOccurrence: state.statusByOccurrence,
      activeStreak: state.activeStreak,
      lastCompletedIsoDate: state.lastCompletedIsoDate,
    });
    set({ blocks: nextBlocks });

    return { added, updated, removed };
  },

  updateBlock: (blockId, patch) => {
    const nextBlocks = get()
      .blocks.map((b) => {
        if (b.id !== blockId) return b;
        const merged = { ...b, ...patch };
        if (merged.recurrence === 'one-time') {
          merged.daysOfWeek = [];
        } else if (merged.daysOfWeek.length === 0) {
          merged.daysOfWeek = [1, 2, 3, 4, 5] as ScheduleDayOfWeek[];
        }
        return merged;
      })
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const { storageKey, statusByOccurrence, activeStreak, lastCompletedIsoDate } =
      get();
    writePersisted(storageKey, {
      blocks: nextBlocks,
      statusByOccurrence,
      activeStreak,
      lastCompletedIsoDate,
    });
    set({ blocks: nextBlocks });
  },

  deleteBlock: (blockId) => {
    const nextBlocks = get().blocks.filter((b) => b.id !== blockId);
    const { storageKey, statusByOccurrence, activeStreak, lastCompletedIsoDate } =
      get();
    writePersisted(storageKey, {
      blocks: nextBlocks,
      statusByOccurrence,
      activeStreak,
      lastCompletedIsoDate,
    });
    set((s) => ({
      blocks: nextBlocks,
      readyBlock: s.readyBlock?.block.id === blockId ? null : s.readyBlock,
    }));
  },

  setOccurrenceStatus: (blockId, isoDate, status, options) => {
    const occKey = makeOccurrenceKey(blockId, isoDate);
    const state = get();
    const nextMap: Record<string, ScheduleBlockStatus> = {
      ...state.statusByOccurrence,
      [occKey]: status,
    };

    let nextStreak = state.activeStreak;
    let nextLastCompleted = state.lastCompletedIsoDate;

    if (options?.resetStreak) {
      nextStreak = 0;
    } else if (status === 'ended' && state.lastCompletedIsoDate !== isoDate) {
      nextStreak = state.activeStreak + 1;
      nextLastCompleted = isoDate;
    }

    writePersisted(state.storageKey, {
      blocks: state.blocks,
      statusByOccurrence: nextMap,
      activeStreak: nextStreak,
      lastCompletedIsoDate: nextLastCompleted,
    });

    set({
      statusByOccurrence: nextMap,
      activeStreak: nextStreak,
      lastCompletedIsoDate: nextLastCompleted,
      readyBlock:
        state.readyBlock?.block.id === blockId ? null : state.readyBlock,
    });
  },

  dismissReadyBanner: () => {
    set({ readyBlock: null });
  },

  checkDueBlocks: (now = new Date(), soundEnabled = true) => {
    const state = get();
    const todayIso = toLocalIsoFromDate(now);
    for (const block of state.blocks) {
      const occKey = makeOccurrenceKey(block.id, todayIso);
      if (state.notifiedKeys[occKey]) continue;
      const explicit = state.statusByOccurrence[occKey];
      if (!isBlockReadyToStart(block, now, explicit)) continue;

      const nextNotified = { ...state.notifiedKeys, [occKey]: true as const };
      set({
        notifiedKeys: nextNotified,
        readyBlock: { block, occurrenceDate: todayIso },
      });

      if (block.alarmChime && soundEnabled) {
        playGentleScheduleChime();
      }

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        try {
          const durationMins = computeScheduleDurationMins(
            block.startTime,
            block.endTime,
          );
          new window.Notification(`Scheduled Focus Ready: ${block.title}`, {
            body: `${block.startTime} – ${block.endTime} (${durationMins}m) · Tap to lock in.`,
            icon: '/pwa-192x192.png',
          });
        } catch {
          // Ignore notification constructor failures
        }
      }
      break;
    }
  },
}));
