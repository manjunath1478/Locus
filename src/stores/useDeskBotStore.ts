import {saveMemory} from '@/lib/local-ai/lumi'
import {useAuthStore} from '@/stores/useAuthStore'
import {useWorkspaceStore} from '@/stores/useWorkspaceStore'
import { create } from 'zustand';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { safeJsonParse } from '@/lib/utils';

export type DeskBotShellFinish =
  | 'ceramic-ivory'
  | 'matte-obsidian'
  | 'sage-clay'
  | 'brushed-brass'
  | 'nordic-slate';

export type DeskBotEyeColor =
  | 'sky-cyan'
  | 'warm-amber'
  | 'mint-sage'
  | 'soft-lavender'
  | 'paper-white'
  | 'coral-rose';

export type DeskBotEyePackId =
  | 'cute-kawaii'
  | 'animals-puppy'
  | 'fantasy-dragon'
  | 'retro-crt'
  | 'scifi-galaxy'
  | 'minimal-geom';

export type DeskBotEyeStyleId =
  | 'kawaii-sparkle'
  | 'kawaii-star'
  | 'kawaii-heart'
  | 'kawaii-curved-joy'
  | 'puppy-round'
  | 'cat-slit'
  | 'owl-wide'
  | 'fox-arched'
  | 'dragon-amber'
  | 'spirit-wisp'
  | 'rune-crystal'
  | 'phoenix-glow'
  | 'retro-pixel'
  | 'retro-pacman'
  | 'retro-scanline'
  | 'retro-8bit-wink'
  | 'galaxy-nebula'
  | 'cyber-visor'
  | 'orbital-ring'
  | 'minimal-pill'
  | 'minimal-dot'
  | 'minimal-arc';

export type DeskBotClosetAccessoryId =
  | 'none'
  | 'scholar-glasses'
  | 'cozy-knit-scarf'
  | 'brass-headset'
  | 'academic-beret'
  | 'starlight-crown';

export type DeskBotEmotion =
  | 'idle'
  | 'focus-glasses'
  | 'music-nod'
  | 'happy-pat'
  | 'poked-wobble'
  | 'charging-joy'
  | 'breathing'
  | 'sleepy'
  | 'cozy-scarf'
  | 'coffee-sip'
  | 'eye-rest'
  | 'curious-tilt'
  | 'proud-sparkle'
  | 'rain-gaze'
  | 'night-owl'
  | 'zen-meditate'
  | 'exam-locked'
  | 'streak-fire'
  | 'bookworm'
  | 'starlight-dream'
  | 'warm-smile'
  | 'playful-wink'
  | 'deep-think'
  | 'gentle-cheer';

export interface DeskBotShellMeta {
  id: DeskBotShellFinish;
  label: string;
  bodyHex: string;
  accentHex: string;
  roughness: number;
  metalness: number;
}

export interface DeskBotEyeColorMeta {
  id: DeskBotEyeColor;
  label: string;
  hex: string;
}

export interface DeskBotEyeStyleMeta {
  id: DeskBotEyeStyleId;
  pack: DeskBotEyePackId;
  packLabel: string;
  label: string;
  shape: 'pill' | 'round' | 'star' | 'slit' | 'arc' | 'pixel' | 'ring' | 'visor';
}

export interface DeskBotClosetMeta {
  id: DeskBotClosetAccessoryId;
  label: string;
  category: 'none' | 'glasses' | 'scarf' | 'hat';
  unlockHint: string;
}

export const DESK_BOT_SHELLS: readonly DeskBotShellMeta[] = [
  {
    id: 'ceramic-ivory',
    label: 'Ceramic Ivory',
    bodyHex: '#EAE5DA',
    accentHex: '#C5B8A5',
    roughness: 0.38,
    metalness: 0.08,
  },
  {
    id: 'matte-obsidian',
    label: 'Matte Obsidian',
    bodyHex: '#1D1F24',
    accentHex: '#3A3E48',
    roughness: 0.62,
    metalness: 0.22,
  },
  {
    id: 'sage-clay',
    label: 'Sage Clay',
    bodyHex: '#7A9184',
    accentHex: '#5A7064',
    roughness: 0.58,
    metalness: 0.06,
  },
  {
    id: 'brushed-brass',
    label: 'Brushed Brass',
    bodyHex: '#B9985A',
    accentHex: '#8E6F3A',
    roughness: 0.26,
    metalness: 0.82,
  },
  {
    id: 'nordic-slate',
    label: 'Nordic Slate',
    bodyHex: '#5B6B7F',
    accentHex: '#3F4C5D',
    roughness: 0.48,
    metalness: 0.18,
  },
];

