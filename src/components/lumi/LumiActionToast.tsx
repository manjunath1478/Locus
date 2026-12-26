import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import { CheckCircle2, Eye, RotateCcw, X } from 'lucide-react';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import { highlightLumiTarget } from '@/lib/lumi/lumiDomBridge';
import { prepareRoute } from '@/lib/lumi/navigation';
import { getAuraMeta, useLumiPreferencesStore } from '@/stores/lumiPreferencesStore';

export interface LumiToastEntry {
  id: string;
  message: string;
  viewRoute?: string;
  highlightId?: string;
  undoLabel?: string;
  onUndo?: () => Promise<void> | void;
  durationMs?: number;
}

type ToastListener = (entry: LumiToastEntry | null) => void;

const listeners = new Set<ToastListener>();
let currentToast: LumiToastEntry | null = null;

function emitToast() {
  listeners.forEach((fn) => fn(currentToast));
}

export function pushLumiActionToast(entry: Omit<LumiToastEntry, 'id'>): string {
  const id = `lumi-toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  currentToast = { ...entry, id, durationMs: entry.durationMs ?? 6000 };
  emitToast();
  return id;
}

export function dismissLumiActionToast(id?: string): void {
  if (!currentToast) return;
  if (id && currentToast.id !== id) return;
  currentToast = null;
  emitToast();
}

export function LumiActionToastViewport() {
  const navigate = useNavigate();
  const aura = useLumiPreferencesStore((s) => s.aura);
  const auraMeta = getAuraMeta(aura);
  const [toast, setToast] = useState<LumiToastEntry | null>(currentToast);
  const [paused, setPaused] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const listener: ToastListener = (next) => {
      setToast(next);
      setUndoBusy(false);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!toast || paused) return;
    timerRef.current = window.setTimeout(() => {
      dismissLumiActionToast(toast.id);
    }, toast.durationMs ?? 6000);
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [toast, paused]);

  if (!toast || typeof document === 'undefined') return null;

  const handleView = () => {
    if (toast.viewRoute) {
      prepareRoute(toast.viewRoute);
      void navigate({ href: toast.viewRoute });
    }
    if (toast.highlightId) {
      highlightLumiTarget(toast.highlightId);
    }
    dismissLumiActionToast(toast.id);
  };

  const handleUndo = async () => {
    if (!toast.onUndo || undoBusy) return;
    setUndoBusy(true);
    try {
      await toast.onUndo();
      currentToast = {
        id: `reverted-${Date.now()}`,
        message: 'Reverted cleanly',
        durationMs: 2600,
      };
      emitToast();
    } catch {
      setUndoBusy(false);
    }
  };

  return createPortal(
    <div
      aria-live="polite"
      data-testid="lumi-action-toast-viewport"
      className="pointer-events-none fixed inset-x-0 bottom-[max(6rem,calc(5.25rem+env(safe-area-inset-bottom)))] z-[125] flex justify-center px-4 md:bottom-6"
    >
      <div
        role="status"
        data-testid="lumi-action-toast"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="liquid-glass pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
        style={{
          borderColor: auraMeta.primary,
          boxShadow: `0 12px 32px -8px ${auraMeta.glow}`,
        }}
      >
        <LumiAvatarStage size="hud" interactive={false} eventOverride="ai_speaking" className="!h-6 !w-6 shrink-0" />
        <CheckCircle2
          className="h-3.5 w-3.5 shrink-0 text-emerald-500"
          aria-hidden="true"
        />
        <span className="min-w-0 truncate">{toast.message}</span>

        <div className="ml-1 flex shrink-0 items-center gap-1">
          {(toast.viewRoute || toast.highlightId) && (
            <button
              type="button"
              data-testid="lumi-toast-view-btn"
              onClick={handleView}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            >
              <Eye className="h-3 w-3" aria-hidden="true" />
              <span>View</span>
            </button>
          )}
          {toast.onUndo && (
            <button
              type="button"
              data-testid="lumi-toast-undo-btn"
              disabled={undoBusy}
              onClick={() => void handleUndo()}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50 outline-none focus-visible:ring-1 focus-visible:ring-white"
              style={{ backgroundColor: auraMeta.primary }}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{undoBusy ? 'Undoing…' : toast.undoLabel || 'Undo'}</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss toast"
            onClick={() => dismissLumiActionToast(toast.id)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
