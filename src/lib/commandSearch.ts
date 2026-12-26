/**
 * Universal App Command Search Engine
 *
 * Pure ranking and filtering engine powering the TopHud Search modal across
 * all routes, universes, tools, quick actions, settings, workspaces, themes,
 * soundscapes, courses/batches, library PDFs/notes, and tasks.
 */

export type CommandCategory =
  | 'Stage & Layouts'
  | 'Quick Actions'
  | 'Navigation'
  | 'Study Tools'
  | 'Courses & Library'
  | 'Tasks'
  | 'Workspaces'
  | 'Audio & Timer'
  | 'Appearance';

export interface SearchableCommandItem {
  id: string;
  label: string;
  subtitle?: string;
  category: CommandCategory;
  keywords: string[];
  badge?: string;
  priority?: number;
}

export interface RankedCommandItem<T extends SearchableCommandItem> {
  item: T;
  score: number;
}

function normalize(value: unknown): string {
  return typeof value === 'string'
    ? value.toLowerCase().trim().replace(/\s+/g, ' ')
    : '';
}

export function scoreCommandItem(
  item: SearchableCommandItem,
  rawQuery: string,
): number {
  const query = normalize(rawQuery);
  if (!query) {
    return 100 + (item.priority ?? 0);
  }

  const label = normalize(item.label);
  const subtitle = normalize(item.subtitle);
  const category = normalize(item.category);
  const normalizedKeywords = Array.isArray(item.keywords)
    ? item.keywords.map(normalize).filter(Boolean)
    : [];
  const keywordText = normalizedKeywords.join(' ');
  const combined = `${label} ${subtitle} ${category} ${keywordText}`;

  const tokens = query.split(' ').filter(Boolean);
  if (tokens.length === 0) {
    return 100 + (item.priority ?? 0);
  }

  // Every search token must appear somewhere in label, subtitle, category, or keywords
  for (const token of tokens) {
    if (!combined.includes(token)) {
      let cursor=0;
      if(token.length>=3 && [...token].every(char=>{const index=label.indexOf(char,cursor);cursor=index+1;return index>=0}))continue;
      return 0;
    }
  }

  let score = 10 + (item.priority ?? 0);

  if (label === query) {
    score += 120;
  } else if (label.startsWith(query)) {
    score += 85;
  } else if (label.includes(query)) {
    score += 55;
  }

  for (const token of tokens) {
    if (label.startsWith(token)) {
      score += 30;
    } else if (label.includes(token)) {
      score += 18;
    } else if (normalizedKeywords.some((kw) => kw.startsWith(token))) {
      score += 14;
    } else if (subtitle.includes(token)) {
      score += 10;
    } else if (category.includes(token)) {
      score += 6;
    }
  }

  return score;
}

export function filterAndRankCommands<T extends SearchableCommandItem>(
  items: readonly T[],
  rawQuery: string,
  maxResults = 40,
): T[] {
  const query = normalize(rawQuery);
  const scored: RankedCommandItem<T>[] = [];

  for (const item of items) {
    const score = scoreCommandItem(item, query);
    if (score > 0) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return normalize(a.item.label).localeCompare(normalize(b.item.label));
  });

  return scored.slice(0, maxResults).map((entry) => entry.item);
}

export type ParsedCommandIntent =
  | { type: 'start-focus'; minutes: number; label: string }
  | { type: 'create-task'; title: string; label: string }
  | { type: 'open-standby'; label: string }
  | { type: 'play-track'; query: string; label: string }
  | { type: 'open-library'; filter: 'all' | 'pdf' | 'note'; label: string };

/**
 * Deterministic client-side natural-language intent parser for the Command Bar.
 * Recognizes patterns like:
 * - "focus 45", "timer 50m", "pomodoro 30", "1h focus"
 * - "add task finish OS notes", "todo revise calculus"
 * - "standby", "clock", "desk display"
 * - "play rain", "play lofi"
 * - "notes", "pdf", "library"
 */
export function parseCommandIntent(rawQuery: string): ParsedCommandIntent | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  // 1. Focus / Timer duration intent: "focus 45", "timer 50m", "pomodoro 25", "focus 1h 30m"
  const focusHoursMatch = lower.match(
    /^(?:focus|timer|pomodoro|sprint|study)\s+(\d+)\s*h(?:ours?|rs?)?(?:\s*(\d+)\s*m(?:ins?)?)?$/i,
  );
  if (focusHoursMatch) {
    const hrs = Number(focusHoursMatch[1] ?? 0);
    const mins = Number(focusHoursMatch[2] ?? 0);
    const total = Math.max(1, Math.min(240, hrs * 60 + mins));
    return {
      type: 'start-focus',
      minutes: total,
      label: `Start ${total}m Focus Sprint`,
    };
  }

  const focusMinsMatch = lower.match(
    /^(?:focus|timer|pomodoro|sprint|study)\s+(\d{1,3})\s*(?:m|min|mins|minutes)?$/i,
  );
  if (focusMinsMatch) {
    const mins = Math.max(1, Math.min(240, Number(focusMinsMatch[1] ?? 25)));
    return {
      type: 'start-focus',
      minutes: mins,
      label: `Start ${mins}m Focus Sprint`,
    };
  }

  // 2. Quick task creation intent: "add task <title>" or "todo <title>"
  const taskMatch = trimmed.match(/^(?:add\s+task|new\s+task|todo|task:)\s+(.+)$/i);
  if (taskMatch && taskMatch[1]?.trim()) {
    const title = taskMatch[1].trim();
    return {
      type: 'create-task',
      title,
      label: `Add task: "${title}"`,
    };
  }

  // 3. StandBy Mode / Clock intent
  if (/^(?:standby|stand\s*by|desk\s*display|clock|bedside)$/i.test(lower)) {
    return {
      type: 'open-standby',
      label: 'Open StandBy Mode',
    };
  }

  // 4. Play track intent: "play <track name>"
  const playMatch = trimmed.match(/^play\s+(.+)$/i);
  if (playMatch && playMatch[1]?.trim()) {
    const trackQuery = playMatch[1].trim();
    return {
      type: 'play-track',
      query: trackQuery,
      label: `Play "${trackQuery}"`,
    };
  }

  // 5. Direct Library / Notes / PDF shortcut
  if (/^(?:notes|my\s+notes|new\s+note)$/i.test(lower)) {
    return {
      type: 'open-library',
      filter: 'note',
      label: 'Open Library Notes',
    };
  }
  if (/^(?:pdf|pdfs|my\s+pdfs|reader)$/i.test(lower)) {
    return {
      type: 'open-library',
      filter: 'pdf',
      label: 'Open PDF Studio in Library',
    };
  }

  return null;
}

