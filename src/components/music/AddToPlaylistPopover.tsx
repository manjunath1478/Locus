import { useEffect, useRef, useState } from 'react';
import { Check, ListPlus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useMusicStore } from '@/stores/useMusicStore';

interface AddToPlaylistPopoverProps {
  trackId: string;
  trackTitle: string;
}

/**
 * Compact popover on every track (Soundscape, YouTube/YT Music, or Local MP3)
 * allowing 1-click toggle membership in one or more custom playlists or quick playlist creation.
 */
export function AddToPlaylistPopover({
  trackId,
  trackTitle,
}: AddToPlaylistPopoverProps) {
  const [open, setOpen] = useState(false);
  const [quickName, setQuickName] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);

  const playlistsById = useMusicStore((s) => s.playlistsById);
  const playlistOrder = useMusicStore((s) => s.playlistOrder);
  const toggleTrackInPlaylist = useMusicStore((s) => s.toggleTrackInPlaylist);
  const createPlaylist = useMusicStore((s) => s.createPlaylist);

  const playlists = playlistOrder
    .map((id) => playlistsById[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const memberCount = playlists.filter((p) =>
    p.trackIds.includes(trackId),
  ).length;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickName.trim();
    if (!trimmed) return;
    await createPlaylist(trimmed, '', [trackId]);
    setQuickName('');
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        data-testid={`add-to-playlist-btn-${trackId}`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Add ${trackTitle} to playlist`}
        title="Add to Playlist"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex h-8 items-center gap-1 rounded-locus-sm border px-2 text-[11px] font-medium whitespace-nowrap transition',
          memberCount > 0 || open
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
        )}
      >
        <ListPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">
          {memberCount > 0 ? `In ${memberCount}` : 'Playlist'}
        </span>
      </button>

      {open ? (
        <div
          role="menu"
          data-testid={`add-to-playlist-popover-${trackId}`}
          className="absolute top-[calc(100%+6px)] right-0 z-40 w-60 rounded-locus-md border border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--bg-canvas)_92%,transparent)] p-3 shadow-[0_20px_56px_rgba(0,0,0,0.6)] ring-1 ring-inset ring-white/10 backdrop-blur-2xl"
        >
          <p className="mb-2 truncate text-[11px] font-semibold text-[var(--text-primary)]">
            Add to Playlist
          </p>

          {playlists.length === 0 ? (
            <p className="py-2 text-xs text-[var(--text-muted)]">
              Create your first playlist below.
            </p>
          ) : (
            <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
              {playlists.map((pl) => {
                const isMember = pl.trackIds.includes(trackId);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={isMember}
                    data-testid={`popover-toggle-${pl.id}-${trackId}`}
                    onClick={() => void toggleTrackInPlaylist(pl.id, trackId)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-locus-sm border px-2.5 py-1.5 text-left text-xs transition',
                      isMember
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-transparent bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span className="truncate">{pl.name}</span>
                    <span
                      className={cn(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                        isMember
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                          : 'border-[var(--border-strong)]',
                      )}
                    >
                      {isMember ? (
                        <Check className="h-3 w-3" aria-hidden="true" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <form
            onSubmit={(e) => void handleQuickCreate(e)}
            className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5"
          >
            <input
              type="text"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="New playlist..."
              aria-label="New playlist name"
              className="h-8 min-w-0 flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Create playlist and add track"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] transition hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