export const DESK_BOT_EYE_COLORS: readonly DeskBotEyeColorMeta[] = [
  { id: 'sky-cyan', label: 'Calm Sky', hex: '#7DD3FC' },
  { id: 'warm-amber', label: 'Lamp Amber', hex: '#F5B971' },
  { id: 'mint-sage', label: 'Sage Glow', hex: '#6EE7B7' },
  { id: 'soft-lavender', label: 'Quiet Iris', hex: '#C4B5FD' },
  { id: 'paper-white', label: 'Paper White', hex: '#F4F2EC' },
  { id: 'coral-rose', label: 'Warm Coral', hex: '#FDA4AF' },
];

export const DESK_BOT_EYE_STYLES: readonly DeskBotEyeStyleMeta[] = [
  // Pack 1: Cute / Kawaii
  { id: 'kawaii-sparkle', pack: 'cute-kawaii', packLabel: 'Cute / Kawaii', label: 'Dewdrop Sparkle', shape: 'round' },
  { id: 'kawaii-star', pack: 'cute-kawaii', packLabel: 'Cute / Kawaii', label: 'Starlight Pupil', shape: 'star' },
  { id: 'kawaii-heart', pack: 'cute-kawaii', packLabel: 'Cute / Kawaii', label: 'Soft Heart Glow', shape: 'round' },
  { id: 'kawaii-curved-joy', pack: 'cute-kawaii', packLabel: 'Cute / Kawaii', label: 'Happy Crescent', shape: 'arc' },
  // Pack 2: Animals / Puppy
  { id: 'puppy-round', pack: 'animals-puppy', packLabel: 'Animals / Puppy', label: 'Loyal Puppy', shape: 'round' },
  { id: 'cat-slit', pack: 'animals-puppy', packLabel: 'Animals / Puppy', label: 'Cozy Cat', shape: 'slit' },
  { id: 'owl-wide', pack: 'animals-puppy', packLabel: 'Animals / Puppy', label: 'Scholar Owl', shape: 'ring' },
  { id: 'fox-arched', pack: 'animals-puppy', packLabel: 'Animals / Puppy', label: 'Clever Fox', shape: 'arc' },
  // Pack 3: Fantasy / Dragon
  { id: 'dragon-amber', pack: 'fantasy-dragon', packLabel: 'Fantasy / Dragon', label: 'Dragon Ember', shape: 'slit' },
  { id: 'spirit-wisp', pack: 'fantasy-dragon', packLabel: 'Fantasy / Dragon', label: 'Forest Spirit', shape: 'round' },
  { id: 'rune-crystal', pack: 'fantasy-dragon', packLabel: 'Fantasy / Dragon', label: 'Arcane Prism', shape: 'star' },
  { id: 'phoenix-glow', pack: 'fantasy-dragon', packLabel: 'Fantasy / Dragon', label: 'Phoenix Wing', shape: 'arc' },
  // Pack 4: Retro
  { id: 'retro-pixel', pack: 'retro-crt', packLabel: 'Retro', label: '1984 Pixel Block', shape: 'pixel' },
  { id: 'retro-pacman', pack: 'retro-crt', packLabel: 'Retro', label: 'Arcade Wedge', shape: 'round' },
  { id: 'retro-scanline', pack: 'retro-crt', packLabel: 'Retro', label: 'CRT Phosphor', shape: 'visor' },
  { id: 'retro-8bit-wink', pack: 'retro-crt', packLabel: 'Retro', label: '8-Bit Chevron', shape: 'pixel' },
  // Pack 5: Sci-Fi / Galaxy
  { id: 'galaxy-nebula', pack: 'scifi-galaxy', packLabel: 'Sci-Fi / Galaxy', label: 'Deep Nebula', shape: 'ring' },
  { id: 'cyber-visor', pack: 'scifi-galaxy', packLabel: 'Sci-Fi / Galaxy', label: 'Horizon Visor', shape: 'visor' },
  { id: 'orbital-ring', pack: 'scifi-galaxy', packLabel: 'Sci-Fi / Galaxy', label: 'Saturn Orbit', shape: 'ring' },
  // Pack 6: Minimal
  { id: 'minimal-pill', pack: 'minimal-geom', packLabel: 'Minimal', label: 'Classic Pill', shape: 'pill' },
  { id: 'minimal-dot', pack: 'minimal-geom', packLabel: 'Minimal', label: 'Braun Dot', shape: 'round' },
  { id: 'minimal-arc', pack: 'minimal-geom', packLabel: 'Minimal', label: 'Calm Horizon', shape: 'arc' },
];

