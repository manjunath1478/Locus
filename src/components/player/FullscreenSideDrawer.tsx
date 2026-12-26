import {useWindowManagerStore as stage} from '@/stores/useWindowManagerStore'
import {renderStageApp} from '@/components/stage/StagePanelRegistry'
import {drag,useMedia} from '@/components/stage/controls'
import {sendSnippetToNote} from '@/lib/stageContextBridge'
import {CourseModuleTree,useCourseGroups} from '@/components/batches/CourseModuleTree'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  ListVideo,
  Play,
  Search,
  Send,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { PdfStudio } from '@/components/pdf/PdfStudio';
import {
  PlaygroundPage,
  type EmbeddedVideoTutorFrame,
} from '@/features/ai-playground/PlaygroundPage';
import { isEditableKeyboardTarget } from '@/lib/playerViewport';
import { cn } from '@/lib/utils';
import { formatTimestamp } from '@/lib/youtube';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';
import type { Batch, BatchVideo, VideoNote } from '@/types/database';

export type FullscreenPanelId = 'notes' | 'tutor' | 'pdf' | 'playlist' | 'code' | 'quiz';

export interface FullscreenSideDrawerProps {
  lessonReference?:string;
  activePanel: FullscreenPanelId;
  onChangePanel: (panel: FullscreenPanelId) => void;
  onExitFullscreen?:()=>Promise<void>;
  onClose: () => void;
  isRotatedLandscape: boolean;
  batch: Batch | null;
  video: BatchVideo;
  videos: BatchVideo[];
  notes: VideoNote[];
  currentTime: number;
  noteFocusRequestKey?: number;
  onSeekTo: (sec: number) => void;
  onSelectVideo?: (video: BatchVideo) => void;
  onToggleVideoComplete?: (batchId: string, videoId: string) => void;
  onAddNote?: (params: {
    timestampSec: number;
    contentMd: string;
    isRevisionFlagged: boolean;
  }) => Promise<void> | void;
  onDeleteNote?: (noteId: string) => void;
  onLinkMaterial?: (materialId: string | null) => void;
  onSaveReplyToVideoFolder?: (
    contentMd: string,
    titleHint?: string,
  ) => Promise<void>;
  onSnapFrame?: () => Promise<void> | void;
  snappingInFs?: boolean;
  incomingTutorFrame?: EmbeddedVideoTutorFrame | null;
  onConsumeIncomingTutorFrame?: () => void;
  onFocusWithinChange?: (focused: boolean) => void;
}

const SIDEBAR_TABS: readonly {
  id: FullscreenPanelId;
  label: string;
  icon: typeof StickyNote;
}[] = [
  { id: 'notes', label: 'Notes', icon: StickyNote },
  { id: 'tutor', label: 'AI Tutor', icon: Sparkles },
  { id: 'pdf', label: 'PDF', icon: BookOpen },
  {id:'code',label:'Code Scratchpad',icon:BookOpen},
  {id:'quiz',label:'Quick Recall',icon:StickyNote},
  { id: 'playlist', label: 'Playlist', icon: ListVideo },
];

