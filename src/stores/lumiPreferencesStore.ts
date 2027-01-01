import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';

export type LumiArchetypeId =
  | 'nova-core'
  | 'mecha-visor'
  | 'kitsune-cyber'
  | 'prism-sentinel'
  | 'pulse-waveform'
  | 'halo-drone';

export type LumiAuraId =
  | 'nebula-violet'
  | 'cyber-cyan'
  | 'solar-amber'
  | 'emerald-pulse'
  | 'crimson-nova'
  | 'monochrome-frost';

export type LumiAccessoryId =
  'none' | 'halo-ring' | 'mini-crown' | 'headphones' | 'cyber-visor' | 'orbiting-sparks';

export type LumiPersonalityId = 'chill-bro' | 'focused-coach' | 'academic-mentor';

export type LumiVoiceLanguageId = 'en' | 'hinglish' | 'kanglish' | 'hi' | 'kn';

export interface LumiArchetypeMeta {
  id: LumiArchetypeId;
  label: string;
  tagline: string;
}

export interface LumiAuraMeta {
  id: LumiAuraId;
  label: string;
  primary: string;
  secondary: string;
  glow: string;
  soft: string;
  ring: string;
}

export interface LumiAccessoryMeta {
  id: LumiAccessoryId;
  label: string;
}

export interface LumiPersonalityMeta {
  id: LumiPersonalityId;
  label: string;
  description: string;
  promptTone: string;
}

export interface LumiVoiceLanguageMeta {
  id: LumiVoiceLanguageId;
  label: string;
  shortLabel: string;
  sttLang: string;
  ttsLocale: string;
  fallbackLocale: string;
  scriptLabel: string;
}

export const LUMI_ARCHETYPES: readonly LumiArchetypeMeta[] = [
  { id: 'nova-core', label: 'Nova Core', tagline: 'Liquid plasma' },
  { id: 'mecha-visor', label: 'Mecha Visor', tagline: 'LED visor' },
  { id: 'kitsune-cyber', label: 'Kitsune Cyber', tagline: 'Spirit mask' },
  { id: 'prism-sentinel', label: 'Prism Sentinel', tagline: 'Glass facets' },
  { id: 'pulse-waveform', label: 'Pulse Waveform', tagline: 'Sound orbit' },
  { id: 'halo-drone', label: 'Halo Drone', tagline: 'Twin optics' },
] as const;

export const LUMI_AURA_PALETTES: readonly LumiAuraMeta[] = [
  {
    id: 'nebula-violet',
    label: 'Nebula Violet',
    primary: '#7C5CFF',
    secondary: '#C084FC',
    glow: 'rgba(124, 92, 255, 0.45)',
    soft: 'rgba(124, 92, 255, 0.16)',
    ring: '#8B5CF6',
  },
  {
    id: 'cyber-cyan',
    label: 'Cyber Cyan',
    primary: '#06B6D4',
    secondary: '#67E8F9',
    glow: 'rgba(6, 182, 212, 0.45)',
    soft: 'rgba(6, 182, 212, 0.16)',
    ring: '#22D3EE',
  },
  {
    id: 'solar-amber',
    label: 'Solar Amber',
    primary: '#F59E0B',
    secondary: '#FDE68A',
    glow: 'rgba(245, 158, 11, 0.45)',
    soft: 'rgba(245, 158, 11, 0.16)',
    ring: '#FBBF24',
  },
  {
    id: 'emerald-pulse',
    label: 'Emerald Pulse',
    primary: '#10B981',
    secondary: '#6EE7B7',
    glow: 'rgba(16, 185, 129, 0.45)',
    soft: 'rgba(16, 185, 129, 0.16)',
    ring: '#34D399',
  },
  {
    id: 'crimson-nova',
    label: 'Crimson Nova',
    primary: '#F43F5E',
    secondary: '#FDA4AF',
    glow: 'rgba(244, 63, 94, 0.45)',
    soft: 'rgba(244, 63, 94, 0.16)',
    ring: '#FB7185',
  },
  {
    id: 'monochrome-frost',
    label: 'Monochrome Frost',
    primary: '#94A3B8',
    secondary: '#E2E8F0',
    glow: 'rgba(148, 163, 184, 0.42)',
    soft: 'rgba(148, 163, 184, 0.18)',
    ring: '#CBD5E1',
  },
] as const;

export const LUMI_ACCESSORIES: readonly LumiAccessoryMeta[] = [
  { id: 'none', label: 'None' },
  { id: 'halo-ring', label: 'Halo Ring' },
  { id: 'mini-crown', label: 'Mini Crown' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'cyber-visor', label: 'Cyber Visor' },
  { id: 'orbiting-sparks', label: 'Orbiting Sparks' },
] as const;

