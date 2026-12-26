import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Check,
  Film,
  ListTodo,
  Lock,
  Music2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_STUDY_ALLOWLIST,
  STUDY_MODULES,
  toggleAllowlistModule,
  type IntentionSourceType,
  type StudyModeConfig,
  type StudyModuleId,
} from '@/features/study-mode/studyModeUtils';
import {
  clampCustomTimerMins,
  MAX_CUSTOM_TIMER_MINS,
  MIN_CUSTOM_TIMER_MINS,
  type PomodoroModeId,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { FlowButton } from '@/components/ui/FlowButton';
import { motion } from 'motion/react';

const MODULE_ICONS: Record<StudyModuleId, typeof Film> = {
  batchify: Film,
  library: BookOpen,
  tools: Wrench,
  tasks: ListTodo,
  'ai-studio': Sparkles,
  music: Music2,
  revision: RotateCcw,
  analytics: BarChart3,
};

export interface SessionLockInModalProps {
  open: boolean;
  isFirstEntry: boolean;
  config: StudyModeConfig;
  onConfirm: (next: {
    workspaceId: string | null;
    intentionTitle: string;
    intentionSource: IntentionSourceType;
    intentionRefId: string | null;
    allowlist: StudyModuleId[];
    strictGuard: boolean;
  }) => void;
  onClose?: () => void;
}

export function SessionLockInModal({
  open,
  isFirstEntry,
  config,
  onConfirm,
  onClose,
}: SessionLockInModalProps) {
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const initialWsId =
    config.workspaceId && workspaces[config.workspaceId]
      ? config.workspaceId
      : activeWorkspaceId !== 'all'
        ? activeWorkspaceId
        : workspaceOrder[0] ?? 'ws-exam';

  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>(initialWsId);
  const [intentionTitle, setIntentionTitle] = useState<string>(config.intentionTitle);
  const [intentionSource, setIntentionSource] = useState<IntentionSourceType>(
    config.intentionSource,
  );
  const [intentionRefId, setIntentionRefId] = useState<string | null>(
    config.intentionRefId,
  );
  const [allowlist, setAllowlist] = useState<StudyModuleId[]>(config.allowlist);
  const [strictGuard, setStrictGuard] = useState<boolean>(config.strictGuard);

  const pomoMode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const setPomoMode = usePomodoroStore((s) => s.setMode);
  const setCustomTimer = usePomodoroStore((s) => s.setCustomTimer);
  const [customDraft, setCustomDraft] = useState<string>(
    String(customDurationMins),
  );

  useEffect(() => {
    setCustomDraft(String(customDurationMins));
  }, [customDurationMins]);

  useEffect(() => {
    setIntentionTitle(config.intentionTitle);
  }, [config.intentionTitle]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && onCloseRef.current) {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = intentionTitle.trim() || 'Deep Focus Session';
    onConfirm({
      workspaceId: selectedWorkspaceId,
      intentionTitle: cleanedTitle,
      intentionSource,
      intentionRefId,
      allowlist,
      strictGuard,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-in-modal-title"
      data-testid="session-lockin-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/74 p-3 sm:p-6 backdrop-blur-sm"
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        onSubmit={handleSubmit}
        className="glass-card locus-overlay-safe relative flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-locus-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-3 sm:px-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Study session</span>
            </div>
            <h2
              id="lock-in-modal-title"
              className="font-display mt-0.5 text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl"
            >
              Lock In Your Study Session
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Name your goal and pick only the LOCUS tools allowed beside your focus timer.
            </p>
          </div>
          {onClose ? (
            <FlowButton
              variant="ghost"
              size="sm"
              onClick={onClose}
              data-testid="lockin-header-back-btn"
              aria-label={isFirstEntry ? 'Go back to previous page' : 'Close session lock-in'}
              className="h-9 w-auto min-w-[44px]"
            >
              {isFirstEntry ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back</span>
                </>
              ) : (
                <X className="h-4 w-4" aria-hidden="true" />
              )}
            </FlowButton>
          ) : null}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-3 sm:px-6">
          {/* 1. Workspace Context */}
          <div>
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              1. Workspace Context
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {workspaceOrder.map((wsId) => {
                const ws = workspaces[wsId];
                if (!ws) return null;
                const active = selectedWorkspaceId === wsId;
                return (
                  <motion.button
                    key={wsId}
                    type="button"
                    data-testid={`lockin-workspace-${wsId}`}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setSelectedWorkspaceId(wsId)}
                    className={cn(
                      'inline-flex min-h-[36px] items-center gap-2 rounded-locus-sm border px-3 py-1.5 text-xs font-medium transition',
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_16px_color-mix(in_srgb,var(--accent-primary)_25%)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent-primary)'
                          : 'var(--text-muted)',
                      }}
                    />
                    <span>{ws.name}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* 2. Focus Intention */}
          <div>
            <label
              htmlFor="lockin-intention-input"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              2. Focus Intention
            </label>
            <input
              id="lockin-intention-input"
              data-testid="lockin-intention-input"
              type="text"
              value={intentionTitle}
              onChange={(e) => {
                setIntentionTitle(e.target.value);
                setIntentionSource('custom');
                setIntentionRefId(null);
              }}
              placeholder="e.g., OS Unit 3 — Deadlocks & Bankers Algorithm"
              maxLength={140}
              className="mt-1.5 min-h-[38px] w-full rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
            />
          </div>

          {/* 2b. Session Duration + Custom Timer */}
          <div>
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              Session Duration
            </span>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'pomodoro', label: '25m' },
                  { id: 'deep-work', label: '50m' },
                  { id: 'deep-session', label: '1h' },
                  { id: 'marathon', label: '1h 30m' },
                ] as ReadonlyArray<{ id: PomodoroModeId; label: string }>
              ).map((preset) => {
                const active = pomoMode === preset.id;
                return (
                  <motion.button
                    key={preset.id}
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setPomoMode(preset.id)}
                    className={cn(
                      'rounded-locus-sm border px-3 py-1.5 font-mono text-xs font-medium transition',
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-[0_0_16px_color-mix(in_srgb,var(--accent-primary)_25%)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {preset.label}
                  </motion.button>
                );
              })}

              <div className="inline-flex items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1">
                <label
                  htmlFor="lockin-custom-timer-input"
                  className={cn(
                    'text-[11px] font-medium',
                    pomoMode === 'custom'
                      ? 'text-[var(--accent-primary)]'
                      : 'text-[var(--text-muted)]',
                  )}
                >
                  Custom
                </label>
                <input
                  id="lockin-custom-timer-input"
                  data-testid="lockin-custom-timer-input"
                  type="number"
                  min={MIN_CUSTOM_TIMER_MINS}
                  max={MAX_CUSTOM_TIMER_MINS}
                  value={customDraft}
                  onChange={(e) => setCustomDraft(e.target.value)}
                  aria-label="Custom timer minutes (1 to 240)"
                  className="h-7 w-14 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-1.5 text-center font-mono text-xs text-[var(--text-primary)] tabular-nums focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <span className="text-[11px] text-[var(--text-muted)]">min</span>
                <FlowButton
                  variant="accent"
                  size="sm"
                  data-testid="lockin-custom-timer-set-btn"
                  onClick={() => {
                    const clamped = clampCustomTimerMins(Number(customDraft));
                    setCustomTimer(clamped);
                    setCustomDraft(String(clamped));
                  }}
                >
                  Set
                </FlowButton>
              </div>
            </div>
          </div>

          {/* 3. Full LOCUS App Feature Allowlist */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                3. Allowed LOCUS Modules
              </span>
              <div className="flex items-center gap-1.5 text-[11px]">
                <FlowButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setAllowlist(STUDY_MODULES.map((m) => m.id))}
                >
                  Unlock All
                </FlowButton>
                <FlowButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setAllowlist([...DEFAULT_STUDY_ALLOWLIST])}
                >
                  Balanced
                </FlowButton>
                <FlowButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setAllowlist(['library', 'music'])}
                >
                  Monk Mode
                </FlowButton>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {STUDY_MODULES.map((mod) => {
                const Icon = MODULE_ICONS[mod.id];
                const allowed = allowlist.includes(mod.id);
                return (
                  <motion.button
                    key={mod.id}
                    type="button"
                    data-testid={`allowlist-toggle-${mod.id}`}
                    aria-pressed={allowed}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() =>
                      setAllowlist((prev) => toggleAllowlistModule(prev, mod.id))
                    }
                    className={cn(
                      'flex items-center justify-between gap-2.5 rounded-locus-md border px-3 py-1.5 text-left transition',
                      allowed
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-[0_0_16px_color-mix(in_srgb,var(--accent-primary)_15%)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] opacity-80 hover:opacity-100',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm border transition',
                          allowed
                            ? 'border-[var(--accent-border)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]',
                      )}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {mod.label}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {mod.description}
                        </div>
                      </div>
                    </div>

                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition',
                        allowed
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-[0_0_12px_var(--accent-primary)]'
                          : 'border-[var(--border-strong)] text-transparent',
                      )}
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* 4. Strict Guard Toggle */}
          <div className="flex items-center justify-between gap-4 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-2.5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                <Lock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Strict Guard
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                  Unchecked modules stay locked, tab switches score Focus Integrity, and early exit requires holding to confirm.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-label="Strict Guard"
              data-testid="strict-guard-toggle"
              aria-checked={strictGuard}
              onClick={() => setStrictGuard((prev) => !prev)}
              className={cn(
                'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition',
                strictGuard
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] shadow-[0_0_16px_color-mix(in_srgb,var(--accent-primary)_35%)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-elevated)]',
              )}
            >
              <span
                className={cn(
                  'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                  strictGuard ? 'translate-x-6' : 'translate-x-1',
                )}
              />
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[color-mix(in_srgb,var(--bg-canvas)_70%,transparent)] px-5 py-3 sm:px-6">
          <span className="text-[11px] text-[var(--text-muted)]">
            {allowlist.length} of {STUDY_MODULES.length} modules unlocked
            {strictGuard ? ' · Strict Guard Active' : ' · Open Mode'}
          </span>

          <div className="flex flex-wrap items-center gap-2.5">
            {onClose ? (
              <FlowButton
                variant="ghost"
                size="sm"
                onClick={onClose}
                data-testid="lockin-footer-back-btn"
              >
                {isFirstEntry ? (
                  <>
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Back</span>
                  </>
                ) : (
                  <span>Cancel</span>
                )}
              </FlowButton>
            ) : null}
            <button
              type="submit"
              data-testid="confirm-lockin-btn"
              className="locus-accent-btn inline-flex min-h-[42px] items-center justify-center gap-2 rounded-locus-md px-5 py-2 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98] shadow-[0_0_24px_color-mix(in_srgb,var(--accent-primary)_30%)]"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                {isFirstEntry ? 'Start session' : 'Save changes'}
              </span>
            </button>
          </div>
        </div>
      </motion.form>
    </motion.div>
  );
}
