import { create } from 'zustand';
import { pushSmartToast } from '@/components/ui/SmartToast';
import type { UniverseScope } from '@/features/universe/universeUtils';
import {
  canApplyStreakFreeze,
  shiftIsoDate,
  toLocalIsoDate,
} from '@/lib/habitUtils';
import { isUuidString } from '@/lib/qaRules';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useRetentionStore } from '@/stores/retentionStore';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { safeJsonParse } from '@/lib/utils';
import type {
  HabitCategory,
  HabitFrequencyType,
  HabitItem,
  HabitLogItem,
  HabitMode,
} from '@/types/database';

const HABITS_CACHE_KEY = 'locus_habits_v2';

interface PersistedHabitsSnapshot {
  habits: HabitItem[];
  logsByHabitId: Record<string, string[]>; // YYYY-MM-DD[]
  /** Numeric daily values for quantitative habits: habitId -> { [YYYY-MM-DD]: number } */
  valuesByHabitId: Record<string, Record<string, number>>;
  /** 1-Day Streak Freeze shield dates: habitId -> YYYY-MM-DD[] */
  freezeDatesByHabitId: Record<string, string[]>;
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `hb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createStarterHabits(userId: string): PersistedHabitsSnapshot {
  const now = new Date().toISOString();
  const today = toLocalIsoDate();
  const habits: HabitItem[] = [
    {
      id: 'habit-problems',
      user_id: userId,
      workspace_id: 'ws-exam',
      universe_scope: 'both',
      title: 'Solve 5 GATE / Exam PYQs',
      icon: 'zap',
      color_token: '#8B5CF6',
      target_per_week: 6,
      archived: false,
      created_at: now,
      category: 'Study',
      habit_mode: 'quantitative',
      target_value: 5,
      unit: 'PYQs',
      frequency_type: 'weekly_target',
      reminder_time: '09:00',
    },
    {
      id: 'habit-recall',
      user_id: userId,
      workspace_id: 'ws-exam',
      universe_scope: 'studyvibe',
      title: '60 min Deep DSA & Problem Solving',
      icon: 'brain',
      color_token: '#00D4FF',
      target_per_week: 7,
      archived: false,
      created_at: now,
      category: 'Skills',
      habit_mode: 'quantitative',
      target_value: 60,
      unit: 'min',
      frequency_type: 'daily',
      reminder_time: '14:00',
    },
    {
      id: 'habit-notes',
      user_id: userId,
      workspace_id: 'ws-cie',
      universe_scope: 'both',
      title: 'Evening Active Recall Revision',
      icon: 'book',
      color_token: '#10B981',
      target_per_week: 6,
      archived: false,
      created_at: now,
      category: 'Study',
      habit_mode: 'binary',
      target_value: 1,
      unit: 'session',
      frequency_type: 'daily',
      reminder_time: '20:30',
    },
    {
      id: 'habit-deep-hour',
      user_id: userId,
      workspace_id: null,
      universe_scope: 'both',
      title: 'No Phone Before 9 AM Focus Ritual',
      icon: 'flame',
      color_token: '#F59E0B',
      target_per_week: 7,
      archived: false,
      created_at: now,
      category: 'Focus',
      habit_mode: 'binary',
      target_value: 1,
      unit: 'check',
      frequency_type: 'daily',
      reminder_time: '07:30',
    },
    {
      id: 'habit-hydration',
      user_id: userId,
      workspace_id: null,
      universe_scope: 'both',
      title: 'Hydration & Posture Reset',
      icon: 'heart',
      color_token: '#F43F5E',
      target_per_week: 7,
      archived: false,
      created_at: now,
      category: 'Health',
      habit_mode: 'quantitative',
      target_value: 8,
      unit: 'glasses',
      frequency_type: 'daily',
      reminder_time: null,
    },
  ];

  const logsByHabitId: Record<string, string[]> = {
    'habit-problems': [
      shiftIsoDate(today, -12),
      shiftIsoDate(today, -10),
      shiftIsoDate(today, -8),
      shiftIsoDate(today, -6),
      shiftIsoDate(today, -5),
      shiftIsoDate(today, -3),
      shiftIsoDate(today, -2),
      shiftIsoDate(today, -1),
      today,
    ],
    'habit-recall': [
      shiftIsoDate(today, -9),
      shiftIsoDate(today, -7),
      shiftIsoDate(today, -4),
      shiftIsoDate(today, -3),
      shiftIsoDate(today, -2),
      shiftIsoDate(today, -1),
    ],
    'habit-notes': [
      shiftIsoDate(today, -14),
      shiftIsoDate(today, -11),
      shiftIsoDate(today, -5),
      shiftIsoDate(today, -2),
      shiftIsoDate(today, -1),
    ],
    'habit-deep-hour': [
      shiftIsoDate(today, -7),
      shiftIsoDate(today, -6),
      shiftIsoDate(today, -5),
      shiftIsoDate(today, -4),
      shiftIsoDate(today, -3),
      shiftIsoDate(today, -2),
      shiftIsoDate(today, -1),
      today,
    ],
    'habit-hydration': [
      shiftIsoDate(today, -4),
      shiftIsoDate(today, -2),
      shiftIsoDate(today, -1),
    ],
  };

  const valuesByHabitId: Record<string, Record<string, number>> = {
    'habit-problems': {
      [shiftIsoDate(today, -1)]: 5,
      [today]: 5,
    },
    'habit-recall': {
      [shiftIsoDate(today, -1)]: 60,
      [today]: 40,
    },
    'habit-hydration': {
      [shiftIsoDate(today, -1)]: 8,
      [today]: 5,
    },
  };

  const freezeDatesByHabitId: Record<string, string[]> = {};

  return {
    habits,
    logsByHabitId,
    valuesByHabitId,
    freezeDatesByHabitId,
  };
}

function loadCached(): PersistedHabitsSnapshot | null {
  if (typeof window === 'undefined') return null;
  const parsed = safeJsonParse<PersistedHabitsSnapshot | null>(
    debouncedStorage.getItem(HABITS_CACHE_KEY) as string | null,
    null,
  );
  if (parsed && Array.isArray(parsed.habits) && parsed.habits.length > 0) {
    return {
      habits: parsed.habits,
      logsByHabitId: parsed.logsByHabitId ?? {},
      valuesByHabitId: parsed.valuesByHabitId ?? {},
      freezeDatesByHabitId: parsed.freezeDatesByHabitId ?? {},
    };
  }
  return null;
}

function saveCached(snapshot: PersistedHabitsSnapshot): void {
  if (typeof window === 'undefined') return;
  debouncedStorage.setItem(HABITS_CACHE_KEY, JSON.stringify(snapshot));
}

export interface CreateHabitInput {
  title: string;
  workspaceId: string | null;
  universeScope?: UniverseScope;
  colorToken?: string;
  targetPerWeek?: number;
  icon?: string;
  category?: HabitCategory;
  habitMode?: HabitMode;
  targetValue?: number;
  unit?: string;
  frequencyType?: HabitFrequencyType;
  customWeekdays?: string[];
  reminderTime?: string | null;
}

interface HabitStoreState {
  habits: HabitItem[];
  logsByHabitId: Record<string, string[]>;
  valuesByHabitId: Record<string, Record<string, number>>;
  freezeDatesByHabitId: Record<string, string[]>;
  ownerUserId: string | null;
  isDemoMode: boolean;
  isLoaded: boolean;

  loadHabits: (userId: string, isDemoMode: boolean) => Promise<void>;
  createHabit: (input: CreateHabitInput) => Promise<HabitItem | null>;
  updateHabit: (
    habitId: string,
    patch: Partial<Omit<HabitItem, 'id'>>,
  ) => Promise<void>;
  updateHabitScope: (habitId: string, scope: UniverseScope) => Promise<void>;
  toggleHabitDate: (habitId: string, isoDate?: string) => Promise<boolean>;
  setHabitDailyValue: (
    habitId: string,
    value: number,
    isoDate?: string,
  ) => Promise<boolean>;
  stepHabitDailyValue: (
    habitId: string,
    delta: number,
    isoDate?: string,
  ) => Promise<boolean>;
  toggleStreakFreeze: (habitId: string, isoDate?: string) => boolean;
  archiveHabit: (habitId: string) => Promise<void>;
  importHabits: (
    items: Array<{ title: string; targetPerWeek?: number }>,
    options: {
      workspaceId: string | null;
      universeScope: UniverseScope;
      mode: 'merge' | 'replace';
    },
  ) => Promise<void>;
}

const initialSnap = loadCached() ?? createStarterHabits('local-guest');

export const useHabitStore = create<HabitStoreState>((set, get) => ({
  habits: initialSnap.habits,
  logsByHabitId: initialSnap.logsByHabitId,
  valuesByHabitId: initialSnap.valuesByHabitId,
  freezeDatesByHabitId: initialSnap.freezeDatesByHabitId,
  ownerUserId: null,
  isDemoMode: true,
  isLoaded: false,

  loadHabits: async (userId, isDemoMode) => {
    set({ ownerUserId: userId, isDemoMode });
    const cached = loadCached();

    if (
      isSupabaseConfigured &&
      !isDemoMode &&
      !useAuthStore.getState().isDemoMode &&
      userId &&
      isUuidString(userId)
    ) {
      try {
        const [{ data: habitRows }, { data: logRows }] = await Promise.all([
          supabase
            .from('habits')
            .select('*')
            .eq('user_id', userId)
            .eq('archived', false)
            .order('created_at', { ascending: true }),
          supabase.from('habit_logs').select('*').eq('user_id', userId),
        ]);

        if (habitRows && habitRows.length > 0) {
          const grouped: Record<string, string[]> = {};
          for (const row of (logRows ?? []) as HabitLogItem[]) {
            const list = grouped[row.habit_id] ?? [];
            list.push(row.completed_date);
            grouped[row.habit_id] = list;
          }
          const snap: PersistedHabitsSnapshot = {
            habits: habitRows,
            logsByHabitId: grouped,
            valuesByHabitId: cached?.valuesByHabitId ?? {},
            freezeDatesByHabitId: cached?.freezeDatesByHabitId ?? {},
          };
          saveCached(snap);
          set({ ...snap, isLoaded: true });
          return;
        }
      } catch {
        // fallback to local cache
      }
    }

    const fallback = cached ?? createStarterHabits(userId);
    saveCached(fallback);
    set({ ...fallback, isLoaded: true });
  },

  createHabit: async (input) => {
    const cleanTitle = input.title.trim();
    if (!cleanTitle) return null;
    const state = get();
    const userId = state.ownerUserId ?? 'local-guest';
    const mode: HabitMode = input.habitMode ?? 'binary';
    const targetValue =
      mode === 'quantitative'
        ? Math.max(1, Number(input.targetValue) || 10)
        : 1;

    const created: HabitItem = {
      id: makeId(),
      user_id: userId,
      workspace_id: input.workspaceId === 'all' ? null : input.workspaceId,
      universe_scope: input.universeScope ?? 'both',
      title: cleanTitle.slice(0, 80),
      icon: input.icon ?? 'flame',
      color_token: input.colorToken ?? '#8B5CF6',
      target_per_week: Math.max(1, Math.min(7, input.targetPerWeek ?? 7)),
      archived: false,
      created_at: new Date().toISOString(),
      category: input.category ?? 'Study',
      habit_mode: mode,
      target_value: targetValue,
      unit:
        mode === 'quantitative'
          ? (input.unit ?? 'min').trim() || 'units'
          : 'check',
      frequency_type: input.frequencyType ?? 'daily',
      custom_weekdays: input.customWeekdays,
      reminder_time: input.reminderTime ?? null,
    };

    const nextHabits = [...state.habits, created];
    const nextLogs = { ...state.logsByHabitId, [created.id]: [] };
    const nextValues = { ...state.valuesByHabitId, [created.id]: {} };
    const nextFreezes = { ...state.freezeDatesByHabitId, [created.id]: [] };

    const snap: PersistedHabitsSnapshot = {
      habits: nextHabits,
      logsByHabitId: nextLogs,
      valuesByHabitId: nextValues,
      freezeDatesByHabitId: nextFreezes,
    };
    saveCached(snap);
    set(snap);

    if (
      isSupabaseConfigured &&
      !state.isDemoMode &&
      !useAuthStore.getState().isDemoMode &&
      state.ownerUserId &&
      isUuidString(state.ownerUserId)
    ) {
      try {
        await supabase.from('habits').insert({
          id: created.id,
          user_id: state.ownerUserId,
          workspace_id: created.workspace_id,
          universe_scope: created.universe_scope,
          title: created.title,
          icon: created.icon,
          color_token: created.color_token,
          target_per_week: created.target_per_week,
          archived: false,
        });
      } catch {
        // keep optimistic local item
      }
    }

    return created;
  },

  updateHabit: async (habitId, patch) => {
    const state = get();
    const nextHabits = state.habits.map((h) =>
      h.id === habitId ? { ...h, ...patch } : h,
    );
    saveCached({
      habits: nextHabits,
      logsByHabitId: state.logsByHabitId,
      valuesByHabitId: state.valuesByHabitId,
      freezeDatesByHabitId: state.freezeDatesByHabitId,
    });
    set({ habits: nextHabits });
  },

  updateHabitScope: async (habitId, scope) => {
    const state = get();
    const nextHabits = state.habits.map((h) =>
      h.id === habitId ? { ...h, universe_scope: scope } : h,
    );
    saveCached({
      habits: nextHabits,
      logsByHabitId: state.logsByHabitId,
      valuesByHabitId: state.valuesByHabitId,
      freezeDatesByHabitId: state.freezeDatesByHabitId,
    });
    set({ habits: nextHabits });

    if (
      isSupabaseConfigured &&
      !state.isDemoMode &&
      !useAuthStore.getState().isDemoMode &&
      state.ownerUserId &&
      isUuidString(state.ownerUserId)
    ) {
      try {
        await supabase
          .from('habits')
          .update({ universe_scope: scope })
          .eq('id', habitId);
      } catch {
        // ignore offline error
      }
    }
  },

  toggleHabitDate: async (habitId, isoDate = toLocalIsoDate()) => {
    const today = toLocalIsoDate();
    if (isoDate !== today) {
      return false;
    }
    const state = get();
    const habit = state.habits.find((h) => h.id === habitId);
    const existing = state.logsByHabitId[habitId] ?? [];
    const alreadyDone = existing.includes(isoDate);
    const nextDates = alreadyDone
      ? existing.filter((d) => d !== isoDate)
      : [...existing, isoDate];
    const nextLogs = { ...state.logsByHabitId, [habitId]: nextDates };

    // Sync quantitative daily value when toggled directly
    const targetVal = habit?.target_value ?? 1;
    const habitValues = { ...(state.valuesByHabitId[habitId] ?? {}) };
    habitValues[isoDate] = alreadyDone ? 0 : targetVal;
    const nextValues = { ...state.valuesByHabitId, [habitId]: habitValues };

    saveCached({
      habits: state.habits,
      logsByHabitId: nextLogs,
      valuesByHabitId: nextValues,
      freezeDatesByHabitId: state.freezeDatesByHabitId,
    });
    set({ logsByHabitId: nextLogs, valuesByHabitId: nextValues });

    if (!alreadyDone) {
      useRetentionStore.getState().recordStudyActivity({ kind: 'habit', amount: 1 });
    }

    if (
      isSupabaseConfigured &&
      !state.isDemoMode &&
      !useAuthStore.getState().isDemoMode &&
      state.ownerUserId &&
      isUuidString(state.ownerUserId)
    ) {
      try {
        if (alreadyDone) {
          await supabase
            .from('habit_logs')
            .delete()
            .eq('habit_id', habitId)
            .eq('completed_date', isoDate);
        } else {
          await supabase.from('habit_logs').insert({
            user_id: state.ownerUserId,
            habit_id: habitId,
            completed_date: isoDate,
          });
        }
      } catch {
        // keep optimistic local toggle
      }
    }

    return !alreadyDone;
  },

  setHabitDailyValue: async (habitId, rawValue, isoDate = toLocalIsoDate()) => {
    const today = toLocalIsoDate();
    if (isoDate !== today) {
      return false;
    }
    const state = get();
    const habit = state.habits.find((h) => h.id === habitId);
    const targetValue = Math.max(1, habit?.target_value ?? 1);
    const cleanValue = Math.max(0, Math.round(rawValue * 100) / 100);

    const habitValues = { ...(state.valuesByHabitId[habitId] ?? {}) };
    habitValues[isoDate] = cleanValue;
    const nextValues = { ...state.valuesByHabitId, [habitId]: habitValues };

    const existingLogs = state.logsByHabitId[habitId] ?? [];
    const wasCompleted = existingLogs.includes(isoDate);
    const isNowCompleted = cleanValue >= targetValue;

    let nextDates = existingLogs;
    if (isNowCompleted && !wasCompleted) {
      nextDates = [...existingLogs, isoDate];
    } else if (!isNowCompleted && wasCompleted) {
      nextDates = existingLogs.filter((d) => d !== isoDate);
    }
    const nextLogs = { ...state.logsByHabitId, [habitId]: nextDates };

    saveCached({
      habits: state.habits,
      logsByHabitId: nextLogs,
      valuesByHabitId: nextValues,
      freezeDatesByHabitId: state.freezeDatesByHabitId,
    });
    set({ logsByHabitId: nextLogs, valuesByHabitId: nextValues });

    return isNowCompleted;
  },

  stepHabitDailyValue: async (habitId, delta, isoDate = toLocalIsoDate()) => {
    const today = toLocalIsoDate();
    if (isoDate !== today) {
      return false;
    }
    const state = get();
    const habit = state.habits.find((h) => h.id === habitId);
    const existingLogs = state.logsByHabitId[habitId] ?? [];
    const targetVal = Math.max(1, habit?.target_value ?? 1);
    const currentVal =
      state.valuesByHabitId[habitId]?.[isoDate] ??
      (existingLogs.includes(isoDate) ? targetVal : 0);
    return get().setHabitDailyValue(
      habitId,
      Math.max(0, currentVal + delta),
      isoDate,
    );
  },

  toggleStreakFreeze: (habitId, isoDate = toLocalIsoDate()) => {
    const today = toLocalIsoDate();
    if (isoDate !== today) {
      return false;
    }
    const state = get();
    const existing = state.freezeDatesByHabitId[habitId] ?? [];
    const alreadyFrozen = existing.includes(isoDate);

    if (!alreadyFrozen) {
      const check = canApplyStreakFreeze(existing, isoDate);
      if (!check.allowed) {
        pushSmartToast(
          check.reason ?? '1 streak freeze allowed per 7 days',
          'info',
        );
        return false;
      }
    }

    const nextDates = alreadyFrozen
      ? existing.filter((d) => d !== isoDate)
      : [...existing, isoDate];
    const nextFreezes = {
      ...state.freezeDatesByHabitId,
      [habitId]: nextDates,
    };

    saveCached({
      habits: state.habits,
      logsByHabitId: state.logsByHabitId,
      valuesByHabitId: state.valuesByHabitId,
      freezeDatesByHabitId: nextFreezes,
    });
    set({ freezeDatesByHabitId: nextFreezes });
    return !alreadyFrozen;
  },

  archiveHabit: async (habitId) => {
    const state = get();
    const nextHabits = state.habits.filter((h) => h.id !== habitId);
    saveCached({
      habits: nextHabits,
      logsByHabitId: state.logsByHabitId,
      valuesByHabitId: state.valuesByHabitId,
      freezeDatesByHabitId: state.freezeDatesByHabitId,
    });
    set({ habits: nextHabits });

    if (
      isSupabaseConfigured &&
      !state.isDemoMode &&
      !useAuthStore.getState().isDemoMode &&
      state.ownerUserId &&
      isUuidString(state.ownerUserId)
    ) {
      try {
        await supabase
          .from('habits')
          .update({ archived: true })
          .eq('id', habitId);
      } catch {
        // ignore offline error
      }
    }
  },

  importHabits: async (items, options) => {
    const state = get();
    const userId = state.ownerUserId ?? 'local-guest';
    const now = new Date().toISOString();
    const colors = ['#8B5CF6', '#00D4FF', '#10B981', '#F59E0B', '#F43F5E'];

    const createdHabits: HabitItem[] = items.map((item, idx) => ({
      id: makeId(),
      user_id: userId,
      workspace_id: options.workspaceId === 'all' ? null : options.workspaceId,
      universe_scope: options.universeScope,
      title: item.title.trim().slice(0, 80),
      icon: 'flame',
      color_token: colors[idx % colors.length] ?? '#8B5CF6',
      target_per_week: Math.max(1, Math.min(7, item.targetPerWeek ?? 7)),
      archived: false,
      created_at: now,
      category: 'Study',
      habit_mode: 'binary',
      target_value: 1,
      unit: 'check',
      frequency_type: 'daily',
      reminder_time: null,
    }));

    const baseHabits = options.mode === 'replace' ? [] : state.habits;
    const nextHabits = [...baseHabits, ...createdHabits];
    const nextLogs = { ...state.logsByHabitId };
    for (const h of createdHabits) {
      nextLogs[h.id] = [];
    }

    saveCached({
      habits: nextHabits,
      logsByHabitId: nextLogs,
      valuesByHabitId: state.valuesByHabitId,
      freezeDatesByHabitId: state.freezeDatesByHabitId,
    });
    set({ habits: nextHabits, logsByHabitId: nextLogs });
  },
}));