export const DESK_BOT_CLOSET_ITEMS: readonly DeskBotClosetMeta[] = [
  { id: 'none', label: 'Bare Shell', category: 'none', unlockHint: 'Always available' },
  { id: 'scholar-glasses', label: 'Tortoiseshell Glasses', category: 'glasses', unlockHint: 'First focus session' },
  { id: 'cozy-knit-scarf', label: 'Warm Merino Scarf', category: 'scarf', unlockHint: 'Rainy study session' },
  { id: 'brass-headset', label: 'Studio Brass Cans', category: 'hat', unlockHint: 'Cassette tape session' },
  { id: 'academic-beret', label: 'Oxford Study Beret', category: 'hat', unlockHint: '3-day study streak' },
  { id: 'starlight-crown', label: 'Quiet Starlight Halo', category: 'hat', unlockHint: '7-day study streak' },
];

export type CompanionMoodId = 'steady' | 'tired' | 'overwhelmed' | 'focused' | 'grateful';

export interface MoodCheckInEntry {
  id: string;
  mood: CompanionMoodId;
  note?: string;
  createdAt: string;
}

interface PersistedBotPrefs {
  botName: string;
  shellFinish: DeskBotShellFinish;
  eyeColor: DeskBotEyeColor;
  eyeStyle: DeskBotEyeStyleId;
  closetAccessory: DeskBotClosetAccessoryId;
  cursorFollowEnabled: boolean;
  cameraPresenceEnabled: boolean;
  moodCheckIns: MoodCheckInEntry[];
}

const STORAGE_KEY = 'locus_lumi_desk_bot_v2';

const DEFAULT_PREFS: PersistedBotPrefs = {
  botName: 'LUMI',
  shellFinish: 'ceramic-ivory',
  eyeColor: 'sky-cyan',
  eyeStyle: 'kawaii-sparkle',
  closetAccessory: 'none',
  cursorFollowEnabled: true,
  cameraPresenceEnabled: false,
  moodCheckIns: [],
};

function loadPrefs(): PersistedBotPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  const raw = safeJsonParse<Partial<PersistedBotPrefs>>(
    window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem('locus_lumi_desk_bot_v1'),
    {},
  );
  return {
    botName:
      typeof raw.botName === 'string' && raw.botName.trim().length > 0
        ? raw.botName.trim().slice(0, 18)
        : DEFAULT_PREFS.botName,
    shellFinish: DESK_BOT_SHELLS.some((s) => s.id === raw.shellFinish)
      ? (raw.shellFinish as DeskBotShellFinish)
      : DEFAULT_PREFS.shellFinish,
    eyeColor: DESK_BOT_EYE_COLORS.some((c) => c.id === raw.eyeColor)
      ? (raw.eyeColor as DeskBotEyeColor)
      : DEFAULT_PREFS.eyeColor,
    eyeStyle: DESK_BOT_EYE_STYLES.some((e) => e.id === raw.eyeStyle)
      ? (raw.eyeStyle as DeskBotEyeStyleId)
      : DEFAULT_PREFS.eyeStyle,
    closetAccessory: DESK_BOT_CLOSET_ITEMS.some((a) => a.id === raw.closetAccessory)
      ? (raw.closetAccessory as DeskBotClosetAccessoryId)
      : DEFAULT_PREFS.closetAccessory,
    cursorFollowEnabled:
      typeof raw.cursorFollowEnabled === 'boolean' ? raw.cursorFollowEnabled : true,
    cameraPresenceEnabled: Boolean(raw.cameraPresenceEnabled),
    moodCheckIns: Array.isArray(raw.moodCheckIns)
      ? raw.moodCheckIns.slice(0, 30)
      : [],
  };
}

