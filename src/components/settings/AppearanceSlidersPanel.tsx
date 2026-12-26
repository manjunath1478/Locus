import { Droplets, Shapes } from 'lucide-react';
import { AppleSegmentedControl } from '@/components/ui/apple';
import { GlassCard } from '@/components/ui/GlassCard';
import {
  computeLocusRadiusTokens,
  LOCUS_RADIUS_PRESETS,
  type RadiusPresetId,
} from '@/lib/themeGeometry';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';

const LIQUIDITY_SNAP_TICKS = [
  { id: '0', label: 'Matte (0%)', value: 0 },
  { id: '50', label: 'Frosted (50%)', value: 50 },
  { id: '100', label: 'Liquid (100%)', value: 100 },
] as const;

export function AppearanceSlidersPanel() {
  const radiusScale = useThemeStore((s) => s.radiusScale);
  const glassLiquidity = useThemeStore((s) => s.glassLiquidity);
  const surfaceFinish = useThemeStore((s) => s.surfaceFinish);
  const setRadiusScale = useThemeStore((s) => s.setRadiusScale);
  const setRadiusPreset = useThemeStore((s) => s.setRadiusPreset);
  const setGlassLiquidity = useThemeStore((s) => s.setGlassLiquidity);

  const locusRadius = computeLocusRadiusTokens(radiusScale);
  const activeCornerPreset = locusRadius.preset;

  const activeFinishLabel =
    surfaceFinish === 'minimalist'
      ? 'Matte'
      : surfaceFinish === 'liquid-glass'
        ? 'Liquid Glass'
        : 'Frosted Glass';

  return (
    <GlassCard padding="lg" data-testid="appearance-geometry-glass-panel">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
        {/* Left: Unified Glass Liquidity + Corner Roundness Sliders */}
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Unified Glass Liquidity Slider (Replaces separate 3-button Surface Finish selector) */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Droplets
                  className="h-4 w-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Glass Liquidity
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">
                  {activeFinishLabel}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-primary)]">
                  {glassLiquidity}%
                </span>
              </div>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Slide smoothly from opaque zero-blur Matte to balanced Frosted
              panes or optical 100% Liquid Glass.
            </p>

            <div className="mt-3">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={glassLiquidity}
                data-testid="settings-liquidity-slider"
                aria-label="Glass liquidity percentage"
                onChange={(e) => setGlassLiquidity(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-[var(--accent-primary)]"
              />

              {/* 3 Subtle Clickable Snap-Ticks directly beneath slider */}
              <div
                className="mt-2 flex items-center justify-between gap-2"
                role="group"
                aria-label="Glass liquidity snap points"
              >
                {LIQUIDITY_SNAP_TICKS.map((tick) => {
                  const isActive =
                    (tick.value === 0 && glassLiquidity <= 12) ||
                    (tick.value === 50 &&
                      glassLiquidity > 12 &&
                      glassLiquidity <= 74) ||
                    (tick.value === 100 && glassLiquidity >= 75);
                  return (
                    <button
                      key={tick.id}
                      type="button"
                      data-testid={`liquidity-snap-${tick.value}`}
                      onClick={() => setGlassLiquidity(tick.value)}
                      className={cn(
                        'inline-flex flex-col items-center gap-1 rounded-locus-sm px-2 py-1 text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                        isActive
                          ? 'text-[var(--accent-primary)] font-semibold'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'h-1.5 w-1.5 rounded-full transition-colors',
                          isActive
                            ? 'bg-[var(--accent-primary)]'
                            : 'bg-[var(--border-strong)]',
                        )}
                      />
                      <span>{tick.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Corner Roundness */}
          <div className="border-t border-[var(--border-subtle)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shapes
                  className="h-4 w-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Corner Roundness
                </h3>
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-primary)]">
                {locusRadius.preset.charAt(0).toUpperCase() +
                  locusRadius.preset.slice(1)}{' '}
                · {Math.round(locusRadius.mdPx)}px
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Morph cards, buttons, inputs, modals, and drawers sitewide in real
              time.
            </p>

            <div className="mt-3 flex items-center gap-3">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Sharp
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={radiusScale}
                data-testid="settings-radius-slider"
                aria-label="Corner roundness percentage"
                onChange={(e) => setRadiusScale(Number(e.target.value))}
                className="h-2 flex-1 cursor-pointer accent-[var(--accent-primary)]"
              />
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Max
              </span>
            </div>

            <div className="mt-3">
              <AppleSegmentedControl
                layoutId="settings-corner-preset"
                size="sm"
                fullWidth
                testId="settings-corner-preset"
                ariaLabel="Corner roundness presets"
                value={activeCornerPreset}
                onChange={(id) => {
                  setRadiusPreset(id as RadiusPresetId);
                }}
                items={LOCUS_RADIUS_PRESETS.map((p) => ({
                  id: p.id,
                  label: p.label,
                  testId: `settings-corner-preset-${p.id}`,
                }))}
              />
            </div>
          </div>
        </div>

        {/* Right: Live Interactive Preview Card */}
        <div className="lg:col-span-5">
          <div
            data-testid="appearance-live-preview"
            className="relative overflow-hidden rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-6 -left-6 h-28 w-28 rounded-full opacity-30 blur-2xl"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-6 -bottom-6 h-28 w-28 rounded-full opacity-25 blur-2xl"
              style={{ backgroundColor: 'var(--accent-secondary)' }}
            />

            <div className="relative z-10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)]">
                  Live Surface Preview
                </p>
                <span className="rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {locusRadius.xsPx}/{locusRadius.smPx}/{locusRadius.mdPx}/
                  {locusRadius.lgPx}px
                </span>
              </div>

              <div className="glass-card rounded-locus-md p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Organic Chemistry Sprint
                  </span>
                  <span className="rounded-locus-xs bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--accent-primary)]">
                    25m
                  </span>
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <div className="flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-[11px] text-[var(--text-muted)]">
                    Quick study note...
                  </div>
                  <span className="locus-accent-btn rounded-locus-sm px-3 py-1.5 text-[11px] font-semibold">
                    Start
                  </span>
                </div>
              </div>

              <div className="locus-dock-surface mx-auto flex w-4/5 items-center justify-around rounded-locus-lg px-3 py-2">
                {[0, 1, 2, 3].map((dot) => (
                  <span
                    key={dot}
                    className={
                      dot === 1
                        ? 'h-4 w-8 rounded-locus-xs bg-[var(--accent-soft)] ring-1 ring-[var(--accent-border)]'
                        : 'h-3.5 w-3.5 rounded-full bg-[var(--border-strong)]'
                    }
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
