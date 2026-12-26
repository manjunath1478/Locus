import {smallestTask as pickTask} from '@/lib/local-ai/lumi'
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  Brain,
  Eye,
  Feather,
  Flame,
  Heart,
  Sliders,
  Sparkles,
  Wind,
  X,
} from 'lucide-react';
import { computeBreathing478Phase } from '@/components/desk-display/deskDisplayUtils';
import { AMBIENT_PRESETS } from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { useCommandStore } from '@/stores/useCommandStore';
import {
  DESK_BOT_EYE_COLORS,
  DESK_BOT_SHELLS,
  useDeskBotStore,
} from '@/stores/useDeskBotStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';

export interface DeskBotPopoverProps {
  onClose: () => void;
}

/**
 * Interactive LUMI Emotional Support Companion Panel (StandBy & ⌘K modal).
 */
export function DeskBotPopover({ onClose }: DeskBotPopoverProps) {
  const navigate = useNavigate();

  const botName = useDeskBotStore((s) => s.botName);
  const shellFinish = useDeskBotStore((s) => s.shellFinish);
  const eyeColor = useDeskBotStore((s) => s.eyeColor);
  const breathingUntilMs = useDeskBotStore((s) => s.breathingUntilMs);
  const eyeRestUntilMs = useDeskBotStore((s) => s.eyeRestUntilMs);
  const caption = useDeskBotStore((s) => s.caption);

  const setBotName = useDeskBotStore((s) => s.setBotName);
  const setShellFinish = useDeskBotStore((s) => s.setShellFinish);
  const setEyeColor = useDeskBotStore((s) => s.setEyeColor);
  const patBot = useDeskBotStore((s) => s.patBot);
  const startBreathingRitual = useDeskBotStore((s) => s.startBreathingRitual);
  const stopBreathingRitual = useDeskBotStore((s) => s.stopBreathingRitual);
  const startEyeRestTimer = useDeskBotStore((s) => s.startEyeRestTimer);
  const stopEyeRestTimer = useDeskBotStore((s) => s.stopEyeRestTimer);
  const triggerHappy = useDeskBotStore((s) => s.triggerHappy);

  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);
  const applyAmbientPreset = useMusicStore((s) => s.applyAmbientPreset);
  const setCustomTimer = usePomodoroStore((s) => s.setCustomTimer);
  const startPomo = usePomodoroStore((s) => s.start);

  const [activeTab, setActiveTab] = useState<'checkin' | 'vent' | 'customize'>('checkin');
  const [ventText, setVentText] = useState('');
  const [dissolving, setDissolving] = useState(false);
  const [releasedNotice, setReleasedNotice] = useState(false);
  const [tickMs, setTickMs] = useState(() => Date.now());
  const [breathStartedAt, setBreathStartedAt] = useState<number>(0);

  const isBreathing = breathingUntilMs > tickMs;
  const isEyeResting = eyeRestUntilMs > tickMs;

  useEffect(() => {
    if (!isBreathing && !isEyeResting) return;
    const id = window.setInterval(() => setTickMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [isBreathing, isEyeResting]);

  const smallestTask = useMemo(
    () => pickTask(taskOrder.map((id) => tasksById[id]).filter(Boolean)),
    [taskOrder, tasksById],
  );

  const eyeHex =
    DESK_BOT_EYE_COLORS.find((c) => c.id === eyeColor)?.hex ?? '#7DD3FC';

  const breathPhase = computeBreathing478Phase(
    Math.max(0, (tickMs - breathStartedAt) / 1000),
  );
  const eyeRestSecLeft = Math.max(0, Math.ceil((eyeRestUntilMs - tickMs) / 1000));

  const handleStressed = () => {
    setBreathStartedAt(Date.now());
    setTickMs(Date.now());
    startBreathingRitual();
    const rainPreset = AMBIENT_PRESETS[0];
    if (rainPreset) applyAmbientPreset(rainPreset.mix);
  };

  const handleCantStart = () => {
    setCustomTimer(2);
    startPomo();
    triggerHappy(
      smallestTask
        ? `2-Minute Ignition started: ${smallestTask.title.slice(0, 34)}`
        : '2-Minute Ignition timer started — just open page one.',
    );
  };

  const handleTired = () => {
    setTickMs(Date.now());
    startEyeRestTimer();
  };

  const handleStuck = () => {
    onClose();
    void navigate({
      to: '/ai-studio',
      search: {
        prompt:
          'Guide me using the Feynman technique: ask me to explain the concept I am stuck on in simple terms, then point out only the exact gap.',
      },
    });
  };

  const handleReleaseVent = () => {
    if (!ventText.trim()) return;
    setDissolving(true);
    window.setTimeout(() => {
      setVentText('');
      setDissolving(false);
      setReleasedNotice(true);
      triggerHappy('Released cleanly. Nothing was stored.');
      window.setTimeout(() => setReleasedNotice(false), 3200);
    }, 650);
  };

  return (
    <div
      data-testid="lumi-companion-popover"
      className="locus-overlay-safe w-full max-w-md overflow-hidden rounded-locus-lg border p-5 text-[var(--text-primary)] shadow-2xl"
    >
      {/* Header with Live Mini Visor Preview */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={patBot}
          title="Pat companion"
          className="group flex items-center gap-3 text-left"
        >
          <span className="flex h-11 w-14 items-center justify-center gap-2 rounded-locus-md border border-white/15 bg-[#06080E] shadow-inner transition group-hover:scale-105">
            <span
              className="h-4 w-2 rounded-full transition-all"
              style={{
                backgroundColor: eyeHex,
                boxShadow: `0 0 10px ${eyeHex}88`,
              }}
            />
            <span
              className="h-4 w-2 rounded-full transition-all"
              style={{
                backgroundColor: eyeHex,
                boxShadow: `0 0 10px ${eyeHex}88`,
              }}
            />
          </span>
          <div>
            <p className="font-display text-sm font-semibold">{botName}</p>
            <p className="text-[11px] opacity-65">
              {caption ?? 'Quiet study companion · Tap to pat'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close companion"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-current/15 opacity-75 transition hover:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="mt-4 grid grid-cols-3 gap-1 rounded-locus-md border border-current/12 bg-current/[0.03] p-1 text-xs font-medium">
        <button
          type="button"
          data-testid="lumi-tab-checkin"
          onClick={() => setActiveTab('checkin')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-locus-sm py-1.5 transition',
            activeTab === 'checkin'
              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'opacity-70 hover:opacity-100',
          )}
        >
          <Heart className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Check-In</span>
        </button>
        <button
          type="button"
          data-testid="lumi-tab-vent"
          onClick={() => setActiveTab('vent')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-locus-sm py-1.5 transition',
            activeTab === 'vent'
              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'opacity-70 hover:opacity-100',
          )}
        >
          <Feather className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Vent Box</span>
        </button>
        <button
          type="button"
          data-testid="lumi-tab-customize"
          onClick={() => setActiveTab('customize')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-locus-sm py-1.5 transition',
            activeTab === 'customize'
              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'opacity-70 hover:opacity-100',
          )}
        >
          <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Style</span>
        </button>
      </div>

      {/* Tab 1: Quick Mood Check-In */}
      {activeTab === 'checkin' ? (
        <div className="mt-4 space-y-3">
          <button className="study-chip" onClick={()=>{onClose();useDeskBotStore.getState().setModalOpen(true)}}>Open LUMI · Check in or ask for a step</button>
          {isBreathing ? (
            <div
              data-testid="lumi-breathing-active"
              className="flex flex-col items-center rounded-locus-md border border-current/15 bg-current/[0.04] p-5 text-center"
            >
              <div className="relative flex h-28 w-28 items-center justify-center">
                <div
                  className="absolute inset-0 rounded-full border-2 transition-transform duration-300"
                  style={{
                    borderColor: eyeHex,
                    backgroundColor: `${eyeHex}22`,
                    transform: `scale(${breathPhase.scale})`,
                  }}
                />
                <div className="relative z-10">
                  <p className="font-mono text-2xl font-bold tabular-nums">
                    {breathPhase.phaseSecLeft}s
                  </p>
                  <p className="text-[10px] font-semibold tracking-wider uppercase opacity-80">
                    {breathPhase.label}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-[11px] opacity-65">
                Soft rain ambient layered
              </p>
              <button
                type="button"
                onClick={stopBreathingRitual}
                className="mt-3 rounded-full border border-current/20 px-3.5 py-1 text-xs font-medium hover:bg-current/10"
              >
                Finish Breathing
              </button>
            </div>
          ) : isEyeResting ? (
            <div
              data-testid="lumi-eyerest-active"
              className="flex flex-col items-center rounded-locus-md border border-current/15 bg-current/[0.04] p-5 text-center"
            >
              <Eye className="h-7 w-7" style={{ color: eyeHex }} aria-hidden="true" />
              <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
                {eyeRestSecLeft}s
              </p>
              <p className="mt-1 text-xs opacity-75">
                Soften your gaze 20 feet away and take a sip of water.
              </p>
              <button
                type="button"
                onClick={stopEyeRestTimer}
                className="mt-3 rounded-full border border-current/20 px-3.5 py-1 text-xs font-medium hover:bg-current/10"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              <p className="text-xs opacity-75">
                How are you feeling right now? Pick one for an instant calm reset:
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="lumi-mood-stressed"
                  onClick={handleStressed}
                  className="flex flex-col items-start gap-1.5 rounded-locus-md border border-current/15 bg-current/[0.03] p-3 text-left transition hover:border-current/35"
                >
                  <Wind className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <span className="text-xs font-semibold">Stressed</span>
                  <span className="text-[11px] opacity-65">
                    60s 4-7-8 breath + soft rain
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="lumi-mood-cant-start"
                  onClick={handleCantStart}
                  className="flex flex-col items-start gap-1.5 rounded-locus-md border border-current/15 bg-current/[0.03] p-3 text-left transition hover:border-current/35"
                >
                  <Flame className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <span className="text-xs font-semibold">Can&apos;t Start</span>
                  <span className="text-[11px] opacity-65">
                    2-Min Ignition on tiny task
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="lumi-mood-tired"
                  onClick={handleTired}
                  className="flex flex-col items-start gap-1.5 rounded-locus-md border border-current/15 bg-current/[0.03] p-3 text-left transition hover:border-current/35"
                >
                  <Eye className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span className="text-xs font-semibold">Tired Eyes</span>
                  <span className="text-[11px] opacity-65">
                    20-20-20 gaze &amp; hydration
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="lumi-mood-stuck"
                  onClick={handleStuck}
                  className="flex flex-col items-start gap-1.5 rounded-locus-md border border-current/15 bg-current/[0.03] p-3 text-left transition hover:border-current/35"
                >
                  <Brain className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                  <span className="text-xs font-semibold">Stuck on Topic</span>
                  <span className="text-[11px] opacity-65">
                    Open Feynman Mode in AI
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* Tab 2: Ephemeral Vent & Release Box (Never saved anywhere) */}
      {activeTab === 'vent' ? (
        <div className="mt-4 space-y-3">
          <p className="text-xs leading-relaxed opacity-75">
            Write down exam stress or racing thoughts. When you click release,
            it dissolves immediately and is never stored anywhere.
          </p>
          <textarea
            data-testid="lumi-vent-input"
            value={ventText}
            onChange={(e) => setVentText(e.target.value)}
            rows={4}
            placeholder="Let it out here..."
            className={cn(
              'w-full resize-none rounded-locus-md border border-current/15 bg-current/[0.04] p-3 text-xs leading-relaxed transition-all duration-500 focus:border-current/35 focus:outline-none',
              dissolving && 'scale-95 opacity-0 blur-sm',
            )}
          />
          <div className="flex items-center justify-between">
            <span className="text-[11px] opacity-60">
              {releasedNotice ? 'Dissolved cleanly.' : '100% ephemeral · Zero storage'}
            </span>
            <button
              type="button"
              data-testid="lumi-vent-release-btn"
              disabled={!ventText.trim() || dissolving}
              onClick={handleReleaseVent}
              className="locus-accent-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Let it go</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Tab 3: Customize Companion Name, Shell Finish & Eye Glow */}
      {activeTab === 'customize' ? (
        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="text-[11px] font-semibold tracking-wider uppercase opacity-65">
              Companion Name
            </span>
            <input
              type="text"
              maxLength={18}
              value={botName}
              onChange={(e) => setBotName(e.target.value)}
              className="mt-1.5 w-full rounded-locus-sm border border-current/15 bg-current/[0.04] px-3 py-2 text-xs font-semibold focus:border-current/35 focus:outline-none"
            />
          </label>

          <div>
            <p className="text-[11px] font-semibold tracking-wider uppercase opacity-65">
              Shell Material
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {DESK_BOT_SHELLS.map((shell) => (
                <button
                  key={shell.id}
                  type="button"
                  onClick={() => setShellFinish(shell.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
                    shellFinish === shell.id
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-current/15 opacity-75 hover:opacity-100',
                  )}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-white/25"
                    style={{ backgroundColor: shell.bodyHex }}
                  />
                  <span>{shell.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold tracking-wider uppercase opacity-65">
              Visor Eye Color
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {DESK_BOT_EYE_COLORS.map((color) => (
                <button
                  key={color.id}
                  type="button"
                  onClick={() => setEyeColor(color.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
                    eyeColor === color.id
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-current/15 opacity-75 hover:opacity-100',
                  )}
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: color.hex }}
                  />
                  <span>{color.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
