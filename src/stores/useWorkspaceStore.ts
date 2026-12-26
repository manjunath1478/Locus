import { create } from 'zustand';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { safeJsonParse } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import type { ThemeId, Workspace } from '@/types/database';

export type ActiveWorkspaceId = string | 'all';

const WORKSPACES_STORAGE_KEY = 'locus_workspaces_cache_v1';

/** Matches the 280ms Rajamouli parallax camera pan in AppShell. */
export const WORKSPACE_SWITCH_DURATION_MS = 280;

export interface CreateWorkspaceInput {
  name: string;
  icon?: string;
  badgeColor?: string;
  themeOverride?: ThemeId | null;
}

export function createStarterWorkspaces(userId: string): Workspace[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'ws-upgrade-yourself',
      user_id: userId,
      name: 'Upgrade Yourself',
      slug: 'upgrade-yourself',
      icon: 'upgrade-yourself',
      badge_color: '#00F0FF',
      theme_override: null,
      sort_order: 0,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'ws-cie',
      user_id: userId,
      name: 'CIE',
      slug: 'cie',
      icon: 'cie',
      badge_color: '#8B5CF6',
      theme_override: null,
      sort_order: 1,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'ws-exam',
      user_id: userId,
      name: 'Exam',
      slug: 'exam',
      icon: 'exam',
      badge_color: '#F59E0B',
      theme_override: null,
      sort_order: 2,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
  ];
}

export function normalizeWorkspaces(list: Workspace[]): {
  workspaces: Record<string, Workspace>;
  workspaceOrder: string[];
} {
  const sorted = [...list]
    .filter((ws) => !ws.is_archived)
    .sort((a, b) => a.sort_order - b.sort_order);

  const workspaces: Record<string, Workspace> = {};
  const workspaceOrder: string[] = [];
  for (const ws of sorted) {
    workspaces[ws.id] = ws;
    workspaceOrder.push(ws.id);
  }
  return { workspaces, workspaceOrder };
}

export function resolveActiveWorkspaceId(
  workspaces: Record<string, Workspace>,
  workspaceOrder: readonly string[],
  preferredIds: ReadonlyArray<ActiveWorkspaceId | null | undefined> = [],
): ActiveWorkspaceId {
  for (const candidate of preferredIds) {
    if (!candidate) {
      continue;
    }
    if (candidate === 'all' || workspaces[candidate]) {
      return candidate;
    }
  }

  for (const id of workspaceOrder) {
    if (workspaces[id]?.slug === 'exam') {
      return id;
    }
  }

  return workspaceOrder[0] ?? 'all';
}

export function computeWorkspaceSwitchDirection(
  order: readonly string[],
  previousId: ActiveWorkspaceId,
  nextId: ActiveWorkspaceId,
): -1 | 1 {
  const indexOf = (id: ActiveWorkspaceId) =>
    id === 'all' ? order.length : order.indexOf(id);

  const prevIdx = indexOf(previousId);
  const nextIdx = indexOf(nextId);

  if (prevIdx === -1 || nextIdx === -1 || prevIdx === nextIdx) {
    return 1;
  }
  return nextIdx > prevIdx ? 1 : -1;
}

export function computeNextWorkspaceId(
  order: readonly string[],
  currentId: ActiveWorkspaceId,
  step: -1 | 1,
  includeAll = true,
): ActiveWorkspaceId {
  const ring: ActiveWorkspaceId[] = includeAll ? [...order, 'all'] : [...order];
  if (ring.length === 0) {
    return 'all';
  }
  const currentIdx = ring.indexOf(currentId);
  if (currentIdx === -1) {
    return ring[0] ?? 'all';
  }
  const nextIdx = (currentIdx + step + ring.length) % ring.length;
  return ring[nextIdx] ?? 'all';
}

export function slugifyWorkspaceName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `space-${Date.now().toString(36)}`;
}

interface PersistedWorkspaceState {
  ownerUserId?: string | null;
  workspaces: Record<string, Workspace>;
  workspaceOrder: string[];
  activeWorkspaceId: ActiveWorkspaceId;
}

