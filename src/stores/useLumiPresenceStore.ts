import { create } from 'zustand';
import { cacheBlob } from '@/lib/dexie';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { useRetentionStore } from '@/stores/retentionStore';

const LS_KEY = 'locus:lumi_presence_v1';
const BLOB_PATH = 'locus:lumi_presence_v1';

export type LumiAvatar25Id =
  // Collection 1: Classic & Cosmic Core
  | 'lumi-prime'
  | 'nebula-pulse'
  | 'prism-cube'
  | 'solar-flare'
  | 'eclipse-core'
  // Collection 2: Coding & Engineering Squad
  | 'byte-bot'
  | 'circuit-sprite'
  | 'kernel-cat'
  | 'quantum-fox'
  | 'algo-owl'
  // Collection 3: Study & Scholar Companions
  | 'scholar-owl'
  | 'inkwell-spirit'
  | 'origami-crane'
  | 'espresso-cloud'
  | 'bookworm-firefly'
  // Collection 4: Focus & Zen Guardians
  | 'bonsai-spirit'
  | 'zen-koi'
  | 'lantern-kitsune'
  | 'hourglass-keeper'
  | 'cloud-panda'
  // Collection 5: Legendary Milestone Forms
  | 'phoenix-ember'
  | 'astral-dragon'
  | 'crown-sovereign'
  | 'polymath-prism'
  | 'grandmaster-lumi';

export type LumiCollectionId = 'cosmic' | 'coding' | 'scholar' | 'zen' | 'legendary';

export type Lumi7AccessoryId =
  | 'none'
  | 'round-glasses'
  | 'lofi-headphones'
  | 'grad-cap'
  | 'coffee-mug'
  | 'code-visor'
  | 'streak-halo'
  | 'night-crescent';

export type Lumi6AuraId =
  | 'frosted-minimal'
  | 'orbital-dots'
  | 'aurora-glow'
  | 'golden-rim'
  | 'circuit-pulse'
  | 'zen-ripple';

export type LumiEvolutionStage = 'Spark' | 'Orbit' | 'Nova' | 'Astral' | 'Sovereign';

export type LumiMusicMode = 'beat' | 'ambient' | 'off';

export type LumiEventType =
  | 'idle'
  | 'music_vibe'
  | 'deep_focus'
  | 'focus_break'
  | 'ignition_launch'
  | 'tab_nudge'
  | 'code_running'
  | 'code_passed'
  | 'code_error'
  | 'lecture_watch'
  | 'lecture_note_spark'
  | 'flashcard_combo_3'
  | 'flashcard_combo_5'
  | 'flashcard_miss'
  | 'ai_thinking'
  | 'ai_speaking'
  | 'late_night'
  | 'sleepy'
  | 'shielded'
  | 'habit_charging'
  | 'habit_complete'
  | 'crown_salute'
  | 'trifecta_done'
  | 'shield_recharge'
  | 'sticky_nod'
  | 'morning_greet'
  | 'exam_lockin'
  | 'tap_happy'
  | 'tap_dizzy'
  | 'long_press';

export interface LumiAvatarCatalogEntry {
  id: LumiAvatar25Id;
  name: string;
  collection: LumiCollectionId;
  collectionLabel: string;
  description: string;
  primaryHex: string;
  secondaryHex: string;
  eyeAnchorY?: number;
  legendaryRequirement?: {
    kind: 'streak' | 'focusHours' | 'crowns' | 'xp';
    target: number;
    label: string;
  };
}

