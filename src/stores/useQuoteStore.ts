import { create } from 'zustand';
import {
  clampNoteCoordinates,
  createGuestSeedStickyNotes,
  getStickyStorageKeys,
  pickNaturalRandomTilt,
  STICKY_PAPER_COLOR_LIST,
  type WallStickyNote,
} from '@/features/sticky-walls/stickyWallUtils';
import {
  currentMix,setMix,recordFeedback,isDismissed,
  getSeenQuoteCountSync,
  hydrateQuoteEngine,
  popNextQuoteSync,
  resetQuoteHistoryAndRefill,
  resolveQuoteContext,
  type ActiveQuoteDisplay,
} from '@/lib/quoteEngine';
import type { QuoteContextSignals } from '@/lib/quoteUtils';
import { safeJsonParse } from '@/lib/utils';

const QUOTES_ENABLED_STORAGE_KEY = 'locus_daily_quotes_enabled_v1';
const QUOTES_FAVORITES_STORAGE_KEY = 'locus_quote_favorites_v1';
const QUOTES_CUSTOM_STORAGE_KEY = 'locus_quote_custom_v1';

function readInitialFavorites(): string[] {
  if (typeof window === 'undefined') return [];
  return safeJsonParse<string[]>(
    window.localStorage.getItem(QUOTES_FAVORITES_STORAGE_KEY) ?? '[]',
    [],
  );
}

function readInitialCustomQuotes(): ActiveQuoteDisplay[] {
  if (typeof window === 'undefined') return [];
  return safeJsonParse<ActiveQuoteDisplay[]>(
    window.localStorage.getItem(QUOTES_CUSTOM_STORAGE_KEY) ?? '[]',
    [],
  );
}

function readInitialEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(QUOTES_ENABLED_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

interface QuoteState {
  sourceMix: ReturnType<typeof currentMix>;
  changeMix: (value: ReturnType<typeof currentMix>) => void;
  enabled: boolean;
  currentQuote: ActiveQuoteDisplay | null;
  seenCount: number;
  lastSignals: QuoteContextSignals | null;
  hydrateStarted: boolean;
  favoriteHashes: string[];
  customQuotes: ActiveQuoteDisplay[];

  setEnabled: (next: boolean) => void;
  syncContext: (signals: QuoteContextSignals) => ActiveQuoteDisplay | null;
  refreshQuote: (signals?: QuoteContextSignals) => ActiveQuoteDisplay | null;
  resetSeenQuotes: (signals?: QuoteContextSignals) => Promise<void>;
  toggleFavoriteQuote: (hash: string) => boolean;
  addCustomQuote: (text: string, author: string) => ActiveQuoteDisplay | null;
  pinQuoteToStickyWall: (params: {
    quote: ActiveQuoteDisplay;
    userId: string;
    workspaceId: string;
    isGuestSession: boolean;
  }) => WallStickyNote;
}

export const useQuoteStore = create<QuoteState>((set, get) => ({
  sourceMix:currentMix(),changeMix:value=>{setMix(value);set({sourceMix:value});get().refreshQuote()},
  enabled: readInitialEnabled(),
  currentQuote: null,
  seenCount: getSeenQuoteCountSync(),
  lastSignals: null,
  hydrateStarted: false,
  favoriteHashes: readInitialFavorites(),
  customQuotes: readInitialCustomQuotes(),

  setEnabled: (next) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(QUOTES_ENABLED_STORAGE_KEY, String(next));
      } catch {
        // ignore storage quota errors
      }
    }
    set({ enabled: next });
  },

  syncContext: (signals) => {
    const state = get();
    if (!state.hydrateStarted) {
      set({ hydrateStarted: true });
      void hydrateQuoteEngine().then(() => {
        set({ seenCount: getSeenQuoteCountSync() });
        if(isDismissed(get().currentQuote?.hash??''))get().refreshQuote()
      });
    }

    const ctx = resolveQuoteContext(signals);
    if (!state.enabled) {
      set({ lastSignals: signals });
      return null;
    }

    if (
      state.currentQuote &&
      state.currentQuote.bucketKey === ctx.bucketKey &&
      state.lastSignals?.payload?.lumiContext?.moodTag ===
        signals.payload?.lumiContext?.moodTag &&
      state.lastSignals?.payload?.lumiContext?.topicSummary ===
        signals.payload?.lumiContext?.topicSummary
    ) {
      if (state.currentQuote.contextLabel !== ctx.contextLabel) {
        const updated: ActiveQuoteDisplay = {
          ...state.currentQuote,
          contextLabel: ctx.contextLabel,
        };
        set({ currentQuote: updated, lastSignals: signals });
        return updated;
      }
      set({ lastSignals: signals });
      return state.currentQuote;
    }

    const next = popNextQuoteSync(signals);
    set({
      currentQuote: next,
      seenCount: getSeenQuoteCountSync(),
      lastSignals: signals,
    });
    return next;
  },

  refreshQuote: (signalsOverride) => {
    const state = get();
    if (!state.enabled) return null;
    const signals = signalsOverride ?? state.lastSignals;
    if (!signals) return state.currentQuote;

    const next = popNextQuoteSync(signals);
    set({
      currentQuote: next,
      seenCount: getSeenQuoteCountSync(),
      lastSignals: signals,
    });
    return next;
  },

  resetSeenQuotes: async (signalsOverride) => {
    const state = get();
    const signals = signalsOverride ??
      state.lastSignals ?? {
        hour: new Date().getHours(),
        colorMode: 'extra-dark',
        workspaceName: 'Exam',
        themeId: 'default',
        streakDays: 0,
      };
    const next = await resetQuoteHistoryAndRefill(signals);
    set({
      currentQuote: next,
      seenCount: getSeenQuoteCountSync(),
      lastSignals: signals,
    });
  },

  toggleFavoriteQuote: (hash) => {
    const prev = get().favoriteHashes;
    const exists = prev.includes(hash);
    const next = exists ? prev.filter((h) => h !== hash) : [hash, ...prev];
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          QUOTES_FAVORITES_STORAGE_KEY,
          JSON.stringify(next),
        );
      } catch {
        // ignore storage quota errors
      }
    }
    recordFeedback(hash,'liked',!exists);
    set({ favoriteHashes: next });
    return !exists;
  },

  addCustomQuote: (rawText, rawAuthor) => {
    const text = rawText.trim().replace(/^[“"]|[”"]$/g, '');
    if (!text) return null;
    const author = rawAuthor.trim() || 'Personal Note';
    const hash = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const custom: ActiveQuoteDisplay = {
      id: hash,
      hash,
      text,
      author,
      source: 'seed',
      bucketKey: get().currentQuote?.bucketKey ?? 'custom',
      contextLabel: 'Personal Quote',
    };
    const nextList = [custom, ...get().customQuotes].slice(0, 40);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          QUOTES_CUSTOM_STORAGE_KEY,
          JSON.stringify(nextList),
        );
      } catch {
        // ignore storage quota errors
      }
    }
    set({
      customQuotes: nextList,
      currentQuote: custom,
    });
    return custom;
  },

  pinQuoteToStickyWall: ({ quote, userId, workspaceId, isGuestSession }) => {
    recordFeedback(quote.hash,'pinned');
    const { notesKey } = getStickyStorageKeys(userId, workspaceId);
    let existingNotes: WallStickyNote[] = [];

    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(notesKey);
      if (raw !== null) {
        existingNotes = safeJsonParse<WallStickyNote[]>(raw, []);
      } else if (isGuestSession) {
        existingNotes = createGuestSeedStickyNotes();
      }
    }

    const maxZ = existingNotes.reduce(
      (max, n) => Math.max(max, n.zIndex || 10),
      14,
    );
    const cascade = (existingNotes.length % 6) * 28;
    const clamped = clampNoteCoordinates(
      64 + cascade,
      116 + cascade,
      1080,
      640,
    );
    const color =
      STICKY_PAPER_COLOR_LIST[
        existingNotes.length % STICKY_PAPER_COLOR_LIST.length
      ] ?? 'amber';

    const created: WallStickyNote = {
      id: `sticky-quote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: `“${quote.text}”\n— ${quote.author}`,
      color,
      x: clamped.x,
      y: clamped.y,
      priority: 'Medium',
      pinned: true,
      fontFamily: 'lora',
      zIndex: maxZ + 1,
      rotation: pickNaturalRandomTilt(),
      createdAt: Date.now(),
    };

    const nextNotes = [...existingNotes, created];
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(notesKey, JSON.stringify(nextNotes));
        window.dispatchEvent(new CustomEvent('locus:sticky-notes-updated'));
      } catch {
        // ignore storage quota errors
      }
    }

    return created;
  },
}));
