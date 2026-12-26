import { useEffect, useRef } from 'react';

/** Keep keyboard focus in the topmost panel and return it to its opener. */
export function useDialogFocus(open: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = panel.current;
    if (!open || !root) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const controls = () => Array.from(root.querySelectorAll<HTMLElement>(
      'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
    )).filter(node => node.tabIndex >= 0 && node.getClientRects().length > 0);
    const frame = requestAnimationFrame(() => {
      if (!root.contains(document.activeElement)) (controls()[0] ?? root).focus({ preventScroll: true });
    });
    function trap(event: KeyboardEvent) {
      if (event.key !== 'Tab') return;
      const dialogs = Array.from(document.querySelectorAll(':is([role="dialog"], [role="alertdialog"])[aria-modal="true"]'));
      if (dialogs.at(-1) !== root) return;
      const items = controls();
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !root!.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !root!.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    }
    document.addEventListener('keydown', trap);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', trap);
      if (previous?.isConnected && (root.contains(document.activeElement) || document.activeElement === document.body)) previous.focus({ preventScroll: true });
    };
  }, [open]);
  return panel;
}