export const LUMI_25_AVATARS: readonly LumiAvatarCatalogEntry[] = [
  // 1. Classic & Cosmic Core
  { id: 'lumi-prime', name: 'Lumi Prime', collection: 'cosmic', collectionLabel: 'Cosmic Core', description: 'Signature pearl-glow orb with soft specular rim', primaryHex: '#60A5FA', secondaryHex: '#C4B5FD' },
  { id: 'nebula-pulse', name: 'Nebula Pulse', collection: 'cosmic', collectionLabel: 'Cosmic Core', description: 'Translucent cosmic core with tilted orbital ring', primaryHex: '#8B5CF6', secondaryHex: '#EC4899' },
  { id: 'prism-cube', name: 'Prism Cube', collection: 'cosmic', collectionLabel: 'Cosmic Core', description: 'Rounded Apple Liquid Glass faceted cube spirit', primaryHex: '#38BDF8', secondaryHex: '#818CF8' },
  { id: 'solar-flare', name: 'Solar Flare', collection: 'cosmic', collectionLabel: 'Cosmic Core', description: 'Warm amber-gold core with subtle corona arcs', primaryHex: '#F59E0B', secondaryHex: '#FDE68A' },
  { id: 'eclipse-core', name: 'Eclipse Core', collection: 'cosmic', collectionLabel: 'Cosmic Core', description: 'Sleek obsidian-and-silver OLED minimalist spirit', primaryHex: '#64748B', secondaryHex: '#E2E8F0' },

  // 2. Coding & Engineering Squad
  { id: 'byte-bot', name: 'Byte Bot', collection: 'coding', collectionLabel: 'Coding Squad', description: 'Retro-future terminal droid with adaptive prompt optics', primaryHex: '#22D3EE', secondaryHex: '#34D399' },
  { id: 'circuit-sprite', name: 'Circuit Sprite', collection: 'coding', collectionLabel: 'Coding Squad', description: 'Silicon-chip guardian with fine golden PCB traces', primaryHex: '#10B981', secondaryHex: '#FBBF24' },
  { id: 'kernel-cat', name: 'Kernel Cat', collection: 'coding', collectionLabel: 'Coding Squad', description: 'Geometric cyber-cat with pointed ears and whiskers', primaryHex: '#A78BFA', secondaryHex: '#F472B6', eyeAnchorY: 54 },
  { id: 'quantum-fox', name: 'Quantum Fox', collection: 'coding', collectionLabel: 'Coding Squad', description: 'Folded origami fox with electric-cyan phase ear tips', primaryHex: '#FB923C', secondaryHex: '#22D3EE', eyeAnchorY: 55 },
  { id: 'algo-owl', name: 'Algo Owl', collection: 'coding', collectionLabel: 'Coding Squad', description: 'Sharp-eyed silicon owl with floating binary ticks', primaryHex: '#6366F1', secondaryHex: '#38BDF8' },

  // 3. Study & Scholar Companions
  { id: 'scholar-owl', name: 'Scholar Owl', collection: 'scholar', collectionLabel: 'Scholar', description: 'Warm cozy owl with feather tufts and academic poise', primaryHex: '#D97706', secondaryHex: '#FDE68A' },
  { id: 'inkwell-spirit', name: 'Inkwell Spirit', collection: 'scholar', collectionLabel: 'Scholar', description: 'Calligraphy fountain-pen nib & luminous ink spirit', primaryHex: '#3B82F6', secondaryHex: '#93C5FD', eyeAnchorY: 56 },
  { id: 'origami-crane', name: 'Origami Crane', collection: 'scholar', collectionLabel: 'Scholar', description: 'Folded alabaster paper crane with subtle gold creases', primaryHex: '#E7E5E4', secondaryHex: '#F59E0B', eyeAnchorY: 52 },
  { id: 'espresso-cloud', name: 'Espresso Cloud', collection: 'scholar', collectionLabel: 'Scholar', description: 'Warm ceramic coffee spirit with gentle rising wisps', primaryHex: '#92400E', secondaryHex: '#FDBA74', eyeAnchorY: 58 },
  { id: 'bookworm-firefly', name: 'Bookworm Firefly', collection: 'scholar', collectionLabel: 'Scholar', description: 'Glowing firefly guardian hovering above open pages', primaryHex: '#84CC16', secondaryHex: '#FACC15', eyeAnchorY: 46 },

  // 4. Focus & Zen Guardians
  { id: 'bonsai-spirit', name: 'Bonsai Spirit', collection: 'zen', collectionLabel: 'Zen Guardians', description: 'Floating miniature moss-and-crystal bonsai guardian', primaryHex: '#10B981', secondaryHex: '#A7F3D0', eyeAnchorY: 56 },
  { id: 'zen-koi', name: 'Zen Koi', collection: 'zen', collectionLabel: 'Zen Guardians', description: 'Luminous koi curled inside a quiet glass ripple ring', primaryHex: '#F97316', secondaryHex: '#FED7AA' },
  { id: 'lantern-kitsune', name: 'Lantern Kitsune', collection: 'zen', collectionLabel: 'Zen Guardians', description: 'Glowing paper-lantern fox with soft inner ember', primaryHex: '#F43F5E', secondaryHex: '#FDE047', eyeAnchorY: 55 },
  { id: 'hourglass-keeper', name: 'Hourglass Keeper', collection: 'zen', collectionLabel: 'Zen Guardians', description: 'Glass hourglass spirit with shimmering golden sand', primaryHex: '#F59E0B', secondaryHex: '#E0F2FE' },
  { id: 'cloud-panda', name: 'Cloud Panda', collection: 'zen', collectionLabel: 'Zen Guardians', description: 'Serene minimalist panda resting on an alabaster cloud', primaryHex: '#334155', secondaryHex: '#F1F5F9', eyeAnchorY: 51 },

  // 5. Legendary Milestone Forms
  { id: 'phoenix-ember', name: 'Phoenix Ember', collection: 'legendary', collectionLabel: 'Legendary', description: 'Radiant crimson-gold wing silhouette forged by consistency', primaryHex: '#EF4444', secondaryHex: '#FBBF24', legendaryRequirement: { kind: 'streak', target: 7, label: '7-Day Streak' } },
  { id: 'astral-dragon', name: 'Astral Dragon', collection: 'legendary', collectionLabel: 'Legendary', description: 'Celestial serpent coiled inside a luminous ring', primaryHex: '#14B8A6', secondaryHex: '#818CF8', legendaryRequirement: { kind: 'streak', target: 30, label: '30-Day Streak' } },
  { id: 'crown-sovereign', name: 'Crown Sovereign', collection: 'legendary', collectionLabel: 'Legendary', description: 'Crystalline geometric crown levitating over radiant core', primaryHex: '#EAB308', secondaryHex: '#FEF08A', legendaryRequirement: { kind: 'focusHours', target: 50, label: '50 Focus Hours' } },
  { id: 'polymath-prism', name: 'Polymath Prism', collection: 'legendary', collectionLabel: 'Legendary', description: 'Multi-faceted refracting diamond prism', primaryHex: '#EC4899', secondaryHex: '#38BDF8', legendaryRequirement: { kind: 'crowns', target: 5, label: '5 Module Crowns' } },
  { id: 'grandmaster-lumi', name: 'Grandmaster Lumi', collection: 'legendary', collectionLabel: 'Legendary', description: 'Dual gold-and-platinum halo rings with living aurora core', primaryHex: '#F59E0B', secondaryHex: '#A855F7', legendaryRequirement: { kind: 'xp', target: 10000, label: '10,000 XP (Sovereign)' } },
] as const;

