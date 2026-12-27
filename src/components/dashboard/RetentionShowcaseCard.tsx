import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Award, CheckCircle2, ChevronDown, Flame, ShieldCheck, Sparkles, X } from 'lucide-react';
import { AppleCard } from '@/components/ui/apple';
import {
  getBadgeMetricValue,
  MILESTONE_BADGES,
  shouldShowNightLumiNudge,
  useRetentionStore,
} from '@/stores/retentionStore';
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

export function RetentionShowcaseCard() {
  const currentStreak = useRetentionStore((s) => s.currentStreak);
  const streakFreezes = useRetentionStore((s) => s.streakFreezes);
  const xpTotal = useRetentionStore((s) => s.xpTotal);
  const dailyActionsCount = useRetentionStore((s) => s.dailyActionsCount);
  const dailyQuests = useRetentionStore((s) => s.dailyQuests);
  const dailyComboClaimed = useRetentionStore((s) => s.dailyComboClaimed);
  const protectedStreakBanner = useRetentionStore((s) => s.protectedStreakBanner);
  const dismissedNudgeDate = useRetentionStore((s) => s.dismissedNudgeDate);
  const dismissProtectedBanner = useRetentionStore((s) => s.dismissProtectedBanner);
  const dismissNightNudge = useRetentionStore((s) => s.dismissNightNudge);

  const [badgesOpen, setBadgesOpen] = useState(false);

  const completedQuests = dailyQuests.filter((q) => q.completed).length;
  const comboRatio = completedQuests / Math.max(1, dailyQuests.length);
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const showNightNudge = shouldShowNightLumiNudge({
    dailyActionsCount,
    currentStreak,
    dismissedNudgeDate,
  });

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
          className="flex items-center justify-between gap-3 rounded-locus-sm border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-xs text-[var(--text-primary)]"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-sky-500" aria-hidden="true" />
            <span>
              <strong>Freeze saved your {protectedStreakBanner.savedStreak}-day streak!</strong>{' '}
              Used {protectedStreakBanner.freezesUsed} Freeze shield automatically.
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

      {/* Top Strip: Streak Flame + Freeze Shields + Daily 3-Quest Combo Ring */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
        {/* Streak & Freezes */}
        <div className="flex items-center gap-3.5 md:col-span-5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-locus-md bg-gradient-to-br from-amber-400/20 via-orange-500/15 to-rose-500/15 border border-amber-500/25">
            <Flame
              className={cn(
                'h-7 w-7 transition-transform',
                currentStreak > 0
                  ? 'text-orange-500 drop-shadow-[0_0_8px_rgba(249,115,22,0.4)]'
                  : 'text-[var(--text-muted)]',
              )}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {currentStreak}d
              </span>
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Study Streak
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1 font-medium text-sky-600 [[data-mode=extra-dark]_&]:text-sky-300">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                {streakFreezes}/3 Freezes
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{xpTotal} XP</span>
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
              <strong>Lumi:</strong> A quick 5-minute sprint tonight locks in today&apos;s streak!
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/focus"
              className="locus-accent-btn inline-flex min-h-[30px] items-center rounded-locus-sm px-3 text-[11px] font-semibold whitespace-nowrap"
            >
              Start 5m Win
            </Link>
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

      {/* Collapsible Milestone Badges Disclosure */}
      <div className="border-t border-[var(--border-subtle)] pt-2.5">
        <button
          type="button"
          onClick={() => setBadgesOpen((v) => !v)}
          aria-expanded={badgesOpen}
          className="flex min-h-[34px] w-full items-center justify-between rounded-locus-sm py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Award className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Milestone Badges &amp; Combo Progress</span>
          </span>
          <ChevronDown
            className={cn('h-3.5 w-3.5 transition-transform', badgesOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>

        {badgesOpen ? (
          <div className="mt-3">
            <MilestoneBadgesShelf compact />
          </div>
        ) : null}
      </div>
    </AppleCard>
  );
}
