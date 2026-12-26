import { isUuidString } from '@/lib/qaRules';
import { create } from 'zustand';
import { cacheBlob, getCachedBlob } from '@/lib/dexie';
import type { StickyColorToken, StickyColumnId } from '@/lib/commandUtils';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useRetentionStore } from '@/stores/retentionStore';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { safeJsonParse } from '@/lib/utils';
import type { FocusSession, PriorityLevel, StickyNote, Task } from '@/types/database';

const COMMAND_CACHE_KEY = 'locus_command_cache_v1';

interface PersistedCommandSnapshot {
  tasksById: Record<string, Task>;
  taskOrder: string[];
  stickiesById: Record<string, StickyNote>;
  stickyOrder: string[];
  focusSessions: FocusSession[];
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function offsetDateIso(daysFromNow: number, hours = 18): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hours, 0, 0, 0);
  return d.toISOString();
}

function createStarterCommandData(userId: string): PersistedCommandSnapshot {
  const now = new Date().toISOString();

  const tasks: Task[] = [
    {
      id: 'task-exam-1',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'Solve 2025 Linear Algebra Eigenvalues & Diagonalization paper',
      notes: 'Focus on characteristic polynomial shortcuts and Spectral Theorem proofs.',
      priority: 'critical',
      batch_id: 'batch-linear-algebra',
      due_at: offsetDateIso(0, 21),
      is_done: false,
      created_at: offsetDateIso(-1, 9),
      updated_at: now,
    },
    {
      id: 'task-exam-2',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'Review Rank-Nullity & Gram-Schmidt formula deck (Pages 3–5)',
      notes: 'Annotate projection formula and verify orthonormal basis step.',
      priority: 'high',
      batch_id: 'batch-linear-algebra',
      due_at: offsetDateIso(0, 20),
      is_done: false,
      created_at: offsetDateIso(-1, 11),
      updated_at: now,
    },
    {
      id: 'task-exam-3',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'Complete 2×50m deep focus sprints on End-Sem mock questions',
      notes: null,
      priority: 'medium',
      batch_id: null,
      due_at: offsetDateIso(1, 19),
      is_done: false,
      created_at: offsetDateIso(-2, 14),
      updated_at: now,
    },
    {
      id: 'task-exam-4',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'Watch Vectors geometric foundations lecture (Chapter 1)',
      notes: 'Flagged 2:00 concept pin to Exam Revision Queue.',
      priority: 'low',
      batch_id: 'batch-linear-algebra',
      due_at: offsetDateIso(-1, 17),
      is_done: true,
      created_at: offsetDateIso(-3, 10),
      updated_at: now,
    },
    {
      id: 'task-cie-1',
      user_id: userId,
      workspace_id: 'ws-cie',
      title: 'Derive Backpropagation chain-rule Jacobian shapes for CIE Unit 3',
      notes: 'Verify delta^(L) and dL/dW^(l) dimensions before Friday internal.',
      priority: 'critical',
      batch_id: 'batch-neural-cie',
      due_at: offsetDateIso(0, 22),
      is_done: false,
      created_at: offsetDateIso(-1, 13),
      updated_at: now,
    },
    {
      id: 'task-cie-2',
      user_id: userId,
      workspace_id: 'ws-cie',
      title: 'Run Gradient Descent lab notebook & export loss curve screenshot',
      notes: null,
      priority: 'high',
      batch_id: 'batch-neural-cie',
      due_at: offsetDateIso(1, 16),
      is_done: false,
      created_at: offsetDateIso(-2, 12),
      updated_at: now,
    },
    {
      id: 'task-upgrade-1',
      user_id: userId,
      workspace_id: 'ws-upgrade-yourself',
      title: 'Implement Dijkstra + Union-Find templates in TypeScript',
      notes: 'Target clean O((V+E) log V) binary heap implementation.',
      priority: 'high',
      batch_id: 'batch-dsa-core',
      due_at: offsetDateIso(0, 22),
      is_done: false,
      created_at: offsetDateIso(-1, 8),
      updated_at: now,
    },
    {
      id: 'task-upgrade-2',
      user_id: userId,
      workspace_id: 'ws-upgrade-yourself',
      title: 'Practice 3 sliding-window monotonic deque problems',
      notes: null,
      priority: 'medium',
      batch_id: 'batch-dsa-core',
      due_at: offsetDateIso(2, 20),
      is_done: false,
      created_at: offsetDateIso(-2, 18),
      updated_at: now,
    },
  ];

  const stickies: StickyNote[] = [
    {
      id: 'sticky-exam-1',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'Eigenvalue Sanity Check',
      body: 'Trace(A) = sum of eigenvalues. det(A) = product of eigenvalues. Use this immediately to verify 3×3 exam solutions.',
      color_token: 'amber',
      col_status: 'review',
      sort_order: 0,
      created_at: offsetDateIso(-2, 10),
      updated_at: now,
    },
    {
      id: 'sticky-exam-2',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'Rank-Nullity Formula',
      body: 'rank(A) + nullity(A) = number of columns n. If det(A) = 0, column space loses at least one dimension.',
      color_token: 'violet',
      col_status: 'in_progress',
      sort_order: 1,
      created_at: offsetDateIso(-2, 11),
      updated_at: now,
    },
    {
      id: 'sticky-exam-3',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'Gram-Schmidt Steps',
      body: 'Subtract projections onto all previous orthogonal basis vectors, then normalize each vector to unit length.',
      color_token: 'cyan',
      col_status: 'todo',
      sort_order: 2,
      created_at: offsetDateIso(-1, 15),
      updated_at: now,
    },
    {
      id: 'sticky-exam-4',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'Matrix Composition Order',
      body: 'B · A applies A first, then B. Shear-then-Rotate != Rotate-then-Shear.',
      color_token: 'emerald',
      col_status: 'mastered',
      sort_order: 3,
      created_at: offsetDateIso(-3, 9),
      updated_at: now,
    },
    {
      id: 'sticky-cie-1',
      user_id: userId,
      workspace_id: 'ws-cie',
      title: 'Backprop Weight Gradient',
      body: 'dL/dW^(l) = delta^(l) · (a^(l-1))^T — always match (out_dim × in_dim).',
      color_token: 'rose',
      col_status: 'review',
      sort_order: 0,
      created_at: offsetDateIso(-1, 14),
      updated_at: now,
    },
    {
      id: 'sticky-upgrade-1',
      user_id: userId,
      workspace_id: 'ws-upgrade-yourself',
      title: 'DSU Complexity Reminder',
      body: 'Path compression + union by rank gives O(α(n)) amortized — essentially constant time for Kruskal MST.',
      color_token: 'cyan',
      col_status: 'in_progress',
      sort_order: 0,
      created_at: offsetDateIso(-1, 16),
      updated_at: now,
    },
  ];

  // Deterministic 90-day focus_sessions seed across ALL workspaces (6-day active streak ending today)
  const focusSessions: FocusSession[] = [];
  const wsCycle = ['ws-exam', 'ws-cie', 'ws-upgrade-yourself'];
  const batchByWs: Record<string, string | null> = {
    'ws-exam': 'batch-linear-algebra',
    'ws-cie': 'batch-neural-cie',
    'ws-upgrade-yourself': 'batch-dsa-core',
  };

  for (let daysAgo = 0; daysAgo < 84; daysAgo += 1) {
    // Active 6-day streak ending today, plus realistic study rhythm over 90 days
    const inActiveStreak = daysAgo <= 5;
    const waveHit = (daysAgo * 7 + 3) % 11 < 6;
    if (!inActiveStreak && !waveHit) continue;

    const wsId = wsCycle[daysAgo % wsCycle.length] ?? 'ws-exam';
    const sessionCount = inActiveStreak
      ? daysAgo % 2 === 0
        ? 2
        : 1
      : daysAgo % 5 === 0
        ? 2
        : 1;

    for (let s = 0; s < sessionCount; s += 1) {
      const mins = (daysAgo + s) % 3 === 0 ? 50 : 25;
      const completedAt = offsetDateIso(-daysAgo, 10 + s * 4);
      focusSessions.push({
        id: `seed-fs-${daysAgo}-${s}`,
        user_id: userId,
        workspace_id: wsId,
        mode: mins === 50 ? 'deep' : 'pomodoro',
        duration_mins: mins,
        batch_id: batchByWs[wsId] ?? null,
        completed_at: completedAt,
        created_at: completedAt,
        updated_at: completedAt,
      });
    }
  }

  const tasksById: Record<string, Task> = {};
  const taskOrder: string[] = [];
  for (const t of tasks) {
    tasksById[t.id] = t;
    taskOrder.push(t.id);
  }

  const stickiesById: Record<string, StickyNote> = {};
  const stickyOrder: string[] = [];
  for (const st of stickies) {
    stickiesById[st.id] = st;
    stickyOrder.push(st.id);
  }

  return {
    tasksById,
    taskOrder,
    stickiesById,
    stickyOrder,
    focusSessions,
  };
}

