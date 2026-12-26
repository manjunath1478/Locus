import { describe, expect, it } from 'vitest';
import {
  computeBatchifyLearningAnalytics,
  computeCourseMilestones,
  deriveLessonUpNextQueue,
  type BatchModule,
} from '@/lib/batchifyEngine';

describe('Phase 1 Personalized Learning Engine', () => {
  it('derives lesson-level Up Next items even when the learner only has one course', () => {
    const batch = {
      id: 'b-1',
      title: 'Algorithms Core',
      thumbnail_url: null,
      modules: [
        { id: 'm-1', title: 'Foundations', videoIds: ['v-1', 'v-2', 'v-3', 'v-4'] },
      ],
    };
    const videos = [
      { id: 'v-1', batch_id: 'b-1', title: 'Intro', position: 0, duration_sec: 600, last_watched_sec: 120, is_completed: false },
      { id: 'v-2', batch_id: 'b-1', title: 'Skipped Optional', position: 1, duration_sec: 600, last_watched_sec: 0, is_completed: false, skipped: true },
      { id: 'v-3', batch_id: 'b-1', title: 'Recursion', position: 2, duration_sec: 900, last_watched_sec: 0, is_completed: false },
      { id: 'v-4', batch_id: 'b-1', title: 'Divide & Conquer', position: 3, duration_sec: 1200, last_watched_sec: 0, is_completed: false },
    ];

    const queue = deriveLessonUpNextQueue({
      batches: [batch],
      videosByBatch: { 'b-1': videos },
      heroBatchId: 'b-1',
      heroResumeVideoId: 'v-1',
      limit: 4,
    });

    expect(queue.map((q) => q.video.id)).toEqual(['v-3', 'v-4']);
    expect(queue[0]?.moduleTitle).toBe('Foundations');
    expect(queue[0]?.reason).toBe('next-in-course');
  });

  it('computes honest module milestones and never auto-marks modules mastered', () => {
    const modules: BatchModule[] = [
      {
        id: 'm-1',
        title: 'Linear Algebra',
        objective: 'Master vectors & span',
        prerequisites: ['High school algebra'],
        recallPrompts: ['Define linear independence'],
        videoIds: ['v-1', 'v-2'],
        mastered: false,
      },
      {
        id: 'm-2',
        title: 'Eigenvalues',
        recallPrompts: ['What is an eigenvector?'],
        videoIds: ['v-3'],
        mastered: true,
      },
    ];

    const videos = [
      { id: 'v-1', duration_sec: 600, last_watched_sec: 600, is_completed: true, tag: 'core' as const, linked_material_id: 'pdf-1' },
      { id: 'v-2', duration_sec: 600, last_watched_sec: 600, is_completed: true, tag: 'exam-high-yield' as const },
      { id: 'v-3', duration_sec: 900, last_watched_sec: 900, is_completed: true, tag: 'code-lab' as const },
    ];

    // Recall confidence 3/5 -> not yet ready for mastery, and mastered stays false
    const lowConfReport = computeCourseMilestones({
      batchId: 'b-1',
      modules,
      videos,
      microRecallByModule: {
        'b-1:m-1': { answer: 'No vector is a combination of others', confidence: 3 },
      },
    });

    expect(lowConfReport.modules[0]?.isReadyForMastery).toBe(false);
    expect(lowConfReport.modules[0]?.mastered).toBe(false);
    expect(lowConfReport.modules[0]?.linkedResourceCount).toBe(1);
    expect(lowConfReport.modules[0]?.highYieldCount).toBe(1);
    expect(lowConfReport.confirmedMasteredModules).toBe(1);

    // Recall confidence 4/5 -> ready for explicit confirmation, still NOT auto-mastered
    const highConfReport = computeCourseMilestones({
      batchId: 'b-1',
      modules,
      videos,
      microRecallByModule: {
        'b-1:m-1': { answer: 'No vector is a linear combination of others', confidence: 4 },
      },
    });
    expect(highConfReport.modules[0]?.isReadyForMastery).toBe(true);
    expect(highConfReport.modules[0]?.mastered).toBe(false);
  });

  it('separates genuine watched video minutes from coding practice minutes and explains priority', () => {
    const analytics = computeBatchifyLearningAnalytics({
      batches: [
        {
          id: 'b-1',
          title: 'DSA Mastery',
          target_date: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10),
          modules: [
            { id: 'm-1', title: 'Graphs', recallPrompts: [], videoIds: ['v-1', 'v-2'], mastered: true },
          ],
        },
      ],
      videosByBatch: {
        'b-1': [
          { id: 'v-1', duration_sec: 1800, last_watched_sec: 1800, watched_seconds: 1800, is_completed: true },
          { id: 'v-2', duration_sec: 1800, last_watched_sec: 600, watched_seconds: 600, is_completed: false },
        ],
      },
      microRecallByModule: {
        'b-1:m-1': { answer: 'BFS uses queue, DFS uses stack', confidence: 5 },
      },
      revisionQueue: [
        { deep_link: '/batches/b-1?v=v-1&t=120', is_resolved: false, next_review_at: null },
      ],
      codingPracticeByBatch: {
        'b-1': 900, // 15 genuine coding minutes
      },
      scheduleBlocks: [
        { sourceType: 'batchify', sourceBatchId: 'b-1' },
        { sourceType: 'manual', sourceBatchId: null },
      ],
      heroBatchId: 'b-1',
    });

    expect(analytics.totalWatchedVideoMins).toBe(40);
    expect(analytics.totalCodingPracticeMins).toBe(15);
    expect(analytics.completedRecalls).toBe(1);
    expect(analytics.avgRecallConfidence).toBe(5);
    expect(analytics.confirmedMasteredModules).toBe(1);
    expect(analytics.dueRevisionCount).toBe(1);
    expect(analytics.plannedBatchSessionsCount).toBe(1);
    expect(analytics.recommendation?.rationale).toContain('1/2 lectures done');
    expect(analytics.recommendation?.rationale).toContain('1 due revision item');
  });
});