function validateCachedWorkspaces(
  raw: PersistedWorkspaceState | null,
): PersistedWorkspaceState | null {
  if (
    !raw ||
    typeof raw !== 'object' ||
    !raw.workspaces ||
    typeof raw.workspaces !== 'object' ||
    !Array.isArray(raw.workspaceOrder)
  ) {
    return null;
  }

  const validOrder = raw.workspaceOrder.filter(
    (id): id is string =>
      typeof id === 'string' &&
      Boolean(raw.workspaces[id]) &&
      !raw.workspaces[id].is_archived,
  );

  if (validOrder.length === 0) {
    return null;
  }

  const cleanWorkspaces: Record<string, Workspace> = {};
  for (const id of validOrder) {
    cleanWorkspaces[id] = raw.workspaces[id];
  }

  const activeWorkspaceId = resolveActiveWorkspaceId(
    cleanWorkspaces,
    validOrder,
    [raw.activeWorkspaceId],
  );

  return {
    ownerUserId: typeof raw.ownerUserId === 'string' ? raw.ownerUserId : null,
    workspaces: cleanWorkspaces,
    workspaceOrder: validOrder,
    activeWorkspaceId,
  };
}

function loadCachedWorkspaces(): PersistedWorkspaceState | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = debouncedStorage.getItem(WORKSPACES_STORAGE_KEY) as string | null;
    const parsed = safeJsonParse<PersistedWorkspaceState | null>(raw, null);
    return validateCachedWorkspaces(parsed);
  } catch {
    return null;
  }
}

function saveCachedWorkspaces(state: PersistedWorkspaceState): void {
  if (typeof window === 'undefined') {
    return;
  }
  debouncedStorage.setItem(WORKSPACES_STORAGE_KEY, JSON.stringify(state));
}

export interface WorkspaceState {
  workspaces: Record<string, Workspace>;
  workspaceOrder: string[];
  activeWorkspaceId: ActiveWorkspaceId;
  previousWorkspaceId: ActiveWorkspaceId | null;
  switchDirection: -1 | 1;
  isSwitching: boolean;
  switchCount: number;
  lastSwitchedAt: number | null;
  isLoading: boolean;
  isLoaded: boolean;
  error: string | null;
  isDemoMode: boolean;
  ownerUserId: string | null;
  loadWorkspaces: (
    userId: string,
    isDemoMode: boolean,
    preferredWorkspaceId?: string | null,
  ) => Promise<void>;
  setActiveWorkspace: (nextId: ActiveWorkspaceId) => void;
  completeWorkspaceSwitch: () => void;
  selectWorkspaceByIndex: (zeroBasedIndex: number) => void;
  cycleWorkspace: (step: -1 | 1) => void;
  switchToPreviousWorkspace: () => void;
  createWorkspace: (input: CreateWorkspaceInput) => Promise<Workspace | null>;
  updateWorkspace: (
    id: string,
    patch: Partial<
      Pick<Workspace, 'name' | 'badge_color' | 'icon' | 'theme_override'>
    >,
  ) => Promise<void>;
  reorderWorkspaces: (fromIndex: number, toIndex: number) => Promise<void>;
  archiveWorkspace: (id: string) => Promise<boolean>;
  resetWorkspaces: () => void;
  getActiveWorkspace: () => Workspace | null;
}

const starter = normalizeWorkspaces(createStarterWorkspaces('local-guest'));
const cached = loadCachedWorkspaces();

let switchSettlementTimer: ReturnType<typeof setTimeout> | null = null;

