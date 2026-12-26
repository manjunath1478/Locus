import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { skins, getWidgetSkinStyle, type WidgetSkinId } from '@/components/widgets/widgetSkins';
import { Clock, Moon, Palette, X } from 'lucide-react';
import { CLOCK_FACE_CATALOG } from '@/components/desk-display/deskDisplayUtils';
import { useDeskDisplayStore } from '@/stores/useDeskDisplayStore';

export interface DeskCustomizeDrawerProps {
  embedded?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export function DeskCustomizeDrawer(_props: DeskCustomizeDrawerProps) {
  const open = useDeskDisplayStore((s) => s.customizeDrawerOpen);
  const setOpen = useDeskDisplayStore((s) => s.setCustomizeDrawerOpen);

  const flipStyle = useDeskDisplayStore((s) => s.flipStyle);
  const setFlipStyle = useDeskDisplayStore((s) => s.setFlipStyle);

  const showTopLeftNextBlock = useDeskDisplayStore((s) => s.showTopLeftNextBlock);
  const showTopRightDate = useDeskDisplayStore((s) => s.showTopRightDate);
  const showBottomLeftBattery = useDeskDisplayStore((s) => s.showBottomLeftBattery);
  const showMusicTicker = useDeskDisplayStore((s) => s.showMusicTicker);
  const setEdgeComplication = useDeskDisplayStore((s) => s.setEdgeComplication);
  const setShowMusicTicker = useDeskDisplayStore((s) => s.setShowMusicTicker);

  const use24HourClock = useDeskDisplayStore((s) => s.use24HourClock);
  const setUse24HourClock = useDeskDisplayStore((s) => s.setUse24HourClock);
  const standbyColorMode = useDeskDisplayStore((s) => s.standbyColorMode);
  const setStandbyColorMode = useDeskDisplayStore((s) => s.setStandbyColorMode);
  const oledNightMode = useDeskDisplayStore((s) => s.oledNightMode);
  const setOledNightMode = useDeskDisplayStore((s) => s.setOledNightMode);
  const setNightTint = useDeskDisplayStore((s) => s.setNightTint);
  const nightBrightnessPct = useDeskDisplayStore((s) => s.nightBrightnessPct);
  const setNightBrightnessPct = useDeskDisplayStore((s) => s.setNightBrightnessPct);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  if (!open) return null;

  return createPortal(
    <>
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className="fixed inset-0 z-[75] bg-black/50 backdrop-blur-[2px]"
      />
      <div
        data-testid="desk-customize-drawer"
        className="locus-overlay-safe fixed inset-x-0 bottom-0 z-[80] flex max-h-[82dvh] w-full flex-col rounded-t-locus-lg border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:max-w-sm sm:rounded-none sm:border-t-0 sm:border-l"
      >
      <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[var(--border-strong)] sm:hidden" />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">StandBy</h2>
          <p className="text-xs text-[var(--text-muted)]">Widgets, clock faces &amp; display</p>
        </div>
        <button
          type="button"
          data-testid="close-desk-customize-btn"
          onClick={() => setOpen(false)}
          aria-label="Close StandBy settings"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto px-5">
        <WidgetControls />
        {/* 1. 4 Flagship Clock Faces */}
        <section className="space-y-3 py-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Clock Face</span>
            </div>
            <span className="text-[10.5px] text-[var(--text-muted)]">Applies to Clock view</span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CLOCK_FACE_CATALOG.map((face) => {
              const active = flipStyle === face.id;
              return (
                <button
                  key={face.id}
                  type="button"
                  data-testid={`clock-style-${face.id}`}
                  aria-pressed={active}
                  onClick={() => setFlipStyle(face.id)}
                  className={`rounded-locus-sm border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <div className="text-xs font-semibold">{face.label}</div>
                  <div className="mt-0.5 text-[10px] opacity-70">{face.subtitle}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. 3 Clean Complications + Date/Day */}
        <section className="space-y-2 py-5">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Complications</span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] text-xs">
            {(
              [
                {
                  key: 'battery',
                  label: 'Battery',
                  val: showBottomLeftBattery,
                  onToggle: () =>
                    setEdgeComplication('showBottomLeftBattery', !showBottomLeftBattery),
                },
                {
                  key: 'upnext',
                  label: 'Next Task / Up Next',
                  val: showTopLeftNextBlock,
                  onToggle: () =>
                    setEdgeComplication('showTopLeftNextBlock', !showTopLeftNextBlock),
                },
                {
                  key: 'music',
                  label: 'Now Playing Music',
                  val: showMusicTicker,
                  onToggle: () => setShowMusicTicker(!showMusicTicker),
                },
                {
                  key: 'date',
                  label: 'Date / Day',
                  val: showTopRightDate,
                  onToggle: () => setEdgeComplication('showTopRightDate', !showTopRightDate),
                },
              ] as const
            ).map((item) => (
              <div key={item.key} className="flex items-center justify-between py-2.5">
                <span className="text-[var(--text-secondary)]">{item.label}</span>
                <button
                  type="button"
                  aria-pressed={item.val}
                  onClick={item.onToggle}
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    item.val
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {item.val ? 'On' : 'Off'}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Minimal Settings Only: 12h/24h, Monochrome OLED vs Theme Accent, Night Red / Auto-Dim */}
        <section className="space-y-4 py-5">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            <Moon className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Settings</span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Time Format</span>
            <div className="flex gap-1">
              <button
                type="button"
                aria-pressed={!use24HourClock}
                onClick={() => setUse24HourClock(false)}
                className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                  !use24HourClock
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                12h
              </button>
              <button
                type="button"
                aria-pressed={use24HourClock}
                onClick={() => setUse24HourClock(true)}
                className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                  use24HourClock
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                24h
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Palette</span>
            <div className="flex gap-1">
              <button
                type="button"
                aria-pressed={standbyColorMode === 'monochrome'}
                onClick={() => setStandbyColorMode('monochrome')}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  standbyColorMode === 'monochrome'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                Monochrome OLED
              </button>
              <button
                type="button"
                aria-pressed={standbyColorMode === 'accent'}
                onClick={() => setStandbyColorMode('accent')}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  standbyColorMode === 'accent'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                Theme Accent
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Night Red / Auto-Dim</span>
              <button
                type="button"
                data-testid="top-oled-dim-btn"
                aria-pressed={oledNightMode}
                onClick={() => {
                  const next = !oledNightMode;
                  setNightTint('red');
                  setOledNightMode(next);
                }}
                className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                  oledNightMode
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {oledNightMode ? 'On' : 'Off'}
              </button>
            </div>

            {oledNightMode ? (
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Auto-Dim Brightness</span>
                  <span className="font-mono tabular-nums">{nightBrightnessPct}%</span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={100}
                  value={nightBrightnessPct}
                  onChange={(e) => setNightBrightnessPct(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
    </>,
    document.body,
  );
}

function WidgetControls() {
  const d = useDeskDisplayStore();
  return (
    <section className="space-y-3 py-4">
      <h3 className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
        Widget Studio
      </h3>
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(skins) as WidgetSkinId[]).map((id) => {
          const active = d.widgetSkin === id;
          return (
            <button
              key={id}
              type="button"
              {...getWidgetSkinStyle(id, 0.95, 0.32, 'rounded')}
              aria-pressed={active}
              onClick={() => d.setWidgetPrefs({ widgetSkin: id })}
              className={`h-9 rounded-locus-sm border text-xs font-medium transition focus:outline-none ${
                active
                  ? 'ring-2 ring-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              {skins[id]}
            </button>
          );
        })}
      </div>
      {(['widgetSurfaceOpacity', 'widgetBorderGlowOpacity'] as const).map((key) => (
        <label key={key} className="block text-xs text-[var(--text-secondary)]">
          {key === 'widgetSurfaceOpacity' ? 'Surface Opacity' : 'Border Rim Glow'}
          <span className="float-right font-mono tabular-nums">{Math.round(d[key] * 100)}%</span>
          <input
            type="range"
            className="mt-1 block w-full accent-[var(--accent-primary)]"
            min={key === 'widgetSurfaceOpacity' ? 0.2 : 0}
            max={1}
            step=".01"
            value={d[key]}
            onChange={(e) => d.setWidgetPrefs({ [key]: e.target.valueAsNumber })}
          />
        </label>
      ))}
      {d.widgetSkin === 'oled-minimal' && (
        <p className="text-[11px] text-[var(--text-muted)]">OLED keeps a flat surface with no glow.</p>
      )}
      <h3 className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
        Corner Style
      </h3>
      <div className="grid grid-cols-3 gap-1.5">
        {(['sharp', 'rounded', 'pill'] as const).map((id, i) => {
          const active = d.widgetRadiusPreset === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => d.setWidgetPrefs({ widgetRadiusPreset: id })}
              className={`h-9 rounded-locus-sm border text-xs font-medium transition focus:outline-none ${
                active
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {['Sharp', 'Rounded', 'Soft'][i]}
            </button>
          );
        })}
      </div>
      {(['smartStackPeekCards', 'hourlyChimeEnabled'] as const).map((key) => (
        <button
          type="button"
          className="flex h-9 w-full items-center justify-between rounded-locus-sm px-1 text-xs text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          key={key}
          role="switch"
          aria-checked={d[key]}
          onClick={() => d.setWidgetPrefs({ [key]: !d[key] })}
        >
          <span>{key === 'smartStackPeekCards' ? 'Stack Peeking Cards' : 'Hourly Focus Chime'}</span>
          <strong className="font-mono text-[var(--text-primary)]">{d[key] ? 'On' : 'Off'}</strong>
        </button>
      ))}
    </section>
  );
}
