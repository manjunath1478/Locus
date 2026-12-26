import { useEffect, useState } from 'react';
import { Minus, PanelRight, Columns2, X } from 'lucide-react';
import { FloatingResizeHandles } from '@/components/ui/FloatingResizeHandles';
import {
  clampFloatingWindowRect,
  resizeFloatingWindowRect,
} from '@/lib/pdfUtils';
import { useWindowManagerStore as store } from '@/stores/useWindowManagerStore';
import { drag, icons, useMedia } from './controls';
import { renderStageApp } from './StagePanelRegistry';
export function FloatingWindowManager() {
  const s = store(),
    desktop = useMedia('(min-width:1024px)');
  const [dock, set] = useState(false);
  useEffect(() => {
    function fit() {
      const a = store.getState();
      for (const w of a.floatingWindows)
        a.updateFloatingWindow(
          w.id,
          clampFloatingWindowRect(w, innerWidth, innerHeight),
        );
    }
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  const windows = desktop
    ? s.floatingWindows
    : [...s.floatingWindows].sort((a, b) => b.zIndex - a.zIndex).slice(0, 1);
  return (
    <>
      {dock && (
        <div
          className="pointer-events-none fixed inset-y-4 right-0 grid w-72 place-items-center rounded-l-locus-sm border border-[var(--accent-primary)] bg-[var(--accent-soft)] backdrop-blur"
          style={{ zIndex: s.topZIndex + 1 }}
        >
          Drop to dock in Side Panel
        </div>
      )}
      {windows.map((w) => {
        const { id } = w,
          Icon = icons[w.kind];
        return (
          <section
            key={id}
            aria-label={w.title + ' floating window'}
            onPointerDownCapture={() => s.bringToFront(id)}
            style={{
              display: w.minimized ? 'none' : 'flex',
              left: w.x,
              top: w.y,
              width: w.width,
              height: w.height,
              zIndex: w.zIndex,
            }}
            className={
              'stage-ui fixed flex-col overflow-hidden rounded-locus-md shadow-2xl ' +
              (w.opacity === 1
                ? ''
                : w.opacity === 0.8
                  ? 'opacity-80 hover:opacity-100'
                  : 'opacity-60 hover:opacity-95')
            }
          >
            <div className="stage-row stage-head">
              <div
                className="flex min-w-12 flex-1 cursor-grab touch-none items-center gap-2 select-none"
                onPointerDown={(e) => {
                  const sx = e.clientX,
                    sy = e.clientY;
                  const edge = (x: number, y: number) =>
                    desktop &&
                    x >= innerWidth - 28 &&
                    y > 28 &&
                    y < innerHeight - 28;
                  drag(
                    e,
                    (x, y) => {
                      set(edge(x, y));
                      s.updateFloatingWindow(
                        id,
                        clampFloatingWindowRect(
                          { ...w, x: w.x + x - sx, y: w.y + y - sy },
                          innerWidth,
                          innerHeight,
                        ),
                      );
                    },
                    (x, y) => {
                      set(false);
                      if (edge(x, y)) s.morphFloatingToSidePanel(id);
                      else if (
                        desktop &&
                        (x < 28 || x >= innerWidth - 28) &&
                        (y < 28 || y >= innerHeight - 28)
                      )
                        s.updateFloatingWindow(id, {
                          x: x < 28 ? 12 : innerWidth - w.width - 12,
                          y: y < 28 ? 12 : innerHeight - w.height - 12,
                        });
                    },
                  );
                }}
              >
                <Icon size={14} />
                <b className="truncate">{w.title}</b>
              </div>
              <button
                title="Ghost opacity"
                onClick={() => s.cycleWindowOpacity(id)}
              >
                {w.opacity * 100}%
              </button>
              <button
                title="Dock to Side Panel"
                onClick={() => s.morphFloatingToSidePanel(id)}
              >
                <PanelRight size={14} />
              </button>
              <button
                title="Promote to Split Screen"
                onClick={() => s.morphFloatingToSplit(id)}
              >
                <Columns2 size={14} />
              </button>
              <button
                title="Minimize"
                onClick={() => s.toggleMinimizeWindow(id)}
              >
                <Minus size={14} />
              </button>
              <button
                title="Close window"
                onClick={() => s.closeFloatingWindow(id)}
              >
                <X size={14} />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              {renderStageApp(w.kind, { payload: w.payload })}
            </div>
            <FloatingResizeHandles
              testIdPrefix={id}
              onResizeStart={(edge, e) => {
                const sx = e.clientX,
                  sy = e.clientY;
                drag(e, (x, y) =>
                  s.updateFloatingWindow(
                    id,
                    resizeFloatingWindowRect(
                      w,
                      edge,
                      x - sx,
                      y - sy,
                      innerWidth,
                      innerHeight,
                    ),
                  ),
                );
              }}
            />
          </section>
        );
      })}
      <div
        className="fixed right-2 bottom-20 flex flex-col gap-2"
        style={{ zIndex: s.topZIndex + 1 }}
      >
        {windows
          .filter((w) => w.minimized)
          .map((w) => {
            const Icon = icons[w.kind];
            return (
              <div
                key={w.id}
                className="stage-ui flex rounded-full p-1 shadow-xl"
              >
                <button
                  onClick={() => {
                    s.toggleMinimizeWindow(w.id);
                    s.bringToFront(w.id);
                  }}
                >
                  <Icon size={14} className="inline" /> {w.title}
                </button>
                <button
                  aria-label="Close minimized window"
                  onClick={() => s.closeFloatingWindow(w.id)}
                >
                  ×
                </button>
              </div>
            );
          })}
      </div>
    </>
  );
}