function clearSwitchTimer(): void {
  if (switchSettlementTimer !== null) {
    clearTimeout(switchSettlementTimer);
    switchSettlementTimer = null;
  }
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => {
  const persist = () => {
    const s = get();
    saveCachedWorkspaces({
      ownerUserId: s.ownerUserId,
      workspaces: s.workspaces,
      workspaceOrder: s.workspaceOrder,
      activeWorkspaceId: s.activeWorkspaceId,
    });
  };

  const applyThemeOverrideForWorkspace = (
    activeId: ActiveWorkspaceId,
    workspacesMap: Record<string, Workspace>,
  ) => {
    const activeWs =
      activeId === 'all' ? null : workspacesMap[activeId] ?? null;
    useThemeStore.getState().setThemeOverride(activeWs?.theme_override ?? null);
  };

  const scheduleSwitchSettlement = () => {
    clearSwitchTimer();
    const delay =
      useThemeStore.getState().motionMode === 'minimal'
        ? 0
        : WORKSPACE_SWITCH_DURATION_MS;

    if (delay === 0) {
      set({ isSwitching: false });
      return;
    }

    switchSettlementTimer = setTimeout(() => {
      switchSettlementTimer = null;
      if (get().isSwitching) {
        set({ isSwitching: false });
      }
    }, delay);
  };

  return {
    workspaces: cached?.workspaces ?? starter.workspaces,
    workspaceOrder: cached?.workspaceOrder ?? starter.workspaceOrder,
    activeWorkspaceId: cached?.activeWorkspaceId ?? 'ws-exam',
    previousWorkspaceId: null,
    switchDirection: 1,
    isSwitching: false,
    switchCount: 0,
    lastSwitchedAt: null,
    isLoading: false,
    isLoaded: false,
    error: null,
    isDemoMode: false,
    ownerUserId: cached?.ownerUserId ?? null,

    getActiveWorkspace: () => {
      const s = get();
      if (s.activeWorkspaceId === 'all') {
        return null;
      }
      return s.workspaces[s.activeWorkspaceId] ?? null;
    },

    loadWorkspaces: async (userId, isDemoMode, preferredWorkspaceId = null) => {
      set({ isLoading: true, error: null });

      if (!isSupabaseConfigured || isDemoMode) {
        const existing = get();
        const isSameOwner =
          existing.ownerUserId === null || existing.ownerUserId === userId;
        const hasSpaces = isSameOwner && existing.workspaceOrder.length > 0;
        const normalized = hasSpaces
          ? {
              workspaces: existing.workspaces,
              workspaceOrder: existing.workspaceOrder,
            }
          : normalizeWorkspaces(createStarterWorkspaces(userId));

        const activeId = resolveActiveWorkspaceId(
          normalized.workspaces,
          normalized.workspaceOrder,
          [
            preferredWorkspaceId,
            isSameOwner ? existing.activeWorkspaceId : null,
          ],
        );

        set({
          ...normalized,
          activeWorkspaceId: activeId,
          previousWorkspaceId: isSameOwner ? existing.previousWorkspaceId : null,
          ownerUserId: userId,
          isDemoMode: true,
          isLoading: false,
          isLoaded: true,
          error: null,
        });

        applyThemeOverrideForWorkspace(activeId, normalized.workspaces);
        persist();
        return;
      }

      const { data, error } = await supabase
        .from('workspaces')
        .select('*')
        .eq('user_id', userId)
        .eq('is_archived', false)
        .order('sort_order', { ascending: true });

      if (error || !data || data.length === 0) {
        const fallback = normalizeWorkspaces(createStarterWorkspaces(userId));
        const activeId = resolveActiveWorkspaceId(
          fallback.workspaces,
          fallback.workspaceOrder,
          [preferredWorkspaceId, get().activeWorkspaceId],
        );
        set({
          ...fallback,
          activeWorkspaceId: activeId,
          ownerUserId: userId,
          isDemoMode: Boolean(error),
          isLoading: false,
          isLoaded: true,
          error: error ? error.message : null,
        });
        applyThemeOverrideForWorkspace(activeId, fallback.workspaces);
        persist();
        return;
      }

      const normalized = normalizeWorkspaces(data);
      const isSameOwner =
        get().ownerUserId === null || get().ownerUserId === userId;
      const resolvedActive = resolveActiveWorkspaceId(
        normalized.workspaces,
        normalized.workspaceOrder,
        [
          preferredWorkspaceId,
          isSameOwner ? get().activeWorkspaceId : null,
        ],
      );

      set({
        ...normalized,
        activeWorkspaceId: resolvedActive,
        previousWorkspaceId: isSameOwner ? get().previousWorkspaceId : null,
        ownerUserId: userId,
        isDemoMode: false,
        isLoading: false,
        isLoaded: true,
        error: null,
      });

      applyThemeOverrideForWorkspace(resolvedActive, normalized.workspaces);
      persist();
    },

    setActiveWorkspace: (nextId) => {
      const state = get();
      if (state.activeWorkspaceId === nextId) {
        return;
      }
      if (nextId !== 'all' && !state.workspaces[nextId]) {
        return;
      }

      const direction = computeWorkspaceSwitchDirection(
        state.workspaceOrder,
        state.activeWorkspaceId,
        nextId,
      );

      set({
        previousWorkspaceId: state.activeWorkspaceId,
        activeWorkspaceId: nextId,
        switchDirection: direction,
        isSwitching: true,
        switchCount: state.switchCount + 1,
        lastSwitchedAt: Date.now(),
      });

      scheduleSwitchSettlement();
      applyThemeOverrideForWorkspace(nextId, state.workspaces);
      persist();

      if (
        isSupabaseConfigured &&
        !state.isDemoMode &&
        state.ownerUserId &&
        nextId !== 'all'
      ) {
        void supabase
          .from('profiles')
          .update({ active_workspace_id: nextId })
          .eq('id', state.ownerUserId);
      }
    },

    completeWorkspaceSwitch: () => {
      clearSwitchTimer();
      if (get().isSwitching) {
        set({ isSwitching: false });
      }
    },

    selectWorkspaceByIndex: (zeroBasedIndex) => {
      const { workspaceOrder, setActiveWorkspace } = get();
      if (zeroBasedIndex < 0) {
        return;
      }
      if (zeroBasedIndex === workspaceOrder.length) {
        setActiveWorkspace('all');
        return;
      }
      const targetId = workspaceOrder[zeroBasedIndex];
      if (targetId) {
        setActiveWorkspace(targetId);
      }
    },

    cycleWorkspace: (step) => {
      const { workspaceOrder, activeWorkspaceId, setActiveWorkspace } = get();
      const nextId = computeNextWorkspaceId(
        workspaceOrder,
        activeWorkspaceId,
        step,
        true,
      );
      setActiveWorkspace(nextId);
    },

    switchToPreviousWorkspace: () => {
      const { previousWorkspaceId, workspaces, setActiveWorkspace } = get();
      if (!previousWorkspaceId) {
        return;
      }
      if (previousWorkspaceId === 'all' || workspaces[previousWorkspaceId]) {
        setActiveWorkspace(previousWorkspaceId);
      }
    },

    createWorkspace: async (input) => {
      const trimmed = input.name.trim();
      if (!trimmed) {
        return null;
      }

      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const sortOrder = state.workspaceOrder.length;
      const slug = slugifyWorkspaceName(trimmed);
      const localId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `ws-${Date.now().toString(36)}`;

      const created: Workspace = {
        id: localId,
        user_id: userId,
        name: trimmed,
        slug,
        icon: input.icon ?? 'dashboard',
        badge_color: input.badgeColor ?? '#8B5CF6',
        theme_override: input.themeOverride ?? null,
        sort_order: sortOrder,
        is_archived: false,
        created_at: now,
        updated_at: now,
      };

      let savedRecord = created;
      if (
        isSupabaseConfigured &&
        !state.isDemoMode &&
        state.ownerUserId &&
        !state.ownerUserId.startsWith('local')
      ) {
        const { data, error } = await supabase
          .from('workspaces')
          .insert({
            user_id: state.ownerUserId,
            name: created.name,
            slug: `${created.slug}-${Date.now().toString(36).slice(-4)}`,
            icon: created.icon,
            badge_color: created.badge_color,
            theme_override: created.theme_override,
            sort_order: created.sort_order,
          })
          .select('*')
          .single();

        if (data) {
          savedRecord = data;
        } else if (error) {
          set({ error: error.message });
        }
      }

      const nextWorkspaces = {
        ...get().workspaces,
        [savedRecord.id]: savedRecord,
      };
      const nextOrder = [...get().workspaceOrder, savedRecord.id];

      set({
        workspaces: nextWorkspaces,
        workspaceOrder: nextOrder,
      });

      get().setActiveWorkspace(savedRecord.id);
      persist();
      return savedRecord;
    },

    updateWorkspace: async (id, patch) => {
      const existing = get().workspaces[id];
      if (!existing) {
        return;
      }

      const updated: Workspace = {
        ...existing,
        ...patch,
        updated_at: new Date().toISOString(),
      };

      set((state) => ({
        workspaces: {
          ...state.workspaces,
          [id]: updated,
        },
      }));

      if (get().activeWorkspaceId === id && 'theme_override' in patch) {
        useThemeStore.getState().setThemeOverride(updated.theme_override ?? null);
      }

      persist();

      if (
        isSupabaseConfigured &&
        !get().isDemoMode &&
        get().ownerUserId &&
        !id.startsWith('ws-')
      ) {
        const { error } = await supabase
          .from('workspaces')
          .update(patch)
          .eq('id', id);
        if (error) {
          set({ error: error.message });
        }
      }
    },

    reorderWorkspaces: async (fromIndex, toIndex) => {
      const state = get();
      const order = [...state.workspaceOrder];
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= order.length ||
        toIndex >= order.length ||
        fromIndex === toIndex
      ) {
        return;
      }

      const [moved] = order.splice(fromIndex, 1);
      if (!moved) return;
      order.splice(toIndex, 0, moved);

      const now = new Date().toISOString();
      const nextWorkspaces: Record<string, Workspace> = { ...state.workspaces };
      order.forEach((wsId, idx) => {
        const ws = nextWorkspaces[wsId];
        if (ws) {
          nextWorkspaces[wsId] = { ...ws, sort_order: idx, updated_at: now };
        }
      });

      set({ workspaces: nextWorkspaces, workspaceOrder: order });
      persist();

      if (
        isSupabaseConfigured &&
        !state.isDemoMode &&
        state.ownerUserId &&
        !state.ownerUserId.startsWith('local')
      ) {
        await Promise.all(
          order
            .filter((wsId) => !wsId.startsWith('ws-'))
            .map((wsId, idx) =>
              supabase
                .from('workspaces')
                .update({ sort_order: idx })
                .eq('id', wsId),
            ),
        );
      }
    },

    archiveWorkspace: async (id) => {
      const state = get();
      if (state.workspaceOrder.length <= 1 || !state.workspaces[id]) {
        return false;
      }

      const nextOrder = state.workspaceOrder.filter((wsId) => wsId !== id);
      const nextWorkspaces = { ...state.workspaces };
      delete nextWorkspaces[id];

      const wasActive = state.activeWorkspaceId === id;
      const nextActive = wasActive
        ? nextOrder[0] ?? 'all'
        : state.activeWorkspaceId;
      const nextPrevious =
        state.previousWorkspaceId === id ? null : state.previousWorkspaceId;

      set({
        workspaces: nextWorkspaces,
        workspaceOrder: nextOrder,
        activeWorkspaceId: nextActive,
        previousWorkspaceId: nextPrevious,
        ...(wasActive
          ? {
              switchDirection: -1 as const,
              isSwitching: true,
              switchCount: state.switchCount + 1,
              lastSwitchedAt: Date.now(),
            }
          : {}),
      });

      if (wasActive) {
        scheduleSwitchSettlement();
      }
      applyThemeOverrideForWorkspace(nextActive, nextWorkspaces);
      persist();

      if (
        isSupabaseConfigured &&
        !state.isDemoMode &&
        state.ownerUserId &&
        !id.startsWith('ws-')
      ) {
        await supabase
          .from('workspaces')
          .update({ is_archived: true })
          .eq('id', id);
      }
      return true;
    },

    resetWorkspaces: () => {
      clearSwitchTimer();
      const fresh = normalizeWorkspaces(createStarterWorkspaces('local-guest'));
      set({
        ...fresh,
        activeWorkspaceId: 'ws-exam',
        previousWorkspaceId: null,
        switchDirection: 1,
        isSwitching: false,
        switchCount: 0,
        lastSwitchedAt: null,
        isLoading: false,
        isLoaded: false,
        error: null,
        isDemoMode: false,
        ownerUserId: null,
      });
      useThemeStore.getState().setThemeOverride(null);
    },
  };
});
