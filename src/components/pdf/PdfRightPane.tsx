import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Edit3,
  Eye,
  Flag,
  Loader2,
  MessageSquare,
  Play,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  EmbeddedPdfPageContext,
  EmbeddedPdfTutorSnippet,
} from '@/features/ai-playground/PlaygroundPage';
import {
  parsePageJumpTokens,
  parseSafeMarkdownBlocks,
  type MarkdownBlock,
  type PageAnnotationPayload,
  type PdfCommentPin,
} from '@/lib/pdfUtils';
import { cn } from '@/lib/utils';
import { formatTimestamp } from '@/lib/youtube';
import type { Material } from '@/types/database';

const LazyPlaygroundPage = lazy(() =>
  import('@/features/ai-playground/PlaygroundPage').then((m) => ({
    default: m.PlaygroundPage,
  })),
);

export type PdfRightPaneTab = 'notes' | 'ai';

export interface PdfLinkedLecture {
  batchId: string;
  batchTitle: string;
  videoId: string;
  videoTitle: string;
  timestampSec: number;
  notePreview?: string;
}

export interface PdfRevisionPinItem {
  id: string;
  title: string;
  excerpt: string | null;
  deep_link: string | null;
}

export interface PdfRightPaneProps {
  onDigest?:()=>void;
  material: Material;
  currentPage: number;
  numPages: number;
  activeTab: PdfRightPaneTab;
  onTabChange: (tab: PdfRightPaneTab) => void;
  onClose?: () => void;
  onJumpToPage: (pageNumber: number) => void;

  // Companion Note
  noteTitle: string;
  noteContent: string;
  onChangeNoteContent: (nextMd: string) => void;
  noteSaveState: 'saved' | 'saving';

  // Page Sticky Comments & Links
  currentPageAnnotation: PageAnnotationPayload;
  commentDraft: string;
  onChangeCommentDraft: (text: string) => void;
  pendingPinCoords: { page: number; x: number; y: number } | null;
  selectedCommentId: string | null;
  onSaveComment: () => void;
  onDeleteComment: (pinId: string) => void;
  linkedLectures: PdfLinkedLecture[];
  onNavigateLecture: (batchId: string, videoId: string, timestampSec: number) => void;
  revisionPins: PdfRevisionPinItem[];
  onSendToRevision: () => void;

  // Embedded AI Tutor
  incomingSnippet: EmbeddedPdfTutorSnippet | null;
  onConsumeIncomingSnippet: () => void;
  onSaveAiReplyToNote: (contentMd: string, titleHint?: string) => Promise<void>;
  onReadActivePageContext?: () => Promise<EmbeddedPdfPageContext | null>;
}

function renderTextWithPageJumps(
  text: string,
  onJumpToPage: (p: number) => void,
): ReactNode[] {
  const tokens = parsePageJumpTokens(text);
  return tokens.map((tok, idx) =>
    tok.kind === 'page' ? (
      <button
        key={idx}
        type="button"
        onClick={() => onJumpToPage(tok.page)}
        className="mx-0.5 inline-flex items-center rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
      >
        {tok.label}
      </button>
    ) : (
      <span key={idx}>{tok.value}</span>
    ),
  );
}

function renderCompanionMarkdownBlock(
  block: MarkdownBlock,
  idx: number,
  onJumpToPage: (p: number) => void,
): ReactNode {
  switch (block.type) {
    case 'heading': {
      const sizeClass =
        block.level === 1
          ? 'text-base font-bold mt-2 mb-1.5'
          : block.level === 2
            ? 'text-sm font-semibold mt-3.5 mb-1'
            : 'text-xs font-semibold mt-2.5 mb-1';
      return (
        <div
          key={idx}
          role="heading"
          aria-level={block.level}
          className={cn('font-display text-[var(--text-primary)]', sizeClass)}
        >
          {renderTextWithPageJumps(block.text, onJumpToPage)}
        </div>
      );
    }
    case 'list':
      return (
        <ul
          key={idx}
          className="my-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]"
        >
          {block.items.map((item, itemIdx) => (
            <li key={itemIdx}>{renderTextWithPageJumps(item, onJumpToPage)}</li>
          ))}
        </ul>
      );
    case 'quote':
      return (
        <blockquote
          key={idx}
          className="my-2 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)]"
        >
          {renderTextWithPageJumps(block.text, onJumpToPage)}
        </blockquote>
      );
    case 'code':
      return (
        <pre
          key={idx}
          className="my-2 overflow-x-auto rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5 font-mono text-[11px] text-[var(--text-primary)]"
        >
          <code>{block.code}</code>
        </pre>
      );
    case 'paragraph':
    default:
      return (
        <p
          key={idx}
          className="my-1.5 text-xs leading-relaxed text-[var(--text-secondary)]"
        >
          {renderTextWithPageJumps(block.text, onJumpToPage)}
        </p>
      );
  }
}

