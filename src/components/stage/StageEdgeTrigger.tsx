import { useState, useEffect } from 'react';
import { PanelRightOpen } from 'lucide-react';
import { useWindowManagerStore as store } from '@/stores/useWindowManagerStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { AppSelect, saveSetup } from './controls';
import type { StageAppKind } from '@/stores/useWindowManagerStore';
export function StageEdgeTrigger() {
  const s = store(),
    full = usePlayerStore((s) => s.isFullscreen);
  const [fs, set] = useState(!!document.fullscreenElement),
    [kind, choose] = useState<StageAppKind>('notes');
  useEffect(() => {
    const sync = () => set(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  if (s.sidePanel.open || full || fs) return null;
  return (
    <div className="group fixed top-1/2 right-0 z-[59] hidden -translate-y-1/2 items-center lg:flex">
      <div className="stage-ui hidden max-h-[80dvh] flex-col gap-1 overflow-auto rounded-locus-md p-2 shadow-xl group-focus-within:flex group-hover:flex">
        <AppSelect value={kind} onChange={choose} />
        <button onClick={() => s.openSidePanel(kind)}>
          Side Panel · Ctrl+\\
        </button>
        <button onClick={() => s.openSplitScreen(kind)}>
          Split Screen · Ctrl+Shift+\\
        </button>
        <button onClick={() => s.openFloatingWindow(kind)}>Float Window</button>
        <b className="p-2">Workspace Macros</b>
        {s.savedPresets.map((p) => (
          <div className="flex" key={p.id}>
            <button
              className="flex-1"
              onClick={() => s.applyWorkspacePreset(p.id)}
            >
              {p.name}
            </button>
            {p.custom && (
              <button
                aria-label={'Delete ' + p.name}
                onClick={() => s.deleteCustomPreset(p.id)}
              >
                ×
              </button>
            )}
          </div>
        ))}
        <button onClick={saveSetup}>Save Setup</button>
      </div>
      <button
        className="stage-ui rounded-l-locus-sm px-1 py-4 opacity-70 shadow-lg"
        title="Stage & Layouts"
        onClick={() => s.openSidePanel(kind)}
      >
        <PanelRightOpen size={15} />
      </button>
    </div>
  );
}
