import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Activity,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Flame,
  HeartPulse,
  Moon,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AppleCard } from '@/components/ui/apple';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { triggerTactileFeedback } from '@/lib/tactileFeedback';
import {
  buildShareableStudyProofCard,
  computeDailyReadinessScore,
  getBadgeMetricValue,
  getCurrentSemesterSeason,
  getDailyStudyPrompt,
  getLumiPersonalityTitle,
  getSeasonRank,
  getStreakTier,
  LUMI_TRAIT_META,
  MILESTONE_BADGES,
  shouldShowEthicalWindDown,
  shouldShowNightLumiNudge,
  STUDY_GOAL_LABELS,
  useRetentionStore,
  type PeakStudyWindow,
  type StudyGoalId,
} from '@/stores/retentionStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { cn } from '@/lib/utils';

export function MilestoneBadgesShelf({ compact = false }: { compact?: boolean }) {
  const longestStreak = useRetentionStore((s) => s.longestStreak);
  const currentStreak = useRetentionStore((s) => s.currentStreak);
  const stats = useRetentionStore((s) => s.stats);
  const unlockedBadges = useRetentionStore((s) => s.unlockedBadges);

  const unlockedCount = MILESTONE_BADGES.filter((b) => Boolean(unlockedBadges[b.id])).length;

  return (
    <div data-testid="milestone-badges-shelf" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Award className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Milestone Badges</span>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
          {unlockedCount} / {MILESTONE_BADGES.length} unlocked
        </span>
      </div>

      <div
        className={cn(
          'grid gap-2.5',
          compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
        )}
      >
        {MILESTONE_BADGES.map((badge) => {
          const unlockedIso = unlockedBadges[badge.id];
          const val = getBadgeMetricValue(badge, { longestStreak, currentStreak, stats });
          const pct = Math.min(100, Math.round((val / badge.target) * 100));

          return (
            <div
              key={badge.id}
              data-testid={`milestone-badge-${badge.id}`}
              className={cn(
                'relative flex flex-col justify-between rounded-locus-md border p-3 transition',
                unlockedIso
                  ? 'border-[var(--accent-border)] bg-[var(--bg-surface)] shadow-sm'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/55 opacity-80',
              )}
            >
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-white shadow-inner',
                    unlockedIso
                      ? badge.accentGradient
                      : 'from-stone-300 to-stone-400 [[data-mode=extra-dark]_&]:from-zinc-700 [[data-mode=extra-dark]_&]:to-zinc-800',
                  )}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
                    <path
                      d="M12 2.5L14.8 8.1L21 9L16.5 13.4L17.6 19.5L12 16.6L6.4 19.5L7.5 13.4L3 9L9.2 8.1L12 2.5Z"
                      fill="currentColor"
                      opacity={unlockedIso ? 0.95 : 0.45}
                    />
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {badge.title}
                  </p>
                  <p className="truncate text-[10px] tabular-nums text-[var(--text-muted)]">
                    {unlockedIso ? `Unlocked ${unlockedIso}` : `${Math.min(val, badge.target)} / ${badge.target}`}
                  </p>
                </div>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    unlockedIso ? 'bg-emerald-500' : 'bg-[var(--accent-primary)]/70',
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type DrawerTab = 'lumi' | 'pod' | 'profile' | 'badges';

export function RetentionShowcaseCard({
  dueRevisions = 0,
  openTasks = 0,
}: {
  dueRevisions?: number;
  openTasks?: number;
}) {
  const currentStreak = useRetentionStore((s) => s.currentStreak);
  const streakFreezes = useRetentionStore((s) => s.streakFreezes);
  const xpTotal = useRetentionStore((s) => s.xpTotal);
  const seasonXp = useRetentionStore((s) => s.seasonXp);
  const dailyDate = useRetentionStore((s) => s.dailyDate);
  const dailyActionsCount = useRetentionStore((s) => s.dailyActionsCount);
  const dailyQuests = useRetentionStore((s) => s.dailyQuests);
  const dailyComboClaimed = useRetentionStore((s) => s.dailyComboClaimed);
  const stats = useRetentionStore((s) => s.stats);
  const lumiTraits = useRetentionStore((s) => s.lumiTraits);
  const discoveries = useRetentionStore((s) => s.discoveries);
  const latestDiscovery = useRetentionStore((s) => s.latestDiscovery);
  const actionsSinceLastDrop = useRetentionStore((s) => s.actionsSinceLastDrop);
  const studyPod = useRetentionStore((s) => s.studyPod);
  const studyProfile = useRetentionStore((s) => s.studyProfile);
  const recoveryDayDate = useRetentionStore((s) => s.recoveryDayDate);
  const protectedStreakBanner = useRetentionStore((s) => s.protectedStreakBanner);
  const dismissedNudgeDate = useRetentionStore((s) => s.dismissedNudgeDate);
  const dismissedWindDownDate = useRetentionStore((s) => s.dismissedWindDownDate);

  const claimMicroWin = useRetentionStore((s) => s.claimMicroWin);
  const toggleRecoveryDay = useRetentionStore((s) => s.toggleRecoveryDay);
  const updateStudyProfile = useRetentionStore((s) => s.updateStudyProfile);
  const dismissProtectedBanner = useRetentionStore((s) => s.dismissProtectedBanner);
  const dismissNightNudge = useRetentionStore((s) => s.dismissNightNudge);
  const dismissLatestDiscovery = useRetentionStore((s) => s.dismissLatestDiscovery);
  const dismissWindDownBanner = useRetentionStore((s) => s.dismissWindDownBanner);
  const addPodMember = useRetentionStore((s) => s.addPodMember);
  const removePodMember = useRetentionStore((s) => s.removePodMember);

  const setDailyGoalMins = useThemeStore((s) => s.setDailyGoalMins);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DrawerTab>('lumi');
  const [buddyName, setBuddyName] = useState('');
  const [buddyStreak, setBuddyStreak] = useState('5');
  const [copiedProof, setCopiedProof] = useState(false);

  const isRecoveryToday = recoveryDayDate === dailyDate;
  const completedQuests = dailyQuests.filter((q) => q.completed).length;
  const comboRatio = completedQuests / Math.max(1, dailyQuests.length);
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;

  const { tier, nextTier, daysToNextTier } = getStreakTier(currentStreak);
  const season = getCurrentSemesterSeason();
  const { rank, nextRank, xpToNextRank, progressPct: seasonPct } = getSeasonRank(seasonXp);
  const lumiArchetype = getLumiPersonalityTitle(lumiTraits);

  const readiness = computeDailyReadinessScore(
    {
      currentStreak,
      dailyActionsCount,
      dailyComboClaimed,
      recoveryDayDate,
      dailyDate,
      studyProfile,
    },
    { dueRevisions, openTasks },
  );
  const dailyPrompt = getDailyStudyPrompt(dailyDate, studyProfile.goal);

  const showNightNudge = shouldShowNightLumiNudge({
    dailyActionsCount,
    currentStreak,
    dismissedNudgeDate,
  });

  const showWindDown = shouldShowEthicalWindDown({
    dailyComboClaimed,
    dailyActionsCount,
    dismissedWindDownDate,
  });

  const podLeaderboard = [
    {
      id: '__self__',
      name: 'You',
      streak: currentStreak,
      weeklyMinutes: stats.focusMinutes,
      isSelf: true,
    },
    ...studyPod.members.map((m) => ({ ...m, isSelf: false })),
  ].sort((a, b) => b.streak - a.streak || b.weeklyMinutes - a.weeklyMinutes);

  const handleCopyProof = () => {
    const text = buildShareableStudyProofCard({
      currentStreak,
      xpTotal,
      seasonXp,
      dailyQuests,
      lumiTraits,
      stats,
      studyPod,
    });
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).catch(() => undefined);
    }
    triggerTactileFeedback('tap');
    setCopiedProof(true);
    window.setTimeout(() => setCopiedProof(false), 2000);
  };

  const handleAddBuddy = (e: FormEvent) => {
    e.preventDefault();
    if (!buddyName.trim()) return;
    addPodMember(buddyName.trim(), Number(buddyStreak) || 1, 90);
    triggerTactileFeedback('tap');
    setBuddyName('');
    setBuddyStreak('5');
  };

  return (
    <AppleCard
      surface="glass"
      padding="md"
      data-testid="retention-showcase-card"
      className="space-y-4"
    >
      {/* Protected Streak Celebration Banner */}
      {protectedStreakBanner ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 px-3.5 py-2 text-xs text-[var(--text-primary)]"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>
              <strong>Your {protectedStreakBanner.savedStreak}-day streak held.</strong>{' '}
              A Freeze shield stepped in automatically ({protectedStreakBanner.freezesUsed} used).
            </span>
          </div>
          <button
            type="button"
            onClick={dismissProtectedBanner}
            aria-label="Dismiss freeze protection banner"
            className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Variable-Ratio Lumi Discovery Drop Banner */}
      {latestDiscovery ? (
        <div
          role="status"
          data-testid="lumi-discovery-banner"
          className="flex items-center justify-between gap-3 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)]/55 px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <strong className="truncate">Lumi Discovery: {latestDiscovery.title}</strong>
                <span className="rounded-full border border-[var(--accent-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--accent-primary)]">
                  {latestDiscovery.rarity} · +{latestDiscovery.bonusXp} XP
                  {latestDiscovery.grantedFreeze ? ' · +1 Freeze' : ''}
                </span>
              </div>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                {latestDiscovery.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissLatestDiscovery}
            aria-label="Dismiss discovery banner"
            className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Ethical Wind-Down Celebration (Healthy Stopping Cue) */}
      {showWindDown ? (
        <div
          role="status"
          data-testid="ethical-winddown-banner"
          className="flex items-center justify-between gap-3 rounded-locus-sm border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-[var(--text-primary)]"
        >
          <div className="flex items-center gap-2">
            <Moon className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
            <span>
              <strong>You hit today&apos;s mark.</strong> Close the tabs, rest well, and pick up fresh tomorrow.
            </span>
          </div>
          <button
            type="button"
            onClick={dismissWindDownBanner}
            aria-label="Dismiss wind-down banner"
            className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Oura-Style Daily Study Readiness Strip + Bevel Coach Line + Recovery Day Toggle */}
      <div
        data-testid="daily-readiness-strip"
        className="space-y-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/65 px-3 py-2 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)] shadow-sm">
              <Activity className="h-3 w-3 text-emerald-500" aria-hidden="true" />
              Readiness <RollingNumber value={readiness.score} />
            </span>
            <span className="truncate text-[11px] text-[var(--text-secondary)]" title={dailyPrompt}>
              <strong className="font-semibold text-[var(--text-primary)]">{readiness.label}:</strong>{' '}
              {dailyPrompt}
            </span>
          </div>
        <button
          type="button"
          data-testid="recovery-day-toggle"
          aria-pressed={isRecoveryToday}
          onClick={() => {
            toggleRecoveryDay();
            triggerTactileFeedback('tap');
          }}
          className={cn(
            'inline-flex min-h-[28px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition',
            isRecoveryToday
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-300'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          <HeartPulse className="h-3 w-3" aria-hidden="true" />
          <span>{isRecoveryToday ? 'Recovery Day On' : 'Recovery Day'}</span>
        </button>
        </div>
        <p data-testid="readiness-coach-line" className="text-[11px] text-[var(--text-muted)]">
          {readiness.advice}
        </p>
      </div>

      {/* Top Strip: Streak Flame + Compounding Tier + Semester Season + Daily 3-Quest Ring */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
        {/* Streak, Tier, Season & Freezes */}
        <div className="flex items-center gap-3.5 md:col-span-5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)]/55">
            <Flame
              className={cn(
                'h-7 w-7 transition-transform',
                currentStreak > 0
                  ? 'text-[var(--accent-primary)]'
                  : 'text-[var(--text-muted)]',
              )}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                <RollingNumber value={currentStreak} suffix="d" />
              </span>
              <span
                data-testid="streak-tier-badge"
                className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]"
              >
                {tier.label}
                {nextTier ? ` · ${daysToNextTier}d to ${nextTier.label}` : ' · Max Tier'}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]">
                <ShieldCheck className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                {streakFreezes}/3 Freezes
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                <RollingNumber value={xpTotal} suffix=" XP" />
              </span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="season-rank-pill"
                className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]"
              >
                <Trophy className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                {season.label} · {rank.label}
              </span>
            </div>
          </div>
        </div>

        {/* Daily 3-Quest Micro-Goals & XP Combo Ring */}
        <div className="flex items-center gap-4 md:col-span-7">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
            <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden="true">
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="5"
              />
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke={dailyComboClaimed ? '#10B981' : 'var(--accent-primary)'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringCircumference * (1 - comboRatio)}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {completedQuests}/3
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            {dailyQuests.map((quest) => {
              const pct = Math.min(100, Math.round((quest.progress / quest.target) * 100));
              return (
                <div key={quest.id} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={cn(
                        'flex items-center gap-1.5 truncate font-medium',
                        quest.completed
                          ? 'text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400'
                          : 'text-[var(--text-primary)]',
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          quest.completed ? 'opacity-100' : 'opacity-35',
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate">{quest.title}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {quest.progress}/{quest.target} · +{quest.xpReward} XP
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        quest.completed ? 'bg-emerald-500' : 'bg-[var(--accent-primary)]',
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Gentle non-blocking Lumi Mascot 9:30 PM Streak Saver Nudge */}
      {showNightNudge ? (
        <div
          data-testid="lumi-night-nudge"
          className="flex flex-wrap items-center justify-between gap-3 rounded-locus-sm border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs"
        >
          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            <span>
              <strong>Lumi:</strong> Five quiet minutes tonight keeps your streak alive — no full session needed.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/focus"
              className="locus-accent-btn inline-flex min-h-[30px] items-center rounded-locus-sm px-3 text-[11px] font-semibold whitespace-nowrap"
            >
              Start 5m Win
            </Link>
            <button
              type="button"
              onClick={() => {
                claimMicroWin('Quick Night Review');
                triggerTactileFeedback('success');
              }}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-locus-sm border border-amber-500/35 bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Zap className="h-3 w-3 text-amber-500" aria-hidden="true" />
              1-Tap Micro-Win
            </button>
            <button
              type="button"
              onClick={dismissNightNudge}
              className="rounded-locus-sm px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Later
            </button>
          </div>
        </div>
      ) : null}

      {/* Collapsible 4-Tab Behavioral Hub: Lumi & Drops | Study Pod | Profile | Badges */}
      <div className="border-t border-[var(--border-subtle)] pt-2.5">
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          aria-expanded={drawerOpen}
          data-testid="retention-hub-toggle"
          className="flex min-h-[34px] w-full items-center justify-between rounded-locus-sm py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <span className="truncate">
              Lumi ({lumiArchetype}) · {STUDY_GOAL_LABELS[studyProfile.goal]} · Pod &amp; Badges
            </span>
          </span>
          <ChevronDown
            className={cn('h-3.5 w-3.5 shrink-0 transition-transform', drawerOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>

        {drawerOpen ? (
          <div className="mt-3 space-y-3.5">
            {/* Compact Tab Bar */}
            <div className="flex flex-wrap items-center gap-1 rounded-locus-sm bg-[var(--bg-pill-track)] p-1">
              {(
                [
                  { id: 'lumi', label: 'Lumi & Drops', icon: Sparkles },
                  { id: 'pod', label: 'Study Pod', icon: Users },
                  { id: 'profile', label: 'Profile', icon: SlidersHorizontal },
                  { id: 'badges', label: 'Badges', icon: Award },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    triggerTactileFeedback('tap');
                  }}
                  data-testid={`retention-tab-${id}`}
                  className={cn(
                    'inline-flex flex-1 min-h-[30px] items-center justify-center gap-1.5 rounded-locus-xs px-2 text-[11px] font-semibold transition',
                    activeTab === id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            {/* Tab 1: Evolving 6-Trait Lumi + Variable Discoveries + Season Progress */}
            {activeTab === 'lumi' ? (
              <div data-testid="lumi-traits-panel" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Lumi Archetype: {lumiArchetype}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {season.label} Season: {seasonXp} XP{' '}
                      {nextRank ? `(${xpToNextRank} XP to ${nextRank.label})` : '(Max Season Rank)'}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--accent-primary)]">
                    Next drop: {Math.min(4, actionsSinceLastDrop)}/4 actions
                  </span>
                </div>

                {/* Season Progress Bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-500"
                    style={{ width: `${seasonPct}%` }}
                  />
                </div>

                {/* 6 Evolving Lumi Trait Bars */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {LUMI_TRAIT_META.map((trait) => {
                    const val = lumiTraits[trait.key] ?? 0;
                    return (
                      <div
                        key={trait.key}
                        className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-[var(--text-primary)]">
                            {trait.label}
                          </span>
                          <span className="font-mono tabular-nums text-[var(--text-muted)]">
                            {val}/100
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                          <div
                            className={cn('h-full rounded-full transition-all duration-500', trait.colorClass)}
                            style={{ width: `${val}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Recent Discoveries Shelf */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Recent Lumi Discoveries ({discoveries.length})
                  </p>
                  {discoveries.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Complete study actions to trigger surprise Lumi Discoveries every few sessions.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {discoveries.slice(0, 4).map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/60 px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="truncate font-medium text-[var(--text-primary)]">
                            ✦ {d.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-[var(--accent-primary)]">
                            +{d.bonusXp} XP
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {/* Tab 2: Offline-First Study Pod & 1-Tap Shareable Study Proof Card */}
            {activeTab === 'pod' ? (
              <div data-testid="study-pod-panel" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {studyPod.podName}
                    </p>
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">
                      Pod Code: {studyPod.inviteCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyProof}
                    data-testid="copy-study-proof-btn"
                    className="locus-accent-btn inline-flex min-h-[30px] items-center gap-1.5 rounded-locus-sm px-3 text-[11px] font-semibold"
                  >
                    {copiedProof ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Copied Proof Card
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Share Proof Card
                      </>
                    )}
                  </button>
                </div>

                {/* Pod Leaderboard */}
                <div className="space-y-1.5">
                  {podLeaderboard.map((member, index) => (
                    <div
                      key={member.id}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-locus-sm border px-3 py-2 text-xs',
                        member.isSelf
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/40'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] font-semibold text-[var(--text-muted)] w-5">
                          #{index + 1}
                        </span>
                        <span className="truncate font-semibold text-[var(--text-primary)]">
                          {member.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                          {member.streak}d
                        </span>
                        <span>{member.weeklyMinutes}m</span>
                        {!member.isSelf ? (
                          <button
                            type="button"
                            onClick={() => removePodMember(member.id)}
                            aria-label={`Remove ${member.name}`}
                            className="text-[var(--text-muted)] hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Study Buddy Form */}
                <form onSubmit={handleAddBuddy} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={buddyName}
                    onChange={(e) => setBuddyName(e.target.value)}
                    placeholder="Add study buddy name..."
                    className="min-h-[34px] flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={buddyStreak}
                    onChange={(e) => setBuddyStreak(e.target.value)}
                    aria-label="Buddy streak days"
                    className="min-h-[34px] w-16 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add
                  </button>
                </form>
              </div>
            ) : null}

            {/* Tab 3: 30-Second Study Profile Personalization */}
            {activeTab === 'profile' ? (
              <div data-testid="study-profile-panel" className="space-y-3 text-xs">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Primary Study Focus
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {(Object.keys(STUDY_GOAL_LABELS) as StudyGoalId[]).map((goalId) => {
                      const active = studyProfile.goal === goalId;
                      return (
                        <button
                          key={goalId}
                          type="button"
                          onClick={() => {
                            updateStudyProfile({ goal: goalId });
                            triggerTactileFeedback('tap');
                          }}
                          className={cn(
                            'rounded-locus-sm border px-2.5 py-2 text-[11px] font-semibold transition',
                            active
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          {STUDY_GOAL_LABELS[goalId]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Daily Focus Budget (syncs Focus Ring)
                    </p>
                    <div className="flex gap-1.5">
                      {([30, 60, 120] as const).map((mins) => {
                        const active = studyProfile.dailyBudgetMins === mins;
                        return (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => {
                              updateStudyProfile({ dailyBudgetMins: mins });
                              setDailyGoalMins(mins);
                              triggerTactileFeedback('tap');
                            }}
                            className={cn(
                              'flex-1 rounded-locus-sm border py-1.5 font-mono text-[11px] font-semibold transition',
                              active
                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                            )}
                          >
                            {mins}m/day
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Peak Study Window
                    </p>
                    <div className="flex gap-1.5">
                      {(['morning', 'afternoon', 'night'] as PeakStudyWindow[]).map((win) => {
                        const active = studyProfile.peakWindow === win;
                        return (
                          <button
                            key={win}
                            type="button"
                            onClick={() => {
                              updateStudyProfile({ peakWindow: win });
                              triggerTactileFeedback('tap');
                            }}
                            className={cn(
                              'flex-1 rounded-locus-sm border py-1.5 text-[11px] font-semibold capitalize transition',
                              active
                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                            )}
                          >
                            {win}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Tab 4: Milestone Badges */}
            {activeTab === 'badges' ? <MilestoneBadgesShelf compact /> : null}
          </div>
        ) : null}
      </div>
    </AppleCard>
  );
}
