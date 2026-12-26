import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computeWeeklyWrappedSummary } from '@/components/analytics/WeeklyStudyWrappedCard';
import { LOCUS_SPOTLIGHT_STOPS } from '@/components/tour/LocusInteractiveTour';
import { hashSubjectToken, useSubjectColorStore } from '@/lib/subjectColorDna';
import { useRetentionStore } from './retentionStore';
import {
  getLegendaryUnlockStatus,
  LUMI_25_AVATARS,
  LUMI_6_AURAS,
  LUMI_7_ACCESSORIES,
  resolveBaselineLumiState,
  resolveEvolutionStage,
  useLumiPresenceStore,
} from './useLumiPresenceStore';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, String(v)),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  };
}

describe('Prompt D & E: Living Lumi 25 Avatars, Event Bus, Subject DNA & Weekly Wrapped', () => {
  beforeEach(() => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage: storage,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    });
    vi.stubGlobal('localStorage', storage);
    useRetentionStore.getState().resetRetentionForTests();
    useLumiPresenceStore.getState().resetForTests();
  });

  it('ships exact 25 native avatars (20 unlocked day 1 + 5 legendary), 7+1 accessories, and 6 auras', () => {
    expect(LUMI_25_AVATARS).toHaveLength(25);
    const unlockedCount = LUMI_25_AVATARS.filter((a) => !a.legendaryRequirement).length;
    const legendaryCount = LUMI_25_AVATARS.filter((a) => Boolean(a.legendaryRequirement)).length;
    expect(unlockedCount).toBe(20);
    expect(legendaryCount).toBe(5);
    expect(LUMI_7_ACCESSORIES).toHaveLength(8); // None + 7 accessories
    expect(LUMI_6_AURAS).toHaveLength(6);
  });

  it('computes Evolution Stage thresholds and Legendary avatar unlock progress accurately', () => {
    expect(resolveEvolutionStage(0).stage).toBe('Spark');
    expect(resolveEvolutionStage(500).stage).toBe('Orbit');
    expect(resolveEvolutionStage(2500).stage).toBe('Nova');
    expect(resolveEvolutionStage(6500).stage).toBe('Astral');
    expect(resolveEvolutionStage(12000).stage).toBe('Sovereign');

    const phoenix = LUMI_25_AVATARS.find((a) => a.id === 'phoenix-ember')!;
    const polymath = LUMI_25_AVATARS.find((a) => a.id === 'polymath-prism')!;

    expect(
      getLegendaryUnlockStatus(phoenix, { streak: 4, focusMinutes: 0, moduleCrownsCount: 0, xpTotal: 0 }),
    ).toMatchObject({ unlocked: false, current: 4, target: 7 });

    expect(
      getLegendaryUnlockStatus(phoenix, { streak: 7, focusMinutes: 0, moduleCrownsCount: 0, xpTotal: 0 }).unlocked,
    ).toBe(true);

    useLumiPresenceStore.getState().incrementModuleCrowns(5);
    expect(
      getLegendaryUnlockStatus(polymath, {
        streak: 1,
        focusMinutes: 60,
        moduleCrownsCount: useLumiPresenceStore.getState().moduleCrownsCount,
        xpTotal: 500,
      }).unlocked,
    ).toBe(true);
  });

  it('resolves baseline Lumi state priority and music telemetry', () => {
    expect(
      resolveBaselineLumiState({
        aiState: 'ai_speaking',
        focusState: 'deep_focus',
        isMusicPlaying: true,
        hasStreakFreezeActiveToday: true,
        todayFocusMinutes: 30,
        hour: 14,
      }),
    ).toBe('ai_speaking');

    expect(
      resolveBaselineLumiState({
        isMusicPlaying: true,
        hasStreakFreezeActiveToday: true,
        todayFocusMinutes: 30,
        hour: 14,
      }),
    ).toBe('music_vibe');

    expect(
      resolveBaselineLumiState({
        isMusicPlaying: false,
        hasStreakFreezeActiveToday: false,
        todayFocusMinutes: 0,
        hour: 23,
      }),
    ).toBe('late_night');

    useLumiPresenceStore.getState().setMusicTelemetry(true, 'beat', 0.72);
    expect(useLumiPresenceStore.getState().activeEvent).toBe('music_vibe');
    expect(useLumiPresenceStore.getState().audioEnergy).toBeCloseTo(0.72);
  });

  it('awards +50 XP once when Spotlight Tour (6 stops) completes and computes Weekly Wrapped + Subject DNA', () => {
    expect(LOCUS_SPOTLIGHT_STOPS).toHaveLength(6);

    const first = useLumiPresenceStore.getState().markTourCompleted();
    expect(first.awardedXp).toBe(50);
    expect(useRetentionStore.getState().xpTotal).toBe(50);
    expect(useLumiPresenceStore.getState().explorerBadgeUnlocked).toBe(true);

    const second = useLumiPresenceStore.getState().markTourCompleted();
    expect(second.awardedXp).toBe(0);

    // Subject Color DNA determinism + override
    const t1 = hashSubjectToken('Linear Algebra');
    expect(hashSubjectToken('Linear Algebra')).toBe(t1);
    useSubjectColorStore.getState().setSubjectColor('Linear Algebra', 'emerald');
    expect(useSubjectColorStore.getState().getPaletteForSubject('Linear Algebra').id).toBe('emerald');

    // Weekly Study Wrapped aggregation
    const now = new Date(2026, 11, 26, 22, 30, 0).getTime();
    const wrapped = computeWeeklyWrappedSummary({
      focusSessions: [
        {
          id: 'fs-1',
          user_id: 'u1',
          workspace_id: 'ws-dl',
          batch_id: null,
          mode: 'pomodoro',
          duration_mins: 60,
          actual_seconds: 3600,
          completed_fully: true,
          completed_at: new Date(2026, 11, 25, 22, 15, 0).toISOString(),
          created_at: new Date(2026, 11, 25, 22, 15, 0).toISOString(),
          updated_at: new Date(2026, 11, 25, 22, 15, 0).toISOString(),
        },
      ],
      workspaces: { 'ws-dl': { name: 'Digital Logic' } },
      streakDays: 7,
      lecturesCompleted: 12,
      flashcardsReviewed: 40,
      avatarName: 'Phoenix Ember',
      stageName: 'Orbit',
      now,
    });

    expect(wrapped.focusHours).toBe(1);
    expect(wrapped.topSubject).toBe('Digital Logic');
    expect(wrapped.peakPersona).toContain('Night Owl');
  });
});
