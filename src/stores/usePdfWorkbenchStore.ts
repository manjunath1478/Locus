import { create } from 'zustand';
import {
  clampFloatingWindowRect,
  clampSplitRatio,
  type FloatingWindowRect,
  type PdfReadingMode,
  type PdfRotation,
  type PdfViewLayout,
  type PdfWidthPreset,
} from '@/lib/pdfUtils';
import { safeJsonParse } from '@/lib/utils';

const BOOKMARKS_STORAGE_KEY = 'locus_pdf_bookmarks_v1';
const COMPANION_NOTES_STORAGE_KEY = 'locus_pdf_companion_notes_v1';

export interface PdfTabMeta {
  materialId: string;
  title: string;
  currentPage: number;
  numPages: number;
  zoom: number;
  readingMode: PdfReadingMode;
  rotation: PdfRotation;
  viewLayout: PdfViewLayout;
  widthPreset: PdfWidthPreset;
}

export interface PdfPopoutState extends FloatingWindowRect {
  materialId: string;
  title: string;
  currentPage: number;
  numPages: number;
  zoom: number;
  readingMode: PdfReadingMode;
  rotation: PdfRotation;
  minimized: boolean;
}

function loadBookmarks(): Record<string, number[]> {
  if (typeof window === 'undefined') return {};
  try {
    return safeJsonParse<Record<string, number[]>>(
      window.localStorage.getItem(BOOKMARKS_STORAGE_KEY),
      {},
    );
  } catch {
    return {};
  }
}

function saveBookmarks(data: Record<string, number[]>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

function loadCompanionNotes(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    return safeJsonParse<Record<string, string>>(
      window.localStorage.getItem(COMPANION_NOTES_STORAGE_KEY),
      {},
    );
  } catch {
    return {};
  }
}

