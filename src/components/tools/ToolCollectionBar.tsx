import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  CopyPlus,
  Download,
  FileCode2,
  FileText,
  FolderOpen,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { HeaderOverflowMenu } from '@/components/ui/HeaderOverflowMenu';
import { UniverseScopePill } from '@/components/tools/UniverseScopeControl';
import { pushSmartToast } from '@/components/ui/SmartToast';
import type { UniverseScope } from '@/features/universe/universeUtils';
import type { ToolCollectionRecord } from '@/lib/dexie';
import {
  exportToolCollectionJson,
  exportToolCollectionMarkdown,
  getCollectionItemCount,
  TOOL_COLLECTION_META,
} from '@/lib/toolCollections';
import { cn } from '@/lib/utils';
import type { ToolType } from '@/types/database';

export interface ToolCollectionBarProps {
  toolType: ToolType;
  collections: ToolCollectionRecord[];
  activeCollection: ToolCollectionRecord | null;
  activePayload: unknown;
  hiddenCount?: number;
  showOtherUniverse?: boolean;
  onToggleShowOtherUniverse?: () => void;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void | Promise<unknown>;
  onRename: (id: string, nextName: string) => void | Promise<unknown>;
  onDuplicate: (id: string) => void | Promise<unknown>;
  onDelete: (id: string) => void | Promise<unknown>;
  onScopeChange: (id: string, nextScope: UniverseScope) => void | Promise<unknown>;
  extraExportLabel?: string;
  onExtraExport?: () => void;
  className?: string;
}

