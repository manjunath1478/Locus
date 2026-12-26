import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  CASSETTE_SHELL_FINISHES,
  computeTapeLengthBadge,
  resolveCassetteShellStyle,
  type CassetteShellFinish,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import type { GlobalMusicTrack, MusicPlaylist } from '@/stores/useMusicStore';
import { useThemeStore } from '@/stores/useThemeStore';

const PROTECTED_PLAYLIST_IDS = new Set(['pl-exam-calm']);

export interface CassetteTapeRackProps {
  playlists: MusicPlaylist[];
  tracksById: Record<string, GlobalMusicTrack>;
  allTracksCount: number;
  viewedPlaylistId: string | null;
  activePlaylistId: string | null;
  isPlaying: boolean;
  onSelectPlaylist: (playlistId: string | null) => void;
  onOpenCreateModal: () => void;
  onRenamePlaylist: (playlistId: string, name: string) => Promise<void> | void;
  onDeletePlaylist: (playlistId: string) => Promise<void> | void;
  onChangeShellFinish: (
    playlistId: string,
    finish: CassetteShellFinish,
  ) => Promise<void> | void;
}

export function CassetteTapeRack({
  playlists,
  tracksById,
  allTracksCount,
  viewedPlaylistId,
  activePlaylistId,
  isPlaying,
  onSelectPlaylist,
  onOpenCreateModal,
  onRenamePlaylist,
  onDeletePlaylist,
  onChangeShellFinish,
}: CassetteTapeRackProps) {
  const colorMode = useThemeStore((s) => s.colorMode);
  const isLightMode = colorMode === 'light';

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <section
      aria-label="Cassette Tape Rack"
      data-testid="cassette-tape-rack"
      className="space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Cassette Tape Rack
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Click any cassette to load it into the deck.
          </p>
        </div>
        <button
          type="button"
          data-testid="tape-rack-new-btn"
          onClick={onOpenCreateModal}
          className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Record Mixtape</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* Master All-Library Reel Cassette */}
        <div
          data-testid="playlist-tab-all"
          role="button"
          tabIndex={0}
          onClick={() => onSelectPlaylist(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectPlaylist(null);
            }
          }}
          className={cn(
            'group relative cursor-pointer overflow-hidden rounded-locus-md border p-3.5 transition-all hover:-translate-y-0.5',
            viewedPlaylistId === null
              ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/25'
              : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
          )}
          style={{
            background: isLightMode
              ? 'linear-gradient(155deg, rgba(238,242,248,0.95), rgba(224,231,241,0.92))'
              : 'linear-gradient(155deg, rgba(24,26,32,0.96), rgba(11,12,16,0.98))',
          }}
        >
          <div className="rounded-locus-sm border border-black/10 bg-[var(--bg-elevated)] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                All Unified Tracks
              </span>
              <span className="shrink-0 rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--text-muted)]">
                MASTER
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-locus-sm bg-black/80 px-3 py-1.5">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-white/70 bg-transparent" />
              <span className="h-1 flex-1 mx-2 rounded-full bg-white/15" />
              <span className="h-3.5 w-3.5 rounded-full border-2 border-white/70 bg-transparent" />
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="font-mono tabular-nums text-[var(--text-muted)]">
              {allTracksCount} {allTracksCount === 1 ? 'track' : 'tracks'}
            </span>
            {viewedPlaylistId === null ? (
              <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-wider text-[var(--accent-primary)] uppercase">
                {activePlaylistId === null && isPlaying ? 'PLAYING' : 'LOADED'}
              </span>
            ) : null}
          </div>
        </div>

        {/* Collectible User & Curated Mixtapes */}
        {playlists.map((pl) => {
          const isViewed = viewedPlaylistId === pl.id;
          const isActivePlaying = activePlaylistId === pl.id && isPlaying;
          const isProtected = PROTECTED_PLAYLIST_IDS.has(pl.id);
          const isRenaming = renamingId === pl.id;
          const isConfirming = confirmDeleteId === pl.id;

          const finish: CassetteShellFinish = pl.shellFinish ?? 'smoked';
          const style = resolveCassetteShellStyle(finish);
          const totalSec = pl.trackIds.reduce(
            (sum, tid) => sum + (tracksById[tid]?.duration_sec ?? 0),
            0,
          );
          const badge = computeTapeLengthBadge(pl.trackIds.length, totalSec);

          return (
            <div
              key={pl.id}
              data-testid={`playlist-item-${pl.id}`}
              className={cn(
                'group relative overflow-hidden rounded-locus-md border p-3.5 transition-all hover:-translate-y-0.5',
                isViewed
                  ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/25'
                  : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
              )}
              style={{
                background: isLightMode ? style.shellBgLight : style.shellBgDark,
                borderColor: isViewed
                  ? 'var(--accent-primary)'
                  : isLightMode
                    ? style.shellBorderLight
                    : style.shellBorderDark,
              }}
            >
              {/* Paper Label */}
              <div
                onClick={() => {
                  if (!isRenaming && !isConfirming) {
                    onSelectPlaylist(pl.id);
                  }
                }}
                className="cursor-pointer rounded-locus-sm border border-black/10 p-2.5"
                style={{
                  backgroundColor: isLightMode
                    ? style.labelPaperLight
                    : style.labelPaperDark,
                  color: isLightMode ? style.labelInkLight : style.labelInkDark,
                }}
              >
                <div
                  aria-hidden="true"
                  className="-mx-2.5 -mt-2.5 mb-2 h-1 rounded-t-locus-sm"
                  style={{ backgroundColor: style.accentStripe }}
                />

                {isRenaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = renameValue.trim();
                      if (trimmed) void onRenamePlaylist(pl.id, trimmed);
                      setRenamingId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      autoFocus
                      aria-label="Rename mixtape"
                      className="h-7 min-w-0 flex-1 rounded border border-current/25 bg-transparent px-1.5 text-xs focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Save name"
                      className="flex h-7 w-7 items-center justify-center rounded bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel rename"
                      onClick={() => setRenamingId(null)}
                      className="flex h-7 w-7 items-center justify-center rounded opacity-70 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                ) : isConfirming ? (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-between gap-2 py-0.5"
                  >
                    <span className="truncate text-[11px] font-semibold text-rose-500">
                      Delete tape?
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded border border-current/20 px-2 py-0.5 text-[10px]"
                      >
                        Keep
                      </button>
                      <button
                        type="button"
                        data-testid={`confirm-delete-playlist-${pl.id}`}
                        onClick={() => {
                          void onDeletePlaylist(pl.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-semibold text-white"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold">
                      {pl.name}
                    </span>
                    <span className="shrink-0 rounded border border-current/20 px-1.5 py-0.5 font-mono text-[9px] font-bold opacity-75">
                      {badge}
                    </span>
                  </div>
                )}

                {/* Mini Spool Cutout */}
                <div className="mt-2 flex items-center justify-between rounded-locus-sm bg-black/80 px-3 py-1.5">
                  <span
                    className={cn(
                      'h-3.5 w-3.5 rounded-full border-2 border-white/75',
                      isActivePlaying && 'border-dashed locus-reel-spin',
                    )}
                  />
                  <span className="h-1 flex-1 mx-2 rounded-full bg-white/15" />
                  <span
                    className={cn(
                      'h-3.5 w-3.5 rounded-full border-2 border-white/75',
                      isActivePlaying && 'border-dashed locus-reel-spin',
                    )}
                  />
                </div>
              </div>

              {/* Footer: Track count + Shell Finish Dots + Rename/Delete */}
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'font-mono text-[10.5px] tabular-nums opacity-80',
                      finish === 'charcoal' && isLightMode
                        ? 'text-white/80'
                        : 'text-[var(--text-secondary)]',
                    )}
                  >
                    {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                  </span>
                  {/* Quick Shell Finish Dots */}
                  <div className="flex items-center gap-1 opacity-75 transition group-hover:opacity-100">
                    {CASSETTE_SHELL_FINISHES.map((sf) => (
                      <button
                        key={sf.id}
                        type="button"
                        aria-label={`Set ${pl.name} shell to ${sf.label}`}
                        title={sf.label}
                        onClick={(e) => {
                          e.stopPropagation();
                          void onChangeShellFinish(pl.id, sf.id);
                        }}
                        style={{ backgroundColor: sf.swatch }}
                        className={cn(
                          'h-2.5 w-2.5 rounded-full border transition',
                          finish === sf.id
                            ? 'scale-125 border-white ring-1 ring-black/40'
                            : 'border-black/25 opacity-60 hover:opacity-100',
                        )}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {isViewed ? (
                    <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-wider text-[var(--accent-primary)] uppercase">
                      {isActivePlaying ? 'PLAYING' : 'LOADED'}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    aria-label={`Rename ${pl.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setRenamingId(pl.id);
                      setRenameValue(pl.name);
                      setConfirmDeleteId(null);
                    }}
                    className="flex h-6 w-6 items-center justify-center rounded-locus-xs text-[var(--text-muted)] opacity-100 sm:opacity-0 transition sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-black/15 hover:text-[var(--text-primary)]"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                  </button>
                  {!isProtected ? (
                    <button
                      type="button"
                      aria-label={`Delete ${pl.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(pl.id);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded-locus-xs text-[var(--text-muted)] opacity-100 sm:opacity-0 transition sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-rose-500/20 hover:text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}

        {/* + Record New Mixtape Slot */}
        <button
          type="button"
          data-testid="tape-rack-record-card"
          onClick={onOpenCreateModal}
          className="flex min-h-[122px] flex-col items-center justify-center gap-2 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]/60 p-4 text-center text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]/40 hover:text-[var(--text-primary)]"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
            <Plus className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold">Record New Mixtape</p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Pick a shell finish &amp; curate tracks
            </p>
          </div>
        </button>
      </div>
    </section>
  );
}
