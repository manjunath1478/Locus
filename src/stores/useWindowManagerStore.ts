import { create } from 'zustand';
import { clampFloatingWindowRect } from '@/lib/pdfUtils';
export const names = {
  notes: 'Notes',
  lumi: 'LUMI',
  pdf: 'PDF',
  code: 'Code',
  tasks: 'Tasks',
  flashcards: 'Cards',
  video: 'Video',
};
export type StageAppKind = keyof typeof names;
type Kind = StageAppKind;
export type Payload = Record<string, unknown>;
export const kinds = Object.keys(names) as Kind[];
export const mobileTabs: Kind[] = ['notes', 'lumi', 'tasks', 'flashcards'];
interface Panel {
  open: boolean;
  mode: 'push' | 'overlay';
  width: number;
  activeTab: Kind;
  openTabs: Kind[];
  visitedTabs: Kind[];
  payloadByTab: Partial<Record<Kind, Payload>>;
}
interface Split {
  active: boolean;
  orientation: 'horizontal' | 'vertical';
  ratio: number;
  swapped: boolean;
  secondaryKind: Kind;
  secondaryPayload?: Payload;
}
export interface FloatingWindowInstance {
  id: string;
  kind: Kind;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  opacity: 1 | 0.8 | 0.6;
  minimized: boolean;
  pinned: boolean;
  payload?: Payload;
}
type Win = FloatingWindowInstance;
interface Layout {
  sidePanel: Panel;
  splitScreen: Split;
  floatingWindows: Win[];
}
export interface WorkspaceMacroPreset extends Layout {
  id: string;
  name: string;
  custom?: boolean;
}
interface Manager extends Layout {
  topZIndex: number;
  savedPresets: WorkspaceMacroPreset[];
  openSidePanel: (k?: Kind, p?: Payload) => void;
  closeSidePanel: () => void;
  toggleSidePanel: () => void;
  panel: (patch: Partial<Panel>) => void;
  openFloatingWindow: (k: Kind, p?: Payload) => void;
  closeFloatingWindow: (id: string) => void;
  updateFloatingWindow: (id: string, patch: Partial<Win>) => void;
  bringToFront: (id: string) => void;
  cycleWindowOpacity: (id: string) => void;
  toggleMinimizeWindow: (id: string) => void;
  openSplitScreen: (k: Kind, p?: Payload, r?: number) => void;
  closeSplitScreen: () => void;
  setSplitRatio: (r: number) => void;
  toggleSplitOrientation: () => void;
  swapSplitPanes: () => void;
  morphSidePanelToFloating: () => void;
  morphSidePanelToSplit: () => void;
  morphFloatingToSidePanel: (id: string) => void;
  morphFloatingToSplit: (id: string) => void;
  morphSplitToSidePanel: () => void;
  applyWorkspacePreset: (id: string) => void;
  saveCustomPreset: (name: string) => void;
  deleteCustomPreset: (id: string) => void;
}
const width = () => (typeof window === 'undefined' ? 1440 : window.innerWidth);
const height = () => (typeof window === 'undefined' ? 900 : window.innerHeight);
const limit = () => (width() < 768 ? 0 : width() < 1024 ? 1 : 3);
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const key = 'locus_window_manager_v1';
const panel: Panel = {
  open: false,
  mode: width() >= 1280 ? 'push' : 'overlay',
  width: 420,
  activeTab: 'notes',
  openTabs: kinds.filter((k) => k !== 'video'),
  visitedTabs: [],
  payloadByTab: {},
};
const split: Split = {
  active: false,
  orientation: 'horizontal',
  ratio: 0.55,
  swapped: false,
  secondaryKind: 'notes',
};
function win(kind: Kind, zIndex: number, payload?: Payload): Win {
  return {
    id: 'stage-' + zIndex,
    kind,
    title: names[kind],
    x: width() - 490 - (zIndex % 3) * 28,
    y: 85 + (zIndex % 3) * 36,
    width: 430,
    height: 490,
    zIndex,
    opacity: 1,
    minimized: false,
    pinned: false,
    payload,
  };
}
function preset(
  id: string,
  name: string,
  secondaryKind: Kind,
  ratio: number,
  tab?: Kind,
): WorkspaceMacroPreset {
  return {
    id,
    name,
    splitScreen: { ...split, active: true, secondaryKind, ratio },
    sidePanel: tab
      ? { ...panel, open: true, activeTab: tab, visitedTabs: [tab] }
      : panel,
    floatingWindows: tab
      ? []
      : [{ ...win('tasks', 61), width: 325, height: 240 }],
  };
}
const defaults = [
  preset('dsa-grind', 'DSA Grind', 'code', 0.55),
  preset('exam-cram', 'Exam Cram', 'notes', 0.55, 'lumi'),
  preset('deep-reading', 'Deep Reading', 'pdf', 0.6, 'notes'),
  preset('revision-sprint', 'Revision Sprint', 'flashcards', 0.5, 'tasks'),
];
function snapshot(s: Layout): Layout {
  // Persist geometry and app choices, never private tutor prompts or document text.
  return {
    sidePanel: {
      ...s.sidePanel,
      payloadByTab: {},
      visitedTabs: [s.sidePanel.activeTab],
    },
    splitScreen: { ...s.splitScreen, secondaryPayload: undefined },
    floatingWindows: s.floatingWindows.map((w) => ({
      ...w,
      payload: undefined,
    })),
  };
}
function restore() {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    const valid = (l: Layout) =>
      kinds.includes(l?.sidePanel?.activeTab) &&
      Array.isArray(l.sidePanel.openTabs) &&
      l.sidePanel.openTabs.every((k) => kinds.includes(k)) &&
      kinds.includes(l.splitScreen?.secondaryKind) &&
      Array.isArray(l.floatingWindows) &&
      l.floatingWindows.every((w) => kinds.includes(w.kind));
    if (valid(data))
      return {
        ...snapshot(data),
        savedPresets: [...defaults, ...data.savedPresets.filter(valid)],
      } as Layout & { savedPresets: WorkspaceMacroPreset[] };
  } catch {}
  return {
    sidePanel: panel,
    splitScreen: split,
    floatingWindows: [] as Win[],
    savedPresets: defaults,
  };
}
const initial = restore();
export const useWindowManagerStore = create<Manager>((set, get) => {
  const change = (patch: Partial<Split>) =>
    set((s) => ({ splitScreen: { ...s.splitScreen, ...patch } }));
  const find = (id: string) => get().floatingWindows.find((w) => w.id === id);
  function float(kind: Kind, payload?: Payload) {
    const s = get();
    if (!limit()) {
      s.openSidePanel(kind, payload);
      return false;
    }
    if (s.floatingWindows.length >= limit()) {
      const same = s.floatingWindows.find((w) => w.kind === kind);
      if (!same) {
        s.openSidePanel(kind, payload);
        return false;
      }
      s.updateFloatingWindow(same.id, { payload, minimized: false });
      s.bringToFront(same.id);
      return true;
    }
    const w = win(kind, s.topZIndex + 1, payload);
    set({
      topZIndex: w.zIndex,
      floatingWindows: [
        ...s.floatingWindows,
        { ...w, ...clampFloatingWindowRect(w, width(), height()) },
      ],
    });
    return true;
  }
  return {
    ...initial,
    topZIndex: Math.max(60, ...initial.floatingWindows.map((w) => w.zIndex)),
    panel: (patch) =>
      set((s) => ({
        sidePanel: {
          ...s.sidePanel,
          ...patch,
          width: clamp(patch.width ?? s.sidePanel.width, 340, 720),
        },
      })),
    openSidePanel: (k = get().sidePanel.activeTab, p) => {
      const s = get().sidePanel,
        tab = limit() || mobileTabs.includes(k) ? k : 'notes';
      get().panel({
        open: true,
        activeTab: tab,
        openTabs: [...new Set([...s.openTabs, tab])],
        visitedTabs: [...new Set([...s.visitedTabs, tab])],
        payloadByTab:
          p && tab === k ? { ...s.payloadByTab, [tab]: p } : s.payloadByTab,
      });
    },
    closeSidePanel: () => get().panel({ open: false }),
    toggleSidePanel: () =>
      get().sidePanel.open ? get().closeSidePanel() : get().openSidePanel(),
    openFloatingWindow: float,
    closeFloatingWindow: (id) =>
      set((s) => ({
        floatingWindows: s.floatingWindows.filter((w) => w.id !== id),
      })),
    updateFloatingWindow: (id, patch) =>
      set((s) => ({
        floatingWindows: s.floatingWindows.map((w) =>
          w.id === id ? { ...w, ...patch } : w,
        ),
      })),
    bringToFront: (id) =>
      get().updateFloatingWindow(id, { zIndex: requestTopZIndex() }),
    cycleWindowOpacity: (id) => {
      const o = find(id)?.opacity;
      get().updateFloatingWindow(id, {
        opacity: o === 1 ? 0.8 : o === 0.8 ? 0.6 : 1,
      });
    },
    toggleMinimizeWindow: (id) =>
      get().updateFloatingWindow(id, { minimized: !find(id)?.minimized }),
    openSplitScreen: (k, p, r = 0.55) =>
      limit()
        ? change({
            active: true,
            secondaryKind: k,
            secondaryPayload: p,
            ratio: clamp(r, 0.28, 0.72),
          })
        : get().openSidePanel(k, p),
    closeSplitScreen: () => change({ active: false }),
    setSplitRatio: (r) => change({ ratio: clamp(r, 0.28, 0.72) }),
    toggleSplitOrientation: () =>
      change({
        orientation:
          get().splitScreen.orientation === 'horizontal'
            ? 'vertical'
            : 'horizontal',
      }),
    swapSplitPanes: () => change({ swapped: !get().splitScreen.swapped }),
    morphSidePanelToFloating: () => {
      const s = get().sidePanel;
      if (float(s.activeTab, s.payloadByTab[s.activeTab]))
        get().closeSidePanel();
    },
    morphSidePanelToSplit: () => {
      const s = get().sidePanel;
      if (limit()) {
        get().openSplitScreen(s.activeTab, s.payloadByTab[s.activeTab]);
        get().closeSidePanel();
      }
    },
    morphFloatingToSidePanel: (id) => {
      const w = find(id);
      if (w) {
        get().openSidePanel(w.kind, w.payload);
        get().closeFloatingWindow(id);
      }
    },
    morphFloatingToSplit: (id) => {
      const w = find(id);
      if (w) {
        get().openSplitScreen(w.kind, w.payload);
        get().closeFloatingWindow(id);
      }
    },
    morphSplitToSidePanel: () => {
      const s = get().splitScreen;
      get().openSidePanel(s.secondaryKind, s.secondaryPayload);
      get().closeSplitScreen();
    },
    saveCustomPreset: (name) => {
      if (name.trim())
        set((s) => ({
          savedPresets: [
            ...s.savedPresets,
            {
              ...snapshot(s),
              name: name.trim(),
              id: crypto.randomUUID(),
              custom: true,
            },
          ],
        }));
    },
    deleteCustomPreset: (id) =>
      set((s) => ({
        savedPresets: s.savedPresets.filter((p) => !p.custom || p.id !== id),
      })),
    applyWorkspacePreset: (id) => {
      const s = get(),
        p = s.savedPresets.find((p) => p.id === id);
      if (!p || !limit()) return;
      const windows = p.floatingWindows
        .slice(0, limit())
        .map((w, i) => ({ ...w, zIndex: s.topZIndex + i + 1 }));
      set({
        sidePanel: p.sidePanel,
        splitScreen: p.splitScreen,
        floatingWindows: windows,
        topZIndex: s.topZIndex + windows.length,
      });
    },
  };
});
export function requestTopZIndex() {
  const z = useWindowManagerStore.getState().topZIndex + 1;
  useWindowManagerStore.setState({ topZIndex: z });
  return z;
}
let timer: ReturnType<typeof setTimeout>;
useWindowManagerStore.subscribe((s) => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          ...snapshot(s),
          savedPresets: s.savedPresets.filter((p) => p.custom),
        }),
      );
    } catch {}
  }, 150);
});
