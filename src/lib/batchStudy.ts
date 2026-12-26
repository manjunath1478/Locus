const day = 86_400_000;
type Activity = {
  skipped?: boolean;
  is_completed: boolean;
  completed_at?: string | null;
  updated_at: string;
};

export function coursePace(videos: readonly Activity[], now = Date.now()) {
  let remaining = 0,
    recent = 0;
  const dates = new Set<string>();
  for (const v of videos) {
    if (v.skipped) continue;
    if (!v.is_completed) {
      remaining++;
      continue;
    }
    const at = Date.parse(v.completed_at ?? v.updated_at);
    if (!Number.isFinite(at) || at > now) continue;
    dates.add(new Date(at).toDateString());
    if (now - at < 7 * day) recent++;
  }
  const cursor = new Date(now);
  if (!dates.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (dates.has(cursor.toDateString())) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { remaining, perDay: recent / 7, streak };
}
export function finishDate(remaining: number, rate: number, now = new Date()) {
  if (rate <= 0 || remaining <= 0) return null;
  const date = new Date(now);
  date.setDate(date.getDate() + Math.ceil(remaining / rate));
  return date;
}

export function upstream(id: string, parents: Map<string, string[]>) {
  const path = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const key = stack.pop()!;
    if (path.has(key)) continue;
    path.add(key);
    for (const parent of parents.get(key) ?? []) if (parents.has(parent)) stack.push(parent);
  }
  return path;
}
export function needsRefresher(mastered: boolean, lastTouch: number, now = Date.now()) {
  return mastered && lastTouch > 0 && now - lastTouch >= 14 * day;
}

export function createRewindDetector() {
  const counts = new Map<number, number>();
  return (from: number, to: number) => {
    if (from - to < 2 || to < 0) return false;
    const bucket = Math.floor(to / 30);
    const count = (counts.get(bucket) ?? 0) + 1;
    counts.set(bucket, count);
    return count === 2;
  };
}

export function typingPause(enabled: boolean, playing: boolean, now: number, last: number) {
  return enabled && playing && now - last >= 650;
}

export type Feedback = { score: number; nailed: string; gap: string; analogy: string };
export function parseFeedback(raw: string): Feedback {
  const invalid = new Error('The tutor returned incomplete feedback. Try again.');
  let data: Partial<Feedback>;
  try {
    data = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''));
  } catch {
    throw invalid;
  }
  if (
    !data ||
    typeof data.score !== 'number' ||
    data.score < 0 ||
    data.score > 10 ||
    ![data.nailed, data.gap, data.analogy].every((t) => typeof t === 'string' && t.trim())
  )
    throw invalid;
  return data as Feedback;
}
