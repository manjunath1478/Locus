import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useNotificationStore } from '@/stores/useNotificationStore';

export type SmartToastTone = 'success' | 'info' | 'accent' | 'error';

export interface SmartToastOptions {
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export interface SmartToastItem {
  id: string;
  message: string;
  tone: SmartToastTone;
  actionLabel?: string;
  onAction?: () => void;
}

type ToastListener = (toasts: SmartToastItem[]) => void;

const listeners = new Set<ToastListener>();
let activeToasts: SmartToastItem[] = [];

function emit() {
  const snapshot = [...activeToasts];
  listeners.forEach((fn) => fn(snapshot));
}

export function pushSmartToast(
  message: string,
  tone: SmartToastTone = 'success',
  options?: SmartToastOptions,
): string {
  const id = `toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    useNotificationStore.getState().addNotification({ message, tone, source: 'system' });
  } catch {
    // ignore store hydration race
  }
  activeToasts = [
    ...activeToasts.slice(-2),
    {
      id,
      message,
      tone,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
    },
  ];
  emit();
  const duration = options?.durationMs ?? (options?.actionLabel ? 5000 : 3400);
  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      dismissSmartToast(id);
    }, duration);
  }
  return id;
}

export function dismissSmartToast(id: string): void {
  const next = activeToasts.filter((t) => t.id !== id);
  if (next.length !== activeToasts.length) {
    activeToasts = next;
    emit();
  }
}

export function SmartToastViewport() {
  const [toasts, setToasts] = useState<SmartToastItem[]>(activeToasts);

  useEffect(() => {
    const listener: ToastListener = (next) => setToasts(next);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      data-testid="smart-toast-viewport"
      className="pointer-events-none fixed inset-x-0 top-[max(4rem,calc(env(safe-area-inset-top)+3.5rem))] z-[120] flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          data-testid="smart-toast-item"
          className={cn(
            'locus-overlay-safe pointer-events-auto flex max-w-md items-center gap-2.5 rounded-locus-md px-4 py-2.5 text-xs font-medium shadow-xl',
            toast.tone === 'error'
              ? 'border border-rose-500/35 text-rose-700 dark:text-rose-200'
              : 'text-[var(--text-primary)]',
          )}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
          ) : toast.tone === 'accent' ? (
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
          )}
          <span className="leading-snug">{toast.message}</span>
          {toast.actionLabel && toast.onAction ? (
            <button
              type="button"
              data-testid="smart-toast-action-btn"
              onClick={() => {
                toast.onAction?.();
                dismissSmartToast(toast.id);
              }}
              className="ml-1 inline-flex shrink-0 cursor-pointer items-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-110 active:scale-[0.96]"
            >
              {toast.actionLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => dismissSmartToast(toast.id)}
            aria-label="Dismiss notification"
            className="ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
