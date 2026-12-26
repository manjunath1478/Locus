import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  saveToFlashcards,
  saveToLibraryNote,
  saveToRevision,
} from '@/lib/ai/saveToLocusTools';
import type { BatchModule, LectureTag } from '@/lib/batchifyEngine';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { parseYouTubeInput } from '@/lib/youtube';
import { useBatchStore } from '@/stores/useBatchStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import type { CourseDifficulty } from '@/types/database';
import {
  buildUltraProMaxLessonNoteMarkdown,
  type UltraProMaxCoursePackage,
  type UltraProMaxModule,
} from './ultraProMaxImportPrompt';

export interface CommitUltraProMaxImportOptions {
  pkg: UltraProMaxCoursePackage;
  workspaceId?: string | null;
  autoCreateRevisionItems: boolean;
  importStarterFlashcards: boolean;
  saveMasterStudyGuide: boolean;
  customTargetExamDate?: string;
  mergeIntoBatchId?: string | null;
}

export interface CommitUltraProMaxImportResult {
  batchId: string;
  courseTitle: string;
  modulesAdded: number;
  lessonsAdded: number;
  lessonNotesSaved: number;
  flashcardsSaved: number;
  revisionItemsSaved: number;
  libraryGuideSaved: boolean;
  targetDateIso: string | null;
}

function mapDifficulty(raw: string): CourseDifficulty {
  const lower = raw.toLowerCase();
  if (lower.includes('begin') || lower.includes('intro')) return 'beginner';
  if (lower.includes('adv') || lower.includes('hard') || lower.includes('expert')) {
    return 'advanced';
  }
  return 'intermediate';
}

function mapPriorityToLectureTag(
  priority: UltraProMaxModule['examPriority'],
): LectureTag {
  if (priority === 'High') return 'exam-high-yield';
  if (priority === 'Low') return 'optional';
  return 'core';
}

function addDaysIso(days: number): string {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  base.setDate(base.getDate() + Math.max(0, Math.round(days)));
  return toLocalIsoDate(base);
}

function buildMasterStudyGuideMarkdown(pkg: UltraProMaxCoursePackage): string {
  const lines: string[] = [
    `# ${pkg.title} — Study Guide & Formulas`,
    `**Subject:** ${pkg.subject} · **Difficulty:** ${pkg.difficulty} · **Estimated Effort:** ${pkg.estimatedTotalHours}h (${pkg.recommendedDailyMinutes} min/day)`,
  ];

  if (pkg.examWeightageSummary) {
    lines.push(`## Exam Weightage & Focus\n${pkg.examWeightageSummary}`);
  }

  for (const [mIdx, mod] of pkg.modules.entries()) {
    lines.push(
      `## Module ${mIdx + 1}: ${mod.moduleTitle} (${mod.examPriority} Priority · ~${mod.estimatedMinutes}m)`,
    );
    if (mod.moduleGoal) lines.push(`> ${mod.moduleGoal}`);
    if (mod.prerequisites.length > 0) {
      lines.push(`**Prerequisites:** ${mod.prerequisites.join(', ')}`);
    }
    for (const lesson of mod.lessons) {
      lines.push(buildUltraProMaxLessonNoteMarkdown(lesson, mod.moduleTitle));
    }
  }

  return lines.join('\n\n');
}

/**
 * Persists an Ultra-Pro-Max AI course package into `useBatchStore` (Dexie/Zustand + Supabase sync)
 * and optionally saves structured lesson notes, master study guide, starter flashcards, and
 * spaced-repetition revision milestones via verified `saveToLocusTools`.
 */
