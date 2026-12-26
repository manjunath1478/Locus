import { validStream } from '@/lib/qaRules';
import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Download,
  FileJson,
  Link2,
  Loader2,
  Pause,
  Play,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AddToPlaylistPopover } from '@/components/music/AddToPlaylistPopover';
import {
  computeTapeLengthBadge,
  formatTrackTime,
  QUICK_FOCUS_STREAMS,
  type QuickFocusStreamPreset,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import type { GlobalMusicTrack, MusicPlaylist } from '@/stores/useMusicStore';

export interface CassetteJCardTracklistProps {
  viewedPlaylist: MusicPlaylist | null;
  tracks: GlobalMusicTrack[];
  activeTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (trackId: string) => void;
  onImportUrl: (url: string) => Promise<boolean>;
  onUploadAudio: (file: File) => Promise<void>;
  onImportJson: (file: File) => Promise<void>;
  onQuickStream: (preset: QuickFocusStreamPreset) => Promise<void>;
  onMoveTrack?: (fromIdx: number, toIdx: number) => void;
  onRemoveFromPlaylist?: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onExportJson?: () => void;
  onExportM3u?: () => void;
  isImportingUrl: boolean;
  importingStreamId: string | null;
}

function EqualizerIndicator() {
  return (
    <span aria-label="Playing" className="inline-flex h-3 items-end gap-[2px]">
      <span
        className="locus-eq-bar h-full w-[2px] rounded-full bg-[var(--accent-primary)]"
        style={{ animationDelay: '0ms' }}
      />
      <span
        className="locus-eq-bar h-full w-[2px] rounded-full bg-[var(--accent-primary)]"
        style={{ animationDelay: '160ms' }}
      />
      <span
        className="locus-eq-bar h-full w-[2px] rounded-full bg-[var(--accent-primary)]"
        style={{ animationDelay: '320ms' }}
      />
    </span>
  );
}

export function CassetteJCardTracklist({
  viewedPlaylist,
  tracks,
  activeTrackId,
  isPlaying,
  onPlayTrack,
  onImportUrl,
  onUploadAudio,
  onImportJson,
  onQuickStream,
  onMoveTrack,
  onRemoveFromPlaylist,
  onDeleteTrack,
  onExportJson,
  onExportM3u,
  isImportingUrl,
  importingStreamId,
}: CassetteJCardTracklistProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const totalSec = tracks.reduce((sum, t) => sum + (t.duration_sec ?? 0), 0);
  const tapeBadge = computeTapeLengthBadge(tracks.length, totalSec);

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlDraft.trim()) return;
    if (!validStream(urlDraft)) return;
    const ok = await onImportUrl(urlDraft);
    if (ok) {
      setUrlDraft('');
    }
  };

  return (
    <section
      aria-label="Cassette J-Card Liner Notes Tracklist"
      data-testid="cassette-jcard-tracklist"
      className="glass-card overflow-hidden rounded-locus-lg border border-[var(--border-subtle)]"
    >
      {/* J-Card Spine Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-5 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-bold tracking-widest text-[var(--accent-primary)] uppercase">
              J-CARD LINER NOTES · {tapeBadge}
            </span>
            <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
              {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
            </span>
          </div>
          <h2 className="mt-0.5 truncate font-display text-base font-semibold text-[var(--text-primary)]">
            {viewedPlaylist ? viewedPlaylist.name : 'All Unified Tracks'}
          </h2>
          {viewedPlaylist?.description ? (
            <p className="truncate text-xs text-[var(--text-muted)]">
              {viewedPlaylist.description}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="jcard-toggle-add-drawer"
            onClick={() => setDrawerOpen((prev) => !prev)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-locus-sm border px-3 text-xs font-semibold transition',
              drawerOpen
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)] hover:border-[var(--accent-border)]',
            )}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Track</span>
          </button>

          <button
            type="button"
            data-testid="import-playlist-json-btn"
            onClick={() => jsonInputRef.current?.click()}
            title="Import mixtape from .json file"
            className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-[11px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
          >
            <FileJson className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Import .json</span>
          </button>
          <input
            ref={jsonInputRef}
            data-testid="import-playlist-json-input"
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImportJson(file);
              e.target.value = '';
            }}
            className="hidden"
          />

          {viewedPlaylist && onExportJson ? (
            <button
              type="button"
              onClick={onExportJson}
              title="Export mixtape as .json"
              className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>.json</span>
            </button>
          ) : null}

          {viewedPlaylist && onExportM3u ? (
            <button
              type="button"
              onClick={onExportM3u}
              title="Export mixtape as .m3u"
              className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>.m3u</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Quick Add Track Drawer (YouTube URL / Local MP3 / .json Import / Quick Focus Streams) */}
      <AnimatePresence initial={false}>
        {drawerOpen ? (
          <motion.div
            key="jcard-add-drawer"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/45"
          >
            <div className="space-y-3 p-4">
              <form
                onSubmit={(e) => void handleUrlSubmit(e)}
                className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
              >
                <div className="relative min-w-0 flex-1">
                  <Link2
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    aria-invalid={!!urlDraft && !validStream(urlDraft)}
                    data-testid="music-import-url-input"
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    placeholder="Paste YouTube, YouTube Music, or direct MP3 URL..."
                    className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  data-testid="music-import-submit-btn"
                  disabled={isImportingUrl}
                  className="locus-accent-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-locus-sm px-3.5 text-xs font-semibold disabled:opacity-50"
                >
                  {isImportingUrl ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{isImportingUrl ? 'Recording...' : 'Add to Tape'}</span>
                </button>
              </form>
              {urlDraft && !validStream(urlDraft) && (
                <p role="alert" className="text-xs text-rose-500">
                  Enter a valid HTTP or HTTPS URL
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="music-upload-mp3-btn"
                  onClick={() => audioInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload MP3 / WAV</span>
                </button>
                <input
                  ref={audioInputRef}
                  data-testid="music-upload-audio-input"
                  type="file"
                  accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void onUploadAudio(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                >
                  <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Import Mixtape .json</span>
                </button>
              </div>

              {/* 1-Click Focus Streams */}
              <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2">
                {QUICK_FOCUS_STREAMS.map((preset) => {
                  const busy = importingStreamId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`quick-stream-${preset.id}`}
                      disabled={busy}
                      onClick={() => void onQuickStream(preset)}
                      className="flex items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 px-3 py-2 text-left transition hover:border-[var(--accent-border)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {preset.label}
                        </p>
                        <p className="truncate text-[10.5px] text-[var(--text-muted)]">
                          {preset.subtitle} · {preset.sourceLabel}
                        </p>
                      </div>
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent-primary)]" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Numbered J-Card Paper Track Rows (A1, A2, A3...) */}
      {tracks.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            This tape side is blank.
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Click &ldquo;Add Track&rdquo; above to paste a YouTube link, upload an MP3, or load
            a Quick Focus Stream.
          </p>
        </div>
      ) : (
        <ol className="divide-y divide-[var(--border-subtle)]/70">
          {tracks.map((track, idx) => {
            const isCurrent = track.id === activeTrackId;
            const isRowPlaying = isCurrent && isPlaying;
            const canDeleteFromLibrary = track.unified_source !== 'ambient';
            const slotCode = `A${idx + 1}`;

            return (
              <li
                key={track.id}
                data-testid={`jcard-track-row-${track.id}`}
                className={cn(
                  'group flex items-center gap-3 px-4 py-2.5 transition-colors sm:px-5',
                  isCurrent
                    ? 'bg-[var(--accent-soft)]/70'
                    : 'hover:bg-[var(--bg-pill-track)]/65',
                )}
              >
                {/* Play / Track Index Code (A1, A2...) */}
                <button
                  type="button"
                  onClick={() => onPlayTrack(track.id)}
                  aria-label={isRowPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                  className={cn(
                    'flex h-8 w-10 shrink-0 items-center justify-center rounded-locus-sm border font-mono text-[11px] font-bold transition',
                    isCurrent
                      ? 'border-[var(--accent-border)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] group-hover:border-[var(--accent-border)] group-hover:text-[var(--accent-primary)]',
                  )}
                >
                  {isRowPlaying ? (
                    <EqualizerIndicator />
                  ) : isCurrent ? (
                    <Play className="ml-0.5 h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  ) : (
                    <>
                      <span className="group-hover:hidden">{slotCode}</span>
                      <Play
                        className="ml-0.5 hidden h-3.5 w-3.5 fill-current group-hover:inline"
                        aria-hidden="true"
                      />
                    </>
                  )}
                </button>

                {/* Track Title & Artist */}
                <button
                  type="button"
                  onClick={() => onPlayTrack(track.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p
                    className={cn(
                      'truncate text-xs font-semibold sm:text-[13px]',
                      isCurrent ? 'text-[var(--accent-primary)]' : 'text-[var(--text-primary)]',
                    )}
                  >
                    {track.title}
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {track.artist ?? 'Offline Focus Studio'}
                  </p>
                </button>

                {/* Duration (Monospace Tabular) */}
                <span className="hidden shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)] sm:inline">
                  {track.ambient_id
                    ? '∞'
                    : track.duration_sec && track.duration_sec > 0
                      ? formatTrackTime(track.duration_sec)
                      : 'STREAM'}
                </span>

                {/* Row Controls */}
                <div className="flex shrink-0 items-center gap-1">
                  {isRowPlaying ? (
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track.id)}
                      aria-label={`Pause ${track.title}`}
                      className="hidden h-7 w-7 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--bg-elevated)] text-[var(--accent-primary)] sm:flex"
                    >
                      <Pause className="h-3 w-3 fill-current" aria-hidden="true" />
                    </button>
                  ) : null}

                  <AddToPlaylistPopover trackId={track.id} trackTitle={track.title} />

                  {viewedPlaylist && onMoveTrack ? (
                    <>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveTrack(idx, idx - 1)}
                        aria-label={`Move ${track.title} up`}
                        className="hidden h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-muted)] opacity-100 sm:opacity-0 transition sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-25 sm:flex"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx >= tracks.length - 1}
                        onClick={() => onMoveTrack(idx, idx + 1)}
                        aria-label={`Move ${track.title} down`}
                        className="hidden h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-muted)] opacity-100 sm:opacity-0 transition sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-25 sm:flex"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  ) : null}

                  {viewedPlaylist && onRemoveFromPlaylist ? (
                    <button
                      type="button"
                      onClick={() => onRemoveFromPlaylist(track.id)}
                      aria-label={`Remove ${track.title} from tape`}
                      title="Remove from tape"
                      className="flex h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-muted)] opacity-60 transition group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : canDeleteFromLibrary ? (
                    <button
                      type="button"
                      onClick={() => onDeleteTrack(track.id)}
                      aria-label={`Delete ${track.title} from library`}
                      title="Delete from library"
                      className="flex h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-muted)] opacity-60 transition group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
