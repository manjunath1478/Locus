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

/* -------------------------------------------------------------------------- */
/* Pillar 4: Compounding Streak Tiers & Semester Seasons ("Infinite Game")    */
/* -------------------------------------------------------------------------- */

export type StreakTierId = 'seed' | 'ember' | 'ignite' | 'obsidian' | 'prism' | 'apex';

export interface StreakTierDefinition {
  id: StreakTierId;
  label: string;
  minDays: number;
  gradient: string;
  badgeClass: string;
}

export const STREAK_TIERS: readonly StreakTierDefinition[] = [
  {
    id: 'seed',
    label: 'Seed',
    minDays: 0,
    gradient: 'from-stone-400 to-stone-500',
    badgeClass: 'border-stone-400/30 bg-stone-500/10 text-[var(--text-secondary)]',
  },
  {
    id: 'ember',
    label: 'Ember',
    minDays: 3,
    gradient: 'from-amber-400 to-orange-500',
    badgeClass: 'border-amber-500/30 bg-amber-500/12 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300',
  },
  {
    id: 'ignite',
    label: 'Ignite',
    minDays: 7,
    gradient: 'from-orange-500 to-rose-500',
    badgeClass: 'border-orange-500/35 bg-orange-500/15 text-orange-600 [[data-mode=extra-dark]_&]:text-orange-300',
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    minDays: 21,
    gradient: 'from-indigo-500 to-violet-600',
    badgeClass: 'border-indigo-500/35 bg-indigo-500/15 text-indigo-600 [[data-mode=extra-dark]_&]:text-indigo-300',
  },
  {
    id: 'prism',
    label: 'Prism',
    minDays: 42,
    gradient: 'from-cyan-400 to-fuchsia-500',
    badgeClass: 'border-cyan-500/35 bg-cyan-500/15 text-cyan-600 [[data-mode=extra-dark]_&]:text-cyan-300',
  },
  {
    id: 'apex',
    label: 'Apex',
    minDays: 90,
    gradient: 'from-emerald-400 via-teal-400 to-sky-500',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-300',
  },
] as const;

export function getStreakTier(streak: number): {
  tier: StreakTierDefinition;
  nextTier: StreakTierDefinition | null;
  daysToNextTier: number;
} {
  let activeIndex = 0;
  for (let i = 0; i < STREAK_TIERS.length; i += 1) {
    if (streak >= STREAK_TIERS[i].minDays) {
      activeIndex = i;
    }
  }
  const tier = STREAK_TIERS[activeIndex];
  const nextTier = STREAK_TIERS[activeIndex + 1] ?? null;
  const daysToNextTier = nextTier ? Math.max(0, nextTier.minDays - streak) : 0;
  return { tier, nextTier, daysToNextTier };
}

export interface SemesterSeasonInfo {
  seasonId: string;
  label: string;
}

export function getCurrentSemesterSeason(dateIso: string = toLocalIsoDate()): SemesterSeasonInfo {
  const year = Number(dateIso.slice(0, 4)) || new Date().getFullYear();
  const month = Number(dateIso.slice(5, 7)) || new Date().getMonth() + 1;
  if (month <= 6) {
    return { seasonId: `${year}-S1`, label: `Spring ${year}` };
  }
  return { seasonId: `${year}-S2`, label: `Fall ${year}` };
}

export interface SeasonRankDefinition {
  id: string;
  label: string;
  minXp: number;
}

export const SEASON_RANKS: readonly SeasonRankDefinition[] = [
  { id: 'novice', label: 'Novice', minXp: 0 },
  { id: 'scholar', label: 'Scholar', minXp: 300 },
  { id: 'adept', label: 'Adept', minXp: 900 },
  { id: 'architect', label: 'Architect', minXp: 2000 },
  { id: 'luminary', label: 'Luminary', minXp: 4000 },
] as const;

