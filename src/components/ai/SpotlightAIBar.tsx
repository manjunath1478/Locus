import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles } from 'lucide-react';
import { LiquidGlassSurface } from '@/components/ui/LiquidGlassSurface';
import { useDeskBotStore } from '@/stores/useDeskBotStore';
import { usePlayerStore } from '@/stores/usePlayerStore';

export function askLumi(text: string, submit = false) {
  useDeskBotStore.getState().setModalOpen(true);
  window.dispatchEvent(new CustomEvent('ambient-lumi', { detail: { text, submit } }));
}
export function SpotlightAIBar() {
  const [open, setOpen] = useState(false),
    [input, setInput] = useState('');
  const track = usePlayerStore((s) => s.activeTrack);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
      if ((e.altKey && e.code === 'KeyL') || ((e.ctrlKey || e.metaKey) && e.code === 'KeyJ')) {
        e.preventDefault();
        e.stopPropagation();
        setOpen((v) => !v);
      }
    }
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);
  return open
    ? createPortal(
        <div
          className="fixed inset-0 z-[12000] bg-slate-950/15 px-3 pt-[20dvh]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <LiquidGlassSurface
            role="dialog"
            aria-label="Spotlight AI"
            className="mx-auto max-w-xl rounded-locus-lg p-5 text-[var(--text-primary)]"
          >
            <form
              className="flex items-center gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (input.trim()) {
                  askLumi(input, true);
                  setInput('');
                  setOpen(false);
                }
              }}
            >
              <Sparkles size={20} className="shrink-0 text-[var(--accent-primary)]" />
              <input
                autoFocus
                aria-label="Ask Lumi"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="min-w-0 flex-1 rounded-locus-sm bg-transparent p-2 text-lg outline-none placeholder:text-[var(--text-muted)]"
                placeholder="Ask Lumi or run a command…"
              />
              <button className="lumi-tool cursor-pointer rounded-locus-sm px-3 py-1.5 text-xs font-semibold">
                Ask ↵
              </button>
            </form>

            <p className="mt-3 truncate text-xs text-[var(--text-muted)]">
              {location.pathname} {track?.title && ' · ' + track.title}
            </p>
          </LiquidGlassSurface>
        </div>,
        document.body,
      )
    : null;
}