export function ToolCollectionBar({
  toolType,
  collections,
  activeCollection,
  activePayload,
  hiddenCount = 0,
  showOtherUniverse = false,
  onToggleShowOtherUniverse,
  onSelect,
  onCreate,
  onRename,
  onDuplicate,
  onDelete,
  onScopeChange,
  extraExportLabel,
  onExtraExport,
  className,
}: ToolCollectionBarProps) {
  const meta = TOOL_COLLECTION_META[toolType];

  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const createInputRef = useRef<HTMLInputElement | null>(null);

  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (isCreating) {
      createInputRef.current?.focus();
    }
  }, [isCreating]);

  useEffect(() => {
    if (isRenaming) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [isRenaming]);

  // Reset inline modes when switching active file
  useEffect(() => {
    setIsRenaming(false);
    setConfirmDeleteId(null);
  }, [activeCollection?.id]);

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    await onCreate(trimmed);
    setNewName('');
    setIsCreating(false);
    pushSmartToast(`Created ${meta.singular.toLowerCase()} "${trimmed}"`, 'success');
  };

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeCollection) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setIsRenaming(false);
      return;
    }
    await onRename(activeCollection.id, trimmed);
    setIsRenaming(false);
    pushSmartToast(`Renamed to "${trimmed}"`, 'success');
  };

  const handleDuplicateClick = async () => {
    if (!activeCollection) return;
    await onDuplicate(activeCollection.id);
    pushSmartToast(`Duplicated "${activeCollection.name}"`, 'success');
  };

  const handleDeleteConfirm = async () => {
    if (!activeCollection || confirmDeleteId !== activeCollection.id) return;
    const deletedName = activeCollection.name;
    await onDelete(activeCollection.id);
    setConfirmDeleteId(null);
    pushSmartToast(`Deleted "${deletedName}"`, 'info');
  };

  const handleExportJson = () => {
    if (!activeCollection) return;
    const filename = exportToolCollectionJson(
      toolType,
      activeCollection.name,
      activePayload,
    );
    pushSmartToast(`Exported ${filename}`, 'info');
  };

  const handleExportMd = () => {
    if (!activeCollection) return;
    const filename = exportToolCollectionMarkdown(
      toolType,
      activeCollection.name,
      activePayload,
    );
    pushSmartToast(`Exported ${filename}`, 'info');
  };

  return (
    <div
      data-testid={`tool-collection-bar-${toolType}`}
      className={cn(
        'collection-strip liquid-glass relative z-30 rounded-locus-md px-3.5 py-2.5',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Saved Files / Collections Tabs */}
        <div
          role="tablist"
          aria-label={`Saved ${meta.plural}`}
          className="flex w-full min-w-0 items-center sm:w-auto sm:flex-1 gap-1.5 overflow-x-auto py-0.5"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm bg-[var(--bg-pill-track)] text-[var(--text-muted)]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </span>

          {collections.map((col, index) => {
            const isActive = col.id === activeCollection?.id;
            const itemCount =
              isActive
                ? getCollectionItemCount(toolType, JSON.stringify(activePayload ?? {}))
                : getCollectionItemCount(toolType, col.payloadJson);
            return (
              <button
                key={col.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive || (!activeCollection && index === 0) ? 0 : -1}
                onKeyDown={(event) => {
                  let next: number;
                  switch (event.key) {
                    case 'ArrowRight': next = (index + 1) % collections.length; break;
                    case 'ArrowLeft': next = (index + collections.length - 1) % collections.length; break;
                    case 'Home': next = 0; break;
                    case 'End': next = collections.length - 1; break;
                    default: return;
                  }
                  event.preventDefault();
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
                  onSelect(collections[next]!.id);
                }}
                data-testid={`tool-collection-tab-${col.id}`}
                onClick={() => onSelect(col.id)}
                className={cn(
                  'inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-locus-sm border px-3 py-1 text-xs font-medium whitespace-nowrap transition',
                  isActive
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                )}
              >
                <span className="max-w-[160px] truncate">{col.name}</span>
                <span
                  className={cn(
                    'font-mono text-[10px] tabular-nums',
                    isActive ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]',
                  )}
                >
                  {itemCount}{toolType==='whiteboard'?' elements':''}
                </span>
              </button>
            );
          })}

          {collections.length === 0 ? (
            <span className="px-2 text-xs text-[var(--text-muted)]">
              No {meta.plural.toLowerCase()} in this view
            </span>
          ) : null}

          {hiddenCount > 0 && onToggleShowOtherUniverse ? (
            <button
              type="button"
              data-testid={`tool-show-other-universe-${toolType}`}
              aria-pressed={showOtherUniverse}
              onClick={onToggleShowOtherUniverse}
              className={cn(
                'inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap transition',
                showOtherUniverse
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              <span>
                {showOtherUniverse
                  ? `Showing Other Universe (+${hiddenCount})`
                  : `Show Other Universe (+${hiddenCount})`}
              </span>
            </button>
          ) : null}
        </div>

        {/* Right: Primary New + Scope + Overflow Actions Menu */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            data-testid={`tool-collection-new-${toolType}`}
            onClick={() => {
              setIsCreating((v) => !v);
              setIsRenaming(false);
              setConfirmDeleteId(null);
            }}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[var(--accent-primary)] transition hover:brightness-110 active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>New {meta.singular}</span>
          </button>

          {activeCollection ? (
            <>
              <UniverseScopePill
                scope={activeCollection.universeScope}
                onChange={(nextScope) => void onScopeChange(activeCollection.id, nextScope)}
              />

              <HeaderOverflowMenu
                key={activeCollection.id}
                label={`More actions for ${activeCollection.name}`}
                testId={`tool-collection-more-${toolType}`}
                items={[
                  {
                    id: 'rename', label: `Rename ${meta.singular}`, icon: <Pencil size={14} />,
                    testId: `tool-collection-rename-${toolType}`,
                    onSelect: () => {
                      setRenameValue(activeCollection.name);
                      setIsRenaming(true);
                      setIsCreating(false);
                      setConfirmDeleteId(null);
                    },
                  },
                  {
                    id: 'duplicate', label: 'Duplicate', icon: <CopyPlus size={14} />,
                    testId: `tool-collection-duplicate-${toolType}`,
                    onSelect: () => void handleDuplicateClick(),
                  },
                  {
                    id: 'json', label: 'Export JSON', icon: <FileCode2 size={14} />, dividerBefore: true,
                    testId: `tool-collection-export-json-${toolType}`, onSelect: handleExportJson,
                  },
                  {
                    id: 'md', label: 'Export Markdown', icon: <FileText size={14} />,
                    testId: `tool-collection-export-md-${toolType}`, onSelect: handleExportMd,
                  },
                  ...(extraExportLabel && onExtraExport ? [{
                    id: 'extra', label: `Export ${extraExportLabel}`, icon: <Download size={14} />, onSelect: onExtraExport,
                  }] : []),
                  {
                    id: 'delete', label: `Delete ${meta.singular}`, icon: <Trash2 size={14} />, danger: true, dividerBefore: true,
                    testId: `tool-collection-delete-${toolType}`,
                    onSelect: () => {
                      setConfirmDeleteId(activeCollection.id);
                      setIsCreating(false);
                      setIsRenaming(false);
                    },
                  },
                ]}
              />
            </>
          ) : null}
        </div>
      </div>

      {/* Inline Create Bar */}
      {isCreating ? (
        <form
          onSubmit={(e) => void handleCreateSubmit(e)}
          className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-2.5"
        >
          <input
            ref={createInputRef}
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsCreating(false);
                setNewName('');
              }
            }}
            placeholder={`New ${meta.singular} name...`}
            aria-label={`New ${meta.singular} name`}
            data-testid={`tool-collection-new-input-${toolType}`}
            className="min-h-[36px] min-w-[180px] flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            data-testid={`tool-collection-new-confirm-${toolType}`}
            className="locus-accent-btn inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-locus-sm px-3.5 text-xs font-semibold whitespace-nowrap disabled:opacity-45"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCreating(false);
              setNewName('');
            }}
            aria-label={`Cancel new ${meta.singular.toLowerCase()}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>
      ) : null}

      {/* Inline Rename Bar */}
      {isRenaming && activeCollection ? (
        <form
          onSubmit={(e) => void handleRenameSubmit(e)}
          className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-2.5"
        >
          <input
            ref={renameInputRef}
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsRenaming(false);
              }
            }}
            aria-label={`Rename ${activeCollection.name}`}
            data-testid={`tool-collection-rename-input-${toolType}`}
            className="min-h-[36px] min-w-[180px] flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!renameValue.trim()}
            data-testid={`tool-collection-rename-confirm-${toolType}`}
            className="locus-accent-btn inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-locus-sm px-3.5 text-xs font-semibold whitespace-nowrap disabled:opacity-45"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save Name</span>
          </button>
          <button
            type="button"
            onClick={() => setIsRenaming(false)}
            aria-label="Cancel rename"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>
      ) : null}

      {/* Inline Delete Confirmation */}
      {confirmDeleteId && activeCollection && confirmDeleteId === activeCollection.id ? (
        <div
          role="alertdialog"
          aria-label={`Confirm delete ${activeCollection.name}`}
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-locus-sm border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs"
        >
          <span className="font-medium text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300">
            Delete {meta.singular.toLowerCase()} &ldquo;{activeCollection.name}&rdquo;? This cannot be undone.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="min-h-[30px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3 text-xs font-medium whitespace-nowrap text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid={`tool-collection-delete-confirm-${toolType}`}
              onClick={() => void handleDeleteConfirm()}
              className="min-h-[30px] rounded-locus-sm bg-rose-600 px-3 text-xs font-semibold whitespace-nowrap text-white hover:bg-rose-500"
            >
              Delete
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
