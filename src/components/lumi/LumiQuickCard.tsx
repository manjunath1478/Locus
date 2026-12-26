import { useEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Compass, Flame, MessageSquare, Mic, Palette, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LiquidGlassSurface } from '@/components/ui/LiquidGlassSurface';
import { useRetentionStore } from '@/stores/retentionStore';
import { useDeskBotStore } from '@/stores/useDeskBotStore';
import {
  getLumi25Avatar,
  resolveEvolutionStage,
  useLumiPresenceStore,
} from '@/stores/useLumiPresenceStore';
import { LOCUS_SPOTLIGHT_TOUR_EVENT } from '@/components/tour/LocusInteractiveTour';
import { LumiAvatarStage } from './avatars/LumiAvatarStage';

export interface LumiQuickCardProps {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLButtonElement | null>;
  onOpenStudio: () => void;
}

export function LumiQuickCard({
  open,
  onClose,
  anchorRef,
  onOpenStudio,
}: LumiQuickCardProps) {
  const equippedAvatarId = useLumiPresenceStore((s) => s.equippedAvatarId);
  const explorerBadgeUnlocked = useLumiPresenceStore((s) => s.explorerBadgeUnlocked);
  const xpTotal = useRetentionStore((s) => s.xpTotal);
  const currentStreak = useRetentionStore((s) => s.currentStreak);

  const [pos, setPos] = useState({ top: 56, right: 16 });

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const rect = anchorRef.current?.getBoundingClientRect();
    if (rect) {
      setPos({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, anchorRef, onClose]);

  if (typeof document === 'undefined') return null;

  const avatar = getLumi25Avatar(equippedAvatarId);
  const stage = resolveEvolutionStage(xpTotal);

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-[1040]" />
          <motion.div
            role="dialog"
            aria-label="Lumi Quick Card"
            data-testid="lumi-quick-card"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            style={{ top: pos.top, right: pos.right }}
            className="fixed z-[1050] w-[300px]"
          >
            <LiquidGlassSurface className="rounded-locus-lg p-4 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <LumiAvatarStage size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {avatar.name}
                      </span>
                      <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                        {stage.stage}
                      </span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      <Flame className="h-3 w-3 text-orange-500" aria-hidden="true" />
                      <span>{currentStreak}d</span>
                      <span aria-hidden="true">·</span>
                      <span>{xpTotal} XP</span>
                      {explorerBadgeUnlocked && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400">
                            Explorer
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Lumi quick card"
                  className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* XP Stage Progress */}
              <div className="mt-3 space-y-1">
                <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                  <span>{stage.stage} Evolution</span>
                  <span className="font-mono tabular-nums">
                    {stage.stage === 'Sovereign' ? 'MAX' : `${xpTotal} / ${stage.nextXp} XP`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-500"
                    style={{ width: `${stage.progressPct}%` }}
                  />
                </div>
              </div>

              {/* Quick Actions */}
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="lumi-quick-open-chat"
                  onClick={() => {
                    onClose();
                    useDeskBotStore.getState().setModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-2 text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-105"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ask Lumi</span>
                </button>
                <button
                  type="button"
                  data-testid="lumi-quick-open-studio"
                  onClick={() => {
                    onClose();
                    onOpenStudio();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                >
                  <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Avatar Studio</span>
                </button>
                <button
                  type="button"
                  data-testid="lumi-quick-open-voice"
                  onClick={() => {
                    onClose();
                    useDeskBotStore.getState().setModalOpen(true);
                    window.dispatchEvent(new CustomEvent('locus:lumi-voice-launch'));
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Voice Mode</span>
                </button>
                <button
                  type="button"
                  data-testid="lumi-quick-open-tour"
                  onClick={() => {
                    onClose();
                    window.dispatchEvent(new Event(LOCUS_SPOTLIGHT_TOUR_EVENT));
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Spotlight Tour</span>
                </button>
              </div>
              <p className="mt-2.5 flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>Tap Lumi anywhere · 3x taps to spin · Alt+Space command</span>
              </p>
            </LiquidGlassSurface>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
