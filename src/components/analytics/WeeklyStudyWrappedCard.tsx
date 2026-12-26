import { useMemo } from 'react';
import { Award, Clock, Download, Flame, Sparkles } from 'lucide-react';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import { AppleCard } from '@/components/ui/apple';
import { useRetentionStore } from '@/stores/retentionStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import {
  getLumi25Avatar,
  resolveEvolutionStage,
  useLumiPresenceStore,
} from '@/stores/useLumiPresenceStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import type { FocusSession } from '@/types/database';

export interface WeeklyWrappedSummary {
  focusHours: number;
  sessionCount: number;
  topSubject: string;
  peakPersona: string;
  streakDays: number;
  lecturesCompleted: number;
  flashcardsReviewed: number;
  avatarName: string;
  stageName: string;
}

export function computeWeeklyWrappedSummary(params: {
  focusSessions: FocusSession[];
  workspaces: Record<string, { name: string }>;
  streakDays: number;
  lecturesCompleted: number;
  flashcardsReviewed: number;
  avatarName: string;
  stageName: string;
  now?: number;
}): WeeklyWrappedSummary {
  const cutoff = (params.now ?? Date.now()) - 7 * 86_400_000;
  const recent = params.focusSessions.filter((s) => {
    const ts = Date.parse(s.completed_at);
    return Number.isFinite(ts) && ts >= cutoff;
  });

  const totalSecs = recent.reduce(
    (sum, s) => sum + (typeof s.actual_seconds === 'number' ? s.actual_seconds : s.duration_mins * 60),
    0,
  );
  const focusHours = Math.round((totalSecs / 3600) * 10) / 10;

  // Top subject / workspace by focus time
  const bySubject = new Map<string, number>();
  const hourBuckets = new Array<number>(24).fill(0);
  for (const s of recent) {
    const label = s.workspace_id ? params.workspaces[s.workspace_id]?.name || 'Deep Work' : 'General Study';
    const secs = typeof s.actual_seconds === 'number' ? s.actual_seconds : s.duration_mins * 60;
    bySubject.set(label, (bySubject.get(label) ?? 0) + secs);
    const h = new Date(s.completed_at).getHours();
    if (h >= 0 && h < 24) hourBuckets[h] = (hourBuckets[h] ?? 0) + secs;
  }

  let topSubject = 'General Study';
  let bestSubjSecs = -1;
  for (const [k, v] of bySubject.entries()) {
    if (v > bestSubjSecs) {
      bestSubjSecs = v;
      topSubject = k;
    }
  }

  let peakHour = 20;
  let peakSecs = -1;
  hourBuckets.forEach((v, h) => {
    if (v > peakSecs) {
      peakSecs = v;
      peakHour = h;
    }
  });
  const displayHour = `${peakHour % 12 || 12} ${peakHour >= 12 ? 'PM' : 'AM'}`;
  const peakPersona =
    recent.length === 0
      ? 'Fresh Starter'
      : peakHour >= 5 && peakHour < 11
        ? `Early Scholar · ${displayHour}`
        : peakHour >= 11 && peakHour < 17
          ? `Afternoon Builder · ${displayHour}`
          : peakHour >= 17 && peakHour < 22
            ? `Evening Sprinter · ${displayHour}`
            : `Night Owl · ${displayHour}`;

  return {
    focusHours,
    sessionCount: recent.length,
    topSubject,
    peakPersona,
    streakDays: params.streakDays,
    lecturesCompleted: params.lecturesCompleted,
    flashcardsReviewed: params.flashcardsReviewed,
    avatarName: params.avatarName,
    stageName: params.stageName,
  };
}

