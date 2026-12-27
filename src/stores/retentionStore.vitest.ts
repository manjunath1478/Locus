import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  shouldShowNightLumiNudge,
  useRetentionStore,
} from './retentionStore';
import { parseNaturalLanguageTask } from '@/lib/taskQuickParser';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, String(v)),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  };
}

describe('retentionStore & natural-language task parser', () => {
  beforeEach(() => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
    vi.stubGlobal('localStorage', storage);
    useRetentionStore.getState().resetRetentionForTests();
  });

  it('tracks Daily 3-Quest completion, XP Combo Bonus, and milestone badges', () => {
    const store = useRetentionStore.getState();

    // 1. Complete 1 lecture
    const r1 = store.recordStudyActivity({ kind: 'lecture', amount: 1, dateIso: '2026-12-26' });
    expect(r1.xpEarned).toBeGreaterThan(30);
    expect(useRetentionStore.getState().dailyQuests[0]?.completed).toBe(true);
    expect(useRetentionStore.getState().currentStreak).toBe(1);

    // 2. Clear 3 tasks
    store.recordStudyActivity({ kind: 'task', amount: 2, dateIso: '2026-12-26' });
    store.recordStudyActivity({ kind: 'task', amount: 1, dateIso: '2026-12-26' });
    expect(useRetentionStore.getState().dailyQuests[1]?.completed).toBe(true);

    // 3. Finish 25m focus -> completes all 3 quests + triggers combo bonus!
    const r3 = store.recordStudyActivity({ kind: 'focus', amount: 25, dateIso: '2026-12-26' });
    expect(r3.comboJustCompleted).toBe(true);
    expect(useRetentionStore.getState().dailyComboClaimed).toBe(true);
    expect(useRetentionStore.getState().dailyQuests.every((q) => q.completed)).toBe(true);

    // 4. 5 Feynman checks unlock Feynman Scholar badge
    const r4 = store.recordStudyActivity({ kind: 'feynman', amount: 5, dateIso: '2026-12-26' });
    expect(r4.newlyUnlockedBadges).toContain('feynman_scholar');
  });

  it('awards Streak Freezes every 7 active days (capped at 3) and protects missed days automatically', () => {
    const store = useRetentionStore.getState();
    // Initial freezes = 1; study 7 distinct days to earn +1 -> 2 freezes & 7-Day Ignition badge
    const days = [
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
    ];
    for (const d of days) {
      store.recordStudyActivity({ kind: 'task', amount: 1, dateIso: d });
    }
    const after7 = useRetentionStore.getState();
    expect(after7.currentStreak).toBe(7);
    expect(after7.streakFreezes).toBe(2);
    expect(after7.unlockedBadges.ignition_7d).toBe('2026-12-07');

    // Miss 2026-12-08 and return 2026-12-09 -> consumes 1 freeze & keeps streak alive!
    after7.refreshForToday('2026-12-09');
    const recovered = useRetentionStore.getState();
    expect(recovered.currentStreak).toBe(7);
    expect(recovered.streakFreezes).toBe(1);
    expect(recovered.protectedStreakBanner?.savedStreak).toBe(7);
  });

  it('triggers Lumi 9:30 PM night nudge only when >= 21:30 with 0 actions today', () => {
    const night = new Date(2026, 11, 26, 21, 35, 0);
    const afternoon = new Date(2026, 11, 26, 16, 15, 0);

    expect(
      shouldShowNightLumiNudge(
        { dailyActionsCount: 0, currentStreak: 4, dismissedNudgeDate: null },
        afternoon,
      ),
    ).toBe(false);

    expect(
      shouldShowNightLumiNudge(
        { dailyActionsCount: 0, currentStreak: 4, dismissedNudgeDate: null },
        night,
      ),
    ).toBe(true);

    expect(
      shouldShowNightLumiNudge(
        { dailyActionsCount: 1, currentStreak: 4, dismissedNudgeDate: null },
        night,
      ),
    ).toBe(false);
  });

  it('parses natural-language tasks cleanly', () => {
    const refNow = new Date(2026, 11, 21, 10, 0, 0); // Monday Dec 21, 2026
    const parsed = parseNaturalLanguageTask('OS assignment Friday high priority', refNow);
    expect(parsed.title).toBe('OS assignment');
    expect(parsed.priority).toBe('high');
    expect(parsed.dueLabel).toBe('Fri');
    expect(parsed.dueDateIso).toBe('2026-12-25');

    const withTime = parseNaturalLanguageTask('DBMS quiz tomorrow 6pm urgent', refNow);
    expect(withTime.title).toBe('DBMS quiz');
    expect(withTime.priority).toBe('high');
    expect(withTime.dueLabel).toBe('Tomorrow 6pm');
    expect(withTime.dueTimeHHMM).toBe('18:00');
  });

  it('evolves 6 Lumi traits, triggers pity-guaranteed variable discoveries, and tracks Streak Tiers + Semester Seasons', async () => {
    const {
      buildShareableStudyProofCard,
      getLumiPersonalityTitle,
      getSeasonRank,
      getStreakTier,
      shouldShowEthicalWindDown,
    } = await import('./retentionStore');

    const store = useRetentionStore.getState();

    // 4 study actions guarantee at least 1 Lumi Discovery drop via pity counter
    store.recordStudyActivity({ kind: 'focus', amount: 30, dateIso: '2026-12-20' });
    store.recordStudyActivity({ kind: 'lecture', amount: 1, dateIso: '2026-12-21' });
    store.recordStudyActivity({ kind: 'feynman', amount: 2, dateIso: '2026-12-22' });
    store.recordStudyActivity({ kind: 'habit', amount: 1, dateIso: '2026-12-23' });

    const s = useRetentionStore.getState();
    expect(s.discoveries.length).toBeGreaterThanOrEqual(1);
    expect(s.lumiTraits.focus).toBeGreaterThan(12);
    expect(s.lumiTraits.mastery).toBeGreaterThan(10);
    expect(getLumiPersonalityTitle(s.lumiTraits).length).toBeGreaterThan(3);

    // Compounding streak tiers: 4d = Ember, 21d = Obsidian, 90d = Apex
    expect(getStreakTier(4).tier.id).toBe('ember');
    expect(getStreakTier(21).tier.id).toBe('obsidian');
    expect(getStreakTier(90).tier.id).toBe('apex');

    // Season rank progression & rollover preserving lifetime XP
    expect(s.seasonXp).toBeGreaterThan(0);
    expect(getSeasonRank(350).rank.id).toBe('scholar');
    const lifetimeBefore = s.xpTotal;
    s.refreshForToday('2027-01-05'); // rolls into 2027-S1
    const rolled = useRetentionStore.getState();
    expect(rolled.seasonId).toBe('2027-S1');
    expect(rolled.seasonXp).toBe(0);
    expect(rolled.xpTotal).toBe(lifetimeBefore);

    // Study Pod & Shareable Proof Card + Micro-Win + Ethical Wind-Down
    rolled.addPodMember('Aarav', 12, 240);
    const mw = rolled.claimMicroWin('Quick 5m Revision');
    expect(mw.streakLocked).toBeGreaterThanOrEqual(1);
    const afterPod = useRetentionStore.getState();
    expect(afterPod.studyPod.members).toHaveLength(1);
    const proof = buildShareableStudyProofCard(afterPod);
    expect(proof).toContain('LOCUS Study Proof');
    expect(proof).toContain('Lumi Archetype:');

    expect(
      shouldShowEthicalWindDown(
        { dailyComboClaimed: true, dailyActionsCount: 3, dismissedWindDownDate: null },
        new Date(2026, 11, 26, 18, 0, 0),
      ),
    ).toBe(true);
  });

  it('computes Daily Readiness Score, scales quests in Recovery Day mode, and updates Study Profile', async () => {
    const { computeDailyReadinessScore, getDailyStudyPrompt } = await import('./retentionStore');
    const store = useRetentionStore.getState();

    store.updateStudyProfile({ goal: 'placements', dailyBudgetMins: 120, peakWindow: 'morning' });
    const withProfile = useRetentionStore.getState();
    expect(withProfile.studyProfile.goal).toBe('placements');
    expect(withProfile.studyProfile.dailyBudgetMins).toBe(120);

    const prompt = getDailyStudyPrompt('2026-12-27', 'placements');
    expect(prompt.length).toBeGreaterThan(10);

    const readinessBefore = computeDailyReadinessScore(withProfile, { dueRevisions: 2, openTasks: 3 });
    expect(readinessBefore.score).toBeGreaterThanOrEqual(42);
    expect(readinessBefore.score).toBeLessThanOrEqual(100);

    // Activate Strava-style Recovery Day -> focus quest target scales from 25m to 5m
    const enabled = withProfile.toggleRecoveryDay('2026-12-27');
    expect(enabled).toBe(true);
    const inRecovery = useRetentionStore.getState();
    expect(inRecovery.dailyQuests.find((q) => q.id === 'quest_focus')?.target).toBe(5);
    expect(inRecovery.dailyQuests.find((q) => q.id === 'quest_tasks')?.target).toBe(1);
    expect(computeDailyReadinessScore(inRecovery).label).toBe('Recovery Mode');
  });
});
