import { create } from 'zustand';
import {
  BUILTIN_DSA_SHEETS,
  CANONICAL_PROBLEM_MAP,
  type DsaProblem,
  type DsaSheetPreset,
} from '@/data/dsaSheetsCatalog';
import { cacheBlob, getCachedBlob } from '@/lib/dexie';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { useAuthStore } from '@/stores/useAuthStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

const STORAGE_KEY = 'locus:dsa_sheets_v1';
const BLOB_KEY = 'locus:dsa_sheets_v1';

export interface DsaProblemNotes {
  intuition: string;
  brute: string;
  bruteTc: string;
  bruteSc: string;
  better: string;
  betterTc: string;
  betterSc: string;
  optimal: string;
  optimalTc: string;
  optimalSc: string;
  edgeCases: string;
  updatedAt: string;
}

export interface DsaProblemProgress {
  solved: boolean;
  solvedAt?: string;
  revisit: boolean;
  revisionCount: number;
  lastRevisedAt?: string;
  revisionItemId?: string;
  notes?: DsaProblemNotes;
  updatedAt: string;
}

export type DsaSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CompactCloudDsaPayload {
  v: 1;
  updatedAt: string;
  activeSheetId: string;
  solved: string[];
  revisit: string[];
  revCounts: Record<string, number>;
  notesSummary: Record<string, Pick<DsaProblemNotes, 'intuition' | 'optimal' | 'optimalTc' | 'optimalSc' | 'updatedAt'>>;
}

interface PersistedDsaState {
  version: 1;
  activeSheetId: string;
  progressByProblemId: Record<string, DsaProblemProgress>;
  customSheets: DsaSheetPreset[];
  customProblemsById: Record<string, DsaProblem>;
  lastSyncedAt: string | null;
}

export interface DsaSheetStoreState {
  activeSheetId: string;
  progressByProblemId: Record<string, DsaProblemProgress>;
  customSheets: DsaSheetPreset[];
  customProblemsById: Record<string, DsaProblem>;
  syncStatus: DsaSyncStatus;
  lastSyncedAt: string | null;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  setActiveSheetId: (sheetId: string) => void;
  toggleSolved: (problemId: string) => void;
  toggleRevisit: (problem: DsaProblem) => Promise<boolean>;
  incrementRevisionCount: (problemId: string) => void;
  updateNotes: (problemId: string, patch: Partial<DsaProblemNotes>) => void;
  importCustomSheet: (sheet: DsaSheetPreset, problems: DsaProblem[]) => void;
  deleteCustomSheet: (sheetId: string) => void;
  syncToCloudNow: () => Promise<boolean>;
  getAllSheets: () => DsaSheetPreset[];
  getProblemById: (problemId: string) => DsaProblem | undefined;
}

export function createEmptyNotes(): DsaProblemNotes {
  return {
    intuition: '',
    brute: '',
    bruteTc: '',
    bruteSc: '',
    better: '',
    betterTc: '',
    betterSc: '',
    optimal: '',
    optimalTc: '',
    optimalSc: '',
    edgeCases: '',
    updatedAt: new Date().toISOString(),
  };
}

export function hasNonEmptyNotes(notes?: DsaProblemNotes): boolean {
  if (!notes) return false;
  return Boolean(
    notes.intuition.trim() ||
      notes.brute.trim() ||
      notes.better.trim() ||
      notes.optimal.trim() ||
      notes.edgeCases.trim(),
  );
}

export function buildCompactCloudPayload(
  activeSheetId: string,
  progressByProblemId: Record<string, DsaProblemProgress>,
): CompactCloudDsaPayload {
  const solved: string[] = [];
  const revisit: string[] = [];
  const revCounts: Record<string, number> = {};
  const notesEntries: Array<[string, DsaProblemNotes]> = [];

  for (const [id, entry] of Object.entries(progressByProblemId)) {
    if (entry.solved) solved.push(id);
    if (entry.revisit) revisit.push(id);
    if (entry.revisionCount > 0) revCounts[id] = entry.revisionCount;
    if (entry.notes && hasNonEmptyNotes(entry.notes)) {
      notesEntries.push([id, entry.notes]);
    }
  }

  // Keep user_metadata compact (< ~6KB) by syncing the 20 most recently updated notes summaries
  notesEntries.sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt));
  const notesSummary: CompactCloudDsaPayload['notesSummary'] = {};
  for (const [id, n] of notesEntries.slice(0, 20)) {
    notesSummary[id] = {
      intuition: n.intuition.slice(0, 140),
      optimal: n.optimal.slice(0, 160),
      optimalTc: n.optimalTc.slice(0, 24),
      optimalSc: n.optimalSc.slice(0, 24),
      updatedAt: n.updatedAt,
    };
  }

  return {
    v: 1,
    updatedAt: new Date().toISOString(),
    activeSheetId,
    solved,
    revisit,
    revCounts,
    notesSummary,
  };
}