function loadCachedCommand(): PersistedCommandSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = debouncedStorage.getItem(COMMAND_CACHE_KEY) as string | null;
    return safeJsonParse<PersistedCommandSnapshot | null>(raw, null);
  } catch {
    return null;
  }
}

function saveCachedCommand(snapshot: PersistedCommandSnapshot): void {
  if (typeof window === 'undefined') return;
  debouncedStorage.setItem(COMMAND_CACHE_KEY, JSON.stringify(snapshot));
}

export interface CreateTaskInput {
  workspaceId: string;
  title: string;
  notes?: string | null;
  priority: PriorityLevel;
  batchId?: string | null;
  dueAt?: string | null;
}

export interface CreateStickyInput {
  workspaceId: string;
  title: string;
  body?: string | null;
  colorToken: StickyColorToken;
  colStatus: StickyColumnId;
}

interface CommandStoreState extends PersistedCommandSnapshot {
  isLoaded: boolean;
  isDemoMode: boolean;
  ownerUserId: string | null;

  loadCommandData: (userId: string, isDemoMode: boolean) => Promise<void>;

  // Tasks CRUD
  createTask: (input: CreateTaskInput) => Promise<Task | null>;
  importTasks: (
    workspaceId: string,
    items: Array<{
      title: string;
      notes?: string | null;
      priority: PriorityLevel;
      dueAt?: string | null;
      isDone?: boolean;
    }>,
    mode: 'merge' | 'replace',
  ) => Promise<number>;
  toggleTaskDone: (taskId: string) => Promise<boolean>;
  editTaskDetails: (
    taskId: string,
    patch: Partial<Pick<Task, 'title' | 'notes' | 'priority' | 'due_at'>> & Pick<Task, 'title' | 'notes'>,
  ) => Promise<void>;
  updateTaskPriority: (taskId: string, priority: PriorityLevel) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;