export async function commitUltraProMaxCoursePackage(
  opts: CommitUltraProMaxImportOptions,
): Promise<CommitUltraProMaxImportResult> {
  const { pkg } = opts;
  const wsState = useWorkspaceStore.getState();
  const targetWs =
    opts.workspaceId && wsState.workspaces[opts.workspaceId]
      ? opts.workspaceId
      : wsState.activeWorkspaceId !== 'all' && wsState.workspaces[wsState.activeWorkspaceId]
        ? wsState.activeWorkspaceId
        : (wsState.workspaceOrder[0] ?? 'ws-exam');

  const store = useBatchStore.getState();
  const existingBatch =
    opts.mergeIntoBatchId && store.batches[opts.mergeIntoBatchId]
      ? store.batches[opts.mergeIntoBatchId]
      : undefined;
  const batchId = existingBatch?.id ?? crypto.randomUUID();

  const targetDateIso =
    opts.customTargetExamDate?.trim() ||
    addDaysIso(
      Math.max(
        7,
        Math.ceil((pkg.estimatedTotalHours * 60) / Math.max(15, pkg.recommendedDailyMinutes)),
      ),
    );

  const lectures: Array<{
    studioId: string;
    title: string;
    youtubeId: string | null;
    durationSec: number;
  }> = [];
  const tagsByVideoId: Record<string, LectureTag> = {};
  const lessonNoteEntries: Array<{
    videoId: string;
    moduleTitle: string;
    priority: UltraProMaxModule['examPriority'];
    contentMd: string;
  }> = [];
  const newModules: BatchModule[] = [];

  for (const mod of pkg.modules) {
    const modVideoIds: string[] = [];
    const recallPrompts: string[] = [];

    for (const lesson of mod.lessons) {
      const videoId = crypto.randomUUID();
      modVideoIds.push(videoId);
      const parsedYt = lesson.youtubeUrl ? parseYouTubeInput(lesson.youtubeUrl) : null;
      const youtubeId = parsedYt?.videoId ?? null;
      const durationSec = Math.max(5, lesson.durationMinutes ?? 30) * 60;

      lectures.push({
        studioId: videoId,
        title: lesson.title,
        youtubeId,
        durationSec,
      });

      tagsByVideoId[videoId] = mapPriorityToLectureTag(mod.examPriority);

      if (lesson.quickFeynmanPrompt && recallPrompts.length < 3) {
        recallPrompts.push(lesson.quickFeynmanPrompt);
      }

      if (
        lesson.keyConcepts.length > 0 ||
        lesson.mustKnowFormulas.length > 0 ||
        lesson.commonExamTraps.length > 0 ||
        lesson.quickFeynmanPrompt ||
        lesson.practiceQuestions.length > 0
      ) {
        lessonNoteEntries.push({
          videoId,
          moduleTitle: mod.moduleTitle,
          priority: mod.examPriority,
          contentMd: buildUltraProMaxLessonNoteMarkdown(lesson, mod.moduleTitle),
        });
      }
    }

    for (const lesson of mod.lessons) {
      for (const pq of lesson.practiceQuestions) {
        if (recallPrompts.length >= 3) break;
        recallPrompts.push(`${pq.question} (${pq.difficulty})`);
      }
      if (recallPrompts.length >= 3) break;
    }

    newModules.push({
      id: crypto.randomUUID(),
      title: mod.moduleTitle,
      objective: mod.moduleGoal || undefined,
      summary: `${mod.examPriority} Exam Priority · ~${mod.estimatedMinutes} min`,
      prerequisites: mod.prerequisites,
      recallPrompts: recallPrompts.slice(0, 3),
      videoIds: modVideoIds,
    });
  }

  await store.importBatches(
    targetWs,
    [
      {
        ...(existingBatch ? { appendTo: existingBatch.id } : { studioId: batchId }),
        title: existingBatch ? existingBatch.title : pkg.title,
        channelTitle: pkg.subject || 'LOCUS AI Course',
        lectures,
      },
    ],
    'merge',
  );

  const existingModules = existingBatch?.modules ?? [];
  const mergedModules = [...existingModules, ...newModules];

  useBatchStore.getState().setBatchCurriculum(batchId, {
    ...(existingBatch ? {} : { title: pkg.title }),
    objective: pkg.examWeightageSummary || `${pkg.subject} · ${pkg.targetAudience}`,
    targetDateIso: existingBatch?.target_date ?? targetDateIso,
    modules: mergedModules,
    tagsByVideoId,
  });

  useBatchStore.getState().setBatchGoalAndObjective(batchId, {
    objective: pkg.examWeightageSummary || `${pkg.subject} · ${pkg.targetAudience}`,
    target_date: existingBatch?.target_date ?? targetDateIso,
    difficulty: mapDifficulty(pkg.difficulty),
    description: `${pkg.subject} · ${pkg.targetAudience} · ${pkg.recommendedDailyMinutes} min/day`,
  });

  let lessonNotesSaved = 0;
  for (const entry of lessonNoteEntries) {
    try {
      await useBatchStore.getState().addVideoNote({
        batchId,
        videoId: entry.videoId,
        workspaceIds: [targetWs],
        timestampSec: 0,
        contentMd: entry.contentMd,
        isRevisionFlagged: entry.priority === 'High',
      });
      lessonNotesSaved += 1;
    } catch {
      // Continue saving remaining notes
    }
  }

  let libraryGuideSaved = false;
  if (opts.saveMasterStudyGuide) {
    const guideRes = await saveToLibraryNote({
      title: `${pkg.title} — Study Guide & Formulas`,
      content: buildMasterStudyGuideMarkdown(pkg),
      courseId: batchId,
      tags: ['course-guide', pkg.subject],
      workspaceId: targetWs,
    });
    libraryGuideSaved = guideRes.ok;
  }

  let flashcardsSaved = 0;
  if (opts.importStarterFlashcards && pkg.starterFlashcards.length > 0) {
    const fcRes = await saveToFlashcards({
      deckTitle: `${pkg.title} · Starter Deck`,
      cards: pkg.starterFlashcards,
      courseId: batchId,
      workspaceId: targetWs,
    });
    if (fcRes.ok) {
      flashcardsSaved = fcRes.count;
    }
  }

  let revisionItemsSaved = 0;
  if (opts.autoCreateRevisionItems && pkg.revisionMilestones.length > 0) {
    for (const milestone of pkg.revisionMilestones) {
      const revRes = await saveToRevision({
        topic: `${pkg.title}: ${milestone.topic}`,
        notes: milestone.focusNotes ?? `Day ${milestone.dayOffset} spaced-repetition check`,
        courseId: batchId,
        dueDate: addDaysIso(milestone.dayOffset),
        workspaceId: targetWs,
      });
      if (revRes.ok) {
        revisionItemsSaved += 1;
      }
    }
  }

  const extras: string[] = [];
  if (lessonNotesSaved > 0) extras.push(`${lessonNotesSaved} lesson notes`);
  if (flashcardsSaved > 0) extras.push(`${flashcardsSaved} flashcards`);
  if (revisionItemsSaved > 0) extras.push(`${revisionItemsSaved} revision items`);
  if (libraryGuideSaved) extras.push('Library study guide');

  pushSmartToast(
    `${existingBatch ? `Merged into "${existingBatch.title}"` : `Imported "${pkg.title}"`} (${newModules.length} modules · ${lectures.length} lessons${extras.length ? ` · Saved ${extras.join(', ')}` : ''})`,
    'success',
  );

  return {
    batchId,
    courseTitle: existingBatch?.title ?? pkg.title,
    modulesAdded: newModules.length,
    lessonsAdded: lectures.length,
    lessonNotesSaved,
    flashcardsSaved,
    revisionItemsSaved,
    libraryGuideSaved,
    targetDateIso: existingBatch?.target_date ?? targetDateIso,
  };
}