function saveCompanionNotes(data: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMPANION_NOTES_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

export type ReadingFilter='original'|'sepia'|'smart-oled'
function readFilter():ReadingFilter{
 try{const f=localStorage.getItem('locus_pdf_filter');if(f==='smart-oled'||f==='sepia')return f}catch{}
 return 'original'
}
interface PdfWorkbenchState {
  readingFilter:ReadingFilter
  setReadingFilter:(readingFilter:ReadingFilter)=>void
  viewMode:'single'|'continuous'
  toggleViewMode:()=>void
  tabs: PdfTabMeta[];
  activeTabId: string | null;
  splitMaterialId: string | null;
  splitRatio: number;
  immersiveHidden: boolean;
  popout: PdfPopoutState | null;
  bookmarksByMaterial: Record<string, number[]>;
  companionNoteIdByMaterial: Record<string, string>;

  openTab: (meta: { materialId: string; title: string; initialPage?: number }) => void;
  closeTab: (materialId: string) => void;
  setActiveTab: (materialId: string) => void;
  updateTabMeta: (materialId: string, patch: Partial<PdfTabMeta>) => void;

  openSplitWith: (materialId: string, title?: string) => void;
  closeSplit: () => void;
  swapSplitPanes: () => void;
  setSplitRatio: (ratio: number) => void;

  setImmersiveHidden: (hidden: boolean) => void;
  toggleImmersiveHidden: () => void;

  popOutPdf: (meta: {
    materialId: string;
    title: string;
    currentPage: number;
    numPages: number;
    zoom?: number;
    readingMode?: PdfReadingMode;
    rotation?: PdfRotation;
  }) => void;
  updatePopout: (patch: Partial<PdfPopoutState>) => void;
  togglePopoutMinimized: () => void;
  closePopout: () => void;

  toggleBookmark: (materialId: string, pageNumber: number) => boolean;
  setCompanionNoteId: (materialId: string, noteId: string) => void;
}

export const usePdfWorkbenchStore = create<PdfWorkbenchState>((set, get) => ({
  readingFilter:readFilter(),
  setReadingFilter:readingFilter=>{set({readingFilter});try{localStorage.setItem('locus_pdf_filter',readingFilter)}catch{}},
  viewMode:'continuous',
  toggleViewMode:()=>set(s=>({viewMode:s.viewMode==='continuous'?'single':'continuous'})),
  tabs: [],
  activeTabId: null,
  splitMaterialId: null,
  splitRatio: 0.5,
  immersiveHidden: false,
  popout: null,
  bookmarksByMaterial: loadBookmarks(),
  companionNoteIdByMaterial: loadCompanionNotes(),

  openTab: ({ materialId, title, initialPage }) => {
    set((s) => {
      const existing = s.tabs.find((t) => t.materialId === materialId);
      if (existing) {
        return {
          activeTabId: materialId,
          tabs: initialPage
            ? s.tabs.map((t) =>
                t.materialId === materialId ? { ...t, currentPage: initialPage } : t,
              )
            : s.tabs,
        };
      }
      const nextTab: PdfTabMeta = {
        materialId,
        title,
        currentPage: initialPage && initialPage >= 1 ? initialPage : 1,
        numPages: 1,
        zoom: 1,
        readingMode: 'original',
        rotation: 0,
        viewLayout: 'single',
        widthPreset: 'standard',
      };
      return {
        tabs: [...s.tabs, nextTab],
        activeTabId: materialId,
      };
    });
  },

  closeTab: (materialId) => {
    set((s) => {
      const remaining = s.tabs.filter((t) => t.materialId !== materialId);
      let nextActive = s.activeTabId;
      if (s.activeTabId === materialId) {
        const oldIdx = s.tabs.findIndex((t) => t.materialId === materialId);
        nextActive =
          remaining[Math.max(0, Math.min(remaining.length - 1, oldIdx))]?.materialId ??
          null;
      }
      const nextSplit =
        s.splitMaterialId === materialId
          ? null
          : nextActive === s.splitMaterialId
            ? null
            : s.splitMaterialId;
      return {
        tabs: remaining,
        activeTabId: nextActive,
        splitMaterialId: nextSplit,
      };
    });
  },

  setActiveTab: (materialId) =>
    set((s) => ({
      activeTabId: materialId,
      splitMaterialId: s.splitMaterialId === materialId ? null : s.splitMaterialId,
    })),

  updateTabMeta: (materialId, patch) =>
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.materialId === materialId ? { ...t, ...patch } : t,
      ),
    })),

  openSplitWith: (materialId, title) =>
    set((s) => {
      const exists = s.tabs.some((t) => t.materialId === materialId);
      const nextTabs = exists
        ? s.tabs
        : [
            ...s.tabs,
            {
              materialId,
              title: title ?? 'PDF Document',
              currentPage: 1,
              numPages: 1,
              zoom: 1,
              readingMode: 'original' as const,
              rotation: 0 as const,
              viewLayout: 'single' as const,
              widthPreset: 'standard' as const,
            },
          ];
      if (s.activeTabId === materialId) {
        const alt = nextTabs.find((t) => t.materialId !== materialId);
        return {
          tabs: nextTabs,
          splitMaterialId: alt ? alt.materialId : null,
        };
      }
      return {
        tabs: nextTabs,
        splitMaterialId: materialId,
      };
    }),

  closeSplit: () => set({ splitMaterialId: null }),

  swapSplitPanes: () =>
    set((s) => {
      if (!s.activeTabId || !s.splitMaterialId) return s;
      return {
        activeTabId: s.splitMaterialId,
        splitMaterialId: s.activeTabId,
        splitRatio: clampSplitRatio(1 - s.splitRatio),
      };
    }),

  setSplitRatio: (ratio) => set({ splitRatio: clampSplitRatio(ratio) }),

  setImmersiveHidden: (immersiveHidden) => set({ immersiveHidden }),
  toggleImmersiveHidden: () =>
    set((s) => ({ immersiveHidden: !s.immersiveHidden })),

  popOutPdf: (meta) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const isMobile = vw < 768;
    const defaultW = isMobile ? Math.min(340, vw - 24) : 420;
    const defaultH = isMobile ? Math.min(400, Math.round(vh * 0.52)) : 520;
    const rect = clampFloatingWindowRect(
      {
        x: vw - defaultW - 18,
        y: vh - defaultH - (isMobile ? 96 : 84),
        width: defaultW,
        height: defaultH,
      },
      vw,
      vh,
      { minWidth: 260, minHeight: 240, margin: 12 },
    );

    set({
      immersiveHidden: false,
      popout: {
        materialId: meta.materialId,
        title: meta.title,
        currentPage: meta.currentPage,
        numPages: meta.numPages,
        zoom: meta.zoom ?? 1,
        readingMode: meta.readingMode ?? 'original',
        rotation: meta.rotation ?? 0,
        minimized: false,
        ...rect,
      },
    });
  },

  updatePopout: (patch) =>
    set((s) => {
      if (!s.popout) return s;
      return {
        popout: {
          ...s.popout,
          ...patch,
        },
      };
    }),

  togglePopoutMinimized: () =>
    set((s) => {
      if (!s.popout) return s;
      return {
        popout: {
          ...s.popout,
          minimized: !s.popout.minimized,
        },
      };
    }),

  closePopout: () => set({ popout: null }),

  toggleBookmark: (materialId, pageNumber) => {
    const current = get().bookmarksByMaterial[materialId] ?? [];
    const exists = current.includes(pageNumber);
    const nextPages = exists
      ? current.filter((p) => p !== pageNumber)
      : [...current, pageNumber].sort((a, b) => a - b);
    const nextMap = {
      ...get().bookmarksByMaterial,
      [materialId]: nextPages,
    };
    set({ bookmarksByMaterial: nextMap });
    saveBookmarks(nextMap);
    return !exists;
  },

  setCompanionNoteId: (materialId, noteId) => {
    const nextMap = {
      ...get().companionNoteIdByMaterial,
      [materialId]: noteId,
    };
    set({ companionNoteIdByMaterial: nextMap });
    saveCompanionNotes(nextMap);
  },
}));
