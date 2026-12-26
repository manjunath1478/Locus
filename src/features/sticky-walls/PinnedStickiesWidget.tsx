import { useCallback, useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, Flame, Pin, StickyNote, X } from 'lucide-react';
import {
  createGuestSeedStickyNotes,
  getStickyStorageKeys,
  readPinnedDashboardStickies,
  STICKY_FONT_MAP,
  STICKY_PAPER_THEMES,
  STICKY_WALL_CHANGE_EVENT,
  unpinDashboardSticky,
  type DashboardPinnedStickyRecord,
} from '@/features/sticky-walls/stickyWallUtils';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';

export function PinnedStickiesWidget() {
  const user = useAuthStore((s) => s.user);
  const isAnonymous = useAuthStore((s) => s.isAnonymous);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const userId = user?.id || 'guest_default';
  const isGuestSession = isAnonymous || isDemoMode || !user;

  const refreshPinned = useCallback(() => {
    if (typeof window === 'undefined') return [];
    let records = readPinnedDashboardStickies(userId, activeWorkspaceId);
    // Ensure fresh guest sessions have the seeded sticky wall initialized
    if (records.length === 0 && isGuestSession) {
      const { notesKey } = getStickyStorageKeys(userId, activeWorkspaceId);
      if (window.localStorage.getItem(notesKey) === null) {
        try {
          window.localStorage.setItem(
            notesKey,
            JSON.stringify(createGuestSeedStickyNotes()),
          );
          records = readPinnedDashboardStickies(userId, activeWorkspaceId);
        } catch {
          // ignore
        }
      }
    }
    return records;
  }, [userId, activeWorkspaceId, isGuestSession]);

  const [pinnedRecords, setPinnedRecords] =
    useState<DashboardPinnedStickyRecord[]>(refreshPinned);

  useEffect(() => {
    setPinnedRecords(refreshPinned());
    const onChange = () => setPinnedRecords(refreshPinned());
    window.addEventListener(STICKY_WALL_CHANGE_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(STICKY_WALL_CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, [refreshPinned]);

  if (pinnedRecords.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Pinned sticky notes"
      data-testid="dashboard-pinned-stickies"
      className="apple-grouped-surface space-y-3.5 rounded-locus-lg p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <StickyNote
            className="h-4 w-4 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Pinned Stickies
          </h2>
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--text-secondary)]">
            {pinnedRecords.length}
          </span>
        </div>
        <Link
          to="/sticky-walls"
          onClick={() => playThemeSfx(effectiveTheme, 'tap', sfxOn)}
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-primary)]"
        >
          <span>Open Sticky Walls</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Exact Sticky Wall Dimensions (256px x 272px / w-64 min-h-[272px] shrink-0) */}
      <div className="flex gap-4 overflow-x-auto pb-2 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {pinnedRecords.slice(0, 6).map(({ note, storageKey }) => {
          const theme =
            STICKY_PAPER_THEMES[note.color] ?? STICKY_PAPER_THEMES.yellow;
          const fontMeta =
            STICKY_FONT_MAP[note.fontFamily] ?? STICKY_FONT_MAP.caveat;
          const isHighPriority = note.priority === 'High';

          return (
            <div
              key={note.id}
              data-testid={`dashboard-pinned-sticky-${note.id}`}
              style={{
                background: theme.surfaceStyle,
                borderColor: isHighPriority
                  ? 'rgba(225, 29, 72, 0.55)'
                  : theme.borderColor,
                boxShadow: isHighPriority
                  ? `${theme.shadowIdle}, 0 0 0 2px rgba(244, 63, 94, 0.36)`
                  : theme.shadowIdle,
                color: note.textColor || theme.defaultInkHex,
              }}
              className="group relative flex min-h-[272px] w-64 shrink-0 flex-col justify-between rounded-locus-md border p-3.5 transition-transform duration-150 hover:-translate-y-0.5"
            >
              {/* Top Pushpin Emblem + Subtle Top-Right Unpin (×) Button */}
              <div className="flex items-center justify-between gap-2 pb-1.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/90 shadow-xs ring-1 ring-black/10"
                >
                  <Pin className="h-3 w-3 rotate-45 fill-amber-600 text-amber-600" />
                </span>

                <button
                  type="button"
                  data-testid={`dashboard-unpin-sticky-${note.id}`}
                  onClick={() => {
                    unpinDashboardSticky(storageKey, note.id);
                    playThemeSfx(effectiveTheme, 'tap', sfxOn);
                  }}
                  aria-label="Unpin note from Dashboard"
                  title="Unpin from Dashboard"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/8 text-black/60 opacity-75 transition hover:bg-black/15 hover:text-black hover:opacity-100"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>

              {/* Handwriting Note Body (Click-to-Open /sticky-walls) */}
              <Link
                to="/sticky-walls"
                onClick={() => playThemeSfx(effectiveTheme, 'tap', sfxOn)}
                className={cn(
                  'my-1 line-clamp-7 flex-1 text-left text-[17px] leading-snug whitespace-pre-wrap',
                  fontMeta.className,
                )}
              >
                {note.text.trim() || 'Empty sticky note — click to open'}
              </Link>

              {/* Bottom Priority Badge & Open Link */}
              <div className="mt-2.5 flex items-center justify-between border-t border-black/[0.08] pt-2">
                <span
                  style={{
                    backgroundColor: isHighPriority
                      ? 'rgba(225, 29, 72, 0.14)'
                      : theme.badgeBg,
                    color: isHighPriority ? '#9f1239' : theme.badgeText,
                  }}
                  className="inline-flex items-center gap-1 rounded-locus-xs px-2 py-0.5 text-[10px] font-semibold"
                >
                  {isHighPriority ? (
                    <Flame className="h-2.5 w-2.5" aria-hidden="true" />
                  ) : null}
                  <span>{note.priority}</span>
                </span>
                <Link
                  to="/sticky-walls"
                  onClick={() => playThemeSfx(effectiveTheme, 'tap', sfxOn)}
                  style={{ color: theme.mutedInkHex }}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold hover:underline"
                >
                  <span>Edit on Wall</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>
          );
        })}

        {pinnedRecords.length < 3 ? (
          <Link
            to="/sticky-walls"
            onClick={() => playThemeSfx(effectiveTheme, 'tap', sfxOn)}
            className="hidden min-h-[272px] min-w-[220px] flex-1 flex-col items-center justify-center gap-2.5 rounded-locus-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/35 p-6 text-center text-[var(--text-muted)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]/35 hover:text-[var(--text-primary)] sm:flex"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)]">
              <Pin className="h-4 w-4 rotate-45" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Pin another note from Sticky Walls
            </span>
            <span className="max-w-[240px] text-[11px] leading-relaxed text-[var(--text-muted)]">
              Keep key formulas, revision reminders, or thread-linked concepts right on your Dashboard.
            </span>
          </Link>
        ) : null}
      </div>
    </section>
  );
}