export function getSeasonRank(seasonXp: number): {
  rank: SeasonRankDefinition;
  nextRank: SeasonRankDefinition | null;
  xpToNextRank: number;
  progressPct: number;
} {
  let idx = 0;
  for (let i = 0; i < SEASON_RANKS.length; i += 1) {
    if (seasonXp >= SEASON_RANKS[i].minXp) idx = i;
  }
  const rank = SEASON_RANKS[idx];
  const nextRank = SEASON_RANKS[idx + 1] ?? null;
  if (!nextRank) {
    return { rank, nextRank: null, xpToNextRank: 0, progressPct: 100 };
  }
  const span = Math.max(1, nextRank.minXp - rank.minXp);
  const progressPct = Math.min(100, Math.max(0, Math.round(((seasonXp - rank.minXp) / span) * 100)));
  return {
    rank,
    nextRank,
    xpToNextRank: Math.max(0, nextRank.minXp - seasonXp),
    progressPct,
  };
}

/* -------------------------------------------------------------------------- */
/* Pillar 2: Evolving Lumi Companion (6 Traits) & Controlled Variable Drops   */
/* -------------------------------------------------------------------------- */

export type LumiTraitKey =
  | 'focus'
  | 'curiosity'
  | 'consistency'
  | 'mastery'
  | 'resilience'
  | 'speed';

export type LumiTraits = Record<LumiTraitKey, number>;

export const LUMI_TRAIT_META: readonly {
  key: LumiTraitKey;
  label: string;
  colorClass: string;
}[] = [
  { key: 'focus', label: 'Focus', colorClass: 'bg-violet-500' },
  { key: 'curiosity', label: 'Curiosity', colorClass: 'bg-sky-500' },
  { key: 'consistency', label: 'Consistency', colorClass: 'bg-amber-500' },
  { key: 'mastery', label: 'Mastery', colorClass: 'bg-emerald-500' },
  { key: 'resilience', label: 'Resilience', colorClass: 'bg-rose-500' },
  { key: 'speed', label: 'Velocity', colorClass: 'bg-cyan-500' },
] as const;

export function createInitialLumiTraits(): LumiTraits {
  return {
    focus: 12,
    curiosity: 12,
    consistency: 12,
    mastery: 10,
    resilience: 10,
    speed: 10,
  };
}

export function getLumiPersonalityTitle(traits: LumiTraits): string {
  const entries = Object.entries(traits) as [LumiTraitKey, number][];
  entries.sort((a, b) => b[1] - a[1]);
  const top = entries[0]?.[0] ?? 'focus';
  switch (top) {
    case 'focus':
      return 'Deep Focus Monk';
    case 'curiosity':
      return 'Curiosity Explorer';
    case 'consistency':
      return 'Iron Habit Builder';
    case 'mastery':
      return 'Feynman Master';
    case 'resilience':
      return 'Unstoppable Scholar';
    case 'speed':
      return 'Velocity Sprinter';
  }
}

export type DiscoveryRarity = 'common' | 'rare' | 'legendary';

export interface LumiDiscovery {
  id: string;
  catalogId: string;
  title: string;
  description: string;
  rarity: DiscoveryRarity;
  bonusXp: number;
  earnedAtIso: string;
  grantedFreeze?: boolean;
}

interface DiscoveryCatalogEntry {
  catalogId: string;
  title: string;
  description: string;
  rarity: DiscoveryRarity;
  bonusXp: number;
  grantsFreeze?: boolean;
}

