import { Link } from '@tanstack/react-router';
import { ChevronRight, Palette, SlidersHorizontal } from 'lucide-react';
import { FlowButton } from '@/components/ui/FlowButton';
import { GlassCard } from '@/components/ui/GlassCard';
import { LocusIcon } from '@/components/ui/LocusIcon';
import { TelemetryBadge } from '@/components/ui/TelemetryBadge';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import {
  COLOR_MODES,
  SURFACE_FINISHES,
  THEME_PACKS,
  type LocusIconName,
} from '@/theme/iconRegistry';
import { getRitualCopy } from '@/theme/ritualCopy';

export interface RoutePlaceholderProps {
  title: string;
  routePath: string;
  targetPhase: string;
  summary: string;
  icon?: LocusIconName;
  detailParam?: string;
}

const QUICK_LAUNCH: Array<{
  label: string;
  to: string;
  icon: LocusIconName;
  hint: string;
}> = [
  { label: 'Batches', to: '/batches', icon: 'batches', hint: 'Course playlists' },
  { label: 'Library', to: '/library', icon: 'library', hint: 'Notes & PDFs' },
  { label: 'Revision', to: '/revision', icon: 'revision', hint: 'Exam queue' },
  { label: 'Focus', to: '/focus', icon: 'focus', hint: 'Pomodoro' },
  { label: 'Music', to: '/music', icon: 'music', hint: 'Global audio' },
  { label: 'Tasks', to: '/tasks', icon: 'tasks', hint: 'Mission control' },
  { label: 'Sticky Walls', to: '/sticky-walls', icon: 'sticky-walls', hint: 'Kanban wall' },
  { label: 'Analytics', to: '/analytics', icon: 'analytics', hint: 'Streaks' },
  { label: 'AI Studio', to: '/ai-studio', icon: 'ai', hint: 'LOCUS AI tutor' },
  { label: 'Tools Lab', to: '/tools', icon: 'tools', hint: '7 lazy tools' },
];

export function RoutePlaceholder({
  title,
  routePath,
  targetPhase,
  summary,
  icon = 'dashboard',
  detailParam,
}: RoutePlaceholderProps) {
  const user = useAuthStore((s) => s.user);
  const colorMode = useThemeStore((s) => s.colorMode);
  const surfaceFinish = useThemeStore((s) => s.surfaceFinish);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const ritualCopyOn = useThemeStore((s) => s.ritualCopyOn);
  const setColorMode = useThemeStore((s) => s.setColorMode);
  const setSurfaceFinish = useThemeStore((s) => s.setSurfaceFinish);
  const switchThemeWithIris = useThemeStore((s) => s.switchThemeWithIris);

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeWorkspace =
    activeWorkspaceId === 'all' ? null : workspaces[activeWorkspaceId] ?? null;

  const ritual = getRitualCopy(effectiveTheme, ritualCopyOn);
  const isDashboard = routePath === '/';

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
      {/* Editorial Hero Card */}
      <GlassCard padding="lg">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4 sm:gap-5">
            <LocusIcon name={icon} size={52} />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <span className="font-mono text-[var(--accent-primary)]">
                  {activeWorkspace ? activeWorkspace.name : 'All Workspaces'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{routePath}</span>
                <span aria-hidden="true">·</span>
                <span>{targetPhase}</span>
                {detailParam ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{detailParam}</span>
                  </>
                ) : null}
              </div>

              <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--text-primary)] [text-wrap:balance] sm:text-4xl">
                {isDashboard
                  ? `${user?.displayName ?? 'Scholar'}’s Command Center`
                  : title}
              </h1>

              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                {isDashboard ? ritual.greeting : summary}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link to="/focus">
              <FlowButton
                variant="accent"
                trailingIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
              >
                {ritual.focusCta}
              </FlowButton>
            </Link>
            <Link to="/settings">
              <FlowButton
                variant="secondary"
                leadingIcon={<Palette className="h-4 w-4" aria-hidden="true" />}
              >
                42 Theme Studio
              </FlowButton>
            </Link>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-[var(--border-subtle)] pt-5">
          <TelemetryBadge
            label="Surface"
            value={`${colorMode} · ${surfaceFinish}`}
            accent
          />
          <TelemetryBadge
            label="Theme Pack"
            value={effectiveTheme}
          />
          <TelemetryBadge
            label={ritual.streakLabel}
            value="0 days"
          />
          <TelemetryBadge
            label="Shortcut"
            value="Alt+1..3 · ⌘K"
          />
        </div>
      </GlassCard>

      {/* Live Quick Theme & Surface Switcher Strip (Dashboard) */}
      {isDashboard ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <GlassCard padding="md" className="lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Live Visual Soul Switcher
              </h2>
              <Link
                to="/settings"
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Full Studio</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <p className="mb-2 text-xs text-[var(--text-muted)]">
                  Mode &amp; Surface Finish
                </p>
                <div className="flex flex-wrap gap-2">
                  {COLOR_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={colorMode === m.id}
                      onClick={(e) => setColorMode(m.id, e)}
                      className={cn(
                        'min-h-[38px] rounded-locus-sm border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                        colorMode === m.id
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      {m.shortLabel}
                    </button>
                  ))}
                  {SURFACE_FINISHES.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={surfaceFinish === f.id}
                      onClick={(e) => setSurfaceFinish(f.id, e)}
                      className={cn(
                        'min-h-[38px] rounded-locus-sm border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                        surfaceFinish === f.id
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      {f.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs text-[var(--text-muted)]">
                  Axis 2 · Cinema Theme Pack (Click for Iris Wipe)
                </p>
                <div className="flex flex-wrap gap-2">
                  {THEME_PACKS.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      aria-pressed={effectiveTheme === pack.id}
                      onClick={(e) => switchThemeWithIris(pack.id, e)}
                      className={cn(
                        'inline-flex min-h-[38px] items-center gap-2 rounded-locus-sm border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                        effectiveTheme === pack.id
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: pack.swatchPrimary,
                        }}
                      />
                      <span>{pack.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </GlassCard>

          <GlassCard padding="md" className="lg:col-span-5">
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Quick Launch Modules
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {ritual.workspaceSubtitle}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {QUICK_LAUNCH.slice(0, 6).map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex min-h-[56px] items-center gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-2 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-pill-active)]"
                >
                  <LocusIcon name={item.icon} size={30} />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {item.label}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {item.hint}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </GlassCard>
        </div>
      ) : null}
    </div>
  );
}

export default RoutePlaceholder;
