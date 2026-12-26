import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { LiquidGlassSurface } from '@/components/ui/LiquidGlassSurface';
import {
  saveToFlashcards,
  saveToRevision,
  toastSaveToLocusResult,
} from '@/lib/ai/saveToLocusTools';
import { useDeskBotStore } from '@/stores/useDeskBotStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { askLumi } from './SpotlightAIBar';
export function SelectionAIBar() {
  const lumiOpen = useDeskBotStore((s) => s.modalOpen);
  const [pick, set] = useState<{ text: string; x: number; y: number }>();
  useEffect(() => {
    function clear() {
      set(undefined);
    }
    function select() {
      const selection = window.getSelection(),
        el = document.activeElement;
      if (!/^\/(library|ai|ai-studio|batches)(\/|$)/.test(location.pathname)) return clear();
      const input = el instanceof HTMLTextAreaElement ? el : null;
      if (
        input?.closest('[role="dialog"]') ||
        selection?.anchorNode?.parentElement?.closest('[data-testid="lumi-popover"]')
      )
        return clear();
      const text = (
        input ? input.value.slice(input.selectionStart, input.selectionEnd) : selection?.toString()
      )?.trim();
      const rect =
        input?.getBoundingClientRect() ||
        (selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : null);
      if (!rect || !text) return clear();
      set({
        text,
        x: Math.max(8, Math.min(innerWidth - 464, rect.x + rect.width / 2 - 225)),
        y: Math.max(8, rect.y - 74),
      });
    }
    document.addEventListener('selectionchange', select);
    window.addEventListener('scroll', clear, true);
    return () => {
      document.removeEventListener('selectionchange', select);
      window.removeEventListener('scroll', clear, true);
    };
  }, []);
  if (!pick || lumiOpen) return null;
  const { text, x, y } = pick;
  async function save(card: boolean) {
    set(undefined);
    const ws = useWorkspaceStore.getState();
    const workspaceId =
      ws.activeWorkspaceId === 'all' ? ws.workspaceOrder[0] : ws.activeWorkspaceId;
    const title = text.slice(0, 60);
    if (card) {
      const res = await saveToFlashcards({
        workspaceId,
        deckTitle: title,
        cards: [
          {
            front:
              'Recall · ' + text.split(/\s+/).slice(0, 5).join(' ') + '…',
            back: text,
            deck: title,
          },
        ],
      });
      toastSaveToLocusResult(res);
    } else {
      const res = await saveToRevision({
        workspaceId,
        topic: title,
        notes: text,
      });
      toastSaveToLocusResult(res);
    }
  }
  return createPortal(
    <LiquidGlassSurface
      className="fixed z-[11000] flex w-[min(450px,96vw)] items-center justify-around rounded-locus-md p-1 text-[var(--text-primary)]"
      style={{ left: x, top: y }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {['Explain Simply', 'Make Flashcard', 'Add to Revision', 'Ask Lumi'].map((name, i) => (
        <button
          className="lumi-tool"
          key={name}
          onClick={() => {
            window.getSelection()?.removeAllRanges();
            set(undefined);
            if (i === 1 || i === 2) void save(i === 1);
            else
              askLumi(
                (i ? 'About this excerpt: ' : 'Explain this excerpt simply: ') +
                  JSON.stringify(text),
              );
          }}
        >
          {name}
        </button>
      ))}
    </LiquidGlassSurface>,
    document.body,
  );
}