  // Sticky Notes CRUD
  createSticky: (input: CreateStickyInput) => Promise<StickyNote | null>;
  updateSticky: (
    stickyId: string,
    patch: Partial<Pick<StickyNote, 'title' | 'body' | 'color_token' | 'col_status'>>,
  ) => Promise<void>;
  moveStickyColumn: (stickyId: string, colStatus: StickyColumnId) => Promise<void>;
  deleteSticky: (stickyId: string) => Promise<void>;

  // Focus Sessions (fed by usePomodoroStore on sprint completion)
  recordFocusSession: (session: FocusSession) => void;
}

const initialSeed = createStarterCommandData('local-guest');
type TaskSnapshot = Pick<PersistedCommandSnapshot, 'taskOrder' | 'tasksById'>;
const taskCacheKey = (userId: string) => 'command/tasks/' + userId;
async function cachedTasks(userId: string) {
  try {
    const cached = await getCachedBlob(taskCacheKey(userId));
    if (cached) {
      const data = safeJsonParse<TaskSnapshot | null>(await cached.blob.text(), null);
      if (
        data &&
        Array.isArray(data.taskOrder) &&
        data.tasksById &&
        data.taskOrder.every((id) => data.tasksById[id]?.user_id === userId)
      )
        return data;
    }
  } catch {
    /* IndexedDB may be unavailable in private browsing. */
  }
  return null;
}
const initialCache = loadCachedCommand();

