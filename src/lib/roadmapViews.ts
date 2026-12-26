import type { BatchVideo } from '../types/database';
import type { BatchModule } from './batchifyEngine';
import type { Lesson } from './local-ai/course';
import { modularize } from './local-ai/modularizer';

export type TreeVideo = BatchVideo & { subtopic?: string; requires?: string[] };
export type Group = BatchModule & {
  items: TreeVideo[];
  done: number;
  total: number;
  seconds: number;
  generated?: boolean;
};

export function courseGroups(
  modules: BatchModule[] | null | undefined,
  videos: BatchVideo[],
  saved: Lesson[] = [],
): Group[] {
  const info = new Map(saved.map((l) => [l.id, l]));
  const auto =
    !modules?.length ||
    (modules.length > 18 && modules.every((m) => /^unit \d+$/i.test(m.title))) ||
    (modules.length === 1 && videos.length > 35);
  const grouped = auto
    ? modularize(
        videos.map((v) => ({
          id: v.id,
          title: v.title,
          tag: v.tag,
          durationSec: v.duration_sec,
        })),
        false,
      )
    : null;
  const defaults = new Map(grouped?.lessons.map((l) => [l.id, l]));
  const list = [...(grouped?.modules ?? modules ?? [])];
  if (grouped) {
    const keys = new Map(list.map((m) => [m.id, 'preview-' + m.videoIds[0]]));
    for (const m of list) {
      m.id = keys.get(m.id)!;
      m.prerequisites = m.prerequisites?.map((k) => keys.get(k)!);
    }
  }
  const map = new Map(
    videos.map((v) => [
      v.id,
      {
        ...v,
        tag: v.tag ?? info.get(v.id)?.tag ?? defaults.get(v.id)?.tag,
        subtopic: info.get(v.id)?.subtopic ?? defaults.get(v.id)?.subtopic,
        requires: info.get(v.id)?.requires,
      },
    ]),
  );
  const assigned = new Set(list.flatMap((m) => m.videoIds));
  const rest = videos.filter((v) => !assigned.has(v.id));
  if (rest.length)
    list.push({
      id: 'unassigned',
      title: 'Other lessons',
      videoIds: rest.map((v) => v.id),
      recallPrompts: [],
    });
  return list.map((m) => {
    const items: TreeVideo[] = [];
    for (const id of m.videoIds) {
      const v = map.get(id);
      if (v) {
        items.push(v);
        map.delete(id);
      }
    }
    const active = items.filter((v) => !v.skipped);
    return {
      ...m,
      items,
      done: active.filter((v) => v.is_completed).length,
      total: active.length,
      seconds: active.reduce((n, v) => n + v.duration_sec, 0),
      generated: auto || m.id === 'unassigned',
    };
  });
}
export const graphItems = (groups: Group[], focus?: string) =>
  groups.find((g) => g.id === focus)?.items ?? groups;
export const initialBranches = () => new Set<string>();
export function branches(groups: Group[], expanded = initialBranches()) {
  return groups.map((group) => ({ group, leaves: expanded.has(group.id) ? group.items : [] }));
}
export function matches(v: TreeVideo, q: string) {
  return (v.title + ' ' + (v.subtopic ?? '')).toLowerCase().includes(q.trim().toLowerCase());
}
export function groupMatches(g: Group, q: string) {
  return (
    g.title.toLowerCase().includes(q.trim().toLowerCase()) ||
    g.items.some((v) => matches(v, q))
  );
}