function savePrefs(prefs: PersistedBotPrefs): void {
  if (typeof window === 'undefined') return;
  debouncedStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

export interface DeskBotStoreState extends PersistedBotPrefs {
  modalOpen: boolean;
  happyUntilMs: number;
  pokedUntilMs: number;
  breathingUntilMs: number;
  eyeRestUntilMs: number;
  sessionStartedAtMs: number;
  manualMoodOverride: DeskBotEmotion | null;
  isBatteryCharging: boolean;
  batteryLevelPct: number;
  caption: string | null;

  setBotName: (name: string) => void;
  setShellFinish: (finish: DeskBotShellFinish) => void;
  setEyeColor: (color: DeskBotEyeColor) => void;
  setEyeStyle: (style: DeskBotEyeStyleId) => void;
  setClosetAccessory: (acc: DeskBotClosetAccessoryId) => void;
  setCursorFollowEnabled: (enabled: boolean) => void;
  setCameraPresenceEnabled: (enabled: boolean) => void;
  setManualMoodOverride: (mood: DeskBotEmotion | null) => void;
  setBatteryStatus: (charging: boolean, levelPct: number) => void;
  setModalOpen: (open: boolean) => void;
  patBot: () => void;
  pokeBot: () => void;
  triggerHappy: (caption?: string) => void;
  startBreathingRitual: () => void;
  stopBreathingRitual: () => void;
  startEyeRestTimer: () => void;
  stopEyeRestTimer: () => void;
  setCaption: (text: string | null) => void;
  recordMoodCheckIn: (mood: CompanionMoodId, note?: string, tinyStepTaskId?: string) => void;
}

const initial = loadPrefs();

export const useDeskBotStore = create<DeskBotStoreState>((set, get) => {
  const persist = () => {
    const s = get();
    savePrefs({
      botName: s.botName,
      shellFinish: s.shellFinish,
      eyeColor: s.eyeColor,
      eyeStyle: s.eyeStyle,
      closetAccessory: s.closetAccessory,
      cursorFollowEnabled: s.cursorFollowEnabled,
      cameraPresenceEnabled: s.cameraPresenceEnabled,
      moodCheckIns: s.moodCheckIns,
    });
  };

  return {
    ...initial,
    modalOpen: false,
    happyUntilMs: 0,
    pokedUntilMs: 0,
    breathingUntilMs: 0,
    eyeRestUntilMs: 0,
    sessionStartedAtMs: Date.now(),
    manualMoodOverride: null,
    isBatteryCharging: false,
    batteryLevelPct: 100,
    caption: null,

    setBotName: (name) => {
      const clean = name.trim().slice(0, 18) || 'LUMI';
      set({ botName: clean });
      persist();
    },
    setShellFinish: (shellFinish) => {
      set({ shellFinish });
      persist();
    },
    setEyeColor: (eyeColor) => {
      set({ eyeColor });
      persist();
    },
    setEyeStyle: (eyeStyle) => {
      set({ eyeStyle });
      persist();
    },
    setClosetAccessory: (closetAccessory) => {
      set({ closetAccessory });
      persist();
    },
    setCursorFollowEnabled: (cursorFollowEnabled) => {
      set({ cursorFollowEnabled });
      persist();
    },
    setCameraPresenceEnabled: (cameraPresenceEnabled) => {
      set({ cameraPresenceEnabled });
      persist();
    },
    setManualMoodOverride: (manualMoodOverride) => set({ manualMoodOverride }),
    setBatteryStatus: (isBatteryCharging, batteryLevelPct) =>
      set({ isBatteryCharging, batteryLevelPct }),
    setModalOpen: (modalOpen) => set({ modalOpen }),
    patBot: () =>
      set({
        happyUntilMs: Date.now() + 4000,
        pokedUntilMs: 0,
        caption: 'Sleepy happy eyes · quietly cheering for you.',
      }),
    pokeBot: () =>
      set({
        pokedUntilMs: Date.now() + 3400,
        happyUntilMs: 0,
        caption: 'Squishy wobble! Hey, back to focus.',
      }),
    triggerHappy: (caption = 'Nice progress!') =>
      set({
        happyUntilMs: Date.now() + 4200,
        caption,
      }),
    startBreathingRitual: () =>
      set({
        breathingUntilMs: Date.now() + 60_000,
        eyeRestUntilMs: 0,
        caption: 'Inhale 4 · Hold 7 · Exhale 8',
      }),
    stopBreathingRitual: () =>
      set({
        breathingUntilMs: 0,
        caption: null,
      }),
    startEyeRestTimer: () =>
      set({
        eyeRestUntilMs: Date.now() + 20_000,
        breathingUntilMs: 0,
        caption: 'Look 20 ft away for 20 seconds.',
      }),
    stopEyeRestTimer: () =>
      set({
        eyeRestUntilMs: 0,
        caption: null,
      }),
    setCaption: (caption) => set({ caption }),
    recordMoodCheckIn: (mood, note, tinyStepTaskId) => {
      const owner = useAuthStore.getState().user?.id ?? 'guest_default';
      const workspace = useWorkspaceStore.getState().activeWorkspaceId;
      void saveMemory(owner, workspace, mood, note ?? '', tinyStepTaskId ?? null).catch(
        () => {},
      );
      const entry: MoodCheckInEntry = {
        id: `mood-${Date.now().toString(36)}`,
        mood,
        note: note?.trim() ? note.trim().slice(0, 160) : undefined,
        createdAt: new Date().toISOString(),
      };
      set((s) => ({
        moodCheckIns: [entry, ...s.moodCheckIns].slice(0, 30),
      }));
      persist();
    },
  };
});
