import { create } from 'zustand';
import { cacheBlob } from '@/lib/dexie';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';

const STORAGE_KEY = 'locus:retention_v1';
const BLOB_STORAGE_PATH = 'locus:retention_v1';

export type StudyActivityKind =
  | 'task'
  | 'habit'
  | 'lecture'
  | 'focus'
  | 'flashcard'
  | 'feynman';

export type DailyQuestId = 'quest_lecture' | 'quest_tasks' | 'quest_focus';

export interface DailyQuestState {
  id: DailyQuestId;
  title: string;
  target: number;
  progress: number;
  xpReward: number;
  completed: boolean;
}

export type MilestoneBadgeId =
  | 'ignition_7d'
  | 'unstoppable_30d'
  | 'lectures_50'
  | 'flashcards_100'
  | 'deep_focus_10h'
  | 'feynman_scholar';

export interface MilestoneBadgeDefinition {
  id: MilestoneBadgeId;
  title: string;
  description: string;
  target: number;
  metric: 'streak' | 'lectures' | 'flashcards' | 'focusMinutes' | 'feynman';
  accentGradient: string;
}

export const MILESTONE_BADGES: readonly MilestoneBadgeDefinition[] = [
  {
    id: 'ignition_7d',
    title: '7-Day Ignition',
    description: 'Maintain an active study streak for 7 days',
    target: 7,
    metric: 'streak',
    accentGradient: 'from-amber-400 to-orange-500',
  },
  {
    id: 'unstoppable_30d',
    title: '30-Day Unstoppable',
    description: 'Keep your study momentum alive across 30 days',
    target: 30,
    metric: 'streak',
    accentGradient: 'from-orange-500 to-rose-500',
  },
  {
    id: 'lectures_50',
    title: '50 Lectures',
    description: 'Complete 50 Batchify course lectures',
    target: 50,
    metric: 'lectures',
    accentGradient: 'from-sky-400 to-indigo-500',
  },
  {
    id: 'flashcards_100',
    title: '100 Flashcards Mastered',
    description: 'Review and rate 100 spaced-repetition cards',
    target: 100,
    metric: 'flashcards',
    accentGradient: 'from-emerald-400 to-teal-500',
  },
  {
    id: 'deep_focus_10h',
    title: '10h Deep Focus',
    description: 'Log 600 minutes of uninterrupted deep focus',
    target: 600,
    metric: 'focusMinutes',
    accentGradient: 'from-violet-400 to-purple-600',
  },
  {
    id: 'feynman_scholar',
    title: 'Feynman Scholar',
    description: 'Complete 5 active recall & Feynman mastery checks',
    target: 5,
    metric: 'feynman',
    accentGradient: 'from-cyan-400 to-blue-600',
  },
] as const;

export interface RetentionLifetimeStats {
  lecturesCompleted: number;
  flashcardsReviewed: number;
  focusMinutes: number;
  tasksCompleted: number;
  habitsCompleted: number;
  feynmanChecks: number;
}

export interface PersistedRetentionState {
  currentStreak: number;
  longestStreak: number;
  streakFreezes: number; // max 3
  lastActiveDate: string | null;
  activeDaysSinceLastFreeze: number; // awards 1 freeze every 7 active days
  protectedStreakBanner: {
    savedStreak: number;
    freezesUsed: number;
    dateIso: string;
  } | null;
  xpTotal: number;
  dailyDate: string;
  dailyActionsCount: number;
  dailyFocusUnits: number; // minutes or flashcard equivalents
  dailyQuests: DailyQuestState[];
  dailyComboClaimed: boolean;
  unlockedBadges: Partial<Record<MilestoneBadgeId, string>>; // ISO date unlocked
  stats: RetentionLifetimeStats;
  dismissedNudgeDate: string | null;
  lastRewardToast: string | null;
}