export const LUMI_PERSONALITIES: readonly LumiPersonalityMeta[] = [
  {
    id: 'chill-bro',
    label: 'Chill Bro',
    description: 'Casual, encouraging peer vibe',
    promptTone:
      'Speak like a sharp, friendly study bro — warm, casual, concise, zero corporate stiffness.',
  },
  {
    id: 'focused-coach',
    label: 'Focused Coach',
    description: 'Short, crisp, execution-first',
    promptTone: 'Speak like an execution-first coach — punchy, direct, high-momentum, zero fluff.',
  },
  {
    id: 'academic-mentor',
    label: 'Academic Mentor',
    description: 'Calm, structured explanations',
    promptTone:
      'Speak like a calm, articulate academic mentor — clear, measured, precise, reassuring.',
  },
] as const;

export const LUMI_VOICE_LANGUAGES: readonly LumiVoiceLanguageMeta[] = [
  {
    id: 'en',
    label: 'English',
    shortLabel: 'EN',
    sttLang: 'en-IN',
    ttsLocale: 'en-IN',
    fallbackLocale: 'en-IN',
    scriptLabel: 'Natural English',
  },
  {
    id: 'hinglish',
    label: 'Hinglish',
    shortLabel: 'Hinglish',
    sttLang: 'en-IN',
    ttsLocale: 'hi-IN',
    fallbackLocale: 'en-IN',
    scriptLabel: 'Romanized Hindi + English',
  },
  {
    id: 'kanglish',
    label: 'Kanglish',
    shortLabel: 'Kanglish',
    sttLang: 'en-IN',
    ttsLocale: 'kn-IN',
    fallbackLocale: 'en-IN',
    scriptLabel: 'Romanized Kannada + English',
  },
  {
    id: 'hi',
    label: 'हिन्दी (Hindi)',
    shortLabel: 'हिन्दी',
    sttLang: 'hi-IN',
    ttsLocale: 'hi-IN',
    fallbackLocale: 'en-IN',
    scriptLabel: 'Devanagari Hindi',
  },
  {
    id: 'kn',
    label: 'ಕನ್ನಡ (Kannada)',
    shortLabel: 'ಕನ್ನಡ',
    sttLang: 'kn-IN',
    ttsLocale: 'kn-IN',
    fallbackLocale: 'en-IN',
    scriptLabel: 'Kannada script',
  },
] as const;

export function getAuraMeta(id: LumiAuraId): LumiAuraMeta {
  return LUMI_AURA_PALETTES.find((p) => p.id === id) ?? LUMI_AURA_PALETTES[0];
}

export function getVoiceLanguageMeta(id: LumiVoiceLanguageId): LumiVoiceLanguageMeta {
  return LUMI_VOICE_LANGUAGES.find((l) => l.id === id) ?? LUMI_VOICE_LANGUAGES[0];
}

export function getPersonalityMeta(id: LumiPersonalityId): LumiPersonalityMeta {
  return LUMI_PERSONALITIES.find((p) => p.id === id) ?? LUMI_PERSONALITIES[0];
}

export function syncLumiAuraCssVars(auraId: LumiAuraId): void {
  if (typeof document === 'undefined') return;
  const meta = getAuraMeta(auraId);
  const root = document.documentElement.style;
  root.setProperty('--lumi-aura-primary', meta.primary);
  root.setProperty('--lumi-aura-secondary', meta.secondary);
  root.setProperty('--lumi-aura-glow', meta.glow);
  root.setProperty('--lumi-aura-soft', meta.soft);
  root.setProperty('--lumi-aura-ring', meta.ring);
}

export function clampSpeechRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1.05;
  return Math.max(0.9, Math.min(1.5, Math.round(rate * 100) / 100));
}

export type LumiVoiceSttEngine = 'tinyasr' | 'browser' | 'livekit';

export const companionModes = ['Co-Pilot', 'Motivate', 'Wellbeing', 'Support'] as const;
export type CompanionMode = (typeof companionModes)[number];
export interface LumiPreferencesState {
  glow: number;
  engine: 'Auto' | 'Sarvam' | 'Offline' | 'Browser';
  pause: number;
  defaultMode: CompanionMode;
  nudges: boolean;
  privateVent: boolean;
  displayName: string;
  archetype: LumiArchetypeId;
  aura: LumiAuraId;
  accessory: LumiAccessoryId;
  personality: LumiPersonalityId;
  voiceLanguage: LumiVoiceLanguageId;
  speechRate: number;
  autoSpeakReplies: boolean;
  studioVoiceEnabled: boolean;
  voiceSttEngine: LumiVoiceSttEngine;
  tinyAsrPromptDismissed: boolean;
  preferredVoiceUri: string;
  preferredVoicesByLang: Partial<Record<LumiVoiceLanguageId, string>>;

