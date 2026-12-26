import { TopHudDynamicIslands } from '@/components/layout/TopHudDynamicIslands';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Disc3,
  FileJson,
  ListMusic,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CassetteDeck } from '@/components/music/CassetteDeck';
import { CassetteJCardTracklist } from '@/components/music/CassetteJCardTracklist';
import { CassetteTapeRack } from '@/components/music/CassetteTapeRack';
import { CreatePlaylistModal } from '@/components/music/CreatePlaylistModal';
import { MusicAiImportModal } from '@/components/music/MusicAiImportModal';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { GlassCard } from '@/components/ui/GlassCard';
import { HeaderOverflowMenu } from '@/components/ui/HeaderOverflowMenu';
import { NewActionDropdown } from '@/components/ui/NewActionDropdown';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import { type CassetteShellFinish, type QuickFocusStreamPreset } from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import {
  useMusicStore,
  type GlobalMusicTrack,
  type MusicPlaylist,
} from '@/stores/useMusicStore';

export default function MusicPage() {
  const { isEmbeddedInStudyPanel } = useStudySidePanelBridge();

  const tracksById = useMusicStore((s) => s.tracksById);
  const trackOrder = useMusicStore((s) => s.trackOrder);
  const activeTrackId = useMusicStore((s) => s.activeTrackId);

  const playlistsById = useMusicStore((s) => s.playlistsById);
  const playlistOrder = useMusicStore((s) => s.playlistOrder);
  const activePlaylistId = useMusicStore((s) => s.activePlaylistId);
  const viewedPlaylistId = useMusicStore((s) => s.viewedPlaylistId);
  const setViewedPlaylistId = useMusicStore((s) => s.setViewedPlaylist);
  const isHydrated = useMusicStore((s) => s.isHydrated);

  const isPlaying = useMusicStore((s) => s.isPlaying);
  const uploadError = useMusicStore((s) => s.uploadError);

  const selectTrack = useMusicStore((s) => s.selectTrack);
  const togglePlay = useMusicStore((s) => s.togglePlay);
  const importTrackFromUrl = useMusicStore((s) => s.importTrackFromUrl);
  const uploadAudioFile = useMusicStore((s) => s.uploadAudioFile);
  const deleteTrack = useMusicStore((s) => s.deleteTrack);
  const setYtSlotElement = useMusicStore((s) => s.setYtSlotElement);

  const createPlaylist = useMusicStore((s) => s.createPlaylist);
  const renamePlaylist = useMusicStore((s) => s.renamePlaylist);
  const updatePlaylistShellFinish = useMusicStore((s) => s.updatePlaylistShellFinish);
  const deletePlaylist = useMusicStore((s) => s.deletePlaylist);
  const removeTrackFromPlaylist = useMusicStore((s) => s.removeTrackFromPlaylist);
  const reorderPlaylistTrack = useMusicStore((s) => s.reorderPlaylistTrack);
  const exportPlaylistJson = useMusicStore((s) => s.exportPlaylistJson);
  const exportPlaylistM3u = useMusicStore((s) => s.exportPlaylistM3u);
  const importPlaylistFromJson = useMusicStore((s) => s.importPlaylistFromJson);
  const clearUploadError = useMusicStore((s) => s.clearUploadError);

  const [query, setQuery] = useState('');
  const [isImportingUrl, setIsImportingUrl] = useState(false);
  const [importingStreamId, setImportingStreamId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const { requestDelete, dialogProps } = useDeleteConfirmation();
  const [aiImportModalOpen, setAiImportModalOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const clearSearch = () => {
    setQuery('');
    searchInputRef.current?.focus();
  };
  const tapeRackRef = useRef<HTMLDivElement | null>(null);
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isHydrated && viewedPlaylistId && !playlistsById[viewedPlaylistId]) {
      setViewedPlaylistId(null);
    }
  }, [isHydrated, viewedPlaylistId, playlistsById, setViewedPlaylistId]);

  const activeTrack = activeTrackId ? (tracksById[activeTrackId] ?? null) : null;
  const isActiveYouTube = Boolean(
    activeTrack &&
      activeTrack.source_type === 'youtube' &&
      (activeTrack.youtube_id || activeTrack.playlist_id),
  );

  // Register compliant >=200x200px YouTube IFrame slot whenever on Music Studio
  const studioYtSlotRef = useCallback(
    (node: HTMLDivElement | null) => {
      setYtSlotElement('studio', node);
    },
    [setYtSlotElement],
  );

  useEffect(() => {
    return () => {
      setYtSlotElement('studio', null);
    };
  }, [setYtSlotElement]);

  const playlists = useMemo<MusicPlaylist[]>(
    () =>
      playlistOrder
        .map((id) => playlistsById[id])
        .filter((p): p is MusicPlaylist => Boolean(p)),
    [playlistOrder, playlistsById],
  );

  const viewedPlaylist = viewedPlaylistId ? (playlistsById[viewedPlaylistId] ?? null) : null;

  const allTracks = useMemo(
    () =>
      trackOrder.map((id) => tracksById[id]).filter((t): t is GlobalMusicTrack => Boolean(t)),
    [trackOrder, tracksById],
  );

  const viewedBaseTracks = useMemo(() => {
    if (!viewedPlaylist) return allTracks;
    return viewedPlaylist.trackIds
      .map((id) => tracksById[id])
      .filter((t): t is GlobalMusicTrack => Boolean(t));
  }, [viewedPlaylist, tracksById, allTracks]);

  const visibleTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return viewedBaseTracks;
    return allTracks.filter(
      (t) => t.title.toLowerCase().includes(q) || (t.artist ?? '').toLowerCase().includes(q),
    );
  }, [viewedBaseTracks, allTracks, query]);

  const handlePlayTrack = (trackId: string) => {
    if (activeTrackId === trackId) {
      togglePlay();
      return;
    }
    selectTrack(trackId, true, query.trim() ? null : viewedPlaylistId);
  };

  const handleSelectTape = (playlistId: string | null) => {
    setViewedPlaylistId(playlistId);
    if (playlistId) {
      const pl = playlistsById[playlistId];
      if (pl && pl.trackIds.length > 0) {
        const firstValid = pl.trackIds.find((id) => Boolean(tracksById[id]));
        if (firstValid && !pl.trackIds.includes(activeTrackId ?? '')) {
          selectTrack(firstValid, isPlaying, playlistId);
        }
      }
    }
  };

  const handleImportUrl = async (rawUrl: string): Promise<boolean> => {
    setImportError(null);
    setStatusMessage(null);
    setIsImportingUrl(true);
    try {
      const res = await importTrackFromUrl(rawUrl, undefined, viewedPlaylistId);
      if (!res.ok) {
        setImportError(res.error ?? 'Could not import that link.');
        return false;
      }
      if (res.createdPlaylistId) {
        setViewedPlaylistId(res.createdPlaylistId);
      }
      setStatusMessage(res.notice ?? `Recorded "${res.track?.title ?? 'track'}" onto tape.`);
      return true;
    } finally {
      setIsImportingUrl(false);
    }
  };

  const handleUploadAudio = async (file: File) => {
    clearUploadError();
    setImportError(null);
    setStatusMessage(null);
    const res = await uploadAudioFile(file, viewedPlaylistId);
    if (res.ok) {
      setStatusMessage(
        `Saved "${res.track?.title ?? file.name}" for offline cassette playback.`,
      );
    }
  };

  const handleImportJson = async (file: File) => {
    setImportError(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const res = await importPlaylistFromJson(text);
      if (!res.ok) {
        setImportError(res.error ?? 'Could not import mixtape .json file.');
        return;
      }
      if (res.playlist) {
        setViewedPlaylistId(res.playlist.id);
      }
      const skippedSuffix =
        res.skippedCount && res.skippedCount > 0
          ? ` (${res.skippedCount} local-only ${res.skippedCount === 1 ? 'file' : 'files'} skipped)`
          : '';
      setStatusMessage(
        `Imported "${res.playlist?.name ?? 'Mixtape'}" (${res.addedTracks ?? 0} tracks)${skippedSuffix}.`,
      );
    } catch {
      setImportError('Failed to read uploaded .json file.');
    }
  };

  const handleQuickStream = async (preset: QuickFocusStreamPreset) => {
    setImportError(null);
    setStatusMessage(null);
    const existing = allTracks.find(
      (t) =>
        t.external_url === preset.url || (t.youtube_id && preset.url.includes(t.youtube_id)),
    );
    if (existing) {
      selectTrack(existing.id, true, null);
      setViewedPlaylistId(null);
      setStatusMessage(`Loaded "${existing.title}" into deck.`);
      return;
    }

    setImportingStreamId(preset.id);
    try {
      const res = await importTrackFromUrl(preset.url, preset.label, viewedPlaylistId);
      if (!res.ok) {
        setImportError(res.error ?? 'Could not load focus stream.');
        return;
      }
      setStatusMessage(`Loaded "${res.track?.title ?? preset.label}".`);
    } finally {
      setImportingStreamId(null);
    }
  };

  const handleCreateMixtape = async (
    name: string,
    description: string,
    shellFinish: CassetteShellFinish = 'smoked',
    initialTrackIds: string[] = [],
  ) => {
    const created = await createPlaylist(name, description, initialTrackIds, shellFinish);
    setViewedPlaylistId(created.id);
    setStatusMessage(`Recorded new mixtape "${created.name}".`);
  };

  const handleEjectToRack = () => {
    tapeRackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      className={cn(
        'relative mx-auto w-full',
        isEmbeddedInStudyPanel ? 'space-y-5 px-3.5 pt-4 pb-10' : 'workspace-page space-y-6',
      )}
    >
      {/* Unified Single-Row Page Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Cassette Studio · {playlists.length}{' '}
            {playlists.length === 1 ? 'mixtape' : 'mixtapes'} · {allTracks.length}{' '}
            {allTracks.length === 1 ? 'track' : 'tracks'}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Music
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TopHudDynamicIslands />
          <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-initial">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <label htmlFor="music-global-search" className="sr-only">
              Search tracks across all mixtapes
            </label>
            <input
              ref={searchInputRef}
              id="music-global-search"
              data-testid="music-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tracks or artists…"
              className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] py-1.5 pr-10 pl-8.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear track search"
                className="absolute top-1/2 right-0.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-locus-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                ×
              </button>
            ) : null}
          </div>

          <HeaderOverflowMenu
            testId="music-overflow-btn"
            items={[
              {
                id: 'all-tracks',
                label: 'Show All Tracks',
                icon: <ListMusic className="h-3.5 w-3.5" aria-hidden="true" />,
                active: viewedPlaylistId === null,
                onSelect: () => setViewedPlaylistId(null),
              },
              {
                id: 'tape-rack',
                label: 'Jump to Tape Rack',
                icon: <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />,
                onSelect: handleEjectToRack,
              },
              {
                id: 'import-json',
                label: 'Import Mixtape .json',
                icon: <FileJson className="h-3.5 w-3.5" aria-hidden="true" />,
                dividerBefore: true,
                onSelect: () => jsonFileInputRef.current?.click(),
              },
            ]}
          />

          <NewActionDropdown
            label="Import"
            testId="music-import-dropdown-btn"
            options={[
              {
                id: 'record-mixtape',
                label: 'Record Mixtape',
                hint: 'Create custom cassette deck tape',
                icon: <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />,
                testId: 'open-create-playlist-btn',
                onSelect: () => setCreateModalOpen(true),
              },
              {
                id: 'ai-mixtape',
                label: 'AI Mixtape Builder',
                hint: 'Copy prompt & import JSON',
                icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
                testId: 'open-music-ai-import-btn',
                onSelect: () => setAiImportModalOpen(true),
              },
              {
                id: 'upload-audio',
                label: 'Upload MP3 / WAV',
                hint: 'Save offline audio file to tape',
                icon: <Upload className="h-3.5 w-3.5" aria-hidden="true" />,
                onSelect: () => audioFileInputRef.current?.click(),
              },
            ]}
          />

          <input
            ref={jsonFileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportJson(file);
              e.target.value = '';
            }}
          />
          <input
            ref={audioFileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUploadAudio(file);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {/* Inline Feedback Banners */}
      <AnimatePresence>
        {uploadError || importError ? (
          <motion.div
            key="music-error-banner"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            role="alert"
            data-testid="music-studio-error"
            className="flex items-center justify-between gap-3 rounded-locus-md border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{uploadError || importError}</span>
            </span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => {
                clearUploadError();
                setImportError(null);
              }}
              className="rounded-locus-sm p-1 hover:bg-rose-500/15"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        ) : null}

        {statusMessage ? (
          <motion.div
            key="music-status-banner"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            role="status"
            data-testid="music-studio-status"
            className="flex items-center justify-between gap-3 rounded-locus-md border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300"
          >
            <span className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </span>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setStatusMessage(null)}
              className="rounded-locus-sm p-1 hover:bg-emerald-500/15"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Main Cassette Deck + J-Card Liner Notes Split */}
      <div
        className={cn(
          'grid grid-cols-1 items-start gap-6',
          !isEmbeddedInStudyPanel && 'lg:grid-cols-12',
        )}
      >
        {/* Left/Top: Sketch-Exact Physical Cassette Deck (Live Video/Artwork Center Window + Integrated Controls) */}
        <div className={cn('space-y-4', !isEmbeddedInStudyPanel && 'lg:col-span-7')}>
          <CassetteDeck
            viewedPlaylist={viewedPlaylist}
            viewedTracks={viewedBaseTracks}
            activeTrack={activeTrack}
            onEjectToRack={handleEjectToRack}
            ytSlotRef={studioYtSlotRef}
            isActiveYouTube={isActiveYouTube}
            compact={isEmbeddedInStudyPanel}
          />
        </div>

        {/* Right/Bottom: J-Card Fold-Out Tracklist */}
        <div className={cn(!isEmbeddedInStudyPanel && 'lg:col-span-5')}>
          {query.trim() && !visibleTracks.length ? (
            <GlassCard padding="none" variant="inset" className="my-6">
              <div className="flex flex-col items-center justify-center rounded-locus-md p-8 text-center">
                <p className="text-sm text-[var(--text-muted)]">
                  No tracks match "{query.trim()}"{' '}
                </p>
                <FlowButton
                  variant="ghost"
                  size="sm"
                  onClick={clearSearch}
                  className="mt-3"
                >
                  Clear search
                </FlowButton>
              </div>
            </GlassCard>
          ) : (
            <CassetteJCardTracklist
              viewedPlaylist={viewedPlaylist}
              tracks={visibleTracks}
              activeTrackId={activeTrackId}
              isPlaying={isPlaying}
              onPlayTrack={handlePlayTrack}
              onImportUrl={handleImportUrl}
              onUploadAudio={handleUploadAudio}
              onImportJson={handleImportJson}
              onQuickStream={handleQuickStream}
              onMoveTrack={
                viewedPlaylist && !query.trim()
                  ? (fromIdx, toIdx) =>
                      void reorderPlaylistTrack(viewedPlaylist.id, fromIdx, toIdx)
                  : undefined
              }
              onRemoveFromPlaylist={
                viewedPlaylist && !query.trim()
                  ? (tid) => void removeTrackFromPlaylist(viewedPlaylist.id, tid)
                  : undefined
              }
              onDeleteTrack={(tid) => {
                const target = tracksById[tid];
                requestDelete({
                  title: 'Delete track?',
                  description: target
                    ? `Remove "${target.title}" from your Focus Cassette library?`
                    : 'Remove this track from your library?',
                  confirmLabel: 'Delete Track',
                  onConfirm: () => deleteTrack(tid),
                });
              }}
              onExportJson={
                viewedPlaylist ? () => exportPlaylistJson(viewedPlaylist.id) : undefined
              }
              onExportM3u={
                viewedPlaylist ? () => exportPlaylistM3u(viewedPlaylist.id) : undefined
              }
              isImportingUrl={isImportingUrl}
              importingStreamId={importingStreamId}
            />
          )}
        </div>
      </div>

      {/* Physical Cassette Tape Rack */}
      <div ref={tapeRackRef} className="pt-2">
        <CassetteTapeRack
          playlists={playlists}
          tracksById={tracksById}
          allTracksCount={allTracks.length}
          viewedPlaylistId={viewedPlaylistId}
          activePlaylistId={activePlaylistId}
          isPlaying={isPlaying}
          onSelectPlaylist={handleSelectTape}
          onOpenCreateModal={() => setCreateModalOpen(true)}
          onRenamePlaylist={async (plId, nextName) => {
            await renamePlaylist(plId, nextName);
            setStatusMessage(`Relabeled mixtape to "${nextName}".`);
          }}
          onDeletePlaylist={async (plId) => {
            const name = playlistsById[plId]?.name ?? 'Mixtape';
            requestDelete({
              title: 'Delete mixtape?',
              description: `Delete "${name}"? Individual tracks remain available in your library.`,
              confirmLabel: 'Delete Mixtape',
              onConfirm: async () => {
                await deletePlaylist(plId);
                if (viewedPlaylistId === plId) setViewedPlaylistId(null);
                setStatusMessage(`Removed mixtape "${name}".`);
              },
            });
          }}
          onChangeShellFinish={async (plId, finish) => {
            await updatePlaylistShellFinish(plId, finish);
          }}
        />
      </div>

      {/* Record New Mixtape Modal */}
      <CreatePlaylistModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreate={handleCreateMixtape}
      />

      {/* AI Mixtape Builder Modal */}
      <MusicAiImportModal
        open={aiImportModalOpen}
        onClose={() => setAiImportModalOpen(false)}
        existingPlaylistNames={playlists.map((p) => p.name)}
        onImported={(playlistId, summary) => {
          setViewedPlaylistId(playlistId);
          setStatusMessage(summary);
        }}
      />
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
