import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Layers,
  Moon,
  Plus,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { CountdownStickerGlyph } from '@/components/countdowns/CountdownStickerGlyph';
import {
  markOnboardingCompleted,
  ONBOARDING_WORKSPACE_PRESETS,
} from '@/components/onboarding/onboardingUtils';
import {
  computeCountdownSnapshot,
  COUNTDOWN_MATTE_ACCENTS,
  COUNTDOWN_STICKER_ICONS,
  resolveCountdownAccent,
  type CountdownStickerIcon,
} from '@/lib/countdownUtils';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';

interface NewUserOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  onStartTour: () => void;
}

function getDefaultGoalDateInput(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function NewUserOnboardingModal({
  open,
  onClose,
  onStartTour,
}: NewUserOnboardingModalProps) {
  const user = useAuthStore((s) => s.user);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);

  const createCountdown = useCountdownStore((s) => s.createCountdown);

  const colorMode = useThemeStore((s) => s.colorMode);
  const surfaceFinish = useThemeStore((s) => s.surfaceFinish);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const setColorMode = useThemeStore((s) => s.setColorMode);
  const setSurfaceFinish = useThemeStore((s) => s.setSurfaceFinish);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [customWsName, setCustomWsName] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);

  // Step 2: Optional Goal Sticker
  const [goalTitle, setGoalTitle] = useState('');
  const [goalDate, setGoalDate] = useState(() => getDefaultGoalDateInput());
  const [goalIcon, setGoalIcon] = useState<CountdownStickerIcon>('GraduationCap');
  const [goalColor, setGoalColor] = useState<string>(COUNTDOWN_MATTE_ACCENTS[3].hex);
  const [savingGoal, setSavingGoal] = useState(false);

  // Reset wizard to step 1 whenever reopened
  useEffect(() => {
    if (open) {
      setStep(1);
    }
  }, [open]);

  const persistCompletion = () => {
    markOnboardingCompleted(user?.id);
    if (
      isSupabaseConfigured &&
      user &&
      !isDemoMode &&
      !user.id.startsWith('local')
    ) {
      void supabase.auth.updateUser({
        data: { onboarding_completed: true },
      });
    }
  };

  const handleDismiss = () => {
    persistCompletion();
    onClose();
  };

  const handleLaunchTour = () => {
    persistCompletion();
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    onStartTour();
  };

  // Close cleanly on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        markOnboardingCompleted(user?.id);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, user?.id, onClose]);

  const existingWorkspaceNamesLower = useMemo(() => {
    const names = new Set<string>();
    for (const id of workspaceOrder) {
      const ws = workspaces[id];
      if (ws?.name) {
        names.add(ws.name.trim().toLowerCase());
      }
    }
    return names;
  }, [workspaces, workspaceOrder]);

  const isDark = colorMode === 'extra-dark';
  const previewAccent = resolveCountdownAccent(goalColor);
  const previewIso = useMemo(() => {
    if (!goalDate) return new Date(Date.now() + 30 * 86_400_000).toISOString();
    const parsed = new Date(`${goalDate}T09:00:00`);
    return Number.isNaN(parsed.getTime())
      ? new Date(Date.now() + 30 * 86_400_000).toISOString()
      : parsed.toISOString();
  }, [goalDate]);
  const previewSnapshot = useMemo(
    () => computeCountdownSnapshot(previewIso, new Date().toISOString()),
    [previewIso],
  );

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const handleAddPresetWorkspace = async (
    preset: (typeof ONBOARDING_WORKSPACE_PRESETS)[number],
  ) => {
    if (existingWorkspaceNamesLower.has(preset.name.toLowerCase()) || creatingWs) {
      return;
    }
    setCreatingWs(true);
    try {
      await createWorkspace({
        name: preset.name,
        badgeColor: preset.badgeColor,
        icon: preset.icon,
      });
      playThemeSfx(effectiveTheme, 'tap', sfxOn);
    } finally {
      setCreatingWs(false);
    }
  };

  const handleAddCustomWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customWsName.trim();
    if (!trimmed || creatingWs) return;
    setCreatingWs(true);
    try {
      await createWorkspace({
        name: trimmed,
        badgeColor: COUNTDOWN_MATTE_ACCENTS[workspaceOrder.length % COUNTDOWN_MATTE_ACCENTS.length]!.hex,
        icon: 'workspace',
      });
      setCustomWsName('');
      playThemeSfx(effectiveTheme, 'tap', sfxOn);
    } finally {
      setCreatingWs(false);
    }
  };

  const handleSaveGoalAndContinue = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = goalTitle.trim();
    if (!trimmed) {
      setStep(3);
      return;
    }
    setSavingGoal(true);
    try {
      await createCountdown({
        title: trimmed,
        targetDateIso: previewIso,
        workspaceId: activeWorkspaceId === 'all' ? null : activeWorkspaceId,
        colorToken: goalColor,
        isPinned: true,
        stickerStyle: 'matte-sticker',
        stickerIcon: goalIcon,
      });
      setGoalTitle('');
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
      setStep(3);
    } finally {
      setSavingGoal(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
      data-testid="new-user-onboarding-modal"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
    >
      <div className="locus-overlay-safe relative flex w-full max-w-[540px] flex-col overflow-hidden rounded-locus-lg">
        {/* Top Progress Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
                Quick Setup · Step {step} of 3
              </p>
              <div className="mt-1 flex items-center gap-1.5" aria-hidden="true">
                {[1, 2, 3].map((dot) => (
                  <span
                    key={dot}
                    className={cn(
                      'h-1 rounded-full transition-all duration-200',
                      dot === step
                        ? 'w-7 bg-[var(--accent-primary)]'
                        : dot < step
                          ? 'w-4 bg-[var(--accent-primary)]/50'
                          : 'w-4 bg-[var(--border-strong)]',
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="onboarding-skip-btn"
              onClick={handleDismiss}
              className="inline-flex min-h-[34px] items-center rounded-full px-3 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Close setup wizard"
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Step Body */}
        <div className="max-h-[72dvh] overflow-y-auto px-6 py-5">
          {step === 1 ? (
            <div data-testid="onboarding-step-1" className="space-y-5">
              <div>
                <h2
                  id="onboarding-modal-title"
                  className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  Organize your study spaces
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Keep notes, tasks, stickies, and lectures cleanly separated by goal. Tap any starter space to add it.
                </p>
              </div>

              {/* Preset Chips */}
              <div>
                <p className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  Quick-Add Spaces
                </p>
                <div className="flex flex-wrap gap-2">
                  {ONBOARDING_WORKSPACE_PRESETS.map((preset) => {
                    const alreadyAdded = existingWorkspaceNamesLower.has(
                      preset.name.toLowerCase(),
                    );
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        disabled={alreadyAdded || creatingWs}
                        data-testid={`onboarding-ws-preset-${preset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                        onClick={() => void handleAddPresetWorkspace(preset)}
                        className={cn(
                          'inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition active:scale-[0.98]',
                          alreadyAdded
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)] hover:border-[var(--border-strong)]',
                        )}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: preset.badgeColor }}
                          aria-hidden="true"
                        />
                        <span>{preset.name}</span>
                        {alreadyAdded ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Workspace Input */}
              <form
                onSubmit={(e) => void handleAddCustomWorkspace(e)}
                className="flex items-center gap-2"
              >
                <label htmlFor="onboarding-custom-ws" className="sr-only">
                  Custom workspace name
                </label>
                <input
                  id="onboarding-custom-ws"
                  data-testid="onboarding-custom-ws-input"
                  type="text"
                  value={customWsName}
                  onChange={(e) => setCustomWsName(e.target.value)}
                  maxLength={32}
                  placeholder="Or name your own space (e.g. Semester 6, Biology)..."
                  className="h-10 min-w-0 flex-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] px-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!customWsName.trim() || creatingWs}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-4 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)] disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </form>

              {/* Current Workspaces Summary */}
              <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/60 px-4 py-3">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  Your spaces ({workspaceOrder.length})
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {workspaceOrder.map((wsId) => {
                    const ws = workspaces[wsId];
                    if (!ws) return null;
                    return (
                      <span
                        key={ws.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: ws.badge_color }}
                          aria-hidden="true"
                        />
                        <span>{ws.name}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : step === 2 ? (
            <form
              id="onboarding-goal-form"
              data-testid="onboarding-step-2"
              onSubmit={(e) => void handleSaveGoalAndContinue(e)}
              className="space-y-5"
            >
              <div>
                <h2
                  id="onboarding-modal-title"
                  className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  Pin a goal countdown
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Add an upcoming exam, viva, or project deadline as a calm matte square sticker on your dashboard.
                </p>
              </div>

              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                {/* Live Square Sticker Preview */}
                <div className="flex shrink-0 flex-col items-center">
                  <div
                    className="flex aspect-square w-[144px] flex-col justify-between rounded-locus-md border p-3.5 transition-colors"
                    style={{
                      backgroundColor: isDark
                        ? previewAccent.washDark
                        : previewAccent.washLight,
                      borderColor: isDark
                        ? previewAccent.borderDark
                        : previewAccent.borderLight,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm"
                        style={{
                          backgroundColor: isDark
                            ? 'rgba(255,255,255,0.08)'
                            : 'rgba(255,255,255,0.7)',
                          color: isDark
                            ? previewAccent.inkDark
                            : previewAccent.inkLight,
                        }}
                      >
                        <CountdownStickerGlyph icon={goalIcon} className="h-3.5 w-3.5" />
                      </span>
                      <span
                        className="font-mono text-[10px] font-semibold tracking-wide uppercase"
                        style={{
                          color: isDark
                            ? previewAccent.inkDark
                            : previewAccent.inkLight,
                        }}
                      >
                        {goalDate
                          ? new Date(`${goalDate}T09:00:00`).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })
                          : 'Target'}
                      </span>
                    </div>

                    <div className="my-auto text-center">
                      <div className="font-mono text-3xl leading-none font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                        {previewSnapshot.days}
                        <span className="ml-0.5 text-sm font-semibold text-[var(--text-muted)]">
                          d
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] font-medium text-[var(--text-muted)]">
                        {previewSnapshot.compactLabel} left
                      </p>
                    </div>

                    <p className="truncate text-center text-xs font-semibold text-[var(--text-primary)]">
                      {goalTitle.trim() || 'Final Exam'}
                    </p>
                  </div>
                  <span className="mt-1.5 text-[10px] font-medium text-[var(--text-muted)]">
                    Live Preview
                  </span>
                </div>

                {/* Goal Inputs */}
                <div className="min-w-0 flex-1 space-y-3.5">
                  <div>
                    <label
                      htmlFor="onboarding-goal-title"
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Milestone title (optional)
                    </label>
                    <input
                      id="onboarding-goal-title"
                      data-testid="onboarding-goal-title-input"
                      type="text"
                      maxLength={48}
                      value={goalTitle}
                      onChange={(e) => setGoalTitle(e.target.value)}
                      placeholder="e.g. Mid-Sem Finals, Thesis Viva..."
                      className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="onboarding-goal-date"
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Target date
                    </label>
                    <input
                      id="onboarding-goal-date"
                      data-testid="onboarding-goal-date-input"
                      type="date"
                      value={goalDate}
                      onChange={(e) => setGoalDate(e.target.value)}
                      className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  {/* Calm Matte Accent Swatches */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      Matte Accent
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {COUNTDOWN_MATTE_ACCENTS.map((accent) => {
                        const selected = accent.hex.toLowerCase() === goalColor.toLowerCase();
                        return (
                          <button
                            key={accent.id}
                            type="button"
                            aria-label={`Select ${accent.label} accent`}
                            aria-pressed={selected}
                            onClick={() => setGoalColor(accent.hex)}
                            className={cn(
                              'h-7 w-7 rounded-full border-2 transition active:scale-95',
                              selected
                                ? 'scale-110 border-[var(--text-primary)]'
                                : 'border-transparent opacity-80 hover:opacity-100',
                            )}
                            style={{ backgroundColor: accent.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Sticker Icons */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      Icon
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {COUNTDOWN_STICKER_ICONS.map((iconName) => {
                        const selected = goalIcon === iconName;
                        return (
                          <button
                            key={iconName}
                            type="button"
                            aria-label={`Select ${iconName} icon`}
                            aria-pressed={selected}
                            onClick={() => setGoalIcon(iconName)}
                            className={cn(
                              'inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border transition active:scale-95',
                              selected
                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                            )}
                          >
                            <CountdownStickerGlyph icon={iconName} className="h-3.5 w-3.5" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            <div data-testid="onboarding-step-3" className="space-y-5">
              <div>
                <h2
                  id="onboarding-modal-title"
                  className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  Choose your appearance
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Preview changes live behind this window. You can adjust every detail anytime in Settings.
                </p>
              </div>

              {/* Mode Selector */}
              <div>
                <p className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  Canvas Appearance
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    data-testid="onboarding-mode-light"
                    aria-pressed={colorMode === 'light'}
                    onClick={(e) => setColorMode('light', e)}
                    className={cn(
                      'flex flex-col items-start gap-2.5 rounded-locus-md border p-3.5 text-left transition active:scale-[0.98]',
                      colorMode === 'light'
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-slate-900/10 bg-[#F8FAFC] text-slate-800">
                        <Sun className="h-4 w-4" aria-hidden="true" />
                      </span>
                      {colorMode === 'light' ? (
                        <Check className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                      ) : null}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        Daylight Alabaster
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Crisp light canvas for daytime focus
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="onboarding-mode-oled"
                    aria-pressed={colorMode === 'extra-dark'}
                    onClick={(e) => setColorMode('extra-dark', e)}
                    className={cn(
                      'flex flex-col items-start gap-2.5 rounded-locus-md border p-3.5 text-left transition active:scale-[0.98]',
                      colorMode === 'extra-dark'
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-white/15 bg-[#000000] text-white">
                        <Moon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      {colorMode === 'extra-dark' ? (
                        <Check className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                      ) : null}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        Pure OLED Black
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Zero-glare deep black for late nights
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Surface Finish Selector */}
              <div>
                <p className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  Surface Finish
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: 'frosted-glass',
                        label: 'Frosted Glass',
                        hint: 'Balanced matte depth',
                      },
                      {
                        id: 'liquid-glass',
                        label: 'Liquid Glass',
                        hint: 'Rich optical refraction',
                      },
                      {
                        id: 'minimalist',
                        label: 'Minimalist',
                        hint: 'Ultra-crisp flat matte',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = surfaceFinish === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`onboarding-finish-${opt.id}`}
                        aria-pressed={active}
                        onClick={(e) => {
                          setSurfaceFinish(opt.id, e);
                          playThemeSfx(effectiveTheme, 'tap', sfxOn);
                        }}
                        className={cn(
                          'flex flex-col items-start gap-2 rounded-locus-md border p-3 text-left transition active:scale-[0.98]',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                        )}
                      >
                        <div className="flex w-full items-center justify-between">
                          <Layers
                            className="h-4 w-4 text-[var(--accent-primary)]"
                            aria-hidden="true"
                          />
                          {active ? (
                            <Check
                              className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {opt.label}
                          </p>
                          <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--text-muted)]">
                            {opt.hint}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-subtle)] px-6 py-4">
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={handleDismiss}
                className="inline-flex min-h-[38px] items-center rounded-full px-3 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
              >
                Skip setup
              </button>
              <button
                type="button"
                data-testid="onboarding-next-btn"
                onClick={() => {
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                  setStep(2);
                }}
                className="locus-accent-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-5 text-xs font-semibold transition active:scale-[0.98]"
              >
                <span>Next: Goal Sticker</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : step === 2 ? (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="onboarding-step2-skip-btn"
                  onClick={() => setStep(3)}
                  className="inline-flex min-h-[38px] items-center rounded-full px-3.5 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                >
                  Skip for now
                </button>
                <button
                  type="submit"
                  form="onboarding-goal-form"
                  disabled={savingGoal}
                  data-testid="onboarding-next-btn"
                  className="locus-accent-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-5 text-xs font-semibold transition active:scale-[0.98]"
                >
                  <span>{goalTitle.trim() ? 'Save & Continue' : 'Next: Look & Dock'}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="onboarding-finish-btn"
                  onClick={handleDismiss}
                  className="inline-flex min-h-[38px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-4 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] active:scale-[0.98]"
                >
                  Go to Dashboard
                </button>
                <button
                  type="button"
                  data-testid="onboarding-start-tour-btn"
                  onClick={handleLaunchTour}
                  className="locus-accent-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-5 text-xs font-semibold transition active:scale-[0.98]"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Start 20-Second Tour</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
