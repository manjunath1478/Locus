import { normalizeDisplay, type CountdownDisplayMeta } from '@/lib/countdownUtils';
import { create } from 'zustand';
import {
  getDefaultStickerMetaForIndex,
  normalizeCountdownStickerStyle,
  type CountdownStickerIcon,
  type CountdownStickerMeta,
  type CountdownStickerStyle,
} from '@/lib/countdownUtils';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { safeJsonParse } from '@/lib/utils';
import type { CountdownItem } from '@/types/database';

const COUNTDOWNS_CACHE_KEY = 'locus_countdowns_v1';
const COUNTDOWN_STICKERS_KEY = 'locus_countdown_stickers_v1';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function futureIso(daysAhead: number, hoursAhead = 9): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hoursAhead, 0, 0, 0);
  return d.toISOString();
}

function pastIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
}

function createStarterCountdowns(userId: string): CountdownItem[] {
  return [
    {
      id: 'cd-cie-2',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'CIE-2 Exam',
      target_date: futureIso(4, 9),
      color_token: '#6366F1',
      is_pinned: true,
      sort_order: 0,
      created_at: pastIso(10),
    },
    {
      id: 'cd-end-sem',
      user_id: userId,
      workspace_id: 'ws-exam',
      title: 'End-Sem Finals',
      target_date: futureIso(21, 9),
      color_token: '#2B8EA8',
      is_pinned: false,
      sort_order: 1,
      created_at: pastIso(14),
    },
    {
      id: 'cd-neural-viva',
      user_id: userId,
      workspace_id: 'ws-cie',
      title: 'Neural Nets Lab Viva',
      target_date: futureIso(2, 14),
      color_token: '#C85A6B',
      is_pinned: true,
      sort_order: 2,
      created_at: pastIso(8),
    },
    {
      id: 'cd-dsa-sprint',
      user_id: userId,
      workspace_id: 'ws-upgrade-yourself',
      title: 'DSA Milestone Challenge',
      target_date: futureIso(9, 18),
      color_token: '#4D8B6F',
      is_pinned: true,
      sort_order: 3,
      created_at: pastIso(6),
    },
  ];
}

function createStarterStickerMeta(): Record<string, CountdownStickerMeta> {
  return {
    'cd-cie-2': { style: 'matte-sticker', icon: 'GraduationCap' },
    'cd-end-sem': { style: 'matte-sticker', icon: 'BookOpen' },
    'cd-neural-viva': { style: 'matte-sticker', icon: 'Flame' },
    'cd-dsa-sprint': { style: 'matte-sticker', icon: 'Trophy' },
  };
}

function loadCached(): CountdownItem[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = safeJsonParse<CountdownItem[] | null>(
      window.localStorage.getItem(COUNTDOWNS_CACHE_KEY),
      null,
    );
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function saveCached(items: CountdownItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COUNTDOWNS_CACHE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota
  }
}

function loadStickerMeta(): Record<string, CountdownStickerMeta> {
  const defaults = createStarterStickerMeta();
  if (typeof window === 'undefined') return defaults;
  try {
    const parsed = safeJsonParse<Record<string, CountdownStickerMeta> | null>(
      window.localStorage.getItem(COUNTDOWN_STICKERS_KEY),
      null,
    );
    if (!parsed || typeof parsed !== 'object') return defaults;
    const normalized: Record<string, CountdownStickerMeta> = { ...defaults };
    for (const [id, entry] of Object.entries(parsed)) {
      if (entry && typeof entry === 'object') {
        normalized[id] = {
          ...normalizeDisplay(entry),
          style: normalizeCountdownStickerStyle(entry.style),
          icon: entry.icon ?? 'GraduationCap',
        };
      }
    }
    return normalized;
  } catch {
    return defaults;
  }
}

