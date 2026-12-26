import {
  CloudRain,
  Flame,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sliders,
  Waves,
  Wind,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import {
  AMBIENT_CHANNELS,
  AMBIENT_PRESETS,
  countActiveAmbientChannels,
  type AmbientChannelId,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { useMusicStore } from '@/stores/useMusicStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { playThemeSfx } from '@/theme/sfx';

function ChannelIcon({
  id,
  className = 'h-4 w-4',
}: {
  id: AmbientChannelId;
  className?: string;
}) {
  switch (id) {
    case 'rain':
      return <CloudRain className={className} aria-hidden="true" />;
    case 'brown':
      return <Waves className={className} aria-hidden="true" />;
    case 'pink':
      return <Radio className={className} aria-hidden="true" />;
    case 'embers':
      return <Flame className={className} aria-hidden="true" />;
    case 'breeze':
    default:
      return <Wind className={className} aria-hidden="true" />;
  }
}

export function AmbientMixerPanel() {
  const ambientVolumes = useMusicStore((s) => s.ambientVolumes);
  const ambientMasterVolume = useMusicStore((s) => s.ambientMasterVolume);
  const isAmbientPaused = useMusicStore((s) => s.isAmbientPaused);
  const setAmbientChannel = useMusicStore((s) => s.setAmbientChannel);
  const setAmbientMaster = useMusicStore((s) => s.setAmbientMaster);
  const applyAmbientPreset = useMusicStore((s) => s.applyAmbientPreset);
  const toggleAmbientPause = useMusicStore((s) => s.toggleAmbientPause);
  const silenceAmbient = useMusicStore((s) => s.silenceAmbient);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const activeCount = countActiveAmbientChannels(ambientVolumes);
  const isAudible = activeCount > 0 && !isAmbientPaused;

  return (
    <GlassCard
      data-testid="ambient-mixer-panel"
      className="space-y-4 border border-[var(--border-subtle)]"
    >
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Ambient Soundscapes
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Layer gentle background sound beneath any track
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="ambient-pause-toggle"
            onClick={toggleAmbientPause}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-locus-sm border px-3 text-xs font-medium whitespace-nowrap transition',
              isAudible
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            {isAudible ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause Bed</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Resume Bed</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={silenceAmbient}
            aria-label="Reset all ambient channels to zero"
            title="Reset all channels"
            className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Quick Mix Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        {AMBIENT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            data-testid={`ambient-preset-${preset.id}`}
            onClick={() => {
              applyAmbientPreset(preset.mix);
              playThemeSfx(effectiveTheme, 'tap', sfxOn);
            }}
            className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
          >
            {preset.name}
          </button>
        ))}
      </div>

      {/* 5 Channel Faders */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {AMBIENT_CHANNELS.map((channel) => {
          const value = ambientVolumes[channel.id] ?? 0;
          const pct = Math.round(value * 100);
          const isActive = value > 0.005 && !isAmbientPaused;

          return (
            <div
              key={channel.id}
              data-testid={`ambient-channel-${channel.id}`}
              className="space-y-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setAmbientChannel(channel.id, value > 0.05 ? 0 : 0.55)
                  }
                  className="flex min-w-0 items-center gap-2 text-left"
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] transition-colors"
                    style={{
                      backgroundColor: isActive
                        ? `${channel.accentColor}26`
                        : 'var(--bg-elevated)',
                      color: isActive
                        ? channel.accentColor
                        : 'var(--text-secondary)',
                    }}
                  >
                    <ChannelIcon id={channel.id} />
                  </span>
                  <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {channel.label}
                  </span>
                </button>

                <span className="w-9 shrink-0 text-right font-mono text-xs tabular-nums text-[var(--text-primary)]">
                  {pct}%
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={value}
                aria-label={`${channel.label} volume`}
                onChange={(e) =>
                  setAmbientChannel(channel.id, parseFloat(e.target.value))
                }
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-elevated)] accent-[var(--accent-primary)]"
              />
            </div>
          );
        })}
      </div>

      {/* Master Ambient Slider */}
      <div className="flex items-center gap-3 border-t border-[var(--border-subtle)] pt-3.5">
        <Sliders
          className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
          aria-hidden="true"
        />
        <span className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
          Master Ambient
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={ambientMasterVolume}
          aria-label="Master ambient volume"
          onChange={(e) => setAmbientMaster(parseFloat(e.target.value))}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[var(--bg-pill-track)] accent-[var(--accent-primary)]"
        />
        <span className="w-9 text-right font-mono text-xs tabular-nums text-[var(--text-muted)]">
          {Math.round(ambientMasterVolume * 100)}%
        </span>
      </div>
    </GlassCard>
  );
}
