import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { cacheBlob } from '@/lib/dexie';

export type CaptionLanguagePref = 'auto' | 'en' | 'hi' | 'kn';

export interface PlayerSettingsValues {
  defaultCaptions: boolean;
  captionLanguage: CaptionLanguagePref;
  defaultSpeed: number;
  rememberSpeedPerCourse: boolean;
  stickyTopPlayer: boolean;
  dataSaverMode: boolean;
}

interface PlayerSettingsState extends PlayerSettingsValues {
  setDefaultCaptions: (enabled: boolean) => void;
  setCaptionLanguage: (lang: CaptionLanguagePref) => void;
  setDefaultSpeed: (speed: number) => void;
  setRememberSpeedPerCourse: (enabled: boolean) => void;
  setStickyTopPlayer: (enabled: boolean) => void;
  setDataSaverMode: (enabled: boolean) => void;
  resetPlayerSettings: () => void;
}

export const PLAYER_SETTINGS_STORAGE_KEY = 'locus_player_settings_v1';

export const DEFAULT_PLAYER_SETTINGS: PlayerSettingsValues = {
  defaultCaptions: false,
  captionLanguage: 'auto',
  defaultSpeed: 1,
  rememberSpeedPerCourse: true,
  stickyTopPlayer: true,
  dataSaverMode: false,
};

function mirrorSettingsToDexie(values: PlayerSettingsValues) {
  if (typeof window === 'undefined') return;
  try {
    void cacheBlob(
      'prefs/player-settings-v1',
      new Blob([JSON.stringify(values)], { type: 'application/json' }),
    ).catch(() => {});
  } catch {
    // Ignore when running in unit test environments without IndexedDB
  }
}

function getSafeStorage() {
  return createJSONStorage<PlayerSettingsValues>(() => ({
    getItem: (name) => {
      if (typeof window === 'undefined') return null;
      try {
        return window.localStorage.getItem(name);
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(name, value);
      } catch {
        // ignore storage quota errors
      }
    },
    removeItem: (name) => {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.removeItem(name);
      } catch {
        // ignore
      }
    },
  }));
}

export const usePlayerSettingsStore = create<PlayerSettingsState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_PLAYER_SETTINGS,

      setDefaultCaptions: (enabled) => {
        set({ defaultCaptions: enabled });
        mirrorSettingsToDexie({ ...get(), defaultCaptions: enabled });
      },

      setCaptionLanguage: (captionLanguage) => {
        set({ captionLanguage });
        mirrorSettingsToDexie({ ...get(), captionLanguage });
      },

      setDefaultSpeed: (speed) => {
        const clamped =
          Number.isFinite(speed) && speed >= 0.5 && speed <= 2 ? speed : 1;
        set({ defaultSpeed: clamped });
        mirrorSettingsToDexie({ ...get(), defaultSpeed: clamped });
      },

      setRememberSpeedPerCourse: (rememberSpeedPerCourse) => {
        set({ rememberSpeedPerCourse });
        mirrorSettingsToDexie({ ...get(), rememberSpeedPerCourse });
      },

      setStickyTopPlayer: (stickyTopPlayer) => {
        set({ stickyTopPlayer });
        mirrorSettingsToDexie({ ...get(), stickyTopPlayer });
      },

      setDataSaverMode: (dataSaverMode) => {
        set({ dataSaverMode });
        mirrorSettingsToDexie({ ...get(), dataSaverMode });
      },

      resetPlayerSettings: () => {
        set({ ...DEFAULT_PLAYER_SETTINGS });
        mirrorSettingsToDexie({ ...DEFAULT_PLAYER_SETTINGS });
      },
    }),
    {
      name: PLAYER_SETTINGS_STORAGE_KEY,
      storage: getSafeStorage(),
      partialize: (state) => ({
        defaultCaptions: state.defaultCaptions,
        captionLanguage: state.captionLanguage,
        defaultSpeed: state.defaultSpeed,
        rememberSpeedPerCourse: state.rememberSpeedPerCourse,
        stickyTopPlayer: state.stickyTopPlayer,
        dataSaverMode: state.dataSaverMode,
      }),
    },
  ),
);