  setDisplayName: (name: string) => void;
  setArchetype: (archetype: LumiArchetypeId) => void;
  setAura: (aura: LumiAuraId) => void;
  setAccessory: (accessory: LumiAccessoryId) => void;
  setPersonality: (personality: LumiPersonalityId) => void;
  setVoiceLanguage: (lang: LumiVoiceLanguageId) => void;
  setSpeechRate: (rate: number) => void;
  setAutoSpeakReplies: (enabled: boolean) => void;
  setStudioVoiceEnabled: (enabled: boolean) => void;
  setVoiceSttEngine: (engine: LumiVoiceSttEngine) => void;
  setTinyAsrPromptDismissed: (dismissed: boolean) => void;
  setPause: (pause: number) => void;
  setPreferredVoiceUri: (uri: string) => void;
  setPreferredVoiceForLang: (lang: LumiVoiceLanguageId, uri: string) => void;
  resetDefaults: () => void;
}

const DEFAULT_PREFS = {
  glow: 1,
  engine: 'Auto' as const,
  pause: 700,
  defaultMode: 'Co-Pilot' as const,
  nudges: true,
  privateVent: true,
  displayName: 'Lumi',
  archetype: 'nova-core' as LumiArchetypeId,
  aura: 'nebula-violet' as LumiAuraId,
  accessory: 'none' as LumiAccessoryId,
  personality: 'chill-bro' as LumiPersonalityId,
  voiceLanguage: 'en' as LumiVoiceLanguageId,
  speechRate: 1.05,
  autoSpeakReplies: false,
  studioVoiceEnabled: true,
  voiceSttEngine: 'tinyasr' as LumiVoiceSttEngine,
  tinyAsrPromptDismissed: false,
  preferredVoiceUri: '',
  preferredVoicesByLang: {} as Partial<Record<LumiVoiceLanguageId, string>>,
};

export const useLumiPreferencesStore = create<LumiPreferencesState>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFS,
      setDisplayName: (name) => set({ displayName: name.trim().slice(0, 18) || 'Lumi' }),
      setArchetype: (archetype) => set({ archetype }),
      setAura: (aura) => {
        syncLumiAuraCssVars(aura);
        set({ aura });
      },
      setAccessory: (accessory) => set({ accessory }),
      setPersonality: (personality) => set({ personality }),
      setVoiceLanguage: (voiceLanguage) => set({ voiceLanguage }),
      setSpeechRate: (rate) => set({ speechRate: clampSpeechRate(rate) }),
      setAutoSpeakReplies: (autoSpeakReplies) => set({ autoSpeakReplies }),
      setStudioVoiceEnabled: (studioVoiceEnabled) => set({ studioVoiceEnabled }),
      setVoiceSttEngine: (voiceSttEngine) => set({ voiceSttEngine }),
      setTinyAsrPromptDismissed: (tinyAsrPromptDismissed) => set({ tinyAsrPromptDismissed }),
      setPause: (pause) => set({ pause }),
      setPreferredVoiceUri: (preferredVoiceUri) => set({ preferredVoiceUri }),
      setPreferredVoiceForLang: (lang, uri) =>
        set((s) => ({
          preferredVoicesByLang: { ...s.preferredVoicesByLang, [lang]: uri },
        })),
      resetDefaults: () => {
        syncLumiAuraCssVars(DEFAULT_PREFS.aura);
        set({ ...DEFAULT_PREFS });
      },
    }),
    {
      name: 'locus_lumi_preferences_v1',
      storage: createJSONStorage(() => debouncedStorage),
      onRehydrateStorage: () => (state) => {
        if (state && !LUMI_ARCHETYPES.some((a) => a.id === state.archetype))
          state.archetype =
            LUMI_ARCHETYPES[
              Math.max(
                0,
                [
                  'aether-orb',
                  'astro-bot',
                  'kitsune-spirit',
                  'holo-cube',
                  'starlight-crystal',
                ].indexOf(state.archetype),
              )
            ].id;
        if (state) syncLumiAuraCssVars(state.aura);
      },
    },
  ),
);

if (typeof document !== 'undefined') {
  syncLumiAuraCssVars(useLumiPreferencesStore.getState().aura);
}