export function mergeCloudPayloadIntoLocal(
  local: Record<string, DsaProblemProgress>,
  cloud: CompactCloudDsaPayload,
): Record<string, DsaProblemProgress> {
  const merged: Record<string, DsaProblemProgress> = { ...local };
  const solvedSet = new Set(cloud.solved ?? []);
  const revisitSet = new Set(cloud.revisit ?? []);
  const allIds = new Set<string>([
    ...Object.keys(local),
    ...solvedSet,
    ...revisitSet,
    ...Object.keys(cloud.revCounts ?? {}),
    ...Object.keys(cloud.notesSummary ?? {}),
  ]);

  for (const id of allIds) {
    const cur = merged[id];
    const cloudSolved = solvedSet.has(id);
    const cloudRevisit = revisitSet.has(id);
    const cloudRevCount = cloud.revCounts?.[id] ?? 0;
    const cloudNote = cloud.notesSummary?.[id];

    const mergedNotes: DsaProblemNotes | undefined = (() => {
      if (cur?.notes && hasNonEmptyNotes(cur.notes)) {
        if (cloudNote && cloudNote.updatedAt > cur.notes.updatedAt) {
          return {
            ...cur.notes,
            intuition: cloudNote.intuition || cur.notes.intuition,
            optimal: cloudNote.optimal || cur.notes.optimal,
            optimalTc: cloudNote.optimalTc || cur.notes.optimalTc,
            optimalSc: cloudNote.optimalSc || cur.notes.optimalSc,
            updatedAt: cloudNote.updatedAt,
          };
        }
        return cur.notes;
      }
      if (cloudNote) {
        return {
          ...createEmptyNotes(),
          intuition: cloudNote.intuition,
          optimal: cloudNote.optimal,
          optimalTc: cloudNote.optimalTc,
          optimalSc: cloudNote.optimalSc,
          updatedAt: cloudNote.updatedAt,
        };
      }
      return cur?.notes;
    })();

    merged[id] = {
      solved: Boolean(cur?.solved || cloudSolved),
      solvedAt: cur?.solvedAt ?? (cloudSolved ? cloud.updatedAt : undefined),
      revisit: Boolean(cur?.revisit || cloudRevisit),
      revisionCount: Math.max(cur?.revisionCount ?? 0, cloudRevCount),
      lastRevisedAt: cur?.lastRevisedAt,
      revisionItemId: cur?.revisionItemId,
      notes: mergedNotes,
      updatedAt:
        cur?.updatedAt && cur.updatedAt > cloud.updatedAt
          ? cur.updatedAt
          : cloud.updatedAt,
    };
  }

  return merged;
}

let cloudSyncTimer: ReturnType<typeof setTimeout> | null = null;

function persistLocally(state: Pick<DsaSheetStoreState, 'activeSheetId' | 'progressByProblemId' | 'customSheets' | 'customProblemsById' | 'lastSyncedAt'>): void {
  const payload: PersistedDsaState = {
    version: 1,
    activeSheetId: state.activeSheetId,
    progressByProblemId: state.progressByProblemId,
    customSheets: state.customSheets,
    customProblemsById: state.customProblemsById,
    lastSyncedAt: state.lastSyncedAt,
  };
  const serialized = JSON.stringify(payload);
  try {
    debouncedStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // ignore localStorage quota errors
  }
  if (typeof Blob !== 'undefined') {
    void cacheBlob(BLOB_KEY, new Blob([serialized], { type: 'application/json' }), 'application/json').catch(
      () => undefined,
    );
  }
}

function readLocalSnapshotSync(): PersistedDsaState | null {
  try {
    const raw = debouncedStorage.getItem(STORAGE_KEY);
    if (typeof raw !== 'string' || !raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDsaState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      version: 1,
      activeSheetId: typeof parsed.activeSheetId === 'string' ? parsed.activeSheetId : 'striver-a2z',
      progressByProblemId:
        parsed.progressByProblemId && typeof parsed.progressByProblemId === 'object'
          ? parsed.progressByProblemId
          : {},
      customSheets: Array.isArray(parsed.customSheets) ? parsed.customSheets : [],
      customProblemsById:
        parsed.customProblemsById && typeof parsed.customProblemsById === 'object'
          ? parsed.customProblemsById
          : {},
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
    };
  } catch {
    return null;
  }
}