function saveStickerMeta(meta: Record<string, CountdownStickerMeta>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COUNTDOWN_STICKERS_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

export interface CreateCountdownInput {
  title: string;
  targetDateIso: string;
  workspaceId: string | null;
  colorToken?: string;
  isPinned?: boolean;
  stickerStyle?: CountdownStickerStyle;
  stickerIcon?: CountdownStickerIcon;
}

export interface UpdateCountdownStylePatch extends CountdownDisplayMeta {
  stickerStyle?: CountdownStickerStyle;
  stickerIcon?: CountdownStickerIcon;
  colorToken?: string;
}

interface CountdownStoreState {
  items: CountdownItem[];
  stickerMetaById: Record<string, CountdownStickerMeta>;
  ownerUserId: string | null;
  isDemoMode: boolean;
  isLoaded: boolean;

  loadCountdowns: (userId: string, isDemoMode: boolean) => Promise<void>;
  createCountdown: (input: CreateCountdownInput) => Promise<CountdownItem | null>;
  updateCountdownStyle: (id: string, patch: UpdateCountdownStylePatch) => Promise<void>;
  togglePinCountdown: (id: string) => Promise<void>;
  deleteCountdown: (id: string) => Promise<void>;
}

export const useCountdownStore = create<CountdownStoreState>((set, get) => ({
  items: loadCached() ?? createStarterCountdowns('local-guest'),
  stickerMetaById: loadStickerMeta(),
  ownerUserId: null,
  isDemoMode: true,
  isLoaded: false,

  loadCountdowns: async (userId, isDemoMode) => {
    set({
      ownerUserId: userId,
      isDemoMode,
      stickerMetaById: loadStickerMeta(),
    });
    if (isSupabaseConfigured && !isDemoMode && userId) {
      try {
        const { data, error } = await supabase
          .from('countdowns')
          .select('*')
          .eq('user_id', userId)
          .order('sort_order', { ascending: true });

        if (!error && data && data.length > 0) {
          saveCached(data);
          set({ items: data, isLoaded: true });
          return;
        }
      } catch {
        // fallback to local cache
      }
    }

    const cached = loadCached();
    const resolved = cached ?? createStarterCountdowns(userId);
    saveCached(resolved);
    set({ items: resolved, isLoaded: true });
  },

  createCountdown: async (input) => {
    const cleanTitle = input.title.trim();
    if (!cleanTitle || !input.targetDateIso) return null;

    const state = get();
    const userId = state.ownerUserId ?? 'local-guest';
    const fallbackMeta = getDefaultStickerMetaForIndex(state.items.length);
    const created: CountdownItem = {
      id: makeId(),
      user_id: userId,
      workspace_id: input.workspaceId === 'all' ? null : input.workspaceId,
      title: cleanTitle.slice(0, 64),
      target_date: input.targetDateIso,
      color_token: input.colorToken ?? '#6366F1',
      is_pinned: Boolean(input.isPinned),
      sort_order: state.items.length,
      created_at: new Date().toISOString(),
    };

    const next = [...state.items, created];
    const nextStickerMeta: Record<string, CountdownStickerMeta> = {
      ...state.stickerMetaById,
      [created.id]: {
        style: input.stickerStyle ?? fallbackMeta.style,
        icon: input.stickerIcon ?? fallbackMeta.icon,
      },
    };
    saveCached(next);
    saveStickerMeta(nextStickerMeta);
    set({ items: next, stickerMetaById: nextStickerMeta });

    if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
      try {
        const { data } = await supabase
          .from('countdowns')
          .insert({
            id: created.id,
            user_id: state.ownerUserId,
            workspace_id: created.workspace_id,
            title: created.title,
            target_date: created.target_date,
            color_token: created.color_token,
            is_pinned: created.is_pinned,
            sort_order: created.sort_order,
          })
          .select('*')
          .single();
        if (data) {
          const synced = get().items.map((item) => (item.id === created.id ? data : item));
          saveCached(synced);
          set({ items: synced });
          return data;
        }
      } catch {
        // keep optimistic local item
      }
    }

    return created;
  },

  updateCountdownStyle: async (id, patch) => {
    const state = get();
    const idx = state.items.findIndex((i) => i.id === id);
    if (idx === -1) return;

    const existingMeta = state.stickerMetaById[id] ?? getDefaultStickerMetaForIndex(idx);
    const nextMeta: Record<string, CountdownStickerMeta> = {
      ...state.stickerMetaById,
      [id]: {
        ...normalizeDisplay({ ...existingMeta, ...patch }),
        style: patch.stickerStyle ?? existingMeta.style,
        icon: patch.stickerIcon ?? existingMeta.icon,
      },
    };
    saveStickerMeta(nextMeta);

    let nextItems = state.items;
    if (patch.colorToken) {
      nextItems = state.items.map((item) =>
        item.id === id ? { ...item, color_token: patch.colorToken! } : item,
      );
      saveCached(nextItems);
    }

    set({ items: nextItems, stickerMetaById: nextMeta });

    if (patch.colorToken && isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
      try {
        await supabase
          .from('countdowns')
          .update({ color_token: patch.colorToken })
          .eq('id', id);
      } catch {
        // ignore offline update failure
      }
    }
  },

  togglePinCountdown: async (id) => {
    const state = get();
    const target = state.items.find((i) => i.id === id);
    if (!target) return;
    const nextPinned = !target.is_pinned;

    const next = state.items.map((item) =>
      item.id === id ? { ...item, is_pinned: nextPinned } : item,
    );
    saveCached(next);
    set({ items: next });

    if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
      try {
        await supabase.from('countdowns').update({ is_pinned: nextPinned }).eq('id', id);
      } catch {
        // ignore offline update failure
      }
    }
  },

  deleteCountdown: async (id) => {
    const state = get();
    const next = state.items.filter((item) => item.id !== id);
    const nextMeta = { ...state.stickerMetaById };
    delete nextMeta[id];
    saveCached(next);
    saveStickerMeta(nextMeta);
    set({ items: next, stickerMetaById: nextMeta });

    if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
      try {
        await supabase.from('countdowns').delete().eq('id', id);
      } catch {
        // ignore offline delete failure
      }
    }
  },
}));