export const LUMI_DISCOVERY_CATALOG: readonly DiscoveryCatalogEntry[] = [
  {
    catalogId: 'espresso_spark',
    title: 'Espresso Spark',
    description: 'Lumi brewed a fresh focus shot from your momentum.',
    rarity: 'common',
    bonusXp: 15,
  },
  {
    catalogId: 'quiet_library_resonance',
    title: 'Quiet Library Resonance',
    description: 'A calm flow state echoed across your study room.',
    rarity: 'common',
    bonusXp: 20,
  },
  {
    catalogId: 'hidden_feynman_note',
    title: 'Hidden Feynman Note',
    description: 'Lumi found a crisp mental model connecting your concepts.',
    rarity: 'rare',
    bonusXp: 25,
  },
  {
    catalogId: 'midnight_owl_charm',
    title: 'Midnight Owl Charm',
    description: 'Lumi tucked a rare study charm into your collection.',
    rarity: 'rare',
    bonusXp: 30,
  },
  {
    catalogId: 'prism_focus_crystal',
    title: 'Prism Focus Crystal',
    description: 'Refracted deep-work energy amplified your season XP.',
    rarity: 'legendary',
    bonusXp: 35,
  },
  {
    catalogId: 'golden_streak_aegis',
    title: 'Golden Streak Aegis',
    description: 'A rare shield discovery reinforcing your study streak.',
    rarity: 'legendary',
    bonusXp: 40,
    grantsFreeze: true,
  },
] as const;

/* -------------------------------------------------------------------------- */
/* Pillar 5: Invisible Scoreboard (Study Pods & Shareable Proof Card)         */
/* -------------------------------------------------------------------------- */

export interface StudyPodMember {
  id: string;
  name: string;
  streak: number;
  weeklyMinutes: number;
}

export interface StudyPodState {
  podName: string;
  inviteCode: string;
  members: StudyPodMember[];
}

export function createInitialStudyPod(): StudyPodState {
  return {
    podName: 'Deep Work Study Pod',
    inviteCode: 'LOCUS-POD-01',
    members: [],
  };
}

/* -------------------------------------------------------------------------- */
/* Step 1 & 4: Daily Readiness Score, Recovery Day & Study Profile            */
/* -------------------------------------------------------------------------- */

export type StudyGoalId = 'exams' | 'placements' | 'gate' | 'projects';
export type PeakStudyWindow = 'morning' | 'afternoon' | 'night';

export interface StudyProfile {
  goal: StudyGoalId;
  dailyBudgetMins: 30 | 60 | 120;
  peakWindow: PeakStudyWindow;
}

export const STUDY_GOAL_LABELS: Record<StudyGoalId, string> = {
  exams: 'Semester Exams',
  placements: 'Placements & DSA',
  gate: 'GATE / Competitive',
  projects: 'Projects & Labs',
};

export function createInitialStudyProfile(): StudyProfile {
  return {
    goal: 'exams',
    dailyBudgetMins: 60,
    peakWindow: 'night',
  };
}

const DAILY_PROMPTS_BY_GOAL: Record<StudyGoalId, readonly string[]> = {
  exams: [
    'Which single concept would feel best to master before tonight?',
    'What is the one weak unit you can turn into free marks today?',
    'If the exam were tomorrow, which formula or derivation needs 10 minutes?',
  ],
  placements: [
    'Which DSA pattern or system design concept will you sharpen today?',
    'Can you explain your last solved problem out loud in 60 seconds?',
    'Pick one medium problem to solve cleanly without peeking at hints.',
  ],
  gate: [
    'Which PYQ topic deserves 25 minutes of zero-distraction practice today?',
    'Lock in one conceptual gap before adding new syllabus chapters.',
    'Accuracy beats volume: aim for one crystal-clear derivation today.',
  ],
  projects: [
    'What is the smallest shippable milestone you can finish this session?',
    'Unblock one nagging bug or architecture decision before polishing UI.',
    'Write down your next concrete step so tomorrow starts at full speed.',
  ],
};

export function getDailyStudyPrompt(
  dateIso: string = toLocalIsoDate(),
  goal: StudyGoalId = 'exams',
): string {
  const list = DAILY_PROMPTS_BY_GOAL[goal] ?? DAILY_PROMPTS_BY_GOAL.exams;
  const daySeed = dateIso
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return list[daySeed % list.length];
}

export interface DailyReadinessReport {
  score: number;
  label: 'Peak Flow' | 'Steady Momentum' | 'Recovery Mode' | 'Fresh Start';
  advice: string;
}