export const LUMI_7_ACCESSORIES: readonly { id: Lumi7AccessoryId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'round-glasses', label: 'Round Glasses' },
  { id: 'lofi-headphones', label: 'Lo-Fi Headphones' },
  { id: 'grad-cap', label: 'Grad Cap' },
  { id: 'coffee-mug', label: 'Coffee Mug' },
  { id: 'code-visor', label: 'Code Visor' },
  { id: 'streak-halo', label: 'Streak Halo' },
  { id: 'night-crescent', label: 'Night Crescent' },
] as const;

export const LUMI_6_AURAS: readonly {
  id: Lumi6AuraId;
  label: string;
  primary: string;
  secondary: string;
}[] = [
  { id: 'frosted-minimal', label: 'Frosted Minimal', primary: '#94A3B8', secondary: '#E2E8F0' },
  { id: 'orbital-dots', label: 'Orbital Dots', primary: '#3B82F6', secondary: '#93C5FD' },
  { id: 'aurora-glow', label: 'Aurora Glow', primary: '#8B5CF6', secondary: '#34D399' },
  { id: 'golden-rim', label: 'Golden Rim', primary: '#F59E0B', secondary: '#FDE68A' },
  { id: 'circuit-pulse', label: 'Circuit Pulse', primary: '#06B6D4', secondary: '#67E8F9' },
  { id: 'zen-ripple', label: 'Zen Ripple', primary: '#10B981', secondary: '#A7F3D0' },
] as const;