function buildFreshDailyQuests(): DailyQuestState[] {
  return [
    {
      id: 'quest_lecture',
      title: 'Complete 1 lecture',
      target: 1,
      progress: 0,
      xpReward: 30,
      completed: false,
    },
    {
      id: 'quest_tasks',
      title: 'Clear 3 tasks',
      target: 3,
      progress: 0,
      xpReward: 25,
      completed: false,
    },
    {
      id: 'quest_focus',
      title: 'Finish 25m focus or 10 flashcards',
      target: 25,
      progress: 0,
      xpReward: 40,
      completed: false,
    },
  ];
}

function createInitialPersistedState(todayIso = toLocalIsoDate()): PersistedRetentionState {
  return {
    currentStreak: 0,
    longestStreak: 0,
    streakFreezes: 1,
    lastActiveDate: null,
    activeDaysSinceLastFreeze: 0,
    protectedStreakBanner: null,
    xpTotal: 0,
    dailyDate: todayIso,
    dailyActionsCount: 0,
    dailyFocusUnits: 0,
    dailyQuests: buildFreshDailyQuests(),
    dailyComboClaimed: false,
    unlockedBadges: {},
    stats: {
      lecturesCompleted: 0,
      flashcardsReviewed: 0,
      focusMinutes: 0,
      tasksCompleted: 0,
      habitsCompleted: 0,
      feynmanChecks: 0,
    },
    dismissedNudgeDate: null,
    lastRewardToast: null,
  };
}

