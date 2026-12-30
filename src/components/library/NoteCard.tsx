import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CheckSquare,
  FolderInput,
  Lock,
  Mic,
  Pin,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { getNoteMedia } from '@/lib/dexie';
import {
  extractNoteCardSummary,
  getTrashDaysRemaining,
  NOTE_COLOR_TOKENS,
  NOTE_FONT_FAMILIES,
} from '@/lib/noteStudioUtils';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import { FlowButton } from '@/components/ui/FlowButton';
import type { Material } from '@/types/database';

export interface NoteCardProps {
  material: Material;
  viewMode: 'grid' | 'list';
  inTrash?: boolean;
  onOpen: (material: Material) => void;
  onTogglePin: (materialId: string) => void;
  onToggleArchive: (materialId: string) => void;
  onTrash: (materialId: string) => void;
  onRestore: (materialId: string) => void;
  onDeletePermanent: (materialId: string) => void;
  onToggleChecklistItem: (
    materialId: string,
    blockId: string,
    itemId: string,
  ) => void;
  onMoveToFolder?: (material: Material) => void;
}

export function NoteCard({
  material,
  viewMode,
  inTrash = false,
  onOpen,
  onTogglePin,
  onToggleArchive,
  onTrash,
  onRestore,
  onDeletePermanent,
  onToggleChecklistItem,
  onMoveToFolder,
}: NoteCardProps) {
  const colorMode = useThemeStore((s) => s.colorMode);
  const motionMode = useThemeStore((s) => s.motionMode);
  const isDark = colorMode === 'extra-dark';
  const minimalMotion = motionMode === 'minimal';

  const summary = useMemo(() => extractNoteCardSummary(material), [material]);
  const { meta, checklistBlockId, checklistItems, checkedCount, mediaPreviewId, audioCount } =
    summary;
  const colorToken = NOTE_COLOR_TOKENS[meta.cardColor];
  const fontClass =
    NOTE_FONT_FAMILIES.find((f) => f.id === meta.fontFamily)?.className ??
    'font-sans';

  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!mediaPreviewId || meta.isLocked) {
      setThumbUrl(null);
      return;
    }
    let active = true;
    let objUrl: string | null = null;
    void getNoteMedia(mediaPreviewId).then((rec) => {
      if (!active || !rec?.blob) return;
      objUrl = URL.createObjectURL(rec.blob);
      setThumbUrl(objUrl);
    });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [mediaPreviewId, meta.isLocked]);

  const cardStyle = {
    backgroundColor: isDark ? colorToken.darkCardBg : colorToken.lightCardBg,
    borderColor: isDark ? colorToken.darkCardBorder : colorToken.lightCardBorder,
  };

  const editedDateLabel = useMemo(() => {
    const dt = new Date(material.updated_at);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  }, [material.updated_at]);

  const previewChecklistLimit = viewMode === 'list' ? 4 : 7;
  const visibleChecklistItems = useMemo(
    () => checklistItems.slice(0, previewChecklistLimit),
    [checklistItems, previewChecklistLimit],
  );
  const remainingChecklistCount = Math.max(
    0,
    checklistItems.length - visibleChecklistItems.length,
  );

  const trashDaysLeft = inTrash ? getTrashDaysRemaining(meta.trashedAt) : 0;

  return (
    <motion.article
      data-testid={`material-card-${material.id}`}
      style={cardStyle}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      className={cn(
        'group relative flex flex-col border transition duration-200',
        !minimalMotion && 'hover:-translate-y-1 hover:shadow-lg',
        viewMode === 'grid'
          ? 'mb-3.5 break-inside-avoid rounded-[var(--radius-card)] overflow-hidden glass-card'
          : 'rounded-[var(--radius-card)] px-4 py-3 glass-card inset',
      )}
    >
      {/* Thumbnail Preview Strip (Grid view or small inline in List) */}
      {thumbUrl && viewMode === 'grid' && !meta.isLocked ? (
        <FlowButton
          variant="ghost"
          onClick={() => onOpen(material)}
          className="block w-full overflow-hidden border-b border-[var(--border-subtle)] bg-black/[0.03] px-0 py-0"
        >
          <img
            src={thumbUrl}
            alt={material.title}
            className="max-h-44 w-full object-cover transition duration-300 group-hover:scale-[1.05]"
          />
        </FlowButton>
      ) : null}

      <div
        className={cn(
          'flex flex-1 flex-col',
          viewMode === 'grid' ? 'p-3.5' : 'gap-1.5',
        )}
      >
        {/* Top Row: Title & Pin Badge */}
        <div className="flex items-start justify-between gap-2">
          <FlowButton
            variant="ghost"
            onClick={() => onOpen(material)}
            className="min-w-0 flex-1 justify-start overflow-hidden whitespace-normal text-left px-0 py-0"
          >
            <h3
              className={cn(
                'line-clamp-2 break-words font-display text-[15px] leading-snug font-semibold text-[var(--text-primary)]',
              )}
            >
              {material.title.replace(/(\*\*|__)/g, '')}
            </h3>
          </FlowButton>

          {!inTrash ? (
            <FlowButton
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin(material.id);
              }}
              aria-label={meta.isPinned ? 'Unpin note' : 'Pin note'}
              data-testid={`note-pin-btn-${material.id}`}
              className={cn(
                'h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                meta.isPinned
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-[0_0_12px_color-mix(in_srgb,var(--accent-primary)_30%)]'
                  : 'text-[var(--text-muted)] opacity-80 hover:bg-black/5 hover:text-[var(--text-primary)] [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-within:!opacity-100 [[data-mode=extra-dark]_&]:hover:bg-white/10',
              )}
            >
              <Pin
                className={cn('h-3.5 w-3.5', meta.isPinned && 'fill-current')}
                aria-hidden="true"
              />
            </FlowButton>
          ) : null}
        </div>

        {/* Locked Shield OR Live Checklist / Snippet */}
        {meta.isLocked ? (
          <FlowButton
            variant="ghost"
            onClick={() => onOpen(material)}
            className="mt-2.5 flex items-center gap-2.5 rounded-locus-sm border border-[var(--border-subtle)] bg-black/[0.03] px-3 py-2.5 text-left [[data-mode=extra-dark]_&]:bg-white/[0.04] px-0 py-0"
          >
            <Lock
              className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[var(--text-primary)]">
                Locked Note
              </p>
              <p className="text-[11px] text-[var(--text-muted)] blur-[2px] select-none">
                Protected study content hidden
              </p>
            </div>
          </FlowButton>
        ) : (
          <div className={cn('mt-2 space-y-2', fontClass)}>
            {checklistBlockId && checklistItems.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 pb-0.5">
                  <span
                    data-testid={`card-checklist-progress-${material.id}`}
                    className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-black/[0.03] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--text-muted)] [[data-mode=extra-dark]_&]:bg-white/[0.05]"
                  >
                    <CheckSquare className="h-2.5 w-2.5 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span>
                      {checkedCount}/{checklistItems.length}
                    </span>
                  </span>
                </div>

                {visibleChecklistItems.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    data-testid={`card-check-${material.id}-${item.id}`}
                    aria-pressed={item.checked}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleChecklistItem(material.id, checklistBlockId, item.id);
                    }}
                    className={cn(
                      'group/chk flex w-full cursor-pointer items-start gap-2 rounded-locus-sm px-0 py-1 text-left text-xs leading-snug transition',
                      'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                      !minimalMotion && 'active:scale-[0.99]',
                      item.checked
                        ? 'text-[var(--text-muted)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {item.checked ? (
                      <CheckSquare
                        className={cn(
                          'mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]',
                          !minimalMotion && 'transition-transform duration-150 group-active/chk:scale-90',
                        )}
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className={cn(
                          'mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]',
                          !minimalMotion && 'transition-transform duration-150 group-active/chk:scale-90',
                        )}
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={cn(
                        'min-w-0 flex-1 line-clamp-2',
                        item.checked && 'line-through opacity-75',
                      )}
                    >
                      {item.text || 'Untitled item'}
                    </span>
                  </button>
                ))}

                {remainingChecklistCount > 0 ? (
                  <FlowButton
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpen(material)}
                    className="pl-0.5 font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] px-0 py-0"
                  >
                    + {remainingChecklistCount} more {remainingChecklistCount === 1 ? 'item' : 'items'}
                  </FlowButton>
                ) : null}
              </div>
            ) : summary.snippet ? (
              <FlowButton
                variant="ghost"
                onClick={() => onOpen(material)}
                className="block w-full min-w-0 overflow-hidden whitespace-normal text-left px-0 py-0"
              >
                <p
                  className={cn(
                    'break-words text-[13px] leading-relaxed text-[var(--text-secondary)]',
                    viewMode === 'grid' ? 'line-clamp-5' : 'line-clamp-2',
                  )}
                >
                  {summary.snippet}
                </p>
              </FlowButton>
            ) : null}
          </div>
        )}

        {/* Tags & Audio Indicator */}
        {(summary.tags.length > 0 || audioCount > 0) && !meta.isLocked ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            {summary.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-locus-xs border border-[var(--border-subtle)] bg-black/[0.03] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)] [[data-mode=extra-dark]_&]:bg-white/[0.05]"
              >
                {tag}
              </span>
            ))}
            {audioCount > 0 ? (
              <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[var(--accent-primary)]">
                <Mic className="h-3 w-3" aria-hidden="true" />
                <span>{audioCount}</span>
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Footer: Date + Clean Card Actions */}
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
          <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
            {inTrash
              ? `${trashDaysLeft}d left in Trash`
              : editedDateLabel}
          </span>

          <div className="flex items-center gap-1">
            {inTrash ? (
              <>
                <FlowButton
                  variant="secondary"
                  size="sm"
                  data-testid={`note-restore-${material.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRestore(material.id);
                  }}
                  aria-label="Restore note"
                  className={cn(
                    'h-8 items-center gap-1 rounded-locus-sm border border-emerald-500/35 bg-emerald-500/12 px-2.5 text-[11px] font-semibold text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300 px-0',
                  )}
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Restore</span>
                </FlowButton>
                <FlowButton
                  variant="danger"
                  size="sm"
                  data-testid={`note-purge-${material.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeletePermanent(material.id);
                  }}
                  aria-label="Delete permanently"
                  className="h-8 w-8 items-center justify-center rounded-locus-sm px-0 py-0"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </FlowButton>
              </>
            ) : (
              <>
                {onMoveToFolder ? (
                  <FlowButton
                    variant="ghost"
                    size="sm"
                    data-testid={`note-move-folder-${material.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveToFolder(material);
                    }}
                    aria-label={`Move ${material.title} to folder`}
                    title="Move to folder"
                    className={cn(
                      'h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-black/5 hover:text-[var(--text-primary)] [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-within:!opacity-100 [[data-mode=extra-dark]_&]:hover:bg-white/10 px-0 py-0',
                    )}
                  >
                    <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
                  </FlowButton>
                ) : null}
                <FlowButton
                  variant="ghost"
                  size="sm"
                  data-testid={`note-archive-${material.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleArchive(material.id);
                  }}
                  aria-label={meta.isArchived ? 'Unarchive note' : 'Archive note'}
                  title={meta.isArchived ? 'Unarchive' : 'Archive'}
                  className={cn(
                    'h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-black/5 hover:text-[var(--text-primary)] [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-within:!opacity-100 [[data-mode=extra-dark]_&]:hover:bg-white/10 px-0 py-0',
                  )}
                >
                  {meta.isArchived ? (
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </FlowButton>
                <FlowButton
                  variant="danger"
                  size="sm"
                  data-testid={`note-trash-${material.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onTrash(material.id);
                  }}
                  aria-label={`Move ${material.title} to Trash`}
                  title="Move to Trash"
                  className={cn(
                    'h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-rose-500/12 hover:text-rose-500 [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-within:!opacity-100 px-0 py-0',
                  )}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </FlowButton>
              </>
            )}
          </div>
        </div>
      </div>
    </motion.article>
  );
}