export function WeeklyStudyWrappedCard() {
  const focusSessions = useCommandStore((s) => s.focusSessions);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);
  const currentStreak = useRetentionStore((s) => s.currentStreak);
  const xpTotal = useRetentionStore((s) => s.xpTotal);
  const flashcardsReviewed = useRetentionStore((s) => s.stats.flashcardsReviewed);
  const lecturesStat = useRetentionStore((s) => s.stats.lecturesCompleted);
  const avatarId = useLumiPresenceStore((s) => s.equippedAvatarId);

  const avatar = getLumi25Avatar(avatarId);
  const stage = resolveEvolutionStage(xpTotal);

  const completedVideoCount = useMemo(
    () =>
      Object.values(videosByBatch)
        .flat()
        .filter((v) => v.is_completed).length,
    [videosByBatch],
  );

  const summary = useMemo(
    () =>
      computeWeeklyWrappedSummary({
        focusSessions,
        workspaces,
        streakDays: currentStreak,
        lecturesCompleted: Math.max(lecturesStat, completedVideoCount),
        flashcardsReviewed,
        avatarName: avatar.name,
        stageName: stage.stage,
      }),
    [focusSessions, workspaces, currentStreak, lecturesStat, completedVideoCount, flashcardsReviewed, avatar.name, stage.stage],
  );

  const handleDownloadPng = () => {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 880;
    canvas.height = 520;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 880, 520);
    grad.addColorStop(0, '#09090B');
    grad.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 880, 520);

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 832, 472);

    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('LOCUS · WEEKLY STUDY WRAPPED', 56, 76);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(`${summary.focusHours} hrs · ${summary.sessionCount} sessions`, 56, 152);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '24px sans-serif';
    ctx.fillText(`Top Subject: ${summary.topSubject}`, 56, 224);
    ctx.fillText(`Peak Persona: ${summary.peakPersona}`, 56, 268);
    ctx.fillText(`Streak: ${summary.streakDays}d   ·   Lectures: ${summary.lecturesCompleted}   ·   Cards: ${summary.flashcardsReviewed}`, 56, 312);

    ctx.fillStyle = '#FBBF24';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`Companion: ${summary.avatarName} (${summary.stageName} Stage)`, 56, 386);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '16px monospace';
    ctx.fillText('Generated offline by LOCUS', 56, 456);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'locus-weekly-study-wrapped.png';
    a.click();
  };

  const isSunday = new Date().getDay() === 0;

  return (
    <AppleCard
      surface="glass"
      padding="md"
      data-testid="weekly-study-wrapped-card"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <LumiAvatarStage size="sm" eventOverride="crown_salute" />
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Weekly Study Wrapped
              </span>
              {isSunday && (
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                  Sunday Digest
                </span>
              )}
            </div>
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {summary.sessionCount === 0
                ? 'Ready to write this week’s story'
                : `${summary.focusHours}h focused · ${summary.peakPersona}`}
            </h2>
          </div>
        </div>

        <button
          type="button"
          data-testid="wrapped-download-png-btn"
          onClick={handleDownloadPng}
          className="locus-accent-btn inline-flex items-center gap-1.5 rounded-locus-sm px-3.5 py-2 text-xs font-semibold"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Download PNG</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 p-3">
          <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Last 7 Days
          </span>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
            {summary.focusHours}h
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">{summary.sessionCount} sessions</p>
        </div>
        <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 p-3">
          <span className="text-[11px] text-[var(--text-muted)]">Top Subject</span>
          <p className="mt-1 truncate text-sm font-semibold text-[var(--text-primary)]">
            {summary.topSubject}
          </p>
          <p className="truncate text-[11px] text-[var(--text-muted)]">{summary.peakPersona}</p>
        </div>
        <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 p-3">
          <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Flame className="h-3 w-3 text-orange-500" aria-hidden="true" />
            Momentum
          </span>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
            {summary.streakDays}d streak
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            {summary.lecturesCompleted} lectures · {summary.flashcardsReviewed} cards
          </p>
        </div>
        <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 p-3">
          <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Award className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
            Companion
          </span>
          <p className="mt-1 truncate text-sm font-semibold text-[var(--text-primary)]">
            {summary.avatarName}
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">{summary.stageName} Stage</p>
        </div>
      </div>
    </AppleCard>
  );
}
