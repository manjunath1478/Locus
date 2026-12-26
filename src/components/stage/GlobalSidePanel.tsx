import { useEffect } from 'react';
import { X, PanelRight, PanelsTopLeft, Maximize2 } from 'lucide-react';
import {
  mobileTabs,
  names,
  useWindowManagerStore as store,
} from '@/stores/useWindowManagerStore';
import { isEditableKeyboardTarget } from '@/lib/playerViewport';
import { renderStageApp } from './StagePanelRegistry';
import { drag, useMedia, icons } from './controls';
import { FloatingWindowManager } from './FloatingWindowManager';
import { StageEdgeTrigger } from './StageEdgeTrigger';
export function StageMounts({ standby }: { standby: boolean }) {
  const tablet = useMedia('(min-width:768px)'),
    edge = useMedia('(min-width:1024px) and (hover:hover) and (pointer:fine)');
  return (
    <>
      <GlobalSidePanel />
      {tablet && <FloatingWindowManager />}
      {edge && !standby && <StageEdgeTrigger />}
    </>
  );
}
export function GlobalSidePanel() {
  const s = store(),
    p = s.sidePanel;
  const tablet = useMedia('(min-width:768px)'),
    desktop = useMedia('(min-width:1024px)'),
    wide = useMedia('(min-width:1280px)');
  const push = wide && p.mode === 'push' && p.open;
  const tabs = tablet ? p.openTabs : mobileTabs;
  const active = tabs.includes(p.activeTab) ? p.activeTab : 'notes';
  useEffect(() => {
    const el = document.getElementById('workspace-main');
    if (!el || !push) return;
    const prev = el.style.marginRight;
    el.style.marginRight = p.width + 'px';
    return () => {
      el.style.marginRight = prev;
    };
  }, [push, p.width]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const a = store.getState();
      if (
        e.key === 'Escape' &&
        a.sidePanel.open &&
        !isEditableKeyboardTarget(e.target)
      ) {
        a.closeSidePanel();
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.repeat) return;
      const slash = e.code === 'Backslash' || e.key === '\\';
      if ((!slash || e.shiftKey) && isEditableKeyboardTarget(e.target)) return;
      if (slash && !e.shiftKey) a.toggleSidePanel();
      else if (slash && tablet) {
        if (a.splitScreen.active) a.closeSplitScreen();
        else a.openSplitScreen('notes');
      } else if (e.altKey && ['n', 'l'].includes(e.key.toLowerCase()))
        a.openFloatingWindow(e.key.toLowerCase() === 'n' ? 'notes' : 'lumi');
      else return;
      e.preventDefault();
      e.stopPropagation();
    }
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [tablet]);
  if (!p.open && (!tablet || !p.visitedTabs.length)) return null;
  return (
    <>
      {!tablet && p.open && (
        <div
          className="fixed inset-0 z-[90] bg-black/40"
          onClick={s.closeSidePanel}
        />
      )}
      <aside
        aria-label="Study side panel"
        style={{
          display: p.open ? 'flex' : 'none',
          width: tablet ? p.width : '100%',
          height: tablet ? '100dvh' : '88dvh',
          zIndex: tablet ? 58 : 91,
        }}
        className="stage-ui fixed right-0 bottom-0 flex-col rounded-t-locus-lg shadow-2xl md:rounded-none"
      >
        {!tablet && (
          <div
            className="touch-none p-3"
            onPointerDown={(e) => {
              const y = e.clientY;
              drag(
                e,
                () => {},
                (_, end) => {
                  if (end - y > 60) s.closeSidePanel();
                },
              );
            }}
          >
            <div className="mx-auto h-1 w-12 rounded-full bg-[var(--border-strong)]" />
          </div>
        )}
        {desktop && (
          <div
            aria-label="Resize panel"
            onDoubleClick={() => s.panel({ width: 420 })}
            onPointerDown={(e) =>
              drag(e, (x) => s.panel({ width: innerWidth - x }))
            }
            className="absolute inset-y-0 -left-1 z-10 w-2 cursor-ew-resize touch-none"
          />
        )}
        <div className="stage-head stage-row max-md:justify-between max-md:gap-0">
          {tabs.map((k) => {
            const Icon = icons[k];
            return (
              <button
                key={k}
                className="flex flex-col items-center gap-1 max-md:flex-1"
                aria-pressed={active === k}
                onClick={() => s.openSidePanel(k)}
              >
                <Icon size={15} />
                {names[k]}
              </button>
            );
          })}
          <button
            className="ml-auto"
            aria-label="Close side panel"
            onClick={s.closeSidePanel}
          >
            <X size={16} />
          </button>
        </div>
        {tablet && (
          <div className="stage-row stage-head flex-wrap">
            <select
              className="shrink-0"
              aria-label="Open stage tab"
              value={active}
              onChange={(e) => s.openSidePanel(e.target.value as typeof active)}
            >
              {(Object.keys(names) as typeof tabs).map((k) => (
                <option value={k} key={k}>
                  {names[k]}
                </option>
              ))}
            </select>
            {desktop && (
              <select
                className="shrink-0"
                aria-label="Panel width"
                value={p.width}
                onChange={(e) => s.panel({ width: +e.target.value })}
              >
                {![380, 500, 680].includes(p.width) && (
                  <option value={p.width}>{p.width}px</option>
                )}
                <option value="380">Compact</option>
                <option value="500">Balanced</option>
                <option value="680">Wide</option>
              </select>
            )}
            {wide && (
              <button
                title="Switch push / overlay"
                onClick={() =>
                  s.panel({ mode: p.mode === 'overlay' ? 'push' : 'overlay' })
                }
              >
                <PanelRight size={15} className="inline" /> {p.mode}
              </button>
            )}
            <button
              title="Pop Out to Floating Window"
              onClick={s.morphSidePanelToFloating}
            >
              <Maximize2 size={14} className="inline" /> Float
            </button>
            <button
              title="Promote to Split Screen"
              onClick={s.morphSidePanelToSplit}
            >
              <PanelsTopLeft size={14} className="inline" /> Split
            </button>
            {tabs.length > 1 && (
              <button
                title="Close tab"
                onClick={() => {
                  const remaining = tabs.filter((k) => k !== active);
                  s.panel({
                    openTabs: remaining,
                    visitedTabs: p.visitedTabs.filter((k) => k !== active),
                  });
                  s.openSidePanel(remaining[0]);
                }}
              >
                Close tab
              </button>
            )}
          </div>
        )}
        {(tablet ? p.visitedTabs : [active]).map((k) => (
          <div key={k} className={k === active ? 'min-h-0 flex-1' : 'hidden'}>
            {renderStageApp(k, { payload: p.payloadByTab[k] })}
          </div>
        ))}
      </aside>
    </>
  );
}
