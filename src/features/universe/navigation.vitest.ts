import { describe, expect, it } from 'vitest';
import { activeNavigationPath, destinations, mobileItems } from '@/components/layout/navigation';
import {
  classifyRouteUniverse,
  getGuardRedirectPath,
  isBatchifyPath,
} from '@/features/universe/universeUtils';
import {
  GLOBAL_SCRATCHPAD_BATCH_ID,
  resolveGlobalCodeStudioTarget,
} from '@/lib/codeStudioPersistence';

describe('Workspace navigation and Code Studio restoration', () => {
  it('classifies Planner, Habits, and Revision as shared routes allowed in Batchify', () => {
    for (const path of ['/planner', '/habits', '/revision', '/library', '/tools', '/ai-studio']) {
      expect(classifyRouteUniverse(path)).toBe('shared');
      expect(getGuardRedirectPath('batchify', path)).toBeNull();
      expect(getGuardRedirectPath('studyvibe', path)).toBeNull();
    }
  });

  it('classifies /code-studio and /batches/:id/roadmap as Batchify routes', () => {
    expect(isBatchifyPath('/code-studio')).toBe(true);
    expect(isBatchifyPath('/batches/b-1/roadmap')).toBe(true);
    expect(isBatchifyPath('/batches/b-1/studio')).toBe(true);
    expect(classifyRouteUniverse('/code-studio')).toBe('batchify');
    expect(classifyRouteUniverse('/batches/b-1/roadmap')).toBe('batchify');
  });

  it('places four destinations before the mobile directory', () => {
    expect(mobileItems.map(item => item.to)).toEqual(['/', '/tasks', '/focus', '/library']);
  });

  it('keeps nested course and settings routes associated with their navigation items', () => {
    for (const [path, item] of [
      ['/batches/course/studio', '/code-studio'], ['/batches/course/roadmap', '/batches'],
      ['/themes/create', '/settings'], ['/study-mode', '/study'],
    ]) {
      expect(activeNavigationPath(path)).toBe(item);
      expect(destinations.some(entry => entry.to === item)).toBe(true);
    }
  });

  it('auto-restores last active Code Studio workspace without forcing a blocking picker', () => {
    const restored = resolveGlobalCodeStudioTarget(
      ['course-1', 'course-2'],
      { batchId: 'course-2', videoId: 'vid-9', updatedAt: '2026-01-01T00:00:00Z' },
    );
    expect(restored).toEqual({
      batchId: 'course-2',
      isScratchpad: false,
      videoId: 'vid-9',
    });

    const explicit = resolveGlobalCodeStudioTarget(
      ['course-1', 'course-2'],
      { batchId: 'course-2', videoId: 'vid-9', updatedAt: '2026-01-01T00:00:00Z' },
      'course-1',
    );
    expect(explicit.batchId).toBe('course-1');

    const fallbackScratchpad = resolveGlobalCodeStudioTarget([], null);
    expect(fallbackScratchpad).toEqual({
      batchId: GLOBAL_SCRATCHPAD_BATCH_ID,
      isScratchpad: true,
      videoId: null,
    });
  });
});
