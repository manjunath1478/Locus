import { useState, type FormEvent } from 'react';
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  ListTree,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatChaptersAsText,
  parseYouTubeChapters,
  type VideoChapter,
} from '@/lib/videoChapters';
import { formatTimestamp } from '@/lib/youtube';

export interface PlayerChaptersPopoverProps {
  chapters: VideoChapter[];
  activeChapterId: string | null;
  currentTime: number;
  duration: number;
  hasCustomChapters: boolean;
  onJumpToChapter: (chapter: VideoChapter) => void;
  onStepChapter: (direction: -1 | 1) => void;
  onSaveChapters: (chapters: VideoChapter[]) => void;
  onResetChapters: () => void;
  onClose: () => void;
}

export function PlayerChaptersPopover({
  chapters,
  activeChapterId,
  currentTime,
  duration,
  hasCustomChapters,
  onJumpToChapter,
  onStepChapter,
  onSaveChapters,
  onResetChapters,
  onClose,
}: PlayerChaptersPopoverProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftText, setDraftText] = useState(() => formatChaptersAsText(chapters));
  const [quickTitle, setQuickTitle] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);

  const handleSavePasted = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseYouTubeChapters(draftText, duration);
    if (parsed.length === 0) {
      setParseError('Enter at least one line like "0:00 Introduction" or "2:15 Key Idea".');
      return;
    }
    setParseError(null);
    onSaveChapters(parsed);
    setEditorOpen(false);
  };

  const handleAddChapterHere = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    const sec = Math.max(0, Math.floor(currentTime));
    const mergedText = [
      ...chapters.map((c) => `${formatTimestamp(c.startSec)} ${c.title}`),
      `${formatTimestamp(sec)} ${trimmed}`,
    ].join('\n');
    const parsed = parseYouTubeChapters(mergedText, duration);
    if (parsed.length > 0) {
      onSaveChapters(parsed);
      setQuickTitle('');
    }
  };

  return (
    <div
      data-testid="player-chapters-popover"
      data-player-popover-surface="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute right-0 bottom-12 z-50 w-[min(340px,86vw)] overflow-hidden rounded-locus-md border border-white/15 bg-[#0c0e14]/96 text-white shadow-2xl backdrop-blur-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <ListTree className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span className="text-xs font-semibold text-white">
            Chapters
          </span>
          {chapters.length > 0 ? (
            <span className="font-mono text-[11px] tabular-nums text-white/55">
              {chapters.length}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          {chapters.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => onStepChapter(-1)}
                aria-label="Previous chapter"
                title="Previous chapter"
                className="inline-flex h-6 w-6 items-center justify-center rounded-locus-xs text-white/75 transition hover:bg-white/12 hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onStepChapter(1)}
                aria-label="Next chapter"
                title="Next chapter"
                className="inline-flex h-6 w-6 items-center justify-center rounded-locus-xs text-white/75 transition hover:bg-white/12 hover:text-white"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : null}

          <button
            type="button"
            data-testid="chapters-toggle-editor-btn"
            onClick={() => {
              setDraftText(formatChaptersAsText(chapters));
              setParseError(null);
              setEditorOpen((prev) => !prev);
            }}
            className="inline-flex h-6 items-center gap-1 rounded-locus-xs border border-white/12 bg-white/8 px-2 text-[11px] font-medium text-white/90 transition hover:bg-white/15"
          >
            <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
            <span>{editorOpen ? 'List' : 'Edit'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close chapters"
            className="inline-flex h-6 w-6 items-center justify-center rounded-locus-xs text-white/65 transition hover:bg-white/12 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {editorOpen ? (
        <form onSubmit={handleSavePasted} className="space-y-2.5 p-3">
          <p className="text-[11px] leading-relaxed text-white/65">
            Paste YouTube chapter timestamps (one per line, e.g. <span className="font-mono text-white/90">0:00 Intro</span>):
          </p>
          <textarea
            data-testid="chapters-paste-textarea"
            rows={5}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder={'0:00 Introduction\n2:30 Core Concept\n6:15 Worked Example'}
            className="w-full resize-none rounded-locus-sm border border-white/15 bg-black/50 p-2.5 font-mono text-xs text-white placeholder:text-white/35 focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {parseError ? (
            <p className="text-[11px] text-rose-300">{parseError}</p>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            {hasCustomChapters ? (
              <button
                type="button"
                onClick={() => {
                  onResetChapters();
                  setEditorOpen(false);
                }}
                className="inline-flex items-center gap-1 rounded-locus-sm px-2 py-1 text-[11px] text-white/65 transition hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              data-testid="chapters-save-btn"
              className="locus-accent-btn rounded-locus-sm px-3 py-1.5 text-xs font-semibold"
            >
              Save Chapters
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* Chapter List */}
          <div className="max-h-[220px] overflow-y-auto p-1.5">
            {chapters.length > 0 ? (
              <ul className="branch-list player-branch">
                {chapters.map((chapter) => {
                  const isActive = chapter.id === activeChapterId;
                  return (
                    <li className="branch-child" key={chapter.id}>
                      <button
                        type="button"
                        aria-current={isActive} data-testid={`chapter-item-${chapter.startSec}`}
                        onClick={() => {
                          onJumpToChapter(chapter);
                          onClose();
                        }}
                        className={cn(
                          'branch-link flex w-full items-center gap-2.5 rounded-locus-sm px-2.5 py-2 text-left transition',
                          isActive
                            ? 'bg-[var(--accent-primary)]/20 text-white'
                            : 'text-white/80 hover:bg-white/10 hover:text-white',
                        )}
                      >
                        <span
                          className={cn(
                            'shrink-0 rounded-locus-xs px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums',
                            isActive
                              ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                              : 'bg-white/10 text-white/75',
                          )}
                        >
                          {formatTimestamp(chapter.startSec)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs font-medium">
                          {chapter.title}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-3 py-5 text-center">
                <p className="text-xs text-white/65">
                  No chapters loaded for this lecture yet.
                </p>
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-locus-sm border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Paste YouTube Chapters</span>
                </button>
              </div>
            )}
          </div>

          {/* Quick Add Chapter at Current Timestamp */}
          <form
            onSubmit={handleAddChapterHere}
            className="flex items-center gap-1.5 border-t border-white/10 bg-white/[0.03] px-2.5 py-2"
          >
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={`Add chapter at ${formatTimestamp(currentTime)}...`}
              aria-label="New chapter title at current timestamp"
              className="h-7 min-w-0 flex-1 rounded-locus-sm border border-white/12 bg-black/50 px-2.5 text-[11px] text-white placeholder:text-white/40 focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Add chapter at current timestamp"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm bg-white/12 text-white transition hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </>
      )}
    </div>
  );
}
