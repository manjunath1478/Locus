import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Info,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { cn } from '@/lib/utils';
import {
  useNotificationStore,
  type AppNotification,
} from '@/stores/useNotificationStore';

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function ToneIcon({ tone }: { tone: AppNotification['tone'] }) {
  if (tone === 'success') {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />;
  }
  if (tone === 'error') {
    return <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />;
  }
  if (tone === 'accent') {
    return <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />;
  }
  return <Info className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />;
}

export function NotificationsPage() {
  const items = useNotificationStore((s) => s.items);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const removeNotification = useNotificationStore((s) => s.removeNotification);
  const clearAll = useNotificationStore((s) => s.clearAll);

  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const unreadCount = useMemo(
    () => items.filter((item) => !item.read).length,
    [items],
  );

  const visibleItems = useMemo(
    () => (filter === 'unread' ? items.filter((item) => !item.read) : items),
    [filter, items],
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Activity &amp; Alerts
          </p>
          <h1 className="font-display mt-0.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Notifications
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <CheckCheck className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          ) : null}
          {items.length > 0 ? (
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear all</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {(['all', 'unread'] as const).map((tab) => {
          const active = filter === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition',
                active
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <span>{tab === 'all' ? 'All' : 'Unread'}</span>
              {tab === 'unread' && unreadCount > 0 ? (
                <span className="rounded-full bg-[var(--accent-primary)] px-1.5 py-0.2 font-mono text-[10px] font-semibold text-white">
                  {unreadCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {visibleItems.length === 0 ? (
        <GlassCard padding="lg" className="flex flex-col items-center justify-center py-12 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)]">
            <Bell className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            {filter === 'unread' ? 'All caught up' : 'No notifications yet'}
          </p>
          <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)]">
            {filter === 'unread'
              ? 'You have no unread notifications right now.'
              : 'System alerts, study reminders, and sync updates will appear here.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {filter === 'unread' && items.length > 0 ? (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="locus-accent-btn inline-flex min-h-[34px] items-center rounded-full px-4 text-xs font-semibold"
              >
                Show all notifications
              </button>
            ) : (
              <>
                <Link
                  to="/"
                  className="locus-accent-btn inline-flex min-h-[34px] items-center rounded-full px-4 text-xs font-semibold"
                >
                  Return to Dashboard
                </Link>
                <Link
                  to="/focus"
                  className="inline-flex min-h-[34px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-4 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                >
                  Start Focus Sprint
                </Link>
              </>
            )}
          </div>
        </GlassCard>
      ) : (
        <GlassCard padding="sm" className="divide-y divide-[var(--border-subtle)]">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              onClick={() => {
                if (!item.read) markRead(item.id);
              }}
              className={cn(
                'flex items-start justify-between gap-3 px-4 py-3.5 transition-colors',
                !item.read ? 'bg-[var(--accent-soft)]/35' : 'hover:bg-[var(--bg-pill-track)]/45',
              )}
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5">
                  <ToneIcon tone={item.tone} />
                </div>
                <div className="min-w-0">
                  <p
                    className={cn(
                      'text-sm leading-snug text-[var(--text-primary)]',
                      !item.read && 'font-semibold',
                    )}
                  >
                    {item.message}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>{formatRelativeTime(item.createdAt)}</span>
                    <span className="capitalize">· {item.source}</span>
                    {!item.read ? (
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {item.route ? (
                  <Link
                    to={item.route}
                    onClick={() => markRead(item.id)}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  >
                    <span>Open</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                ) : null}
                <button
                  type="button"
                  aria-label="Remove notification"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeNotification(item.id);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </GlassCard>
      )}
    </div>
  );
}

export default NotificationsPage;
