import { lazy, Suspense, useState, useSyncExternalStore } from 'react';
import { EditorProgress } from './EditorProgress';
import type { MonacoCodeEditorProps } from './MonacoCodeEditor';

const Monaco = lazy(() =>
  import('./MonacoCodeEditor').then((m) => ({ default: m.MonacoCodeEditor })),
);
const Mobile = lazy(() => import('./MobileCodeMirrorEditor'));
const query = '(min-width: 768px)';
function subscribe(fn: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', fn);
  return () => media.removeEventListener('change', fn);
}
export function useDesktop() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => true,
  );
}
export type EditorMode = 'Auto' | 'Monaco' | 'Lightweight';
export function HybridCodeEditor({
  mode,
  ...props
}: MonacoCodeEditorProps & { mode: EditorMode }) {
  const desktop = useDesktop();
  const [fallback, setFallback] = useState<'mobile' | 'text' | null>(null);
  const Editor = !fallback && (mode === 'Auto' ? desktop : mode === 'Monaco') ? Monaco : Mobile;
  const switchEditor = () => setFallback(Editor === Monaco ? 'mobile' : 'text');
  if (fallback === 'text')
    return (
      <textarea
        aria-label="Plain editor"
        className="h-full w-full p-3 font-mono"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    );
  return (
    <Suspense
      fallback={
        <EditorProgress
          stage={Editor === Monaco ? 'Loading Monaco' : 'Loading CodeMirror'}
          switchEditor={switchEditor}
        />
      }
    >
      <Editor {...props} switchEditor={switchEditor} />
    </Suspense>
  );
}
