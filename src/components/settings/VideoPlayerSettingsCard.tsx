import { Captions, Gauge, Pin, Wifi } from 'lucide-react';
import { AppleSwitch } from '@/components/ui/apple';
import { GlassCard } from '@/components/ui/GlassCard';
import { cn } from '@/lib/utils';
import {
  usePlayerSettingsStore,
  type CaptionLanguagePref,
} from '@/stores/playerSettingsStore';
import { usePlayerStore } from '@/stores/usePlayerStore';

const PLAYER_SPEED_OPTIONS = [1, 1.25, 1.5, 1.75, 2] as const;

const CAPTION_LANG_OPTIONS: ReadonlyArray<{ id: CaptionLanguagePref; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'en', label: 'English (en)' },
  { id: 'hi', label: 'Hindi (hi)' },
  { id: 'kn', label: 'Kannada (kn)' },
];

function SettingSwitchRow({
  icon: Icon,
  label,
  description,
  checked,
  onChange,
  testId,
}: {
  icon: typeof Captions;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  testId: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-3.5 last:border-b-0 last:pb-0">
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--text-primary)]">{label}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
            {description}
          </p>
        </div>
      </div>

      <AppleSwitch
        checked={checked}
        onChange={onChange}
        ariaLabel={label}
        testId={testId}
      />
    </div>
  );
}

export function VideoPlayerSettingsCard() {
  const defaultCaptions = usePlayerSettingsStore((s) => s.defaultCaptions);
  const captionLanguage = usePlayerSettingsStore((s) => s.captionLanguage);
  const defaultSpeed = usePlayerSettingsStore((s) => s.defaultSpeed);
  const rememberSpeedPerCourse = usePlayerSettingsStore((s) => s.rememberSpeedPerCourse);
  const stickyTopPlayer = usePlayerSettingsStore((s) => s.stickyTopPlayer);
  const dataSaverMode = usePlayerSettingsStore((s) => s.dataSaverMode);

  const setDefaultCaptions = usePlayerSettingsStore((s) => s.setDefaultCaptions);
  const setCaptionLanguage = usePlayerSettingsStore((s) => s.setCaptionLanguage);
  const setDefaultSpeed = usePlayerSettingsStore((s) => s.setDefaultSpeed);
  const setRememberSpeedPerCourse = usePlayerSettingsStore(
    (s) => s.setRememberSpeedPerCourse,
  );
  const setStickyTopPlayer = usePlayerSettingsStore((s) => s.setStickyTopPlayer);
  const setDataSaverMode = usePlayerSettingsStore((s) => s.setDataSaverMode);

  return (
    <GlassCard padding="lg" data-testid="video-player-settings-card">
      <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
        Batchify Player
      </p>
      <h2 className="font-display mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
        Video Player
      </h2>

      <div className="mt-5 space-y-4">
        <SettingSwitchRow
          icon={Captions}
          testId="player-pref-default-captions"
          label="Default Captions"
          description="Automatically enable closed captions (CC) when opening lectures when available."
          checked={defaultCaptions}
          onChange={(next) => {
            setDefaultCaptions(next);
            usePlayerStore.getState().setCaptionsEnabled(next);
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Preferred Caption Language
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Used when YouTube captions are available, with automatic track fallback.
            </p>
          </div>
          <select
            aria-label="Preferred Caption Language"
            data-testid="player-pref-caption-lang"
            value={captionLanguage}
            onChange={(e) => {
              const lang = e.target.value as CaptionLanguagePref;
              setCaptionLanguage(lang);
              const player = usePlayerStore.getState();
              if (player.captionsEnabled) {
                player.engine?.setCaptions?.(true);
              }
            }}
            className="h-9 min-w-[168px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            {CAPTION_LANG_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Gauge
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Default Playback Speed
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Baseline speed applied across lectures.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PLAYER_SPEED_OPTIONS.map((speed) => {
                const active = Math.abs(defaultSpeed - speed) < 0.01;
                return (
                  <button
                    key={speed}
                    type="button"
                    data-testid={`player-pref-speed-${speed}`}
                    aria-pressed={active}
                    onClick={() => {
                      setDefaultSpeed(speed);
                      usePlayerStore.getState().setPlaybackRate(speed);
                    }}
                    className={cn(
                      'min-h-[34px] rounded-locus-sm border px-2.5 font-mono text-xs tabular-nums transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {speed}x
                  </button>
                );
              })}
            </div>
          </div>

          <SettingSwitchRow
            icon={Gauge}
            testId="player-pref-remember-speed"
            label="Remember speed per course"
            description="Keep separate speed overrides saved locally for each Batchify course."
            checked={rememberSpeedPerCourse}
            onChange={setRememberSpeedPerCourse}
          />
        </div>

        <SettingSwitchRow
          icon={Pin}
          testId="player-pref-sticky-top"
          label="Sticky Top Player"
          description="Keep the player pinned at the top while scrolling comments and notes instead of a floating corner window."
          checked={stickyTopPlayer}
          onChange={setStickyTopPlayer}
        />

        <SettingSwitchRow
          icon={Wifi}
          testId="player-pref-data-saver"
          label="Data Saver Mode"
          description="Skips auto-fetching YouTube comments until requested, compacts player stage height, and disables background thumbnail prefetching."
          checked={dataSaverMode}
          onChange={setDataSaverMode}
        />
      </div>
    </GlassCard>
  );
}
