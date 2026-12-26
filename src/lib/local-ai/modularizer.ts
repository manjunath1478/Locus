import {
  chapterRanges,
  formatMinutes,
  type BatchModule,
  type LectureTag,
} from '../batchifyEngine';
import { getCuratedYouTubeChapters, loadSavedChapters } from '../videoChapters';

type Source = {
  id: string;
  title: string;
  durationSec: number;
  tag?: LectureTag | null;
  youtubeId?: string | null;
  start?: number;
};
const series: Record<string, string> = {
  bs: 'Binary Search',
  dp: 'Dynamic Programming',
  g: 'Graphs',
  re: 'Recursion & Backtracking',
  ll: 'Linked Lists',
  t: 'Trees',
};
const prefix =
  /^\s*(?:\[|#)?(lecture|lesson|lec|chapter|ch|unit|module|week|day|bs|dp|re|ll|g|t|l)\s*[-.:#]?\s*(\d+)[\s.\]):|–—-]*/i;
const meta =
  /don['’]?t watch|course overview|setup|installing|roadmap|orientation|outro|welcome to/i;
const domains: [RegExp, string][] = [
  [/linked\s*list/i, 'Linked Lists'],
  [/sliding window|two pointers/i, 'Sliding Window'],
  [/greedy/i, 'Greedy Algorithms'],
  [/\btree|binary tree|\bbst\b/i, 'Trees'],
  [/\bgraphs?\b/i, 'Graphs'],
  [/binary search/i, 'Binary Search'],
  [/dynamic programming/i, 'Dynamic Programming'],
  [/recursion|backtracking/i, 'Recursion & Backtracking'],
];
export function smartTag(title: string): LectureTag {
  return meta.test(title) || /bonus|optional/i.test(title)
    ? 'optional'
    : /\bhard\b|interview|important|leet\s*code|\bexams?\b|high.yield/i.test(title)
      ? 'exam-high-yield'
      : /implementation|\blab\b|project|coding|code along/i.test(title)
        ? 'code-lab'
        : 'core';
}
export function splitOneShot<T extends Source>(v: T) {
  const saved =
    loadSavedChapters(v.youtubeId || v.id, v.durationSec) ??
    getCuratedYouTubeChapters(v.youtubeId, v.durationSec);
  const chapters = saved.filter((c) => c.startSec < v.durationSec);
  if (chapters.length && chapters[0].startSec > 0)
    chapters.unshift({
      id: 'intro',
      endSec: chapters[0].startSec,
      startSec: 0,
      title: 'Introduction',
    });
  const ranges =
    chapters.length > 1
      ? chapters.map((c, i) => ({
          start: c.startSec,
          title: c.title,
          durationSec: (chapters[i + 1]?.startSec ?? v.durationSec) - c.startSec,
        }))
      : chapterRanges(v.durationSec).map((r, i) => ({
          ...r,
          title: v.title + ' · Part ' + (i + 1),
        }));
  return ranges.map((r, i) => ({ ...v, ...r, id: i ? crypto.randomUUID() : v.id }));
}
function signal(title: string, df: Map<string, number>) {
  const match = prefix.exec(title),
    code = match?.[1].toLowerCase() ?? '',
    n = Number(match?.[2]);
  const clean = title
    .slice(match?.[0].length ?? 0)
    .replace(/^\d+[.) -]+/, '')
    .trim();
  const parts = clean.split(/\s*[|:\[\]]\s*|\s+[-–—]\s+/).filter(Boolean);
  const sub =
    /^\[([^\]]+)\]/.exec(clean)?.[1] ??
    parts
      .slice(1)
      .find((s) => s.length > 2 && !/playlist|full course|subscribe|https/i.test(s)) ??
    (clean.startsWith('[') ? parts[0] : undefined);
  const topic = series[code] ?? domains.find(([re]) => re.test(clean))?.[1];
  const words = (clean.toLowerCase().match(/\p{L}{2,}/gu) ?? [])
    .filter(
      (w) => !/^(the|and|for|with|of|to|in|part|on|how|lecture|lesson|from|an|is)$/.test(w),
    )
    .slice(0, 16);
  const tokens = new Set(words);
  for (let i = 1; i < words.length; i++) tokens.add(words[i - 1] + ' ' + words[i]);
  for (const t of tokens) df.set(t, (df.get(t) ?? 0) + 1);
  return {
    code,
    n,
    topic,
    sub: sub?.slice(0, 60),
    label: parts[0]?.slice(0, 62),
    intro: meta.test(title),
    tokens,
  };
}
// Compare two three-title windows with a rolling TF-IDF cosine. Hard series
// boundaries outrank topic changes, which outrank low lexical similarity.
function boundaries(rows: ReturnType<typeof signal>[], df: Map<string, number>) {
  const left = new Map<string, number>(),
    right = new Map<string, number>();
  let dot = 0,
    a = 0,
    b = 0;
  const weights = new Map<string, number>();
  for (const [t, n] of df) weights.set(t, Math.log(1 + rows.length / n) ** 2);
  function add(i: number, l: boolean, delta: number) {
    if (!rows[i]) return;
    const side = l ? left : right;
    for (const t of rows[i].tokens) {
      const w = weights.get(t)!,
        v = side.get(t) ?? 0;
      dot += delta * ((l ? right : left).get(t) ?? 0) * w;
      const d = (2 * v * delta + 1) * w;
      if (l) a += d;
      else b += d;
      side.set(t, v + delta);
    }
  }
  for (let i = 0; i < 3; i++) add(i, false, 1);
  return rows.map((r, i) => {
    if (i === 0) return 0;
    add(i - 4, true, -1);
    add(i - 1, true, 1);
    add(i - 1, false, -1);
    add(i + 2, false, 1);
    const p = rows[i - 1];
    if (r.intro !== p.intro && (i <= 3 || i >= rows.length - 2)) return 9;
    if (
      r.code &&
      ((r.code === p.code &&
        (r.n < p.n || (/unit|week|module|ch/.test(r.code) && r.n !== p.n))) ||
        (r.code !== p.code && (series[r.code] || series[p.code] || r.n === 1)))
    )
      return 10;
    if (r.topic && p.topic && r.topic !== p.topic) return 7;
    const distance = a * b > 0.00001 ? 1 - dot / Math.sqrt(a * b) : 1;
    return distance + (r.sub && p.sub && r.sub !== p.sub ? 1 : 0);
  });
}
function mostCommon(values: (string | undefined)[]) {
  const counts = new Map<string, number>();
  let best = '',
    max = 0;
  for (const t of values)
    if (t) {
      const count = (counts.get(t) ?? 0) + 1;
      counts.set(t, count);
      if (count > max) {
        max = count;
        best = t;
      }
    }
  return best;
}
export function modularize<T extends Source>(source: T[], split = true) {
  const list =
    split && source.length === 1 && source[0].durationSec > 1800 && !source[0].start
      ? splitOneShot(source[0])
      : source;
  const df = new Map<string, number>(),
    rows = list.map((v) => signal(v.title, df)),
    n = list.length;
  const scores = boundaries(rows, df);
  const cuts = [0, n];
  const min = Math.max(3, Math.floor(n / 32));
  const max = Math.max(35, Math.ceil(n / 18));
  const target = Math.min(
    18,
    Math.max(
      Math.ceil(n / max),
      Math.min(Math.floor(n / 3), Math.max(4, Math.round(Math.sqrt(n / 2)))),
    ),
  );
  // Seed contiguous series, then remove weak cuts around orphan clusters.
  for (let i = 1; i < n; i++) if (scores[i] >= 7) cuts.splice(cuts.length - 1, 0, i);
  for (let i = 1; i < cuts.length; ) {
    const start = cuts[i - 1],
      end = cuts[i];
    if (
      cuts.length > 2 &&
      end - start < 3 &&
      !rows[start].intro &&
      !/capstone/i.test(list[start].title)
    ) {
      cuts.splice(
        i === cuts.length - 1 || (i > 1 && scores[start] <= scores[end]) ? i - 1 : i,
        1,
      );
      i = Math.max(1, i - 1);
    } else i++;
  }
  while (cuts.length > 19) {
    let best = 1;
    for (let i = 2; i < cuts.length - 1; i++)
      if (
        scores[cuts[i]] + (cuts[i + 1] - cuts[i - 1]) / max <
        scores[cuts[best]] + (cuts[best + 1] - cuts[best - 1]) / max
      )
        best = i;
    cuts.splice(best, 1);
  }
  while (cuts.length < 19) {
    let best = -Infinity,
      pos = 0,
      index = 0;
    for (let i = 1; i < cuts.length; i++) {
      const start = cuts[i - 1],
        end = cuts[i],
        len = end - start;
      if (len <= max && cuts.length > target) continue;
      const margin = Math.min(min, Math.max(3, Math.floor(len / 3)));
      for (let j = start + margin; j <= end - margin; j++) {
        const score =
          (len > max ? 100 : 0) + len / max + scores[j] - Math.abs(2 * j - start - end) / len;
        if (score > best) {
          best = score;
          pos = j;
          index = i;
        }
      }
    }
    if (!pos) break;
    cuts.splice(index, 0, pos);
  }
  const modules: BatchModule[] = [];
  const lessons: (T & {
    phase: string;
    tag: LectureTag;
    subtopic?: string;
    isHighYield: boolean;
  })[] = [];
  for (let i = 1; i < cuts.length && n; i++) {
    const start = cuts[i - 1],
      end = cuts[i],
      group = rows.slice(start, end),
      items = list.slice(start, end);
    const subs = [...new Set(group.map((r) => r.sub).filter((s): s is string => !!s))];
    const generic = 'Lessons ' + (start + 1) + '–' + end;
    const names = group
      .map((r) => r.label)
      .filter(
        (s): s is string => !!s && !/^(unit|lesson|lecture|video|untitled)(\s*\d+)?$/i.test(s),
      );
    const concept = group.every((r) => r.intro)
      ? 'Course Orientation & Setup'
      : mostCommon(group.map((r) => r.topic)) ||
        mostCommon(group.map((r) => r.sub)) ||
        names[0] ||
        generic;
    const topic = mostCommon(group.map((r) => r.sub));
    const detail = topic && topic !== concept ? ' · ' + topic : '';
    const title = String(i).padStart(2, '0') + ' · ' + concept + detail;
    const keys = [...new Set([...subs, ...names])].slice(0, 3);
    if (!keys.length) keys.push(concept);
    const dependency =
      concept === 'Graphs'
        ? 'Trees'
        : concept === 'Dynamic Programming'
          ? 'Recursion & Backtracking'
          : null;
    const prior = modules.at(-1);
    const prereq =
      dependency && !prior?.title.includes(concept)
        ? modules.find((m) => m.title.includes(dependency))
        : undefined;
    const mod: BatchModule = {
      id: crypto.randomUUID(),
      title,
      videoIds: items.map((v) => v.id),
      objective: 'Review “' + items[0]!.title + '” and summarize its main idea from memory.',
      summary:
        formatMinutes(items.reduce((a, v) => a + v.durationSec, 0) / 60) +
        ' · ' +
        keys.join(' → ') +
        '. Compare the steps and check edge cases.',
      prerequisites: [...new Set([prior?.id, prereq?.id].filter((s): s is string => !!s))],
      recallPrompts: [
        'How would you explain ' + keys[0] + ' without your notes?',
        'What could go wrong in a worked example of ' + keys.at(-1) + '?',
      ],
    };
    modules.push(mod);
    items.forEach((v, j) => {
      const tag = v.tag && v.tag !== 'core' ? v.tag : smartTag(v.title);
      lessons.push({
        ...v,
        phase: title,
        tag,
        isHighYield: tag === 'exam-high-yield',
        subtopic: items.length >= 8 ? group[j].sub : undefined,
      });
    });
  }
  return { modules, lessons };
}