export function computeDailyReadinessScore(
  state: Pick<
    PersistedRetentionState,
    'currentStreak' | 'dailyActionsCount' | 'dailyComboClaimed' | 'recoveryDayDate' | 'dailyDate' | 'studyProfile'
  >,
  context?: { dueRevisions?: number; openTasks?: number },
): DailyReadinessReport {
  const isRecovery = state.recoveryDayDate === state.dailyDate;
  if (isRecovery) {
    return {
      score: 74,
      label: 'Recovery Mode',
      advice: 'Light targets active today — a 5m micro-win keeps your streak intact.',
    };
  }

  const streakPts = Math.min(28, state.currentStreak * 4);
  const actionPts = Math.min(24, state.dailyActionsCount * 8);
  const comboPts = state.dailyComboClaimed ? 12 : 0;
  const loadPenalty = Math.min(14, Math.floor(((context?.dueRevisions ?? 0) + (context?.openTasks ?? 0)) / 5) * 2);
  const score = Math.max(42, Math.min(100, 48 + streakPts + actionPts + comboPts - loadPenalty));

  if (score >= 85) {
    return {
      score,
      label: 'Peak Flow',
      advice: `High momentum for ${STUDY_GOAL_LABELS[state.studyProfile.goal]} — tackle your hardest topic first.`,
    };
  }
  if (score >= 65) {
    return {
      score,
      label: 'Steady Momentum',
      advice: `Aim for your ${state.studyProfile.dailyBudgetMins}m budget with one focused sprint.`,
    };
  }
  return {
    score,
    label: 'Fresh Start',
    advice: 'Start with a 5-minute ignition or 1 quick task to build easy momentum.',
  };
}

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
  seasonId: string;
  seasonXp: number;
  dailyDate: string;
  dailyActionsCount: number;
  dailyFocusUnits: number; // minutes or flashcard equivalents
  dailyQuests: DailyQuestState[];
  dailyComboClaimed: boolean;
  unlockedBadges: Partial<Record<MilestoneBadgeId, string>>; // ISO date unlocked
  stats: RetentionLifetimeStats;
  lumiTraits: LumiTraits;
  discoveries: LumiDiscovery[];
  latestDiscovery: LumiDiscovery | null;
  actionsSinceLastDrop: number;
  studyPod: StudyPodState;
  studyProfile: StudyProfile;
  recoveryDayDate: string | null;
  dismissedNudgeDate: string | null;
  dismissedWindDownDate: string | null;
  lastRewardToast: string | null;
}

