import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SmartToastTone } from '@/components/ui/SmartToast';

export interface AppNotification {
  id: string;
  message: string;
  tone: SmartToastTone;
  source: 'system' | 'study' | 'lumi' | 'sync';
  createdAt: number;
  read: boolean;
  route?: string;
}

interface NotificationState {
  items: AppNotification[];
  addNotification: (entry: {
    message: string;
    tone?: SmartToastTone;
    source?: AppNotification['source'];
    route?: string;
  }) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  removeNotification: (id: string) => void;
  clearAll: () => void;
}

const MAX_NOTIFICATIONS = 80;

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set) => ({
      items: [],
      addNotification: ({ message, tone = 'info', source = 'system', route }) => {
        const trimmed = message.trim();
        if (!trimmed) return;
        set((state) => {
          // Deduplicate identical consecutive notification within 2 seconds
          const latest = state.items[0];
          if (latest && latest.message === trimmed && Date.now() - latest.createdAt < 2000) {
            return state;
          }
          const next: AppNotification = {
            id: `notif-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            message: trimmed,
            tone,
            source,
            createdAt: Date.now(),
            read: false,
            route,
          };
          return {
            items: [next, ...state.items].slice(0, MAX_NOTIFICATIONS),
          };
        });
      },
      markRead: (id) =>
        set((state) => ({
          items: state.items.map((item) => (item.id === id ? { ...item, read: true } : item)),
        })),
      markAllRead: () =>
        set((state) => ({
          items: state.items.map((item) => (item.read ? item : { ...item, read: true })),
        })),
      removeNotification: (id) =>
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
        })),
      clearAll: () => set({ items: [] }),
    }),
    {
      name: 'locus-notifications-v1',
    },
  ),
);
