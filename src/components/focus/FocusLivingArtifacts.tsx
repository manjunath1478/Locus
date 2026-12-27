import { useState } from 'react';
import { Download, Flame, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import { triggerTactileFeedback } from '@/lib/tactileFeedback';
import {
  getLumiPersonalityTitle,
  getStreakTier,
  useRetentionStore,
} from '@/stores/retentionStore';
import {
  getLumi25Avatar,
  resolveEvolutionStage,
  useLumiPresenceStore,
} from '@/stores/useLumiPresenceStore';

export type FocusArtifactId = 'crystalline-bonsai' | 'star-constellation' | 'lumi-core';

export const FOCUS_ARTIFACTS: readonly { id: FocusArtifactId; label: string }[] = [
  { id: 'crystalline-bonsai', label: 'Crystal Bonsai' },
  { id: 'star-constellation', label: 'Constellation' },
  { id: 'lumi-core', label: 'Lumi Core' },
] as const;

export function FocusLivingArtifactVisual({
  artifact,
  progress,
  elapsedMinutes,
  isRunning,
}: {
  artifact: FocusArtifactId;
  progress: number;
  elapsedMinutes: number;
  isRunning: boolean;
}) {
  if (artifact === 'lumi-core') {
    return (
      <div
        data-testid="artifact-lumi-core"
        className="relative flex items-center justify-center"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full transition-opacity duration-500"
          style={{
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--accent-primary) 26%, transparent), transparent 68%)',
            opacity: isRunning ? 0.45 + progress * 0.55 : 0.25,
          }}
        />
        <LumiAvatarStage size="lg" />
      </div>
    );
  }

  if (artifact === 'star-constellation') {
    const stars = [
      { x: 30, y: 78 },
      { x: 48, y: 46 },
      { x: 76, y: 34 },
      { x: 96, y: 60 },
      { x: 64, y: 90 },
      { x: 108, y: 94 },
    ];
    const litCount = Math.max(2, Math.min(stars.length, Math.round(2 + progress * 4)));
    return (
      <svg
        viewBox="0 0 140 120"
        className="h-24 w-28 overflow-visible"
        aria-label="Star Constellation focus artifact"
        data-testid="artifact-star-constellation"
      >
        {stars.slice(0, litCount - 1).map((s, idx) => {
          const next = stars[idx + 1]!;
          return (
            <line
              key={idx}
              x1={s.x}
              y1={s.y}
              x2={next.x}
              y2={next.y}
              stroke="var(--accent-primary)"
              strokeOpacity="0.65"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          );
        })}
        {stars.map((s, idx) => {
          const lit = idx < litCount;
          return (
            <g key={idx}>
              {lit && isRunning && (
                <circle cx={s.x} cy={s.y} r="7" fill="var(--accent-primary)" fillOpacity="0.18" />
              )}
              <circle
                cx={s.x}
                cy={s.y}
                r={lit ? 3.5 : 2}
                fill={lit ? 'var(--accent-primary)' : 'var(--border-strong)'}
              />
            </g>
          );
        })}
      </svg>
    );
  }

  // Crystalline Bonsai: grows leaves every 5 minutes + continuous progress scaling
  const leavesCount = Math.max(
    3,
    Math.min(12, 3 + Math.floor(elapsedMinutes / 5) + Math.round(progress * 5)),
  );
  const leafPositions = [
    { cx: 52, cy: 48, rx: 14, ry: 9 },
    { cx: 88, cy: 42, rx: 15, ry: 9 },
    { cx: 70, cy: 30, rx: 16, ry: 10 },
    { cx: 40, cy: 60, rx: 11, ry: 7 },
    { cx: 98, cy: 56, rx: 11, ry: 7 },
    { cx: 60, cy: 40, rx: 10, ry: 7 },
    { cx: 80, cy: 50, rx: 10, ry: 7 },
    { cx: 70, cy: 19, rx: 11, ry: 7 },
    { cx: 46, cy: 34, rx: 9, ry: 6 },
    { cx: 94, cy: 32, rx: 9, ry: 6 },
    { cx: 66, cy: 55, rx: 8, ry: 5 },
    { cx: 78, cy: 25, rx: 8, ry: 5 },
  ];

  return (
    <svg
      viewBox="0 0 140 120"
      className="h-24 w-28 overflow-visible"
      aria-label="Crystalline Bonsai focus artifact"
      data-testid="artifact-crystalline-bonsai"
    >
      {/* Pot */}
      <polygon
        points="42,90 98,90 90,110 50,110"
        fill="var(--bg-surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Trunk */}
      <path
        d="M68 90 Q63 72 72 55 M70 72 Q56 62 52 50 M71 64 Q85 56 89 44"
        fill="none"
        stroke="#78350F"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      {/* Crystal Leaves */}
      {leafPositions.slice(0, leavesCount).map((leaf, idx) => (
        <ellipse
          key={idx}
          cx={leaf.cx}
          cy={leaf.cy}
          rx={leaf.rx}
          ry={leaf.ry}
          fill="var(--accent-primary)"
          fillOpacity={0.28 + (idx % 3) * 0.16}
          stroke="var(--accent-primary)"
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}

export interface FocusReceiptData {
  durationMins: number;
  xpEarned: number;
  flowPct: number;
  subject: string;
  modeLabel: string;
  completedAtIso: string;
}

export function FocusReceiptCard({
  receipt,
  onClose,
}: {
  receipt: FocusReceiptData;
  onClose: () => void;
}) {
  const avatarId = useLumiPresenceStore((s) => s.equippedAvatarId);
  const avatar = getLumi25Avatar(avatarId);
  const xpTotal = useRetentionStore((s) => s.xpTotal);
  const currentStreak = useRetentionStore((s) => s.currentStreak);
  const lumiTraits = useRetentionStore((s) => s.lumiTraits);
  const latestDiscovery = useRetentionStore((s) => s.latestDiscovery);
  const stage = resolveEvolutionStage(xpTotal);
  const { tier } = getStreakTier(currentStreak);
  const archetype = getLumiPersonalityTitle(lumiTraits);

  const [unwrapped, setUnwrapped] = useState(false);

  const handleUnwrap = () => {
    if (unwrapped) return;
    triggerTactileFeedback('unwrap');
    setUnwrapped(true);
  };

  const handleSavePng = () => {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 460;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 760, 460);
    grad.addColorStop(0, '#1C1917');
    grad.addColorStop(1, '#292524');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 760, 460);

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 720, 420);

    ctx.fillStyle = '#FDE68A';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('LOCUS STUDY RECORD', 52, 68);

    ctx.fillStyle = '#FAF8F5';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(`${receipt.durationMins} min · +${receipt.xpEarned} XP`, 52, 146);

    ctx.fillStyle = '#D6D3D1';
    ctx.font = '22px sans-serif';
    ctx.fillText(`Subject: ${receipt.subject || 'Deep Focus'}`, 52, 210);
    ctx.fillText(`Mode: ${receipt.modeLabel}  ·  Flow Integrity: ${receipt.flowPct}%`, 52, 250);
    ctx.fillText(`Companion: ${avatar.name} (${archetype} · ${tier.label} Tier)`, 52, 290);

    ctx.fillStyle = '#A8A29E';
    ctx.font = '16px monospace';
    ctx.fillText(new Date(receipt.completedAtIso).toLocaleString(), 52, 392);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `locus-study-record-${receipt.durationMins}m.png`;
    a.click();
  };

  return (
    <motion.div
      data-testid="focus-wallet-receipt"
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.96 }}
      className="relative overflow-hidden rounded-locus-lg border border-[var(--accent-border)] bg-[var(--bg-surface)] p-5 shadow-2xl"
    >
      {/* Subtle diagonal metallic shimmer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.06] to-transparent"
      />

      {/* Peak-End Tactile Sealed Sleeve — Pull or Tap to Unwrap */}
      <AnimatePresence>
        {!unwrapped ? (
          <motion.button
            key="study-record-sleeve"
            type="button"
            data-testid="unwrap-study-record-btn"
            onClick={handleUnwrap}
            drag="x"
            dragConstraints={{ left: 0, right: 120 }}
            dragElastic={0.18}
            onDragEnd={(_, info) => {
              if (Math.abs(info.offset.x) > 36) handleUnwrap();
            }}
            initial={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -28, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex w-full flex-col items-center justify-center gap-2.5 rounded-locus-md border border-[var(--accent-border)] bg-[var(--bg-pill-track)]/90 px-4 py-6 text-center backdrop-blur-md transition hover:border-[var(--accent-primary)]"
          >
            <div className="flex items-center gap-2">
              <LumiAvatarStage size="sm" eventOverride="crown_salute" />
              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
                Study Record Sealed
              </span>
            </div>
            <p className="font-display text-base font-semibold text-[var(--text-primary)]">
              {receipt.durationMins} min sprint logged
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Tap or pull to unwrap your Focus Record &amp; Lumi trait boost
            </p>
            <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-1 text-[11px] font-semibold text-white shadow-sm">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Unwrap Study Record
            </span>
          </motion.button>
        ) : null}
      </AnimatePresence>

      {unwrapped ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <LumiAvatarStage size="sm" eventOverride="crown_salute" />
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Study Record Unlocked
                </span>
                <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  {receipt.durationMins} min · +{receipt.xpEarned} XP
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close session receipt"
              className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="relative mt-4 grid grid-cols-3 gap-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 p-3 text-xs">
            <div>
              <span className="block text-[10px] text-[var(--text-muted)]">Flow Integrity</span>
              <span className="font-mono font-semibold tabular-nums text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400">
                {receipt.flowPct}%
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-[var(--text-muted)]">Subject</span>
              <span className="block line-clamp-2 font-semibold text-[var(--text-primary)]">
                {receipt.subject || 'Deep Focus'}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-[var(--text-muted)]">Lumi Growth</span>
              <span className="block truncate font-semibold text-[var(--text-primary)]">
                Focus ↑ · {stage.stage}
              </span>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)]/55 px-2.5 py-0.5 font-semibold text-[var(--accent-primary)]">
              <Flame className="h-3 w-3" aria-hidden="true" />
              {currentStreak}d {tier.label}
            </span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-0.5 text-[var(--text-secondary)]">
              {archetype}
            </span>
            {latestDiscovery ? (
              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-semibold text-[var(--text-primary)]">
                {latestDiscovery.title} (+{latestDiscovery.bonusXp} XP)
              </span>
            ) : null}
          </div>

          <div className="relative mt-3.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              {receipt.modeLabel}
            </span>
            <button
              type="button"
              data-testid="save-receipt-png-btn"
              onClick={handleSavePng}
              className="locus-accent-btn inline-flex items-center gap-1.5 rounded-locus-sm px-3 py-1.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Record PNG</span>
            </button>
          </div>
        </motion.div>
      ) : null}
    </motion.div>
  );
}