export function getLumi25Avatar(id: LumiAvatar25Id): LumiAvatarCatalogEntry {
  return LUMI_25_AVATARS.find((a) => a.id === id) ?? LUMI_25_AVATARS[0]!;
}

export function resolveEvolutionStage(xpTotal: number): {
  stage: LumiEvolutionStage;
  floorXp: number;
  nextXp: number;
  progressPct: number;
} {
  if (xpTotal >= 10000) {
    return { stage: 'Sovereign', floorXp: 10000, nextXp: 10000, progressPct: 100 };
  }
  if (xpTotal >= 5000) {
    return {
      stage: 'Astral',
      floorXp: 5000,
      nextXp: 10000,
      progressPct: Math.min(100, Math.round(((xpTotal - 5000) / 5000) * 100)),
    };
  }
  if (xpTotal >= 2000) {
    return {
      stage: 'Nova',
      floorXp: 2000,
      nextXp: 5000,
      progressPct: Math.min(100, Math.round(((xpTotal - 2000) / 3000) * 100)),
    };
  }
  if (xpTotal >= 500) {
    return {
      stage: 'Orbit',
      floorXp: 500,
      nextXp: 2000,
      progressPct: Math.min(100, Math.round(((xpTotal - 500) / 1500) * 100)),
    };
  }
  return {
    stage: 'Spark',
    floorXp: 0,
    nextXp: 500,
    progressPct: Math.min(100, Math.round((xpTotal / 500) * 100)),
  };
}

export function getLegendaryUnlockStatus(
  avatar: LumiAvatarCatalogEntry,
  metrics: {
    streak: number;
    focusMinutes: number;
    moduleCrownsCount: number;
    xpTotal: number;
  },
): { unlocked: boolean; current: number; target: number; progressPct: number } {
  if (!avatar.legendaryRequirement) {
    return { unlocked: true, current: 1, target: 1, progressPct: 100 };
  }
  const { kind, target } = avatar.legendaryRequirement;
  const current =
    kind === 'streak'
      ? metrics.streak
      : kind === 'focusHours'
        ? Math.floor(metrics.focusMinutes / 60)
        : kind === 'crowns'
          ? metrics.moduleCrownsCount
          : metrics.xpTotal;

  return {
    unlocked: current >= target,
    current: Math.min(current, target),
    target,
    progressPct: Math.min(100, Math.round((current / Math.max(1, target)) * 100)),
  };
}

export function resolveBaselineLumiState(params: {
  aiState?: 'ai_thinking' | 'ai_speaking' | null;
  focusState?: 'deep_focus' | 'focus_break' | null;
  isMusicPlaying: boolean;
  hasStreakFreezeActiveToday: boolean;
  todayFocusMinutes: number;
  hour?: number;
}): LumiEventType {
  if (params.aiState) return params.aiState;
  if (params.focusState) return params.focusState;
  if (params.isMusicPlaying) return 'music_vibe';
  if (params.hasStreakFreezeActiveToday) return 'shielded';
  const hr = params.hour ?? new Date().getHours();
  if (hr >= 23 || hr < 4) return 'late_night';
  if (hr >= 18 && params.todayFocusMinutes <= 0) return 'sleepy';
  return 'idle';
}

interface PersistedPresence {
  equippedAvatarId: LumiAvatar25Id;
  equippedAccessoryId: Lumi7AccessoryId;
  equippedAuraId: Lumi6AuraId;
  tourCompleted: boolean;
  explorerBadgeUnlocked: boolean;
  moduleCrownsCount: number;
  lastMorningGreetIso: string | null;
}

