import Dexie, { type EntityTable } from 'dexie';
import { useAuthStore } from '@/stores/useAuthStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { offlineDb } from '@/lib/dexie';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { useMemo } from 'react';
import type { Group } from '@/lib/roadmapViews';
export type Activity = {
  id: string;
  owner: string;
  workspace: string;
  kind: 'lesson' | 'pass' | 'run' | 'review' | 'problem' | 'exam' | 'quote' | 'milestone';
  time: number;
  title: string;
  course?: string;
  target?: string;
  collection?: string;
};
class StudyDb extends Dexie {
  events!: EntityTable<Activity, 'id'>;
  constructor() {
    super('locus_study_pulse');
    this.version(1).stores({ events: '&id,owner,[owner+kind]' });
  }
}
export const pulse = new StudyDb();
export function owner() {
  return useAuthStore.getState().user?.id ?? 'local-user';
}
export function entry(
  kind: Activity['kind'],
  title: string,
  target?: string,
  course?: string,
  key?: string,
): Activity {
  const user = owner();
  return {
    kind,
    title,
    target,
    course,
    owner: user,
    id: user + ':' + kind + ':' + (key ?? crypto.randomUUID()),
    workspace: useWorkspaceStore.getState().activeWorkspaceId,
    time: Date.now(),
  };
}
export function useEvents() {
  const user = useAuthStore((s) => s.user?.id ?? 'local-user');
  return useOfflineQuery(() => pulse.events.where('owner').equals(user).toArray(), [user]);
}
export const micro = (title: string) =>
  window.dispatchEvent(new CustomEvent('study-win', { detail: title }));
export async function once(key: string, title: string) {
  const row = entry('milestone', title, undefined, undefined, key);
  try {
    await pulse.events.add(row);
    micro(title);
  } catch (e) {
    if (!(e instanceof Dexie.ConstraintError)) throw e;
  }
}
export const canAnimate = (reduced: boolean) => !reduced;
export function completed(groups: Group[], changed: Set<string>) {
  return groups.filter(
    (g) => g.total > 0 && g.done === g.total && g.items.some((v) => changed.has(v.id)),
  );
}
export function dayAgo(n: number, now = new Date()) {
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}
export type Day = { date: string; minutes: number; runs: number; lessons: number };
export function streakOf(days: Day[]) {
  const used = new Set<string>();
  let count = 0,
    gap = false;
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    if (day.minutes + day.runs + day.lessons) {
      count++;
      gap = false;
      continue;
    }
    if (i === 0) continue;
    const date = new Date(day.date + 'T12:00:00');
    const week = toLocalIsoDate(dayAgo((date.getDay() + 6) % 7, date));
    if (used.has(week) || gap) break;
    const prior = days[i + 1];
    if (!prior || (!prior.minutes && !prior.runs && !prior.lessons)) break;
    used.add(week);
    gap = true;
  }
  return { count, used };
}
export function history(events: Activity[], now = new Date()) {
  const days = Array.from({ length: 365 }, (_, i) => ({
    date: toLocalIsoDate(dayAgo(i, now)),
    minutes: 0,
    lessons: 0,
    runs: 0,
  }));
  const map = new Map(days.map((d) => [d.date, d]));
  const find = (t: number | string) => map.get(toLocalIsoDate(new Date(t)));
  for (const f of useCommandStore.getState().focusSessions) {
    const d = find(f.completed_at);
    if (d) d.minutes += f.duration_mins;
  }
  const seen = new Set<string>();
  for (const e of events) {
    const d = find(e.time);
    if (e.kind === 'lesson' && e.target) {
      seen.add(e.target);
      if (d) d.lessons++;
    }
    if (d && (e.kind === 'run' || e.kind === 'pass')) d.runs++;
  }
  for (const videos of Object.values(useBatchStore.getState().videosByBatch))
    for (const v of videos) {
      if (v.is_completed && !seen.has(v.id)) {
        const d = find(v.updated_at);
        if (d) d.lessons++;
      }
    }
  return days;
}
export function useHistory(events?: Activity[]) {
  const focus = useCommandStore((s) => s.focusSessions),
    videos = useBatchStore((s) => s.videosByBatch);
  return useMemo(() => history(events ?? []), [focus, videos, events]);
}
export type Card = {
  id: string;
  deck: string;
  confidence: string;
  front: string;
  back: string;
  batchId?: string;
};
export function useDecks() {
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  return useOfflineQuery(async () => {
    const decks = await offlineDb.tool_collections.where('toolType').equals('flashcards').toArray();
    return decks
      .filter((d) => workspace === 'all' || workspace === d.workspaceId)
      .flatMap((d) => {
        try {
          const data = JSON.parse(d.payloadJson);
          return Array.isArray(data.cards)
            ? (data.cards as Card[]).map((c) => ({
                ...c,
                collection: d.id,
                name: d.name,
                ws: d.workspaceId,
              }))
            : [];
        } catch {
          return [];
        }
      });
  }, [workspace]);
}
export type Review = {
  kind: 'Mind map' | 'Flashcard' | 'DSA';
  collection?: string;
  title: string;
  hint: string;
  id: string;
  time: number;
  href: string;
};
export function radar(items: Review[], now = Date.now()) {
  return (['Mind map', 'Flashcard', 'DSA'] as const).flatMap((kind) =>
    items
      .filter((r) => r.kind === kind && (kind !== 'Mind map' || now - r.time >= 14 * 86400000))
      .sort((a, b) => a.time - b.time)
      .slice(0, 1),
  );
}
export function readiness(lessons: number, cards: number | null, recency: number) {
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  return Math.round(
    (100 *
      (0.5 * clamp(lessons) + 0.2 * clamp(recency) + (cards === null ? 0 : 0.3 * clamp(cards)))) /
      (cards === null ? 0.7 : 1),
  );
}
