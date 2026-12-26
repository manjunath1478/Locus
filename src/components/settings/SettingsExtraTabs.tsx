import { useState, type FormEvent } from 'react';
import {
  Bell,
  BellRing,
  CalendarClock,
  Pin,
  Plus,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { AppleSwitch } from '@/components/ui/apple';
import { computeCountdownSnapshot } from '@/lib/countdownUtils';
import {
  getNotificationEnvInfo,
  requestNotificationPermission,
  sendTestNotification,
  subscribeToBackgroundPush,
  unsubscribeFromBackgroundPush,
} from '@/lib/notifications';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

const COUNTDOWN_COLORS = ['#8B5CF6', '#00D4FF', '#F43F5E', '#10B981', '#F59E0B'] as const;

export function NotificationsSettingsPanel() {
  const user = useAuthStore((s) => s.user);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);
  const notificationsEnabled = useThemeStore((s) => s.notificationsEnabled);
  const pomodoroAlertsEnabled = useThemeStore((s) => s.pomodoroAlertsEnabled);
  const dailyReminderTime = useThemeStore((s) => s.dailyReminderTime);
  const setNotificationsEnabled = useThemeStore((s) => s.setNotificationsEnabled);
  const setPomodoroAlertsEnabled = useThemeStore((s) => s.setPomodoroAlertsEnabled);
  const setDailyReminderTime = useThemeStore((s) => s.setDailyReminderTime);

  const [envInfo, setEnvInfo] = useState(() => getNotificationEnvInfo());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const permission = envInfo.permission;
  const showIosTip = envInfo.needsIosHomeScreenInstall;

  const handleToggleMaster = async () => {
    if (!notificationsEnabled) {
      const result = await requestNotificationPermission();
      setEnvInfo(getNotificationEnvInfo());
      if (result === 'granted') {
        setNotificationsEnabled(true);
        const subResult = await subscribeToBackgroundPush(user?.id ?? null, isDemoMode);
        setStatusMessage(
          subResult.ok
            ? 'Study reminders and background alerts are active.'
            : 'Alerts enabled for this browser.',
        );
      } else if (result === 'denied') {
        setStatusMessage(
          'Browser alerts are blocked. Enable notifications in your browser site settings.',
        );
      } else {
        setStatusMessage('Notification permission was dismissed.');
      }
    } else {
      setNotificationsEnabled(false);
      await unsubscribeFromBackgroundPush(user?.id ?? null, isDemoMode);
      setStatusMessage('Study reminders paused.');
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    setStatusMessage(null);
    const ok = await sendTestNotification(user?.id ?? null, isDemoMode);
    setEnvInfo(getNotificationEnvInfo());
    setStatusMessage(
      ok
        ? 'Test notification sent.'
        : 'In-app alerts are active. Allow browser notifications for system banners.',
    );
    setTesting(false);
  };

  return (
    <GlassCard padding="lg" data-testid="settings-notifications-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            Notifications &amp; Study Reminders
          </h2>
        </div>
        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
          {permission === 'granted'
            ? 'Alerts Allowed'
            : permission === 'denied'
              ? 'Blocked in Browser'
              : permission === 'unsupported'
                ? 'Browser Unsupported'
                : 'Ready to Enable'}
        </span>
      </div>

      <p className="mt-1 text-xs text-[var(--text-muted)]">
        Stay consistent with gentle daily nudges, exam countdown alerts, and Pomodoro completion
        chimes.
      </p>

      <div className="mt-5 space-y-4">
        {/* Master Toggle */}
        <div className="border-b border-[var(--border-subtle)] pb-4">
          <AppleSwitch
            checked={notificationsEnabled}
            onChange={() => void handleToggleMaster()}
            ariaLabel="Study Reminders and Alerts"
            label="Study Reminders & Alerts"
            description="Receive daily check-ins, countdown milestones, and session completion alerts."
            testId="settings-notifications-toggle"
          />
        </div>

        {/* Pomodoro Completion Alerts */}
        <div className="border-b border-[var(--border-subtle)] pb-4">
          <AppleSwitch
            checked={pomodoroAlertsEnabled}
            onChange={(next) => setPomodoroAlertsEnabled(next)}
            ariaLabel="Pomodoro Completion Alerts"
            label="Pomodoro Completion Alerts"
            description="Notify you when a focus timer finishes even if you switched tabs."
          />
        </div>

        {/* Daily Reminder Time */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Daily Study Check-In Time
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Pick the time of day you want a gentle reminder to open LOCUS.
            </p>
          </div>
          <input
            type="time"
            aria-label="Daily reminder time"
            data-testid="settings-reminder-time"
            value={dailyReminderTime}
            onChange={(e) => setDailyReminderTime(e.target.value)}
            className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        {/* Test Notification */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Bell className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>{statusMessage ?? 'Verify how alerts appear on this device.'}</span>
          </div>
          <button
            type="button"
            disabled={testing}
            data-testid="settings-test-notification-btn"
            onClick={() => void handleSendTest()}
            className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{testing ? 'Sending...' : 'Send Test Notification'}</span>
          </button>
        </div>

        {showIosTip ? (
          <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3 text-xs text-[var(--text-primary)]">
            <Smartphone
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              On iPhone or iPad, tap <strong>Share → Add to Home Screen</strong> to unlock
              background study reminders.
            </p>
          </div>
        ) : null}
      </div>
    </GlassCard>
  );
}

export function CountdownsManagerCard() {
  const items = useCountdownStore((s) => s.items);
  const createCountdown = useCountdownStore((s) => s.createCountdown);
  const togglePinCountdown = useCountdownStore((s) => s.togglePinCountdown);
  const deleteCountdown = useCountdownStore((s) => s.deleteCountdown);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const [title, setTitle] = useState('');
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().slice(0, 16);
  });
  const [color, setColor] = useState<string>(COUNTDOWN_COLORS[0]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !targetDate) return;
    const parsed = new Date(targetDate);
    if (Number.isNaN(parsed.getTime())) return;
    await createCountdown({
      title: title.trim(),
      targetDateIso: parsed.toISOString(),
      workspaceId: activeWorkspaceId === 'all' ? null : activeWorkspaceId,
      colorToken: color,
      isPinned: items.length === 0,
    });
    setTitle('');
  };

  const { requestDelete, dialogProps } = useDeleteConfirmation();

  return (
    <GlassCard padding="lg" data-testid="settings-countdowns-manager">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            Exam &amp; Milestone Countdowns
          </h2>
        </div>
        <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
          {items.length} Active
        </span>
      </div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        Pin your highest-priority exam or deadline to keep it visible in the top bar, Dashboard,
        and Cinema Study Mode.
      </p>

      <form
        onSubmit={(e) => void handleAdd(e)}
        className="mt-4 grid grid-cols-1 gap-3 rounded-[var(--radius-card)] bg-[var(--bg-pill-track)]/75 p-4 md:grid-cols-12 md:items-end"
      >
        <div className="md:col-span-5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Milestone Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Calculus Midterm"
            className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <div className="md:col-span-4">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Target Date &amp; Time
          </label>
          <input
            type="datetime-local"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <div className="flex items-center justify-between gap-2 md:col-span-3">
          <div className="flex items-center gap-1.5">
            {COUNTDOWN_COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Color ${swatch}`}
                onClick={() => setColor(swatch)}
                className={cn(
                  'h-5 w-5 rounded-full transition-transform',
                  color === swatch && 'scale-110 ring-2 ring-white/80',
                )}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
          <button
            type="submit"
            disabled={!title.trim()}
            className="locus-accent-btn inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-semibold disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </form>

      <div className="mt-4 space-y-2">
        {items.length === 0 ? (
          <p className="rounded-[var(--radius-md)] bg-[var(--bg-pill-track)]/60 px-4 py-3 text-xs text-[var(--text-muted)]">
            No countdowns yet. Add your next exam above.
          </p>
        ) : (
          items.map((item) => {
            const snap = computeCountdownSnapshot(item.target_date, item.created_at);
            const countdownReadout = snap.isPast
              ? snap.compactLabel
              : `${snap.days}d ${snap.hours}h ${snap.minutes}m`;
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/60 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color_token }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {new Date(item.target_date).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[var(--accent-primary)] tabular-nums">
                    {countdownReadout}
                  </span>
                  <button
                    type="button"
                    onClick={() => void togglePinCountdown(item.id)}
                    aria-label={item.is_pinned ? 'Unpin from top bar' : 'Pin to top bar'}
                    title={item.is_pinned ? 'Pinned to Top Bar' : 'Pin to Top Bar'}
                    className={cn(
                      'inline-flex h-7 w-7 items-center justify-center rounded-full border transition',
                      item.is_pinned
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      requestDelete({
                        title: 'Delete countdown?',
                        description: `Remove "${item.title}" countdown?`,
                        confirmLabel: 'Delete Countdown',
                        onConfirm: () => deleteCountdown(item.id),
                      })
                    }
                    aria-label={`Delete ${item.title}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] transition hover:border-rose-500/40 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
      <ConfirmDeleteDialog {...dialogProps} />
    </GlassCard>
  );
}

export function AiProvidersSettingsPanel() {
  return (
    <GlassCard padding="lg" data-testid="settings-ai-providers-panel">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
        <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">LOCUS AI</h2>
      </div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">Managed via Supabase</p>
    </GlassCard>
  );
}