const DEFAULT_PERSISTED: PersistedPresence = {
  equippedAvatarId: 'lumi-prime',
  equippedAccessoryId: 'none',
  equippedAuraId: 'frosted-minimal',
  tourCompleted: false,
  explorerBadgeUnlocked: false,
  moduleCrownsCount: 0,
  lastMorningGreetIso: null,
};

function readPersistedPresence(): PersistedPresence {
  if (typeof window === 'undefined') return DEFAULT_PERSISTED;
  try {
    const raw = debouncedStorage.getItem(LS_KEY) as string | null;
    if (!raw) return DEFAULT_PERSISTED;
    const parsed = JSON.parse(raw) as Partial<PersistedPresence>;
    return {
      ...DEFAULT_PERSISTED,
      ...parsed,
    };
  } catch {
    return DEFAULT_PERSISTED;
  }
}

function writePersistedPresence(next: PersistedPresence): void {
  const serialized = JSON.stringify(next);
  if (typeof window !== 'undefined') {
    debouncedStorage.setItem(LS_KEY, serialized);
  }
  void cacheBlob(
    BLOB_PATH,
    new Blob([serialized], { type: 'application/json' }),
    'application/json',
  ).catch(() => undefined);
}

let activeEventTimer: number | null = null;

export interface LumiPresenceStore extends PersistedPresence {
  isMusicPlaying: boolean;
  musicMode: LumiMusicMode;
  audioEnergy: number;
  activeEvent: LumiEventType;
  aiState: 'ai_thinking' | 'ai_speaking' | null;
  focusState: 'deep_focus' | 'focus_break' | null;
  hasStreakFreezeActiveToday: boolean;

  setEquippedAvatar: (id: LumiAvatar25Id) => void;
  setEquippedAccessory: (id: Lumi7AccessoryId) => void;
  setEquippedAura: (id: Lumi6AuraId) => void;
  setMusicTelemetry: (isPlaying: boolean, mode: LumiMusicMode, energy: number) => void;
  setAiState: (state: 'ai_thinking' | 'ai_speaking' | null) => void;
  setFocusState: (state: 'deep_focus' | 'focus_break' | null) => void;
  setStreakFreezeActive: (active: boolean) => void;
  incrementModuleCrowns: (delta?: number) => void;
  markTourCompleted: () => { awardedXp: number };
  markMorningGreeted: (isoDate: string) => void;
  emitLumiEvent: (event: LumiEventType, durationMs?: number) => void;
  resetForTests: () => void;
}

