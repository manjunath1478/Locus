import { lazy, Suspense } from 'react';
import type { StageAppKind, Payload } from '@/stores/useWindowManagerStore';
export type StageProps = { payload?: Payload };
const apps = {
  notes: lazy(() => import('./StageNotesPanel')),
  pdf: lazy(() => import('./StagePdfPanel')),
  lumi: lazy(() => import('./StageLumiPanel')),
  code: lazy(() => import('./StageCodeScratchpadPanel')),
  video: lazy(() => import('./StageVideoPanel')),
  tasks: lazy(() => import('./StageTasksTimerPanel')),
  flashcards: lazy(() => import('./StageFlashcardsPanel')),
};
export function renderStageApp(kind: StageAppKind, props: StageProps = {}) {
  const Panel = apps[kind];
  return (
    <div className="stage-app h-full min-w-0 overflow-auto text-sm">
      <Suspense fallback={<p className="p-4">Loading {kind}…</p>}>
        <Panel {...props} />
      </Suspense>
    </div>
  );
}