export function PdfRightPane({
  onDigest,
  material,
  currentPage,
  numPages,
  activeTab,
  onTabChange,
  onClose,
  onJumpToPage,
  noteTitle,
  noteContent,
  onChangeNoteContent,
  noteSaveState,
  currentPageAnnotation,
  commentDraft,
  onChangeCommentDraft,
  pendingPinCoords,
  selectedCommentId,
  onSaveComment,
  onDeleteComment,
  linkedLectures,
  onNavigateLecture,
  revisionPins,
  onSendToRevision,
  incomingSnippet,
  onConsumeIncomingSnippet,
  onSaveAiReplyToNote,
  onReadActivePageContext,
}: PdfRightPaneProps) {
  const [noteViewMode, setNoteViewMode] = useState<'write' | 'preview'>('write');

  const previewBlocks = useMemo(
    () => parseSafeMarkdownBlocks(noteContent),
    [noteContent],
  );

  const referencedPages = useMemo(() => {
    const pages = new Set<number>();
    for (const tok of parsePageJumpTokens(noteContent)) {
      if (tok.kind === 'page') pages.add(tok.page);
    }
    return Array.from(pages).sort((a, b) => a - b);
  }, [noteContent]);

  return (
    <div
      data-testid="pdf-right-pane"
      className="flex h-full w-full flex-col bg-[var(--bg-elevated)]"
    >
      {onDigest&&<button className="min-h-11 shrink-0 text-xs font-semibold text-[var(--accent-primary)]" onClick={onDigest}>Export Highlights to Note</button>}
      {/* Tab Bar Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-2">
        <div
          role="tablist"
          aria-label="Study companion tabs"
          className="grid flex-1 grid-cols-2 gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'notes'}
            data-testid="pdf-right-tab-notes"
            onClick={() => onTabChange('notes')}
            className={cn(
              'inline-flex h-7 items-center justify-center gap-1.5 rounded-locus-sm px-2 text-xs font-medium transition',
              activeTab === 'notes'
                ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Notes</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ai'}
            data-testid="pdf-right-tab-ai"
            onClick={() => onTabChange('ai')}
            className={cn(
              'inline-flex h-7 items-center justify-center gap-1.5 rounded-locus-sm px-2 text-xs font-medium transition',
              activeTab === 'ai'
                ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <Sparkles
              className="h-3.5 w-3.5 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <span>AI Tutor</span>
          </button>
        </div>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close right panel"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Tab Panel Body */}
      {activeTab === 'ai' ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <Suspense
            fallback={
              <div className="flex h-full min-h-[260px] items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
                <span>Loading AI Tutor...</span>
              </div>
            }
          >
            <LazyPlaygroundPage
              embeddedPdfTutor={{
                materialId: material.id,
                pdfTitle: material.title.replace(/\.pdf$/i, ''),
                currentPage,
                numPages,
                incomingSnippet,
                onConsumeIncomingSnippet,
                onSaveReplyToNote: onSaveAiReplyToNote,
                readPageContext: onReadActivePageContext,
                onClose,
              }}
            />
          </Suspense>
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3.5">
          {/* Linked Markdown Companion Note */}
          <section data-testid="pdf-companion-note-section">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  {noteTitle}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {noteSaveState === 'saving' ? 'Saving...' : 'Saved'}
                </span>
                <div className="inline-flex rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setNoteViewMode('write')}
                    aria-label="Edit note"
                    className={cn(
                      'inline-flex h-6 items-center gap-1 rounded-locus-xs px-1.5 text-[10px] font-medium transition',
                      noteViewMode === 'write'
                        ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]',
                    )}
                  >
                    <Edit3 className="h-3 w-3" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNoteViewMode('preview')}
                    aria-label="Preview note"
                    className={cn(
                      'inline-flex h-6 items-center gap-1 rounded-locus-xs px-1.5 text-[10px] font-medium transition',
                      noteViewMode === 'preview'
                        ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]',
                    )}
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    <span>Read</span>
                  </button>
                </div>
              </div>
            </div>

            {noteViewMode === 'write' ? (
              <div className="space-y-2">
                <textarea
                  rows={6}
                  value={noteContent}
                  onChange={(e) => onChangeNoteContent(e.target.value)}
                  data-testid="pdf-companion-note-textarea"
                  placeholder={`Write study notes for ${material.title.replace(/\.pdf$/i, '')}... Use [p. ${currentPage}] to link pages.`}
                  className="w-full resize-y rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeNoteContent(
                        `${noteContent ? `${noteContent.trimEnd()}\n\n` : ''}- [p. ${currentPage}] `,
                      )
                    }
                    className="inline-flex h-6 items-center rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 font-mono text-[10px] font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
                  >
                    + Link [p. {currentPage}]
                  </button>

                  {referencedPages.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1">
                      {referencedPages.slice(0, 6).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => onJumpToPage(p)}
                          className="rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
                        >
                          p.{p}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div
                data-testid="pdf-companion-note-preview"
                className="min-h-[140px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
              >
                {previewBlocks.length > 0 ? (
                  previewBlocks.map((block, idx) =>
                    renderCompanionMarkdownBlock(block, idx, onJumpToPage),
                  )
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    No notes yet. Switch to Edit or select text in the PDF to send quotes here.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Per-page Sticky Comments */}
          <section className="border-t border-[var(--border-subtle)] pt-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Page {currentPage} Comments ({currentPageAnnotation.comments.length})
              </h3>
              {pendingPinCoords ? (
                <span className="rounded-locus-xs bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] text-amber-400">
                  Pin p.{pendingPinCoords.page}
                </span>
              ) : null}
            </div>

            <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2">
              <textarea
                rows={2}
                value={commentDraft}
                onChange={(e) => onChangeCommentDraft(e.target.value)}
                placeholder={`Pin comment on page ${currentPage}...`}
                data-testid="pdf-comment-input"
                className="w-full resize-none bg-transparent text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  data-testid="pdf-comment-save-btn"
                  disabled={!commentDraft.trim()}
                  onClick={onSaveComment}
                  className="inline-flex h-7 items-center gap-1 rounded-locus-sm bg-[var(--accent-primary)] px-2.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-40"
                >
                  <Send className="h-3 w-3" aria-hidden="true" />
                  <span>Pin</span>
                </button>
              </div>
            </div>

            <div className="mt-2 space-y-1.5">
              {currentPageAnnotation.comments.map((cmt: PdfCommentPin) => (
                <div
                  key={cmt.id}
                  className={cn(
                    'rounded-locus-sm border p-2 text-xs transition',
                    selectedCommentId === cmt.id
                      ? 'border-amber-400/50 bg-amber-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-1.5">
                      <MessageSquare
                        className="mt-0.5 h-3 w-3 shrink-0 text-amber-400"
                        aria-hidden="true"
                      />
                      <p className="leading-relaxed text-[var(--text-primary)]">
                        {cmt.text}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteComment(cmt.id)}
                      aria-label="Remove comment"
                      className="shrink-0 text-[10px] text-[var(--text-muted)] hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Linked Batchify Lectures */}
          {linkedLectures.length > 0 ? (
            <section className="border-t border-[var(--border-subtle)] pt-4">
              <h3 className="mb-2 font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Linked Lectures
              </h3>
              <div className="space-y-1.5">
                {linkedLectures.map((lec) => (
                  <button
                    key={lec.videoId}
                    type="button"
                    onClick={() =>
                      onNavigateLecture(lec.batchId, lec.videoId, lec.timestampSec)
                    }
                    className="flex w-full items-start gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
                  >
                    <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-primary)]">
                      <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      {formatTimestamp(lec.timestampSec)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {lec.videoTitle}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {lec.notePreview || lec.batchTitle}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {/* Exam Revision Pins */}
          <section className="border-t border-[var(--border-subtle)] pt-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Revision Pins ({revisionPins.length})
              </h3>
              <button
                type="button"
                onClick={onSendToRevision}
                className="text-[11px] font-semibold text-amber-600 hover:underline [[data-mode=extra-dark]_&]:text-amber-400"
              >
                + Pin p.{currentPage}
              </button>
            </div>
            {revisionPins.length > 0 ? (
              <div className="space-y-1.5">
                {revisionPins.map((pin) => {
                  const pageMatch = pin.deep_link?.match(/page=(\d+)/);
                  const targetPage = pageMatch ? Number(pageMatch[1]) : 1;
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={() => onJumpToPage(targetPage)}
                      className="flex w-full items-center justify-between gap-2 rounded-locus-sm border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-left transition hover:bg-amber-500/15"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {pin.excerpt || pin.title}
                        </p>
                        <p className="font-mono text-[10px] text-amber-700 [[data-mode=extra-dark]_&]:text-amber-400">
                          Jump to Page {targetPage}
                        </p>
                      </div>
                      <Flag className="h-3.5 w-3.5 shrink-0 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-400" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--text-muted)]">
                Pin page {currentPage} to revisit before exam day.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