export const useLumiPresenceStore = create<LumiPresenceStore>((set, get) => {
  const initial = readPersistedPresence();

  const snapshotPersisted = (s: LumiPresenceStore): PersistedPresence => ({
    equippedAvatarId: s.equippedAvatarId,
    equippedAccessoryId: s.equippedAccessoryId,
    equippedAuraId: s.equippedAuraId,
    tourCompleted: s.tourCompleted,
    explorerBadgeUnlocked: s.explorerBadgeUnlocked,
    moduleCrownsCount: s.moduleCrownsCount,
    lastMorningGreetIso: s.lastMorningGreetIso,
  });

  const resolveCurrentBaseline = (s: LumiPresenceStore): LumiEventType => {
    const retention = useRetentionStore.getState();
    return resolveBaselineLumiState({
      aiState: s.aiState,
      focusState: s.focusState,
      isMusicPlaying: s.isMusicPlaying,
      hasStreakFreezeActiveToday: s.hasStreakFreezeActiveToday || Boolean(retention.protectedStreakBanner),
      todayFocusMinutes: retention.stats.focusMinutes,
    });
  };

  return {
    ...initial,
    isMusicPlaying: false,
    musicMode: 'off',
    audioEnergy: 0,
    activeEvent: 'idle',
    aiState: null,
    focusState: null,
    hasStreakFreezeActiveToday: false,

    setEquippedAvatar: (equippedAvatarId) => {
      set({ equippedAvatarId });
      writePersistedPresence(snapshotPersisted(get()));
    },

    setEquippedAccessory: (equippedAccessoryId) => {
      set({ equippedAccessoryId });
      writePersistedPresence(snapshotPersisted(get()));
    },

    setEquippedAura: (equippedAuraId) => {
      set({ equippedAuraId });
      writePersistedPresence(snapshotPersisted(get()));
    },

    setMusicTelemetry: (isMusicPlaying, musicMode, audioEnergy) => {
      set((s) => {
        const clampedEnergy = Math.max(0, Math.min(1, audioEnergy));
        const nextBaseline = resolveBaselineLumiState({
          aiState: s.aiState,
          focusState: s.focusState,
          isMusicPlaying,
          hasStreakFreezeActiveToday: s.hasStreakFreezeActiveToday,
          todayFocusMinutes: useRetentionStore.getState().stats.focusMinutes,
        });
        // Preserve active transient celebration if timer hasn't expired; otherwise sync baseline
        const nextEvent =
          activeEventTimer !== null && s.activeEvent !== 'idle' && s.activeEvent !== 'music_vibe'
            ? s.activeEvent
            : nextBaseline;
        return {
          isMusicPlaying,
          musicMode,
          audioEnergy: clampedEnergy,
          activeEvent: nextEvent,
        };
      });
    },

    setAiState: (aiState) => {
      set((s) => {
        const next = { ...s, aiState };
        return {
          aiState,
          activeEvent: activeEventTimer === null ? resolveCurrentBaseline(next) : s.activeEvent,
        };
      });
    },

    setFocusState: (focusState) => {
      set((s) => {
        const next = { ...s, focusState };
        return {
          focusState,
          activeEvent: activeEventTimer === null ? resolveCurrentBaseline(next) : s.activeEvent,
        };
      });
    },

    setStreakFreezeActive: (hasStreakFreezeActiveToday) => {
      set({ hasStreakFreezeActiveToday });
    },

    incrementModuleCrowns: (delta = 1) => {
      set((s) => {
        const nextCount = Math.max(0, s.moduleCrownsCount + delta);
        writePersistedPresence({ ...snapshotPersisted(s), moduleCrownsCount: nextCount });
        return { moduleCrownsCount: nextCount };
      });
    },

    markTourCompleted: () => {
      const prev = get();
      const firstTime = !prev.explorerBadgeUnlocked;
      set({
        tourCompleted: true,
        explorerBadgeUnlocked: true,
      });
      writePersistedPresence(snapshotPersisted(get()));
      if (firstTime) {
        // Award +50 XP via retention store activity + XP boost
        useRetentionStore.setState((r) => ({ xpTotal: r.xpTotal + 50 }));
      }
      get().emitLumiEvent('crown_salute', 2400);
      return { awardedXp: firstTime ? 50 : 0 };
    },

    markMorningGreeted: (isoDate) => {
      set({ lastMorningGreetIso: isoDate });
      writePersistedPresence(snapshotPersisted(get()));
    },

    emitLumiEvent: (event, durationMs) => {
      if (typeof window !== 'undefined' && activeEventTimer !== null) {
        window.clearTimeout(activeEventTimer);
        activeEventTimer = null;
      }

      set({ activeEvent: event });

      if (durationMs && durationMs > 0 && typeof window !== 'undefined') {
        activeEventTimer = window.setTimeout(() => {
          activeEventTimer = null;
          const s = get();
          set({ activeEvent: resolveCurrentBaseline(s) });
        }, durationMs);
      }
    },

    resetForTests: () => {
      if (typeof window !== 'undefined' && activeEventTimer !== null) {
        window.clearTimeout(activeEventTimer);
        activeEventTimer = null;
      }
      set({
        ...DEFAULT_PERSISTED,
        isMusicPlaying: false,
        musicMode: 'off',
        audioEnergy: 0,
        activeEvent: 'idle',
        aiState: null,
        focusState: null,
        hasStreakFreezeActiveToday: false,
      });
      writePersistedPresence(DEFAULT_PERSISTED);
    },
  };
});