function canSyncSupabase(): boolean {
  const { user, isDemoMode } = useAuthStore.getState();
  return Boolean(
    isSupabaseConfigured &&
      user &&
      !isDemoMode &&
      !user.id.startsWith('local') &&
      (typeof navigator === 'undefined' || navigator.onLine !== false),
  );
}

const initialLocal = readLocalSnapshotSync();

export const useDsaSheetStore = create<DsaSheetStoreState>((set, get) => {
  const scheduleCloudSync = () => {
    if (!canSyncSupabase()) {
      set({ syncStatus: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'idle' });
      return;
    }
    if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(() => {
      void get().syncToCloudNow();
    }, 2000);
  };

  return {
    activeSheetId: initialLocal?.activeSheetId ?? 'striver-a2z',
    progressByProblemId: initialLocal?.progressByProblemId ?? {},
    customSheets: initialLocal?.customSheets ?? [],
    customProblemsById: initialLocal?.customProblemsById ?? {},
    syncStatus: 'idle',
    lastSyncedAt: initialLocal?.lastSyncedAt ?? null,
    hydrated: false,

    hydrate: async () => {
      // 1. Recover from Dexie blob if localStorage was empty/cleared
      let localData = readLocalSnapshotSync();
      if (!localData) {
        try {
          const blobRec = await getCachedBlob(BLOB_KEY);
          if (blobRec) {
            const text = await blobRec.blob.text();
            const parsed = JSON.parse(text) as Partial<PersistedDsaState>;
            if (parsed && typeof parsed === 'object') {
              localData = {
                version: 1,
                activeSheetId: typeof parsed.activeSheetId === 'string' ? parsed.activeSheetId : 'striver-a2z',
                progressByProblemId: parsed.progressByProblemId ?? {},
                customSheets: Array.isArray(parsed.customSheets) ? parsed.customSheets : [],
                customProblemsById: parsed.customProblemsById ?? {},
                lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
              };
            }
          }
        } catch {
          // ignore dexie read failures
        }
      }

      if (localData) {
        set({
          activeSheetId: localData.activeSheetId,
          progressByProblemId: localData.progressByProblemId,
          customSheets: localData.customSheets,
          customProblemsById: localData.customProblemsById,
          lastSyncedAt: localData.lastSyncedAt,
        });
      }

      // 2. Zero-migration cloud hydrate from Supabase user_metadata
      if (canSyncSupabase()) {
        try {
          const { data } = await supabase.auth.getUser();
          const cloudPayload = data?.user?.user_metadata?.locus_dsa_v1 as
            | CompactCloudDsaPayload
            | undefined;
          if (cloudPayload && cloudPayload.v === 1) {
            const merged = mergeCloudPayloadIntoLocal(get().progressByProblemId, cloudPayload);
            const nextState = {
              ...get(),
              progressByProblemId: merged,
              lastSyncedAt: cloudPayload.updatedAt,
              syncStatus: 'synced' as const,
            };
            set(nextState);
            persistLocally(nextState);
          }
        } catch {
          // keep local state silently
        }
      }

      set({ hydrated: true });
    },

    setActiveSheetId: (sheetId) => {
      set({ activeSheetId: sheetId });
      persistLocally(get());
      scheduleCloudSync();
    },

    toggleSolved: (problemId) => {
      const now = new Date().toISOString();
      const cur = get().progressByProblemId[problemId];
      const nextSolved = !cur?.solved;
      const nextMap: Record<string, DsaProblemProgress> = {
        ...get().progressByProblemId,
        [problemId]: {
          solved: nextSolved,
          solvedAt: nextSolved ? now : undefined,
          revisit: cur?.revisit ?? false,
          revisionCount: cur?.revisionCount ?? 0,
          lastRevisedAt: cur?.lastRevisedAt,
          revisionItemId: cur?.revisionItemId,
          notes: cur?.notes,
          updatedAt: now,
        },
      };
      set({ progressByProblemId: nextMap });
      persistLocally(get());
      scheduleCloudSync();
    },

    toggleRevisit: async (problem) => {
      const now = new Date().toISOString();
      const cur = get().progressByProblemId[problem.id];
      const nextRevisit = !cur?.revisit;
      let revisionItemId = cur?.revisionItemId;

      if (nextRevisit && !revisionItemId) {
        try {
          const { activeWorkspaceId, workspaceOrder } = useWorkspaceStore.getState();
          const targetWs =
            activeWorkspaceId !== 'all'
              ? [activeWorkspaceId]
              : workspaceOrder.slice(0, 1);
          const created = await useBatchStore.getState().addManualRevisionItem({
            title: `[DSA] ${problem.title}`,
            excerpt: `${problem.difficulty} · ${problem.pattern} — Flagged for spaced repetition from DSA Sheets.`,
            deepLink: `/batches/sheets?problem=${encodeURIComponent(problem.id)}`,
            sourceType: 'manual',
            workspaceIds: targetWs,
            priority: problem.difficulty === 'Hard' ? 'high' : 'medium',
          });
          if (created?.id) {
            revisionItemId = created.id;
          }
        } catch {
          // non-blocking; still keep local revisit flag
        }
      }

      const nextMap: Record<string, DsaProblemProgress> = {
        ...get().progressByProblemId,
        [problem.id]: {
          solved: cur?.solved ?? false,
          solvedAt: cur?.solvedAt,
          revisit: nextRevisit,
          revisionCount: cur?.revisionCount ?? 0,
          lastRevisedAt: cur?.lastRevisedAt,
          revisionItemId,
          notes: cur?.notes,
          updatedAt: now,
        },
      };
      set({ progressByProblemId: nextMap });
      persistLocally(get());
      scheduleCloudSync();
      return nextRevisit;
    },

    incrementRevisionCount: (problemId) => {
      const now = new Date().toISOString();
      const cur = get().progressByProblemId[problemId];
      const nextMap: Record<string, DsaProblemProgress> = {
        ...get().progressByProblemId,
        [problemId]: {
          solved: cur?.solved ?? true,
          solvedAt: cur?.solvedAt ?? now,
          revisit: cur?.revisit ?? false,
          revisionCount: (cur?.revisionCount ?? 0) + 1,
          lastRevisedAt: now,
          revisionItemId: cur?.revisionItemId,
          notes: cur?.notes,
          updatedAt: now,
        },
      };
      set({ progressByProblemId: nextMap });
      persistLocally(get());
      scheduleCloudSync();
    },

    updateNotes: (problemId, patch) => {
      const now = new Date().toISOString();
      const cur = get().progressByProblemId[problemId];
      const mergedNotes: DsaProblemNotes = {
        ...(cur?.notes ?? createEmptyNotes()),
        ...patch,
        updatedAt: now,
      };
      const nextMap: Record<string, DsaProblemProgress> = {
        ...get().progressByProblemId,
        [problemId]: {
          solved: cur?.solved ?? false,
          solvedAt: cur?.solvedAt,
          revisit: cur?.revisit ?? false,
          revisionCount: cur?.revisionCount ?? 0,
          lastRevisedAt: cur?.lastRevisedAt,
          revisionItemId: cur?.revisionItemId,
          notes: mergedNotes,
          updatedAt: now,
        },
      };
      set({ progressByProblemId: nextMap });
      persistLocally(get());
      scheduleCloudSync();
    },

    importCustomSheet: (sheet, problems) => {
      const nextCustomProblems = { ...get().customProblemsById };
      for (const p of problems) {
        if (!CANONICAL_PROBLEM_MAP[p.id]) {
          nextCustomProblems[p.id] = p;
        }
      }
      set({
        customSheets: [...get().customSheets, sheet],
        customProblemsById: nextCustomProblems,
        activeSheetId: sheet.id,
      });
      persistLocally(get());
      scheduleCloudSync();
    },

    deleteCustomSheet: (sheetId) => {
      const remaining = get().customSheets.filter((s) => s.id !== sheetId);
      set({
        customSheets: remaining,
        activeSheetId: get().activeSheetId === sheetId ? 'striver-a2z' : get().activeSheetId,
      });
      persistLocally(get());
      scheduleCloudSync();
    },

    syncToCloudNow: async () => {
      if (!canSyncSupabase()) {
        set({ syncStatus: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'idle' });
        return false;
      }
      set({ syncStatus: 'syncing' });
      try {
        const payload = buildCompactCloudPayload(get().activeSheetId, get().progressByProblemId);
        const { error } = await supabase.auth.updateUser({
          data: { locus_dsa_v1: payload },
        });
        if (error) {
          set({ syncStatus: 'error' });
          return false;
        }
        set({ syncStatus: 'synced', lastSyncedAt: payload.updatedAt });
        persistLocally(get());
        return true;
      } catch {
        set({ syncStatus: 'error' });
        return false;
      }
    },

    getAllSheets: () => [...BUILTIN_DSA_SHEETS, ...get().customSheets],

    getProblemById: (problemId) =>
      CANONICAL_PROBLEM_MAP[problemId] ?? get().customProblemsById[problemId],
  };
});