export const useCommandStore = create<CommandStoreState>((set, get) => {
  const persist = () => {
    const s = get();
    if (s.ownerUserId && typeof indexedDB !== 'undefined') {
      const taskData = { tasksById: s.tasksById, taskOrder: s.taskOrder };
      void cacheBlob(
        taskCacheKey(s.ownerUserId),
        new Blob([JSON.stringify(taskData)], { type: 'application/json' }),
      ).catch(() => undefined);
    }
    saveCachedCommand({
      tasksById: s.tasksById,
      taskOrder: s.taskOrder,
      stickiesById: s.stickiesById,
      stickyOrder: s.stickyOrder,
      focusSessions: s.focusSessions,
    });
  };

  return {
    tasksById: initialCache?.tasksById ?? initialSeed.tasksById,
    taskOrder: initialCache?.taskOrder ?? initialSeed.taskOrder,
    stickiesById: initialCache?.stickiesById ?? initialSeed.stickiesById,
    stickyOrder: initialCache?.stickyOrder ?? initialSeed.stickyOrder,
    focusSessions: initialCache?.focusSessions ?? initialSeed.focusSessions,
    isLoaded: false,
    isDemoMode: false,
    ownerUserId: null,

    loadCommandData: async (userId, isDemoMode) => {
      const initial = get().tasksById;
      const offline = await cachedTasks(userId);
      if (offline && get().tasksById === initial) set(offline);
      if (!isSupabaseConfigured || isDemoMode) {
        const s = get();
        const hasTasks = s.taskOrder.length > 0;
        const hasStickies = s.stickyOrder.length > 0;
        const hasSessions = s.focusSessions.length > 0;
        if (!hasTasks || !hasStickies || !hasSessions) {
          const seed = createStarterCommandData(userId);
          set({
            tasksById: hasTasks ? s.tasksById : seed.tasksById,
            taskOrder: hasTasks ? s.taskOrder : seed.taskOrder,
            stickiesById: hasStickies ? s.stickiesById : seed.stickiesById,
            stickyOrder: hasStickies ? s.stickyOrder : seed.stickyOrder,
            focusSessions: hasSessions ? s.focusSessions : seed.focusSessions,
            ownerUserId: userId,
            isDemoMode: true,
            isLoaded: true,
          });
        } else {
          set({ ownerUserId: userId, isDemoMode: true, isLoaded: true });
        }
        persist();
        return;
      }

      try {
        const [tasksRes, stickiesRes, sessionsRes] = await Promise.all([
          supabase
            .from('tasks')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false }),
          supabase
            .from('sticky_notes')
            .select('*')
            .eq('user_id', userId)
            .order('sort_order', { ascending: true }),
          supabase
            .from('focus_sessions')
            .select('*')
            .eq('user_id', userId)
            .order('completed_at', { ascending: false })
            .limit(400),
        ]);

        if (tasksRes.error || stickiesRes.error || sessionsRes.error) {
          set({ ownerUserId: userId, isDemoMode: true, isLoaded: true });
          persist();
          return;
        }

        const remoteTasks = tasksRes.data ?? [];
        const remoteStickies = stickiesRes.data ?? [];
        const remoteSessions = sessionsRes.data ?? [];

        const tasksById: Record<string, Task> = {};
        const taskOrder: string[] = [];
        for (const t of remoteTasks) {
          tasksById[t.id] = t;
          taskOrder.push(t.id);
        }

        const stickiesById: Record<string, StickyNote> = {};
        const stickyOrder: string[] = [];
        for (const st of remoteStickies) {
          stickiesById[st.id] = st;
          stickyOrder.push(st.id);
        }

        set({
          tasksById,
          taskOrder,
          stickiesById,
          stickyOrder,
          focusSessions: remoteSessions,
          ownerUserId: userId,
          isDemoMode: false,
          isLoaded: true,
        });
        persist();
      } catch {
        set({ ownerUserId: userId, isDemoMode: true, isLoaded: true });
        persist();
      }
    },

    createTask: async (input) => {
      const title = input.title.trim();
      if (!title) return null;

      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();

      let created: Task = {
        id: makeUuid(),
        user_id: userId,
        workspace_id: input.workspaceId,
        title,
        notes: input.notes?.trim() || null,
        priority: input.priority,
        batch_id: input.batchId || null,
        due_at: input.dueAt || null,
        is_done: false,
        created_at: now,
        updated_at: now,
      };

      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        const { data } = await supabase
          .from('tasks')
          .insert({
            user_id: state.ownerUserId,
            workspace_id: created.workspace_id,
            title: created.title,
            notes: created.notes,
            priority: created.priority,
            batch_id: created.batch_id,
            due_at: created.due_at,
            is_done: false,
          })
          .select('*')
          .single();
        if (data) created = data;
      }

      set((s) => ({
        tasksById: { ...s.tasksById, [created.id]: created },
        taskOrder: [created.id, ...s.taskOrder],
      }));
      persist();
      return created;
    },

    importTasks: async (workspaceId, items, mode) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();

      const createdList: Task[] = items
        .filter((it) => it.title.trim().length > 0)
        .map((it) => ({
          id: makeUuid(),
          user_id: userId,
          workspace_id: workspaceId,
          title: it.title.trim(),
          notes: it.notes?.trim() || null,
          priority: it.priority,
          batch_id: null,
          due_at: it.dueAt || null,
          is_done: Boolean(it.isDone),
          created_at: now,
          updated_at: now,
        }));

      if (createdList.length === 0) return 0;

      const removedIds: string[] = [];
      set((s) => {
        const nextMap: Record<string, Task> = {};
        const nextOrder: string[] = [];

        if (mode === 'replace') {
          for (const id of s.taskOrder) {
            const existing = s.tasksById[id];
            if (!existing) continue;
            if (existing.workspace_id === workspaceId) {
              removedIds.push(id);
            } else {
              nextMap[id] = existing;
              nextOrder.push(id);
            }
          }
        } else {
          Object.assign(nextMap, s.tasksById);
          nextOrder.push(...s.taskOrder);
        }

        const newIds: string[] = [];
        for (const task of createdList) {
          nextMap[task.id] = task;
          newIds.push(task.id);
        }

        return {
          tasksById: nextMap,
          taskOrder: [...newIds, ...nextOrder],
        };
      });
      persist();

      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        if (mode === 'replace' && removedIds.length > 0) {
          await supabase.from('tasks').delete().in('id', removedIds);
        }
        await supabase.from('tasks').insert(
          createdList.map((t) => ({
            id: t.id,
            user_id: state.ownerUserId as string,
            workspace_id: t.workspace_id,
            title: t.title,
            notes: t.notes,
            priority: t.priority,
            batch_id: null,
            due_at: t.due_at,
            is_done: t.is_done,
          })),
        );
      }

      return createdList.length;
    },

    toggleTaskDone: async (taskId) => {
      const target = get().tasksById[taskId];
      if (!target) return false;
      const nextDone = !target.is_done;
      const updated: Task = {
        ...target,
        is_done: nextDone,
        updated_at: new Date().toISOString(),
      };

      set((s) => ({
        tasksById: { ...s.tasksById, [taskId]: updated },
      }));
      persist();

      if (nextDone) {
        useRetentionStore.getState().recordStudyActivity({ kind: 'task', amount: 1 });
      }

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase.from('tasks').update({ is_done: nextDone }).eq('id', taskId);
      }

      return nextDone;
    },

    editTaskDetails: async (taskId, patch) => {
      const { ownerUserId, isDemoMode, tasksById } = get();
      if (!tasksById[taskId]) throw new Error('This task is no longer available.');
      const title = patch.title.trim();
      if (!title) throw new Error('Enter a task title.');
      const details: Partial<Task> = {
        title,
        notes: patch.notes?.trim() || null,
        ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
        ...(patch.due_at !== undefined ? { due_at: patch.due_at } : {}),
        updated_at: new Date().toISOString(),
      };
      if (
        isSupabaseConfigured &&
        !isDemoMode &&
        !useAuthStore.getState().isDemoMode &&
        ownerUserId &&
        isUuidString(ownerUserId)
      ) {
        const { error } = await supabase
          .from('tasks')
          .update(details)
          .eq('id', taskId)
          .select('id')
          .single();
        if (error) throw new Error(error.message);
      }
      const current = get();
      if (current.ownerUserId !== ownerUserId || !current.tasksById[taskId]) return;
      set({
        tasksById: {
          ...current.tasksById,
          [taskId]: { ...current.tasksById[taskId], ...details },
        },
      });
      persist();
    },

    updateTaskPriority: async (taskId, priority) => {
      const target = get().tasksById[taskId];
      if (!target) return;
      const updated: Task = {
        ...target,
        priority,
        updated_at: new Date().toISOString(),
      };
      set((s) => ({
        tasksById: { ...s.tasksById, [taskId]: updated },
      }));
      persist();

      const ownerId = get().ownerUserId;
      if (
        isSupabaseConfigured &&
        !get().isDemoMode &&
        !useAuthStore.getState().isDemoMode &&
        ownerId &&
        isUuidString(ownerId)
      ) {
        await supabase.from('tasks').update({ priority }).eq('id', taskId);
      }
    },

    deleteTask: async (taskId) => {
      set((s) => {
        const nextMap = { ...s.tasksById };
        delete nextMap[taskId];
        return {
          tasksById: nextMap,
          taskOrder: s.taskOrder.filter((id) => id !== taskId),
        };
      });
      persist();

      const ownerId = get().ownerUserId;
      if (
        isSupabaseConfigured &&
        !get().isDemoMode &&
        !useAuthStore.getState().isDemoMode &&
        ownerId &&
        isUuidString(ownerId)
      ) {
        await supabase.from('tasks').delete().eq('id', taskId);
      }
    },

    createSticky: async (input) => {
      const title = input.title.trim();
      if (!title) return null;

      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const sortOrder = state.stickyOrder.length;

      let created: StickyNote = {
        id: makeUuid(),
        user_id: userId,
        workspace_id: input.workspaceId,
        title,
        body: input.body?.trim() || null,
        color_token: input.colorToken,
        col_status: input.colStatus,
        sort_order: sortOrder,
        created_at: now,
        updated_at: now,
      };

      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        const { data } = await supabase
          .from('sticky_notes')
          .insert({
            user_id: state.ownerUserId,
            workspace_id: created.workspace_id,
            title: created.title,
            body: created.body,
            color_token: created.color_token,
            col_status: created.col_status,
            sort_order: created.sort_order,
          })
          .select('*')
          .single();
        if (data) created = data;
      }

      set((s) => ({
        stickiesById: { ...s.stickiesById, [created.id]: created },
        stickyOrder: [created.id, ...s.stickyOrder],
      }));
      persist();
      return created;
    },

    updateSticky: async (stickyId, patch) => {
      const target = get().stickiesById[stickyId];
      if (!target) return;
      const updated: StickyNote = {
        ...target,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      set((s) => ({
        stickiesById: { ...s.stickiesById, [stickyId]: updated },
      }));
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase.from('sticky_notes').update(patch).eq('id', stickyId);
      }
    },

    moveStickyColumn: async (stickyId, colStatus) => {
      await get().updateSticky(stickyId, { col_status: colStatus });
    },

    deleteSticky: async (stickyId) => {
      set((s) => {
        const nextMap = { ...s.stickiesById };
        delete nextMap[stickyId];
        return {
          stickiesById: nextMap,
          stickyOrder: s.stickyOrder.filter((id) => id !== stickyId),
        };
      });
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase.from('sticky_notes').delete().eq('id', stickyId);
      }
    },

    recordFocusSession: (session) => {
      set((s) => ({
        focusSessions: [session, ...s.focusSessions].slice(0, 500),
      }));
      persist();
    },
  };
});
