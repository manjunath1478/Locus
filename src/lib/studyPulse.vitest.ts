import Dexie from 'dexie';
import { queueStudyRequest, takeStudyRequest } from './studyRequest';
import { offlineDb } from './dexie';
import { playgroundDb } from '@/features/ai-playground/playgroundDb';
import { pulse } from './studyPulse';
import { backup, restore } from './backup';
import { it, expect, vi } from 'vitest';
import {
  canAnimate,
  completed,
  entry,
  radar,
  readiness,
  streakOf,
  type Review,
} from './studyPulse';
import { parseLinks } from './studyLinks';
import { ambientSynth } from './audio/ambientSynth';
import { pack, unpack } from './backup';
import { undoWindow } from './undoWindow';
import type { Group } from './roadmapViews';
import { scoreCommandItem } from './commandSearch';
it('fires for the just-finished module only and respects reduced motion', () => {
  const g = { items: [{ id: 'a' }], done: 2, total: 2 } as Group;
  expect(completed([g], new Set(['a']))).toHaveLength(1);
  expect(completed([{ ...g, done: 1 }], new Set(['a']))).toEqual([]);
  expect(completed([g], new Set(['b']))).toEqual([]);
  expect(canAnimate(true)).toBe(false);
});
it('keeps one serializable mantra and favorite key per owner', async () => {
  const row = entry('quote', 'Keep going', 'Keep going', undefined, 'personal');
  const saved = JSON.parse(JSON.stringify(await pack(row)), unpack);
  expect(saved.title).toBe('Keep going');
  expect(saved.id).toBe(entry('quote', 'Next', 'Next', undefined, 'personal').id);
});
it('selects a fading module, one missed card and a flagged problem', () => {
  const row = (kind: Review['kind'], time: number): Review => ({
    kind,
    time,
    title: 'A',
    hint: '',
    href: '',
    id: String(time),
  });
  const items = [
    row('Mind map', 2),
    row('Mind map', 0),
    row('Flashcard', 1),
    row('Flashcard', 2),
    row('DSA', 3),
  ];
  expect(radar(items, 14 * 86400000).map((r) => r.time)).toEqual([0, 1, 3]);
});
it('does not create an audio context without opt-in', () => {
  expect(ambientSynth('Soft Rain')).toBeNull();
});
it('only freezes one missed day in a Monday to Sunday week', () => {
  const days = [1, 0, 1, 0, 1].map((minutes, i) => ({
    minutes,
    date: '2026-12-' + (25 - i),
    runs: 0,
    lessons: 0,
  }));
  expect(streakOf(days).count).toBe(2);
  expect(streakOf(days).used.size).toBe(1);
  expect(readiness(1, 0, 1)).toBe(70);
  expect(readiness(1, null, 1)).toBe(100);
  expect(readiness(0, 0, 0)).toBe(0);
});
it('parses plain and disambiguated backlinks and fuzzy commands', () => {
  expect(parseLinks('[[One]] and [[main.py|file:abc]] [[')).toEqual([
    { title: 'One' },
    { title: 'main.py', id: 'file:abc' },
  ]);
  expect(
    scoreCommandItem(
      { id: 'a', label: 'Binary search', keywords: [], category: 'Courses & Library' },
      'bnry',
    ),
  ).toBeGreaterThan(0);
});
it('round trips media, typed vectors and text in backup JSON', async () => {
  const original = {
    media: new Blob(['test'], { type: 'text/plain' }),
    vector: new Float32Array([1, 2]),
    note: 'π',
  };
  const value = JSON.parse(JSON.stringify(await pack(original)), unpack);
  expect(await value.media.text()).toBe('test');
  expect(value.vector).toEqual(original.vector);
  expect(value.note).toBe('π');
});
it('allows a single undo within five seconds', () => {
  vi.useFakeTimers();
  try {
    const restore = vi.fn(),
      toast = undoWindow(restore);
    toast.onAction();
    toast.onAction();
    const next = undoWindow(restore);
    vi.advanceTimersByTime(5001);
    next.onAction();
    expect(restore).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it('only submits study requests on the original tab and once per click', () => {
  const token = queueStudyRequest('Explain a passage');
  expect(takeStudyRequest('study-action-other')).toBeUndefined();
  expect(takeStudyRequest(token)).toBe('Explain a passage');
  expect(takeStudyRequest(token)).toBeUndefined();
});

it('exports and restores a workspace with a saved mantra and excludes session keys', async () => {
  const mantra = entry('quote', 'Focus', 'Focus', undefined, 'personal');
  const local = { locus_command_cache_v1: '{}', 'sb-auth-token': 'excluded' };
  vi.stubGlobal('localStorage', {
    ...local,
    getItem: (k: keyof typeof local) => local[k],
    setItem: vi.fn(),
  });
  const saved: unknown[] = [];
  try {
    vi.spyOn(offlineDb.code_lab_files, 'toArray').mockResolvedValue([]);
    for (const db of [offlineDb, pulse, playgroundDb]) {
      for (const table of db.tables) {
        vi.spyOn(table, 'toArray').mockResolvedValue(db === pulse && table.name === 'events' ? [mantra] : []);
        vi.spyOn(table, 'bulkPut').mockImplementation((rows) => {
          saved.push(...rows);
          return Dexie.Promise.resolve(undefined);
        });
      }
      vi.spyOn(db, 'transaction').mockImplementation((...args: unknown[]) => {
        return Dexie.Promise.resolve((args.at(-1) as () => Promise<void>)());
      });
    }
    const file = await backup();
    const data = JSON.parse(await file.text());
    expect(data.local).toEqual({ locus_command_cache_v1: '{}' });
    await restore(file as File);
    expect(saved).toEqual([JSON.parse(JSON.stringify(mantra))]);
    expect(localStorage.setItem).toHaveBeenCalledWith('locus_command_cache_v1', '{}');
    data.user = 'another-user';
    await expect(restore(new File([JSON.stringify(data)], 'backup.json'))).rejects.toThrow('account');
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
