import { formatTimestamp, parseDurationText } from './youtube';

export interface VideoChapter {
  id: string;
  startSec: number;
  endSec: number;
  title: string;
}

export interface ChapterSegment {
  chapter: VideoChapter;
  leftPct: number;
  widthPct: number;
}

const STORAGE_PREFIX = 'locus:video-chapters:';

/**
 * Curated chapters for built-in YouTube lectures so chapters work out of the box
 * even offline or when third-party YouTube APIs are unavailable.
 */
const CURATED_YOUTUBE_CHAPTERS: Record<
  string,
  ReadonlyArray<{ startSec: number; title: string }>
> = {
  // 3Blue1Brown — Vectors, what even are they?
  fNk_zzaMoSs: [
    { startSec: 0, title: 'Introduction' },
    { startSec: 36, title: 'Three Perspectives on Vectors' },
    { startSec: 185, title: 'Vector Coordinates & Origin' },
    { startSec: 328, title: 'Vector Addition Visually' },
    { startSec: 446, title: 'Scalar Multiplication & Scaling' },
    { startSec: 540, title: 'Bridging Geometry & Numbers' },
  ],
  // 3Blue1Brown — Linear combinations, span, and basis vectors
  'k7RM-ot2NWY': [
    { startSec: 0, title: 'Coordinates as Scalars' },
    { startSec: 108, title: 'Standard Basis Vectors î and ĵ' },
    { startSec: 224, title: 'Linear Combinations' },
    { startSec: 332, title: 'Span of Two Vectors' },
    { startSec: 455, title: 'Linear Dependence & Independence' },
    { startSec: 545, title: 'Formal Definition of Basis' },
  ],
  // 3Blue1Brown — Linear transformations and matrices
  kYB8IZa5AuE: [
    { startSec: 0, title: 'What Is a Linear Transformation?' },
    { startSec: 162, title: 'Grid Lines Parallel & Evenly Spaced' },
    { startSec: 278, title: 'Tracking Where Basis Vectors Land' },
    { startSec: 396, title: 'Matrix-Vector Multiplication' },
    { startSec: 525, title: 'Rotations, Shears & Linearly Dependent Columns' },
  ],
  // 3Blue1Brown — Eigenvectors and eigenvalues
  'PFDu9oVAE-g': [
    { startSec: 0, title: 'Span Preservation Under Transformation' },
    { startSec: 165, title: 'Visualizing Eigenvectors & Eigenvalues' },
    { startSec: 340, title: '3D Rotations & Axis of Rotation' },
    { startSec: 472, title: 'Computing Eigenvalues: det(A - λI) = 0' },
    { startSec: 715, title: 'Rotations & Complex Eigenvalues' },
    { startSec: 880, title: 'Eigenbasis & Diagonal Matrices' },
  ],
  // 3Blue1Brown — But what is a neural network?
  aircAruvnKk: [
    { startSec: 0, title: 'Handwritten Digit Recognition' },
    { startSec: 185, title: 'Neurons, Activations & Layers' },
    { startSec: 380, title: 'Why Hidden Layers Learn Edges & Loops' },
    { startSec: 630, title: 'Weights, Biases & Sigmoid Squishification' },
    { startSec: 875, title: 'Matrix Form of Forward Propagation' },
    { startSec: 1030, title: 'ReLU vs Sigmoid & Next Steps' },
  ],
  // 3Blue1Brown — Gradient descent, how neural networks learn
  'IHZwWFHWa-w': [
    { startSec: 0, title: 'Recap of Network Architecture' },
    { startSec: 195, title: 'Defining the Cost Function' },
    { startSec: 420, title: 'Minimizing Cost with Slopes' },
    { startSec: 650, title: 'The Negative Gradient Vector' },
    { startSec: 910, title: 'What Weights Actually Represent' },
    { startSec: 1120, title: 'Real-World Generalization & Random Noise' },
  ],
  // freeCodeCamp — Algorithms and Data Structures Tutorial
  '8hly31xKli0': [
    { startSec: 0, title: 'Introduction to Algorithms' },
    { startSec: 480, title: 'Linear Search & Time Complexity' },
    { startSec: 1180, title: 'Binary Search & Big O Notation' },
    { startSec: 2100, title: 'Data Structures: Arrays & Linked Lists' },
    { startSec: 3240, title: 'Merge Sort & Divide and Conquer' },
    { startSec: 4400, title: 'Sorting Comparisons & Recursion' },
  ],
  // freeCodeCamp — Data Structures Easy to Advanced
  RBSGKlAvoiM: [
    { startSec: 0, title: 'Abstract Data Types & Complexity' },
    { startSec: 620, title: 'Static & Dynamic Arrays' },
    { startSec: 1380, title: 'Singly & Doubly Linked Lists' },
    { startSec: 2220, title: 'Stacks & Queues' },
    { startSec: 3180, title: 'Priority Queues & Binary Heaps' },
    { startSec: 4200, title: 'Hash Tables & Binary Search Trees' },
  ],
  // React Crash Course
  Ke90Tje7VS0: [
    { startSec: 0, title: 'Course Overview & Setup' },
    { startSec: 420, title: 'Components, JSX & Virtual DOM' },
    { startSec: 1150, title: 'Rendering Lists & Conditional UI' },
    { startSec: 1980, title: 'Handling Events & Component State' },
    { startSec: 2940, title: 'Props, Composing & Lifting State' },
    { startSec: 4100, title: 'Lifecycle Hooks & Best Practices' },
  ],
};