export function FullscreenSideDrawer({
  lessonReference,
  activePanel,
  onChangePanel,
  onExitFullscreen, onClose,
  isRotatedLandscape,
  batch,
  video,
  videos,
  notes,
  currentTime,
  noteFocusRequestKey = 0,
  onSeekTo,
  onSelectVideo,
  onToggleVideoComplete,
  onAddNote,
  onDeleteNote,
  onLinkMaterial,
  onSaveReplyToVideoFolder,
  onSnapFrame,
  snappingInFs = false,
  incomingTutorFrame,
  onConsumeIncomingTutorFrame,
  onFocusWithinChange,
}: FullscreenSideDrawerProps) {
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const autoPauseWhileTyping = usePlayerStore((s) => s.autoPauseWhileTyping);
  const setAutoPauseWhileTyping = usePlayerStore(
    (s) => s.setAutoPauseWhileTyping,
  );
  const pause = usePlayerStore((s) => s.pause);
  const play = usePlayerStore((s) => s.play);

  const materialsById = useLibraryStore((s) => s.materialsById);
  const materialOrder = useLibraryStore((s) => s.materialOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const availablePdfs = useMemo(() => {
    const all = materialOrder
      .map((id) => materialsById[id])
      .filter((m) => m && m.file_type === 'pdf');
    if (activeWorkspaceId === 'all') return all;
    const scoped = all.filter(
      (m) =>
        m.workspace_ids.length === 0 ||
        m.workspace_ids.includes(activeWorkspaceId),
    );
    return scoped.length > 0 ? scoped : all;
  }, [materialOrder, materialsById, activeWorkspaceId]);

  const [selectedPdfId, setSelectedPdfId] = useState<string>(
    video.linked_material_id ?? availablePdfs[0]?.id ?? '',
  );

  useEffect(() => {
    setSelectedPdfId(video.linked_material_id ?? availablePdfs[0]?.id ?? '');
  }, [video.id, video.linked_material_id, availablePdfs]);

  // Quick-add timestamped note state
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const pausedForNoteRef = useRef(false);
  const large=useMedia('(min-width:768px)')
  const [drawerWidth,setWidth]=useState(()=>{try{return Math.min(620,Math.max(300,Number(localStorage.getItem('locus_fs_width'))||380))}catch{return 380}})
  useEffect(()=>{try{localStorage.setItem('locus_fs_width',String(drawerWidth))}catch{}},[drawerWidth])
  useEffect(()=>{if(!large&&activePanel==='code')onChangePanel('notes')},[large,activePanel,onChangePanel])
  const [noteDraft, setNoteDraft] = useState('');
  const [noteTimestampSec, setNoteTimestampSec] = useState<number | null>(null);
  const [alsoFlagRevision, setAlsoFlagRevision] = useState(false);

  const [tree,showTree]=useState(true)
  const groups=useCourseGroups(batch,videos)
  const currentGroup=groups.find(g=>g.videoIds.includes(video.id))
  // Playlist filter
  const [playlistQuery, setPlaylistQuery] = useState('');

  useEffect(() => {
    if (activePanel === 'notes' && noteFocusRequestKey > 0) {
      setNoteTimestampSec(
        Math.max(0, Math.floor(usePlayerStore.getState().currentTime)),
      );
      window.setTimeout(() => {
        noteInputRef.current?.focus();
      }, 30);
    }
  }, [activePanel, noteFocusRequestKey]);

  const filteredVideos = useMemo(() => {
    const q = playlistQuery.trim().toLowerCase();
    if (!q) return videos;
    return videos.filter((v) => v.title.toLowerCase().includes(q));
  }, [videos, playlistQuery]);

  const handleNoteFocus = () => {
    if (noteTimestampSec === null) {
      setNoteTimestampSec(
        Math.max(0, Math.floor(usePlayerStore.getState().currentTime)),
      );
    }
    if (autoPauseWhileTyping && usePlayerStore.getState().isPlaying) {
      pause();
      pausedForNoteRef.current = true;
    }
  };

  const handleSaveNote = async () => {
    const trimmed = noteDraft.trim();
    if (!trimmed || !onAddNote) return;
    const stampedSec =
      noteTimestampSec !== null
        ? noteTimestampSec
        : Math.max(0, Math.floor(usePlayerStore.getState().currentTime));

    await onAddNote({
      timestampSec: stampedSec,
      contentMd: trimmed,
      isRevisionFlagged: alsoFlagRevision,
    });

    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    setNoteDraft('');
    setNoteTimestampSec(null);
    setAlsoFlagRevision(false);

    if (pausedForNoteRef.current) {
      pausedForNoteRef.current = false;
      play();
    }
  };

  const handleNoteKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSaveNote();
    }
  };

  const handleDrawerKeyEvent = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (isEditableKeyboardTarget(e.target)) {
      e.stopPropagation();
    }
  };

  const activePdfMaterial = selectedPdfId ? materialsById[selectedPdfId] : null;

  return (
    <aside style={{['--fs-drawer-width' as string]:drawerWidth+'px'}}
      data-testid="fullscreen-side-drawer"
      aria-label="Fullscreen study tools sidebar"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={handleDrawerKeyEvent}
      onKeyUp={handleDrawerKeyEvent}
      onFocusCapture={() => onFocusWithinChange?.(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          onFocusWithinChange?.(false);
        }
      }}
      className={cn(
        'relative z-30 flex h-full shrink-0 flex-col overflow-hidden border-l border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] backdrop-blur-2xl select-text',
        'min-w-0 w-full sm:w-[var(--fs-drawer-width)]',
      )}
    >
      {large&&<div className="absolute inset-y-0 left-0 z-20 w-2 cursor-ew-resize touch-none" title="Resize drawer" onDoubleClick={()=>setWidth(380)} onPointerDown={e=>{const x=e.clientX;drag(e,c=>setWidth(Math.min(620,Math.max(300,drawerWidth+x-c))))}}/>}
      {/* Compact Header: Quick Tab Pills + Close Button */}
      <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5">
        <button
          type="button"
          className="hidden h-7 shrink-0 items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] md:inline-flex"
          onClick={async () => {
            if (activePanel === 'notes' && noteDraft.trim())
              await sendSnippetToNote({
                text: noteDraft,
                timestampSec: noteTimestampSec ?? currentTime,
                sourceTitle: video.title,
              });
            onClose();
            await onExitFullscreen?.();
            stage.getState().openFloatingWindow(
              activePanel === 'tutor'
                ? 'lumi'
                : activePanel === 'playlist'
                  ? 'video'
                  : activePanel === 'quiz'
                    ? 'flashcards'
                    : activePanel,
              { materialId: selectedPdfId },
            );
          }}
        >
          Pop Out
        </button>
        <div
          role="tablist"
          aria-label="Fullscreen sidebar tabs"
          className="locus-no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
        >
          {SIDEBAR_TABS.filter(t=>large||t.id!=="code").map((tab) => {
            const Icon = tab.icon;
            const isSelected = activePanel === tab.id;
            const badgeCount =
              tab.id === 'notes'
                ? notes.length
                : tab.id === 'playlist'
                  ? videos.length
                  : 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-testid={`fs-drawer-tab-${tab.id}`}
                aria-selected={isSelected}
                onClick={() => {
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                  onChangePanel(tab.id);
                }}
                className={cn(
                  'inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-locus-sm px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition',
                  isSelected
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
                {badgeCount > 0 ? (
                  <span className="hidden font-mono text-[10px] opacity-80 tabular-nums lg:inline">
                    {badgeCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="fs-drawer-close-btn"
          aria-label="Close fullscreen sidebar"
          onClick={() => {
            playThemeSfx(effectiveTheme, 'tap', sfxOn);
            onClose();
          }}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Panel Body */}
      <div
        className={cn(
          'min-h-0 flex-1',
          activePanel === 'tutor' ? 'flex flex-col overflow-hidden' : 'overflow-y-auto',
        )}
      >
        {/* 1. Timestamped Notes Panel */}
        {activePanel==='quiz'&&renderStageApp('flashcards')}
        {large&&activePanel==='code'&&renderStageApp('code')}
        {activePanel === 'notes' ? (
          <div
            data-testid="fs-panel-notes"
            className="flex h-full flex-col gap-3 p-3"
          >
            {/* Quick-Add Note Composer */}
            <div className="shrink-0 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span
                  data-testid="fs-note-timestamp"
                  className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-primary)] tabular-nums"
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {formatTimestamp(
                    noteTimestampSec !== null ? noteTimestampSec : currentTime,
                  )}
                </span>

                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={autoPauseWhileTyping}
                    onChange={(e) => setAutoPauseWhileTyping(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[var(--accent-primary)]"
                  />
                  <span>Auto-pause</span>
                </label>
              </div>

              <textarea
                ref={noteInputRef}
                data-testid="fs-note-input"
                aria-label="Add timestamped lecture note"
                rows={isRotatedLandscape ? 2 : 3}
                value={noteDraft}
                onFocus={handleNoteFocus}
                onChange={(e) => setNoteDraft(e.target.value)}
                onKeyDown={handleNoteKeyDown}
                placeholder="Write a timestamped note... (Ctrl+Enter to save)"
                className="w-full resize-none bg-transparent text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />

              <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={alsoFlagRevision}
                    onChange={(e) => setAlsoFlagRevision(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-amber-400"
                  />
                  <span>Flag Exam</span>
                </label>

                <div className="flex items-center gap-1.5">
                  {onSnapFrame ? (
                    <button
                      type="button"
                      data-testid="fs-action-snap"
                      disabled={snappingInFs}
                      onClick={() => void onSnapFrame()}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] disabled:opacity-50"
                    >
                      <Camera className="h-3 w-3" aria-hidden="true" />
                      <span>{snappingInFs ? 'Snapping…' : 'Snap Frame'}</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    data-testid="fs-note-save-btn"
                    disabled={!noteDraft.trim() || !onAddNote}
                    onClick={() => void handleSaveNote()}
                    className="locus-accent-btn inline-flex min-h-[30px] items-center gap-1.5 rounded-locus-sm px-3 py-1 text-xs font-semibold transition disabled:opacity-45"
                  >
                    <Send className="h-3 w-3" aria-hidden="true" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Timestamped Notes List */}
            <div className="min-h-0 flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto pr-0.5">
              {notes.length > 0 ? (
                notes.map((note) => (
                  <div
                    key={note.id}
                    data-testid={`fs-note-item-${note.id}`}
                    className="py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSeekTo(note.timestamp_sec)}
                          aria-label={`Seek video to ${formatTimestamp(note.timestamp_sec)}`}
                          className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-primary)] tabular-nums transition hover:brightness-110"
                        >
                          <Play
                            className="h-2.5 w-2.5 fill-current"
                            aria-hidden="true"
                          />
                          {formatTimestamp(note.timestamp_sec)}
                        </button>
                        {note.is_revision_flagged ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300">
                            <Flag className="h-2.5 w-2.5" aria-hidden="true" />
                            Exam
                          </span>
                        ) : null}
                      </div>

                      {onDeleteNote ? (
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label="Delete note"
                          className="flex h-6 w-6 items-center justify-center rounded-locus-xs text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-500"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">
                      {note.content_md}
                    </p>
                  </div>
                ))
              ) : (
                <div className="rounded-locus-sm border border-dashed border-[var(--border-subtle)] px-3 py-6 text-center text-xs text-[var(--text-muted)]">
                  No notes yet for this lecture. Add one above — it stamps the
                  current playback time automatically.
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* 2. Embedded Compact AI Tutor Panel */}
        {activePanel === 'tutor' ? (
          <div
            data-testid="fs-panel-tutor"
            className="flex h-full min-h-0 flex-1 flex-col p-1.5"
          >
            <PlaygroundPage
              embeddedVideoTutor={{
                batchId: batch?.id ?? video.batch_id,
                batchName: batch?.title ?? 'Batchify Lecture',
                channelTitle: batch?.channel_title || undefined,
                videoId: video.id,
                videoTitle: video.title,
                moduleTitle:currentGroup?.title,
                subtopic:currentGroup?.items.find(v=>v.id===video.id)?.subtopic,
                lectureNotes:[...notes.slice(0,5).map(n=>n.content_md.slice(0,400)),lessonReference].filter(Boolean).join('\n'),
                currentTimeSec: currentTime,
                incomingFrame: incomingTutorFrame,
                onConsumeIncomingFrame: onConsumeIncomingTutorFrame,
                onSaveReplyToVideoFolder:
                  onSaveReplyToVideoFolder ?? (async () => undefined),
                onClose,
              }}
            />
          </div>
        ) : null}

        {/* 3. Quick PDF & Formula Reference Peek Panel */}
        {activePanel === 'pdf' ? (
          <div data-testid="fs-panel-pdf" className="flex h-full flex-col">
            <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
              <label
                htmlFor="fs-linked-pdf-select"
                className="shrink-0 text-[11px] font-medium text-[var(--text-muted)]"
              >
                Deck
              </label>
              <select
                id="fs-linked-pdf-select"
                aria-label="Select PDF reference"
                value={selectedPdfId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedPdfId(val);
                  onLinkMaterial?.(val || null);
                }}
                className="h-8 min-w-0 flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="">Select PDF or formula sheet...</option>
                {availablePdfs.map((pdf) => (
                  <option key={pdf.id} value={pdf.id}>
                    {pdf.title}
                  </option>
                ))}
              </select>
            </div>

            {activePdfMaterial ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <PdfStudio materialId={activePdfMaterial.id} compact />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Quick PDF &amp; Formula Peek
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {availablePdfs.length > 0
                      ? 'Pick a PDF from your workspace above to read side-by-side in fullscreen.'
                      : 'Upload a PDF or formula sheet in Library to peek at it here while watching.'}
                  </p>
                </div>
                {availablePdfs.length > 0 ? (
                  <div className="mt-1 flex w-full flex-col gap-1.5">
                    {availablePdfs.slice(0, 4).map((pdf) => (
                      <button
                        key={pdf.id}
                        type="button"
                        onClick={() => {
                          setSelectedPdfId(pdf.id);
                          onLinkMaterial?.(pdf.id);
                        }}
                        className="flex items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
                      >
                        <BookOpen
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{pdf.title}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        {/* 4. Full Batchify Playlist Panel */}
        {activePanel === 'playlist' ? (
          <div
            data-testid="fs-panel-playlist"
            className="flex h-full flex-col gap-2.5 p-2.5"
          >
            <div className="flex items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
              <button
                type="button"
                aria-pressed={tree}
                onClick={() => showTree(true)}
                className={cn(
                  'flex-1 rounded-locus-xs px-2.5 py-1 text-[11px] font-medium transition',
                  tree
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                Module Tree
              </button>
              <button
                type="button"
                aria-pressed={!tree}
                onClick={() => showTree(false)}
                className={cn(
                  'flex-1 rounded-locus-xs px-2.5 py-1 text-[11px] font-medium transition',
                  !tree
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                Flat List
              </button>
            </div>
            {tree?<CourseModuleTree mode="fullscreen" groups={groups} activeVideoId={video.id} onPlay={v=>onSelectVideo?.(v)}/>:<>
            <div className="relative shrink-0">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                data-testid="fs-playlist-search"
                value={playlistQuery}
                onChange={(e) => setPlaylistQuery(e.target.value)}
                placeholder={`Filter ${videos.length} lectures...`}
                aria-label="Filter playlist lectures"
                className="h-8 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-2.5 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {filteredVideos.map((item) => {
                const isCurrent = item.id === video.id;
                const pct =
                  item.duration_sec > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (item.last_watched_sec / item.duration_sec) * 100,
                        ),
                      )
                    : 0;
                return (
                  <div
                    key={item.id}
                    data-testid={`fs-playlist-item-${item.id}`}
                    className={cn(
                      'flex items-center gap-2 rounded-locus-sm border px-2 py-2 transition',
                      isCurrent
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                        : 'border-transparent bg-[var(--bg-pill-track)]/60 hover:border-[var(--border-subtle)] hover:bg-[var(--bg-pill-track)]',
                    )}
                  >
                    <button
                      type="button"
                      aria-label={
                        item.is_completed
                          ? `Mark ${item.title} not revised`
                          : `Mark ${item.title} revised`
                      }
                      onClick={() => {
                        if (batch && onToggleVideoComplete) {
                          onToggleVideoComplete(batch.id, item.id);
                        }
                      }}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:text-[var(--accent-primary)]"
                    >
                      {item.is_completed ? (
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-500"
                          aria-hidden="true"
                        />
                      ) : (
                        <span className="font-mono text-[11px] tabular-nums">
                          {item.position + 1}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playThemeSfx(effectiveTheme, 'tap', sfxOn);
                        onSelectVideo?.(item);
                      }}
                      className="flex min-w-0 flex-1 flex-col text-left"
                    >
                      <span
                        className={cn(
                          'line-clamp-2 text-xs leading-snug',
                          isCurrent
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'font-medium text-[var(--text-secondary)]',
                        )}
                      >
                        {item.title}
                      </span>

                      <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                        <span>{formatTimestamp(item.duration_sec)}</span>
                        {item.is_completed ? (
                          <span className="font-sans font-semibold text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400">
                            Revised
                          </span>
                        ) : item.last_watched_sec > 0 ? (
                          <span className="text-[var(--accent-primary)]">
                            {pct}%
                          </span>
                        ) : null}
                      </div>

                      {pct > 0 && !item.is_completed ? (
                        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-black/20">
                          <div
                            style={{
                              width: `${pct}%`,
                              backgroundColor: 'var(--accent-primary)',
                            }}
                            className="h-full rounded-full"
                          />
                        </div>
                      ) : null}
                    </button>
                  </div>
                );
              })}

              {filteredVideos.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  No lectures match &ldquo;{playlistQuery}&rdquo;.
                </p>
              ) : null}
            </div></>}
          </div>
        ) : null}
      </div>
    </aside>
  );
}
