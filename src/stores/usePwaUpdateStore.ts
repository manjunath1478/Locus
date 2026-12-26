import { create } from 'zustand';

interface PwaUpdateState {
  needRefresh: boolean;
  dismissed: boolean;
  updateHandler: (() => Promise<void>) | null;
  setUpdateReady: (handler: () => Promise<void>) => void;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

export const usePwaUpdateStore = create<PwaUpdateState>((set, get) => ({
  needRefresh: false,
  dismissed: false,
  updateHandler: null,

  setUpdateReady: (handler) => {
    set({
      needRefresh: true,
      dismissed: false,
      updateHandler: handler,
    });
  },

  applyUpdate: async () => {
    const handler = get().updateHandler;
    set({ needRefresh: false, dismissed: true });
    if (handler) {
      await handler();
    }
  },

  dismissUpdate: () => {
    set({ dismissed: true });
  },
}));