function buildFreshDailyQuests(recoveryMode = false): DailyQuestState[] {
  if (recoveryMode) {
    return [
      {
        id: 'quest_lecture',
        title: 'Watch 1 short clip or review',
        target: 1,
        progress: 0,
        xpReward: 20,
        completed: false,
      },
      {
        id: 'quest_tasks',
        title: 'Clear 1 light task',
        target: 1,
        progress: 0,
        xpReward: 20,
        completed: false,
      },
      {
        id: 'quest_focus',
        title: 'Finish 5m focus or 2 flashcards',
        target: 5,
        progress: 0,
        xpReward: 25,
        completed: false,
      },
    ];
  }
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
  const season = getCurrentSemesterSeason(todayIso);
  return {
    currentStreak: 0,
    longestStreak: 0,
    streakFreezes: 1,
    lastActiveDate: null,
    activeDaysSinceLastFreeze: 0,
    protectedStreakBanner: null,
    xpTotal: 0,
    seasonId: season.seasonId,
    seasonXp: 0,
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
    lumiTraits: createInitialLumiTraits(),
    discoveries: [],
    latestDiscovery: null,
    actionsSinceLastDrop: 0,
    studyPod: createInitialStudyPod(),
    studyProfile: createInitialStudyProfile(),
    recoveryDayDate: null,
    dismissedNudgeDate: null,
    dismissedWindDownDate: null,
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

  // Roll over Semester Season while preserving lifetime XP, badges, and Lumi traits
  const currentSeason = getCurrentSemesterSeason(todayIso);
  if (next.seasonId !== currentSeason.seasonId) {
    next = {
      ...next,
      seasonId: currentSeason.seasonId,
      seasonXp: 0,
    };
  }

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
    const initial = createInitialPersistedState(todayIso);
    const merged: PersistedRetentionState = {
      ...initial,
      ...parsed,
      stats: {
        ...initial.stats,
        ...(parsed.stats ?? {}),
      },
      lumiTraits: {
        ...initial.lumiTraits,
        ...(parsed.lumiTraits ?? {}),
      },
      studyPod: {
        ...initial.studyPod,
        ...(parsed.studyPod ?? {}),
        members: Array.isArray(parsed.studyPod?.members) ? parsed.studyPod.members : [],
      },
      studyProfile: {
        ...initial.studyProfile,
        ...(parsed.studyProfile ?? {}),
      },
      discoveries: Array.isArray(parsed.discoveries) ? parsed.discoveries : [],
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

export function shouldShowEthicalWindDown(
  state: Pick<PersistedRetentionState, 'dailyComboClaimed' | 'dailyActionsCount' | 'dismissedWindDownDate'>,
  now: Date = new Date(),
): boolean {
  const todayIso = toLocalIsoDate(now);
  if (state.dismissedWindDownDate === todayIso) return false;
  if (state.dailyComboClaimed) return true;
  return now.getHours() >= 22 && state.dailyActionsCount >= 3;
}

export function buildShareableStudyProofCard(
  state: Pick<
    PersistedRetentionState,
    'currentStreak' | 'xpTotal' | 'seasonXp' | 'dailyQuests' | 'lumiTraits' | 'stats' | 'studyPod'
  >,
): string {
  const { tier } = getStreakTier(state.currentStreak);
  const season = getCurrentSemesterSeason();
  const { rank } = getSeasonRank(state.seasonXp);
  const archetype = getLumiPersonalityTitle(state.lumiTraits);
  const doneQuests = state.dailyQuests.filter((q) => q.completed).length;

  return [
    `✦ LOCUS Study Proof · ${state.studyPod.podName}`,
    `🔥 ${state.currentStreak}d ${tier.label} Streak | 🏆 ${season.label} ${rank.label}`,
    `⚡ ${state.xpTotal} Lifetime XP (${state.seasonXp} Season XP)`,
    `🎯 Daily Quests: ${doneQuests}/${state.dailyQuests.length} | ⏱️ ${state.stats.focusMinutes}m Deep Focus`,
    `🤖 Lumi Archetype: ${archetype}`,
  ].join('\n');
}

function clampTrait(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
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
    discoveryUnlocked: LumiDiscovery | null;
  };
  claimMicroWin: (label?: string) => {
    xpEarned: number;
    streakLocked: number;
  };
  dismissProtectedBanner: () => void;
  dismissNightNudge: () => void;
  dismissLatestDiscovery: () => void;
  dismissWindDownBanner: () => void;
  toggleRecoveryDay: (dateIso?: string) => boolean;
  updateStudyProfile: (patch: Partial<StudyProfile>) => void;
  renameStudyPod: (name: string) => void;
  addPodMember: (name: string, streak?: number, weeklyMinutes?: number) => void;
  removePodMember: (id: string) => void;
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

    // 2. Lifetime stats & evolving Lumi 6-trait growth
    const stats = { ...base.stats };
    const lumiTraits: LumiTraits = { ...base.lumiTraits };
    let xpEarned = 5;
    if (kind === 'lecture') {
      stats.lecturesCompleted += cleanAmount;
      xpEarned += 10 * cleanAmount;
      lumiTraits.curiosity = clampTrait(lumiTraits.curiosity + 3);
      lumiTraits.mastery = clampTrait(lumiTraits.mastery + 2);
    } else if (kind === 'task') {
      stats.tasksCompleted += cleanAmount;
      xpEarned += 5 * cleanAmount;
      lumiTraits.speed = clampTrait(lumiTraits.speed + 2);
      lumiTraits.consistency = clampTrait(lumiTraits.consistency + 1);
    } else if (kind === 'habit') {
      stats.habitsCompleted += cleanAmount;
      xpEarned += 5 * cleanAmount;
      lumiTraits.consistency = clampTrait(lumiTraits.consistency + 3);
      lumiTraits.resilience = clampTrait(lumiTraits.resilience + 2);
    } else if (kind === 'focus') {
      stats.focusMinutes += cleanAmount;
      xpEarned += Math.min(25, Math.max(5, Math.round(cleanAmount / 2)));
      lumiTraits.focus = clampTrait(lumiTraits.focus + Math.max(2, Math.round(cleanAmount / 10)));
      lumiTraits.resilience = clampTrait(lumiTraits.resilience + 1);
    } else if (kind === 'flashcard') {
      stats.flashcardsReviewed += cleanAmount;
      xpEarned += 2 * cleanAmount;
      lumiTraits.mastery = clampTrait(lumiTraits.mastery + 2);
      lumiTraits.speed = clampTrait(lumiTraits.speed + 1);
    } else if (kind === 'feynman') {
      stats.feynmanChecks += cleanAmount;
      xpEarned += 15 * cleanAmount;
      lumiTraits.mastery = clampTrait(lumiTraits.mastery + 4);
      lumiTraits.curiosity = clampTrait(lumiTraits.curiosity + 2);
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

    // 4. Controlled Variable-Ratio Lumi Discovery Drop (pity counter guarantees drop every 4th action)
    let actionsSinceLastDrop = base.actionsSinceLastDrop + 1;
    let discoveryUnlocked: LumiDiscovery | null = null;
    let discoveries = base.discoveries;
    let latestDiscovery = base.latestDiscovery;

    const shouldTriggerDrop =
      actionsSinceLastDrop >= 4 || (actionsSinceLastDrop >= 2 && Math.random() < 0.22);

    if (shouldTriggerDrop) {
      actionsSinceLastDrop = 0;
      const eligibleCatalog = LUMI_DISCOVERY_CATALOG.filter(
        (item) => !item.grantsFreeze || currentStreak >= 10,
      );
      const pickIndex =
        (base.discoveries.length + base.dailyActionsCount + currentStreak) % eligibleCatalog.length;
      const picked = eligibleCatalog[pickIndex] ?? LUMI_DISCOVERY_CATALOG[0];

      let grantedFreeze = false;
      if (picked.grantsFreeze && streakFreezes < 3 && currentStreak >= 10) {
        streakFreezes += 1;
        grantedFreeze = true;
      }

      discoveryUnlocked = {
        id: `disc_${todayIso}_${Date.now()}_${base.discoveries.length}`,
        catalogId: picked.catalogId,
        title: picked.title,
        description: picked.description,
        rarity: picked.rarity,
        bonusXp: picked.bonusXp,
        earnedAtIso: todayIso,
        grantedFreeze,
      };

      xpEarned += picked.bonusXp;
      discoveries = [discoveryUnlocked, ...base.discoveries].slice(0, 24);
      latestDiscovery = discoveryUnlocked;
      if (!rewardMsg) {
        rewardMsg = `Lumi Discovery: ${picked.title} (+${picked.bonusXp} XP)`;
      }
    }

    // 5. Unlock Apple Milestone Badges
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
      seasonId: base.seasonId,
      seasonXp: base.seasonXp + xpEarned,
      dailyDate: todayIso,
      dailyActionsCount: base.dailyActionsCount + 1,
      dailyFocusUnits: nextDailyFocusUnits,
      dailyQuests,
      dailyComboClaimed: base.dailyComboClaimed || allQuestsDone,
      unlockedBadges,
      stats,
      lumiTraits,
      discoveries,
      latestDiscovery,
      actionsSinceLastDrop,
      studyPod: base.studyPod,
      studyProfile: base.studyProfile,
      recoveryDayDate: base.recoveryDayDate,
      dismissedNudgeDate: base.dismissedNudgeDate,
      dismissedWindDownDate: base.dismissedWindDownDate,
      lastRewardToast: rewardMsg ?? base.lastRewardToast,
    };

    set(nextState);
    persistRetentionState(nextState);
    return { xpEarned, newlyUnlockedBadges, comboJustCompleted, discoveryUnlocked };
  },

  claimMicroWin: (label) => {
    const res = get().recordStudyActivity({ kind: 'habit', amount: 1 });
    const streakLocked = get().currentStreak;
    set((s) => {
      const next: PersistedRetentionState = {
        ...s,
        lastRewardToast: label
          ? `Micro-win logged: ${label} (+${res.xpEarned} XP)`
          : `5m Streak Saver locked your ${streakLocked}-day streak (+${res.xpEarned} XP)`,
      };
      persistRetentionState(next);
      return next;
    });
    return { xpEarned: res.xpEarned, streakLocked };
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

  dismissLatestDiscovery: () => {
    set((s) => {
      const next: PersistedRetentionState = {
        ...s,
        latestDiscovery: null,
      };
      persistRetentionState(next);
      return next;
    });
  },

  dismissWindDownBanner: () => {
    const todayIso = toLocalIsoDate();
    set((s) => {
      const next: PersistedRetentionState = {
        ...s,
        dismissedWindDownDate: todayIso,
      };
      persistRetentionState(next);
      return next;
    });
  },

  toggleRecoveryDay: (dateIso) => {
    const todayIso = dateIso ?? toLocalIsoDate();
    let isNowRecovery = false;
    set((s) => {
      const base = normalizeForToday(s, todayIso);
      isNowRecovery = base.recoveryDayDate !== todayIso;
      const templates = buildFreshDailyQuests(isNowRecovery);
      const dailyQuests = base.dailyQuests.map((q) => {
        const tpl = templates.find((t) => t.id === q.id);
        if (!tpl) return q;
        const nextProgress = Math.min(tpl.target, q.progress);
        return {
          ...q,
          title: tpl.title,
          target: tpl.target,
          xpReward: tpl.xpReward,
          progress: nextProgress,
          completed: q.completed || nextProgress >= tpl.target,
        };
      });
      const next: PersistedRetentionState = {
        ...base,
        recoveryDayDate: isNowRecovery ? todayIso : null,
        dailyQuests,
        lastRewardToast: isNowRecovery
          ? 'Recovery Day active — lighter targets enabled to protect your streak'
          : 'Standard daily targets restored',
      };
      persistRetentionState(next);
      return next;
    });
    return isNowRecovery;
  },

  updateStudyProfile: (patch) => {
    set((s) => {
      const next: PersistedRetentionState = {
        ...s,
        studyProfile: {
          ...s.studyProfile,
          ...patch,
        },
      };
      persistRetentionState(next);
      return next;
    });
  },

  renameStudyPod: (name) => {
    const clean = name.trim();
    if (!clean) return;
    set((s) => {
      const next: PersistedRetentionState = {
        ...s,
        studyPod: {
          ...s.studyPod,
          podName: clean.slice(0, 48),
        },
      };
      persistRetentionState(next);
      return next;
    });
  },

  addPodMember: (name, streak = 1, weeklyMinutes = 60) => {
    const clean = name.trim();
    if (!clean) return;
    set((s) => {
      const member: StudyPodMember = {
        id: `pod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: clean.slice(0, 32),
        streak: Math.max(0, Math.round(streak)),
        weeklyMinutes: Math.max(0, Math.round(weeklyMinutes)),
      };
      const next: PersistedRetentionState = {
        ...s,
        studyPod: {
          ...s.studyPod,
          members: [...s.studyPod.members, member].slice(0, 12),
        },
      };
      persistRetentionState(next);
      return next;
    });
  },

  removePodMember: (id) => {
    set((s) => {
      const next: PersistedRetentionState = {
        ...s,
        studyPod: {
          ...s.studyPod,
          members: s.studyPod.members.filter((m) => m.id !== id),
        },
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
