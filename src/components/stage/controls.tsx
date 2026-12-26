import { useSyncExternalStore, type PointerEvent } from 'react';
import {
  BookOpen,
  Code2,
  Layers,
  NotebookPen,
  Timer,
  Video,
  Sparkles,
} from 'lucide-react';
import {
  kinds,
  names,
  useWindowManagerStore as store,
  type StageAppKind,
} from '@/stores/useWindowManagerStore';
import './stage.css';
export const icons = {
  notes: NotebookPen,
  lumi: Sparkles,
  code: Code2,
  tasks: Timer,
  video: Video,
  flashcards: Layers,
  pdf: BookOpen,
};
export function useMedia(query: string) {
  return useSyncExternalStore(
    (fn) => {
      const m = matchMedia(query);
      m.addEventListener('change', fn);
      return () => m.removeEventListener('change', fn);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}
export function drag(
  e: PointerEvent,
  move: (x: number, y: number) => void,
  finish?: (x: number, y: number) => void,
) {
  if (e.button !== 0) return;
  e.preventDefault();
  const target = e.currentTarget;
  target.setPointerCapture(e.pointerId);
  function update(ev: Event) {
    const p = ev as globalThis.PointerEvent;
    move(p.clientX, p.clientY);
  }
  function end(ev: Event) {
    target.removeEventListener('pointermove', update);
    target.removeEventListener('lostpointercapture', end);
    const p = ev as globalThis.PointerEvent;
    finish?.(p.clientX, p.clientY);
  }
  target.addEventListener('pointermove', update);
  target.addEventListener('lostpointercapture', end);
}
export function AppSelect({
  value,
  onChange,
}: {
  value: StageAppKind;
  onChange: (k: StageAppKind) => void;
}) {
  return (
    <select
      className="shrink-0"
      aria-label="Choose stage app"
      value={value}
      onChange={(e) => onChange(e.target.value as StageAppKind)}
    >
      {kinds.map((k) => (
        <option key={k} value={k}>
          {names[k]}
        </option>
      ))}
    </select>
  );
}
export function saveSetup() {
  const name = window.prompt('Name this setup');
  if (name) store.getState().saveCustomPreset(name);
}
