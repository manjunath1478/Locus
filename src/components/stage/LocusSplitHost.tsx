import { useRef, type ReactNode } from 'react';
import { useWindowManagerStore as store } from '@/stores/useWindowManagerStore';
import { renderStageApp } from './StagePanelRegistry';
import { drag, useMedia, AppSelect, saveSetup } from './controls';
export function LocusSplitHost({
  children,
  embed,
}: {
  children: ReactNode;
  embed: boolean;
}) {
  const split = store((s) => s.splitScreen),
    tablet = useMedia('(min-width:768px)'),
    ref = useRef<HTMLDivElement>(null);
  if (!tablet || embed || !split.active) return <>{children}</>;
  const s = store.getState(),
    row = split.orientation === 'horizontal';
  return (
    <div
      ref={ref}
      className="flex min-h-0 w-full overflow-hidden"
      style={{
        height: 'var(--split-height, calc(100dvh - 86px))',
        flexDirection: row
          ? split.swapped
            ? 'row-reverse'
            : 'row'
          : split.swapped
            ? 'column-reverse'
            : 'column',
      }}
    >
      <section
        className="min-h-0 min-w-0 overflow-auto"
        style={{ flex: '0 0 ' + split.ratio * 100 + '%' }}
      >
        {children}
      </section>
      <div
        role="separator"
        aria-label="Resize split"
        onPointerDown={(e) => {
          const b = ref.current!.getBoundingClientRect();
          drag(e, (x, y) => {
            const r = row ? (x - b.left) / b.width : (y - b.top) / b.height;
            s.setSplitRatio(split.swapped ? 1 - r : r);
          });
        }}
        className={
          'shrink-0 touch-none bg-[var(--border-subtle)] hover:bg-[var(--accent-border)] ' +
          (row ? 'w-2 cursor-col-resize' : 'h-2 cursor-row-resize')
        }
      />
      <section className="stage-ui flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="stage-head stage-row">
          <AppSelect
            value={split.secondaryKind}
            onChange={(k) => s.openSplitScreen(k, undefined, split.ratio)}
          />
          {[50, 65, 35].map((n) => (
            <button
              key={n}
              aria-pressed={n === split.ratio * 100}
              onClick={() => s.setSplitRatio(n / 100)}
            >
              {n}/{100 - n}
            </button>
          ))}
          <button onClick={s.swapSplitPanes}>Swap Panes</button>
          <button onClick={s.toggleSplitOrientation}>
            {row ? 'Vertical' : 'Horizontal'}
          </button>
          <button onClick={s.morphSplitToSidePanel}>Dock to Side Panel</button>
          <button onClick={saveSetup}>Save Setup</button>
          <button onClick={s.closeSplitScreen}>Close Split</button>
        </div>
        <div className="min-h-0 flex-1">
          {renderStageApp(split.secondaryKind, {
            payload: split.secondaryPayload,
          })}
        </div>
      </section>
    </div>
  );
}
