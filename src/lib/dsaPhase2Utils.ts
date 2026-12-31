import {
  buildLeetCodeUrl,
  buildYouTubeSearchUrl,
  type DsaProblem,
} from '@/data/dsaSheetsCatalog';
import {
  toLocalIsoFromDate,
  type ScheduleDayOfWeek,
} from '@/lib/scheduleUtils';
import type { CreateScheduleBlockInput } from '@/stores/useScheduleStore';
import type { DsaProblemNotes } from '@/stores/useDsaSheetStore';

export type SocraticHintLevel = 1 | 2 | 3;

export interface DsaPaceConfig {
  sheetId: string;
  sheetTitle: string;
  problemsPerDay: number;
  startTime: string;
  durationMins: number;
  studyDays: ScheduleDayOfWeek[];
  workspaceId: string | null;
  alarmChime: boolean;
  autoEnterStudyMode: boolean;
  horizonDays?: number;
}

export interface DsaPacePlanPreview {
  remainingCount: number;
  studyDaysNeeded: number;
  estimatedCompletionIso: string | null;
  blocks: CreateScheduleBlockInput[];
}

function addMinutesToTime(startTime: string, durationMins: number): string {
  const [hRaw, mRaw] = startTime.split(':').map((n) => Number(n));
  const startTotal = (Number.isFinite(hRaw) ? hRaw : 20) * 60 + (Number.isFinite(mRaw) ? mRaw : 0);
  const clampedEnd = Math.min(23 * 60 + 55, startTotal + Math.max(15, durationMins));
  const endH = Math.floor(clampedEnd / 60);
  const endM = clampedEnd % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

export function buildDsaPacePlan(
  unsolvedProblems: DsaProblem[],
  config: DsaPaceConfig,
  anchorDate: Date = new Date(),
): DsaPacePlanPreview {
  const perDay = Math.max(1, Math.min(20, Math.floor(config.problemsPerDay || 3)));
  const activeDays = new Set<ScheduleDayOfWeek>(
    config.studyDays.length > 0 ? config.studyDays : [1, 2, 3, 4, 5],
  );
  const remainingCount = unsolvedProblems.length;
  if (remainingCount === 0) {
    return {
      remainingCount: 0,
      studyDaysNeeded: 0,
      estimatedCompletionIso: null,
      blocks: [],
    };
  }

  const studyDaysNeeded = Math.ceil(remainingCount / perDay);
  const maxGeneratedBlocks = Math.min(studyDaysNeeded, config.horizonDays ?? 14);
  const endTime = addMinutesToTime(config.startTime, config.durationMins);
  const blocks: CreateScheduleBlockInput[] = [];

  const cursor = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  let studyDayIndex = 0;
  let estimatedCompletionIso: string | null = null;
  let safetyCounter = 0;

  while (studyDayIndex < studyDaysNeeded && safetyCounter < 730) {
    const dow = cursor.getDay() as ScheduleDayOfWeek;
    if (activeDays.has(dow)) {
      const iso = toLocalIsoFromDate(cursor);
      if (studyDayIndex < maxGeneratedBlocks) {
        const slice = unsolvedProblems.slice(
          studyDayIndex * perDay,
          (studyDayIndex + 1) * perDay,
        );
        const firstTitle = slice[0]?.title ?? 'DSA Sprint';
        const extra = slice.length > 1 ? ` +${slice.length - 1} more` : '';
        blocks.push({
          title: `DSA (${slice.length}): ${firstTitle}${extra}`,
          workspaceId: config.workspaceId,
          subjectTag: config.sheetTitle.slice(0, 28),
          recurrence: 'one-time',
          date: iso,
          daysOfWeek: [dow],
          startTime: config.startTime,
          endTime,
          linkedCountdownId: null,
          alarmChime: config.alarmChime,
          autoEnterStudyMode: config.autoEnterStudyMode,
          sourceType: 'batchify',
          sourceBatchId: `dsa-sheet:${config.sheetId}`,
          sourceKey: `dsa-sheet:${config.sheetId}:day-${studyDayIndex + 1}:${iso}`,
        });
      }
      studyDayIndex += 1;
      if (studyDayIndex === studyDaysNeeded) {
        estimatedCompletionIso = iso;
      }
    }
    cursor.setDate(cursor.getDate() + 1);
    safetyCounter += 1;
  }

  return {
    remainingCount,
    studyDaysNeeded,
    estimatedCompletionIso,
    blocks,
  };
}

export function formatDsaProblemNoteMarkdown(
  problem: DsaProblem,
  notes: DsaProblemNotes,
  revisionCount: number,
): string {
  const links: string[] = [];
  if (problem.leetcodeSlug) {
    links.push(`[LeetCode](${buildLeetCodeUrl(problem.leetcodeSlug)})`);
  }
  if (problem.gfgUrl) {
    links.push(`[GeeksforGeeks](${problem.gfgUrl})`);
  }
  if (problem.youtubeId) {
    links.push(`[YouTube Tutorial](https://www.youtube.com/watch?v=${problem.youtubeId})`);
  } else {
    links.push(`[Search Striver YT](${buildYouTubeSearchUrl(problem.title)})`);
  }

  const lines: string[] = [
    `# ${problem.title}`,
    '',
    `- **Difficulty:** ${problem.difficulty}`,
    `- **Pattern:** [[${problem.pattern}]]`,
    `- **Revisions Completed:** ${revisionCount}`,
    `- **Resources:** ${links.join(' · ')}`,
    '',
    '## Key Intuition / Breakpoint',
    notes.intuition.trim() || '_Not recorded yet._',
    '',
    '## Approach Progression',
    '',
    '| Approach | Time Complexity | Space Complexity | Notes |',
    '| :--- | :--- | :--- | :--- |',
    `| Brute Force | ${notes.bruteTc.trim() || '—'} | ${notes.bruteSc.trim() || '—'} | ${notes.brute.trim().replace(/\r?\n/g, ' ') || '—'} |`,
    `| Better | ${notes.betterTc.trim() || '—'} | ${notes.betterSc.trim() || '—'} | ${notes.better.trim().replace(/\r?\n/g, ' ') || '—'} |`,
    `| Optimal | ${notes.optimalTc.trim() || '—'} | ${notes.optimalSc.trim() || '—'} | ${notes.optimal.trim().replace(/\r?\n/g, ' ') || '—'} |`,
    '',
    '## Edge Cases & Traps',
    notes.edgeCases.trim() || '_None recorded yet._',
  ];

  return lines.join('\n');
}

export function buildSocraticHintPrompt(
  problem: DsaProblem,
  level: SocraticHintLevel,
  notes?: DsaProblemNotes,
): { initialPrompt: string; contextSnapshot: string } {
  const levelGuide: Record<SocraticHintLevel, string> = {
    1: 'Give ONLY Hint 1 (Core Intuition & Breakpoint): help me see what property or invariant of the problem I should notice first, and ask me one guiding question. Do NOT give code or the final algorithm.',
    2: 'Give ONLY Hint 2 (DSA Pattern & Data Structure): explain how to move from Brute Force to Better/Optimal using the right pattern and data structure, with a tiny dry-run idea. Do NOT spoil the full working code.',
    3: 'Give Hint 3 (Optimal Algorithm Skeleton & Complexity): outline the optimal step-by-step invariants, Time/Space complexity proof, and top 3 edge cases to watch for. Keep code to brief pseudocode unless I ask for full code.',
  };

  const userNotesSummary = notes
    ? [
        notes.intuition.trim() ? `Current Intuition: ${notes.intuition.trim()}` : '',
        notes.brute.trim() ? `Current Brute Idea: ${notes.brute.trim()}` : '',
        notes.optimal.trim() ? `Current Optimal Idea: ${notes.optimal.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const initialPrompt = [
    `I am solving "${problem.title}" (${problem.difficulty}, Pattern: ${problem.pattern}) from Striver's A2Z DSA Sheet.`,
    levelGuide[level],
    userNotesSummary ? `\nHere are my current notes:\n${userNotesSummary}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const contextSnapshot = `DSA Problem: ${problem.title} | Difficulty: ${problem.difficulty} | Pattern: ${problem.pattern}${problem.leetcodeSlug ? ` | LeetCode Slug: ${problem.leetcodeSlug}` : ''}`;

  return { initialPrompt, contextSnapshot };
}

export function recommendedZenDurationMins(difficulty: DsaProblem['difficulty']): number {
  if (difficulty === 'Hard') return 45;
  if (difficulty === 'Medium') return 35;
  return 25;
}