function sanitizeTitle(raw: string): string {
  return raw
    .replace(/^[\s\-–—:|•·()[\]]+/, '')
    .replace(/[\s\-–—:|•·()[\]]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses YouTube-style chapter lines from pasted descriptions or manual entries.
 * Supports formats like:
 * - `0:00 Introduction`
 * - `01:24 - Core Concept`
 * - `[1:05:12] — Summary`
 * - `Intro 0:00`
 */
export function parseYouTubeChapters(
  rawText: string,
  totalDurationSec = 0,
): VideoChapter[] {
  if (!rawText || typeof rawText !== 'string') return [];

  const lines = rawText.split(/\r?\n/);
  const entries: Array<{ startSec: number; title: string }> = [];
  const seenTimes = new Set<number>();

  // Matches H:MM:SS or MM:SS (optionally wrapped in brackets/parens)
  const leadingRe = /^\s*[[(]?(\d{1,2}:\d{2}(?::\d{2})?)[\])]?\s*(.+)$/;
  const trailingRe = /^\s*(.+?)\s+[[(]?(\d{1,2}:\d{2}(?::\d{2})?)[\])]?\s*$/;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let timeStr: string | null = null;
    let rawTitle = '';

    const leadMatch = trimmed.match(leadingRe);
    if (leadMatch) {
      timeStr = leadMatch[1];
      rawTitle = leadMatch[2];
    } else {
      const trailMatch = trimmed.match(trailingRe);
      if (trailMatch) {
        rawTitle = trailMatch[1];
        timeStr = trailMatch[2];
      }
    }

    if (!timeStr) continue;

    const sec = parseDurationText(timeStr);
    if (!Number.isFinite(sec) || sec < 0) continue;
    if (totalDurationSec > 0 && sec >= totalDurationSec) continue;

    const title = sanitizeTitle(rawTitle);
    if (!title) continue;
    if (seenTimes.has(sec)) continue;

    seenTimes.add(sec);
    entries.push({ startSec: sec, title });
  }

  return normalizeChapterEntries(entries, totalDurationSec);
}

/**
 * Sorts chapter entries chronologically and computes crisp [startSec, endSec] spans.
 */
export function normalizeChapterEntries(
  entries: ReadonlyArray<{ startSec: number; title: string }>,
  totalDurationSec = 0,
): VideoChapter[] {
  if (!entries.length) return [];

  const dedup = new Map<number, string>();
  for (const item of entries) {
    const sec = Math.max(0, Math.floor(Number(item.startSec) || 0));
    const title = sanitizeTitle(item.title);
    if (!title) continue;
    if (totalDurationSec > 0 && sec >= totalDurationSec) continue;
    if (!dedup.has(sec)) {
      dedup.set(sec, title);
    }
  }

  const sorted = Array.from(dedup.entries()).sort((a, b) => a[0] - b[0]);
  if (sorted.length === 0) return [];

  const inferredTotal =
    totalDurationSec > 0
      ? totalDurationSec
      : Math.max(sorted[sorted.length - 1][0] + 60, 60);

  return sorted.map(([startSec, title], idx) => {
    const nextStart =
      idx + 1 < sorted.length ? sorted[idx + 1][0] : inferredTotal;
    return {
      id: `ch-${idx}-${startSec}`,
      startSec,
      endSec: Math.max(startSec + 1, nextStart),
      title,
    };
  });
}

/**
 * Returns the chapter covering `currentTimeSec` (or null when no chapters exist).
 */
export function getActiveChapter(
  chapters: ReadonlyArray<VideoChapter>,
  currentTimeSec: number,
): VideoChapter | null {
  if (!chapters.length) return null;
  const t = Math.max(0, Number.isFinite(currentTimeSec) ? currentTimeSec : 0);

  let active: VideoChapter | null = null;
  for (const ch of chapters) {
    if (t >= ch.startSec - 0.05) {
      active = ch;
    } else {
      break;
    }
  }
  return active ?? chapters[0];
}

/**
 * Returns the previous (-1) or next (+1) chapter relative to `currentTimeSec`.
 */
export function getAdjacentChapter(
  chapters: ReadonlyArray<VideoChapter>,
  currentTimeSec: number,
  direction: -1 | 1,
): VideoChapter | null {
  if (!chapters.length) return null;
  const active = getActiveChapter(chapters, currentTimeSec);
  if (!active) return null;
  const idx = chapters.findIndex((c) => c.id === active.id);
  if (idx === -1) return null;

  if (direction === -1) {
    // If more than 4 seconds into the current chapter, restart current chapter; otherwise step back
    if (currentTimeSec - active.startSec > 4) {
      return active;
    }
    return idx > 0 ? chapters[idx - 1] : chapters[0];
  }

  return idx + 1 < chapters.length ? chapters[idx + 1] : null;
}

/**
 * Computes YouTube-style segmented percentage bars for the custom scrub track.
 */
export function computeChapterSegments(
  chapters: ReadonlyArray<VideoChapter>,
  totalDurationSec: number,
): ChapterSegment[] {
  if (!chapters.length || !Number.isFinite(totalDurationSec) || totalDurationSec <= 0) {
    return [];
  }

  const gapPct = chapters.length > 1 ? 0.35 : 0;

  return chapters.map((chapter, idx) => {
    const startClamped = Math.max(0, Math.min(totalDurationSec, chapter.startSec));
    const endClamped =
      idx === chapters.length - 1
        ? totalDurationSec
        : Math.max(startClamped, Math.min(totalDurationSec, chapter.endSec));

    const rawLeft = (startClamped / totalDurationSec) * 100;
    const rawWidth = ((endClamped - startClamped) / totalDurationSec) * 100;
    const leftPct = idx === 0 ? rawLeft : rawLeft + gapPct / 2;
    const widthPct = Math.max(
      0.6,
      rawWidth - (idx === 0 || idx === chapters.length - 1 ? gapPct / 2 : gapPct),
    );

    return {
      chapter,
      leftPct,
      widthPct: Math.min(100 - leftPct, widthPct),
    };
  });
}

export function getCuratedYouTubeChapters(
  youtubeId: string | null | undefined,
  totalDurationSec = 0,
): VideoChapter[] {
  if (!youtubeId) return [];
  const preset = CURATED_YOUTUBE_CHAPTERS[youtubeId];
  if (!preset) return [];
  return normalizeChapterEntries(preset, totalDurationSec);
}

export function formatChaptersAsText(
  chapters: ReadonlyArray<VideoChapter>,
): string {
  return chapters
    .map((c) => `${formatTimestamp(c.startSec)} ${c.title}`)
    .join('\n');
}

export function loadSavedChapters(
  videoKey: string,
  totalDurationSec = 0,
): VideoChapter[] | null {
  if (typeof window === 'undefined' || !videoKey) return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${videoKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Array<{ startSec: number; title: string }>;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return normalizeChapterEntries(parsed, totalDurationSec);
  } catch {
    return null;
  }
}

export function saveCustomChapters(
  videoKey: string,
  chapters: ReadonlyArray<VideoChapter>,
): void {
  if (typeof window === 'undefined' || !videoKey) return;
  try {
    if (chapters.length === 0) {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${videoKey}`);
      return;
    }
    const compact = chapters.map((c) => ({
      startSec: c.startSec,
      title: c.title,
    }));
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${videoKey}`,
      JSON.stringify(compact),
    );
  } catch {
    // Ignore storage quota errors
  }
}