function diffIsoDays(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00`);
  const to = new Date(`${toIso}T00:00:00`);
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

function normalizeForToday(
  state: PersistedRetentionState,
  todayIso: string,
): PersistedRetentionState {
  let next = { ...state };

  // Roll over daily quests on new calendar day
  if (next.dailyDate !== todayIso) {
    next = {
      ...next,
      dailyDate: todayIso,
      dailyActionsCount: 0,
      dailyFocusUnits: 0,
      dailyQuests: buildFreshDailyQuests(),
      dailyComboClaimed: false,
      lastRewardToast: null,
    };
  }

  // Check missed gap days against banked Streak Freezes
  if (next.lastActiveDate && next.currentStreak > 0) {
    const dayGap = diffIsoDays(next.lastActiveDate, todayIso);
    if (dayGap > 1) {
      const missedDays = dayGap - 1;
      if (next.streakFreezes >= missedDays) {
        // Consume freezes up to today-1 so today keeps the streak alive cleanly
        const prevDate = new Date(`${todayIso}T00:00:00`);
        prevDate.setDate(prevDate.getDate() - 1);
        next = {
          ...next,
          streakFreezes: next.streakFreezes - missedDays,
          lastActiveDate: toLocalIsoDate(prevDate),
          protectedStreakBanner: {
            savedStreak: next.currentStreak,
            freezesUsed: missedDays,
            dateIso: todayIso,
          },
        };
      } else {
        next = {
          ...next,
          currentStreak: 0,
          activeDaysSinceLastFreeze: 0,
          protectedStreakBanner: null,
        };
      }
    }
  }

  return next;
}

function readStoredState(): PersistedRetentionState {
  const todayIso = toLocalIsoDate();
  if (typeof window === 'undefined') {
    return createInitialPersistedState(todayIso);
  }
  try {
    const raw = debouncedStorage.getItem(STORAGE_KEY) as string | null;
    if (!raw) return createInitialPersistedState(todayIso);
    const parsed = JSON.parse(raw) as Partial<PersistedRetentionState>;
    const merged: PersistedRetentionState = {
      ...createInitialPersistedState(todayIso),
      ...parsed,
      stats: {
        ...createInitialPersistedState(todayIso).stats,
        ...(parsed.stats ?? {}),
      },
      dailyQuests:
        Array.isArray(parsed.dailyQuests) && parsed.dailyQuests.length === 3
          ? parsed.dailyQuests
          : buildFreshDailyQuests(),
    };
    return normalizeForToday(merged, todayIso);
  } catch {
    return createInitialPersistedState(todayIso);
  }
}

function persistRetentionState(state: PersistedRetentionState): void {
  const serialized = JSON.stringify(state);
  if (typeof window !== 'undefined') {
    debouncedStorage.setItem(STORAGE_KEY, serialized);
  }
  void cacheBlob(
    BLOB_STORAGE_PATH,
    new Blob([serialized], { type: 'application/json' }),
    'application/json',
  ).catch(() => undefined);
}

export function getBadgeMetricValue(
  badge: MilestoneBadgeDefinition,
  state: Pick<PersistedRetentionState, 'longestStreak' | 'currentStreak' | 'stats'>,
): number {
  switch (badge.metric) {
    case 'streak':
      return Math.max(state.longestStreak, state.currentStreak);
    case 'lectures':
      return state.stats.lecturesCompleted;
    case 'flashcards':
      return state.stats.flashcardsReviewed;
    case 'focusMinutes':
      return state.stats.focusMinutes;
    case 'feynman':
      return state.stats.feynmanChecks;
  }
}

export function shouldShowNightLumiNudge(
  state: Pick<PersistedRetentionState, 'dailyActionsCount' | 'currentStreak' | 'dismissedNudgeDate'>,
  now: Date = new Date(),
): boolean {
  const todayIso = toLocalIsoDate(now);
  if (state.dismissedNudgeDate === todayIso) return false;
  if (state.dailyActionsCount > 0) return false;
  const minutesSinceMidnight = now.getHours() * 60 + now.getMinutes();
  return minutesSinceMidnight >= 21 * 60 + 30;
}

export interface RetentionStore extends PersistedRetentionState {
  recordStudyActivity: (input: {
    kind: StudyActivityKind;
    amount?: number;
    dateIso?: string;
  }) => {
    xpEarned: number;
    newlyUnlockedBadges: MilestoneBadgeId[];
    comboJustCompleted: boolean;
  };
  dismissProtectedBanner: () => void;
  dismissNightNudge: () => void;
  refreshForToday: (dateIso?: string) => void;
  resetRetentionForTests: () => void;
}

export const useRetentionStore = create<RetentionStore>((set, get) => ({
  ...readStoredState(),

  recordStudyActivity: ({ kind, amount = 1, dateIso }) => {
    const todayIso = dateIso ?? toLocalIsoDate();
    const base = normalizeForToday(get(), todayIso);
    const cleanAmount = Math.max(1, Math.round(amount));

    // 1. Update streak & earn 1 Streak Freeze every 7 active days (max 3)
    let currentStreak = base.currentStreak;
    let longestStreak = base.longestStreak;
    let streakFreezes = base.streakFreezes;
    let lastActiveDate = base.lastActiveDate;
    let activeDaysSinceLastFreeze = base.activeDaysSinceLastFreeze;
    let rewardMsg: string | null = null;

    if (lastActiveDate !== todayIso) {
      const gap = lastActiveDate ? diffIsoDays(lastActiveDate, todayIso) : 1;
      currentStreak = lastActiveDate && gap <= 1 ? currentStreak + 1 : 1;
      longestStreak = Math.max(longestStreak, currentStreak);
      lastActiveDate = todayIso;
      activeDaysSinceLastFreeze += 1;
      if (activeDaysSinceLastFreeze >= 7) {
        activeDaysSinceLastFreeze = 0;
        if (streakFreezes < 3) {
          streakFreezes += 1;
          rewardMsg = '7 active days reached — earned +1 Streak Freeze shield';
        }
      }
    }

    // 2. Lifetime stats increment
    const stats = { ...base.stats };
    let xpEarned = 5;
    if (kind === 'lecture') {
      stats.lecturesCompleted += cleanAmount;
      xpEarned += 10 * cleanAmount;
    } else if (kind === 'task') {
      stats.tasksCompleted += cleanAmount;
      xpEarned += 5 * cleanAmount;
    } else if (kind === 'habit') {
      stats.habitsCompleted += cleanAmount;
      xpEarned += 5 * cleanAmount;
    } else if (kind === 'focus') {
      stats.focusMinutes += cleanAmount;
      xpEarned += Math.min(25, Math.max(5, Math.round(cleanAmount / 2)));
    } else if (kind === 'flashcard') {
      stats.flashcardsReviewed += cleanAmount;
      xpEarned += 2 * cleanAmount;
    } else if (kind === 'feynman') {
      stats.feynmanChecks += cleanAmount;
      xpEarned += 15 * cleanAmount;
    }

    // 3. Daily 3-Quest increments
    const focusIncrement =
      kind === 'focus'
        ? cleanAmount
        : kind === 'flashcard'
          ? cleanAmount * 2.5
          : 0;
    const nextDailyFocusUnits = base.dailyFocusUnits + focusIncrement;

    const dailyQuests = base.dailyQuests.map((q) => {
      let nextProgress = q.progress;
      if (q.id === 'quest_lecture' && kind === 'lecture') {
        nextProgress = Math.min(q.target, q.progress + cleanAmount);
      } else if (q.id === 'quest_tasks' && (kind === 'task' || kind === 'habit')) {
        nextProgress = Math.min(q.target, q.progress + cleanAmount);
      } else if (q.id === 'quest_focus' && focusIncrement > 0) {
        nextProgress = Math.min(q.target, Math.round(nextDailyFocusUnits));
      }

      const newlyDone = !q.completed && nextProgress >= q.target;
      if (newlyDone) {
        xpEarned += q.xpReward;
        rewardMsg = `Quest completed: ${q.title} (+${q.xpReward} XP)`;
      }
      return {
        ...q,
        progress: nextProgress,
        completed: q.completed || nextProgress >= q.target,
      };
    });

    const allQuestsDone = dailyQuests.every((q) => q.completed);
    const comboJustCompleted = allQuestsDone && !base.dailyComboClaimed;
    if (comboJustCompleted) {
      xpEarned += 25;
      rewardMsg = 'Daily 3-Quest Combo Complete (+25 Bonus XP)';
    }

    // 4. Unlock Apple Milestone Badges
    const unlockedBadges = { ...base.unlockedBadges };
    const newlyUnlockedBadges: MilestoneBadgeId[] = [];
    const candidateState = { longestStreak, currentStreak, stats };
    for (const badge of MILESTONE_BADGES) {
      if (!unlockedBadges[badge.id] && getBadgeMetricValue(badge, candidateState) >= badge.target) {
        unlockedBadges[badge.id] = todayIso;
        newlyUnlockedBadges.push(badge.id);
        xpEarned += 50;
        rewardMsg = `Badge unlocked: ${badge.title}`;
      }
    }

    const nextState: PersistedRetentionState = {
      currentStreak,
      longestStreak,
      streakFreezes,
      lastActiveDate,
      activeDaysSinceLastFreeze,
      protectedStreakBanner: base.protectedStreakBanner,
      xpTotal: base.xpTotal + xpEarned,
      dailyDate: todayIso,
      dailyActionsCount: base.dailyActionsCount + 1,
      dailyFocusUnits: nextDailyFocusUnits,
      dailyQuests,
      dailyComboClaimed: base.dailyComboClaimed || allQuestsDone,
      unlockedBadges,
      stats,
      dismissedNudgeDate: base.dismissedNudgeDate,
      lastRewardToast: rewardMsg ?? base.lastRewardToast,
    };

    set(nextState);
    persistRetentionState(nextState);
    return { xpEarned, newlyUnlockedBadges, comboJustCompleted };
  },

  dismissProtectedBanner: () => {
    set((s) => {
      const next: PersistedRetentionState = {
        ...s,
        protectedStreakBanner: null,
      };
      persistRetentionState(next);
      return next;
    });
  },

  dismissNightNudge: () => {
    const todayIso = toLocalIsoDate();
    set((s) => {
      const next: PersistedRetentionState = {
        ...s,
        dismissedNudgeDate: todayIso,
      };
      persistRetentionState(next);
      return next;
    });
  },

  refreshForToday: (dateIso) => {
    const todayIso = dateIso ?? toLocalIsoDate();
    set((s) => {
      const next = normalizeForToday(s, todayIso);
      persistRetentionState(next);
      return next;
    });
  },

  resetRetentionForTests: () => {
    const fresh = createInitialPersistedState(toLocalIsoDate());
    set(fresh);
    persistRetentionState(fresh);
  },
}));
