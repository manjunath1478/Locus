import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, Palette, Plus, Trash2, X } from 'lucide-react';
import { CountdownStickerGlyph } from '@/components/countdowns/CountdownStickerGlyph';
import {
  COUNTDOWN_MATTE_ACCENTS,
  COUNTDOWN_STICKER_ICONS,
  getDefaultStickerMetaForIndex,
  resolveCountdownAccent,
  type CountdownStickerIcon,
} from '@/lib/countdownUtils';
import { cn } from '@/lib/utils';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { ExamCountdownCard, DisplayPicker } from './ExamCountdownCard';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

function formatStampDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

interface PopoverAnchorPos {
  top: number;
  left: number;
}

export function DashboardCountdownStrip() {
  const items = useCountdownStore((s) => s.items);
  const { requestDelete, dialogProps } = useDeleteConfirmation();
  const stickerMetaById = useCountdownStore((s) => s.stickerMetaById);
  const createCountdown = useCountdownStore((s) => s.createCountdown);
  const updateCountdownStyle = useCountdownStore((s) => s.updateCountdownStyle);
  const deleteCountdown = useCountdownStore((s) => s.deleteCountdown);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [popoverPos, setPopoverPos] = useState<PopoverAnchorPos | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [title, setTitle] = useState('');
  const [dateInput, setDateInput] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().slice(0, 16);
  });
  const [color, setColor] = useState<string>(COUNTDOWN_MATTE_ACCENTS[3].hex);
  const [stickerIcon, setStickerIcon] = useState<CountdownStickerIcon>('GraduationCap');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!editingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingId(null);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        popoverRef.current?.contains(target) ||
        target.closest('[data-countdown-palette-trigger="true"]')
      ) {
        return;
      }
      setEditingId(null);
    };
    const onScrollOrResize = () => {
      setEditingId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [editingId]);

  const scoped =
    activeWorkspaceId === 'all'
      ? items
      : items.filter((item) => !item.workspace_id || item.workspace_id === activeWorkspaceId);

  const visible = [...(scoped.length > 0 ? scoped : items)]
    .sort((a, b) => Date.parse(a.target_date) - Date.parse(b.target_date))
    .slice(0, 6);

  const editingItemIndex = visible.findIndex((it) => it.id === editingId);
  const editingItem = editingItemIndex >= 0 ? visible[editingItemIndex] : null;
  const editingMeta = editingItem
    ? (stickerMetaById[editingItem.id] ?? getDefaultStickerMetaForIndex(editingItemIndex))
    : null;
  const editingAccent = editingItem ? resolveCountdownAccent(editingItem.color_token) : null;

  const handleOpenCustomizer = (itemId: string, triggerEl: HTMLButtonElement) => {
    if (editingId === itemId) {
      setEditingId(null);
      return;
    }
    const rect = triggerEl.getBoundingClientRect();
    const popW = Math.min(326, window.innerWidth - 24);
    const clampedLeft = Math.max(
      12,
      Math.min(window.innerWidth - popW - 12, rect.right - popW),
    );
    const preferredTop = rect.bottom + 8;
    const clampedTop = Math.max(12, Math.min(preferredTop, window.innerHeight - 470));
    setPopoverPos({ top: clampedTop, left: clampedLeft });
    setEditingId(itemId);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateInput) return;
    const dt = new Date(dateInput);
    if (Number.isNaN(dt.getTime())) return;
    await createCountdown({
      title: title.trim(),
      targetDateIso: dt.toISOString(),
      workspaceId: activeWorkspaceId === 'all' ? null : activeWorkspaceId,
      colorToken: color,
      isPinned: visible.length === 0,
      stickerStyle: 'matte-sticker',
      stickerIcon,
    });
    setTitle('');
    setComposerOpen(false);
  };

  return (
    <section
      aria-label="Exam and milestone countdowns"
      data-testid="dashboard-countdown-strip"
      className="apple-grouped-surface relative flex h-full flex-col gap-4 rounded-locus-md p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <CalendarClock
            className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <h2 className="whitespace-nowrap text-sm font-semibold text-[var(--text-primary)]">
            Upcoming Countdowns
          </h2>
          {visible.length > 0 ? (
            <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--text-secondary)]">
              {visible.length}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          data-testid="dashboard-add-countdown-btn"
          aria-label={composerOpen ? 'Close countdown form' : 'Add countdown'}
          title={composerOpen ? 'Close' : 'Add countdown'}
          onClick={() => setComposerOpen((v) => !v)}
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] active:scale-[0.98]"
        >
          {composerOpen ? (
            <X className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          )}
        </button>
      </div>

      {composerOpen ? (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="glass-card space-y-3 rounded-locus-md p-4"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Milestone or exam title (e.g., Linear Algebra Finals)"
              aria-label="Milestone title"
              className="min-h-[38px] min-w-[200px] flex-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <input
              type="datetime-local"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              aria-label="Target date"
              className="min-h-[38px] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!title.trim()}
              className="locus-accent-btn inline-flex min-h-[38px] items-center rounded-[var(--radius-md)] px-4 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-45"
            >
              Save
            </button>
          </div>

          {/* Icon and accent */}
          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="flex flex-wrap items-center gap-1">
              {COUNTDOWN_STICKER_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  aria-label={`Select icon ${ic}`}
                  onClick={() => setStickerIcon(ic)}
                  className={cn(
                    'inline-flex h-7 w-7 items-center justify-center rounded-locus-sm border transition',
                    stickerIcon === ic
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <CountdownStickerGlyph icon={ic} className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {COUNTDOWN_MATTE_ACCENTS.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  aria-label={`Accent ${acc.label}`}
                  title={acc.label}
                  onClick={() => setColor(acc.hex)}
                  className={cn(
                    'h-5 w-5 rounded-full border-2 transition',
                    color === acc.hex
                      ? 'scale-115 border-[var(--text-primary)]'
                      : 'border-transparent opacity-75 hover:opacity-100',
                  )}
                  style={{ backgroundColor: acc.hex }}
                />
              ))}
            </div>
          </div>
        </form>
      ) : null}

      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,228px),1fr))]">
        {visible.length === 0 ? (
          <div className="flex w-full flex-col items-center justify-center rounded-locus-md border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center">
            <p className="text-xs text-[var(--text-muted)]">
              No exam or milestone countdowns yet. Add an exam to track your target date.
            </p>
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="mt-2.5 inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create first countdown</span>
            </button>
          </div>
        ) : null}
        {visible.map((item) => (
          <ExamCountdownCard key={item.id} item={item} nowMs={nowMs}>
            <button
              type="button"
              data-countdown-palette-trigger="true"
              data-testid={`countdown-customize-btn-${item.id}`}
              onClick={(e) => handleOpenCustomizer(item.id, e.currentTarget)}
              aria-label={`Customize ${item.title} sticker`}
              title="Customize countdown"
              className={cn(
                'inline-flex h-6 w-6 items-center justify-center rounded-full transition',
                editingId === item.id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] opacity-100'
                  : 'text-[var(--text-muted)] opacity-60 hover:bg-black/8 hover:text-[var(--text-primary)] hover:opacity-100 focus-visible:opacity-100 [[data-mode=extra-dark]_&]:hover:bg-white/10',
              )}
            >
              <Palette className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                requestDelete({
                  title: 'Delete countdown?',
                  description: `Remove "${item.title}" countdown?`,
                  confirmLabel: 'Delete Countdown',
                  onConfirm: () => deleteCountdown(item.id),
                })
              }
              aria-label={`Delete ${item.title}`}
              title="Delete countdown"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-black/8 hover:text-rose-500 [[data-mode=extra-dark]_&]:hover:bg-white/10"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          </ExamCountdownCard>
        ))}
      </div>

      {visible.length > 0 ? (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]/60 pt-3 text-[11px] text-[var(--text-muted)]">
          <span className="truncate">
            Next milestone:{' '}
            <strong className="font-medium text-[var(--text-primary)]">
              {visible[0].title}
            </strong>
          </span>
          <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-secondary)]">
            Target {formatStampDate(visible[0].target_date)}
          </span>
        </div>
      ) : null}

      {editingItem &&
      editingMeta &&
      editingAccent &&
      popoverPos &&
      typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popoverRef}
              role="dialog"
              aria-label={`Customize ${editingItem.title}`}
              data-testid={`countdown-customizer-${editingItem.id}`}
              style={{
                position: 'fixed',
                top: popoverPos.top,
                left: popoverPos.left,
              }}
              className="study-ui locus-overlay-safe z-[80] max-h-[calc(100dvh-24px)] w-[min(326px,calc(100vw-24px))] overflow-auto space-y-3 rounded-locus-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3.5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                  {editingItem.title}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  aria-label="Close sticker customizer"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <DisplayPicker id={editingItem.id} meta={editingMeta} />
              <div>
                <span className="block text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  Sticker Icon
                </span>
                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                  {COUNTDOWN_STICKER_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      aria-label={`Icon ${ic}`}
                      onClick={() =>
                        void updateCountdownStyle(editingItem.id, {
                          stickerIcon: ic,
                        })
                      }
                      className={cn(
                        'inline-flex h-8 w-full items-center justify-center rounded-locus-sm border transition',
                        editingMeta.icon === ic
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <CountdownStickerGlyph icon={ic} className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  Calm Matte Accent
                </span>
                <div className="mt-1.5 flex items-center justify-between gap-1.5">
                  {COUNTDOWN_MATTE_ACCENTS.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      aria-label={`Accent ${acc.label}`}
                      title={acc.label}
                      onClick={() =>
                        void updateCountdownStyle(editingItem.id, {
                          colorToken: acc.hex,
                        })
                      }
                      style={{ backgroundColor: acc.hex }}
                      className={cn(
                        'h-6 w-6 rounded-full transition-transform',
                        editingAccent.hex.toLowerCase() === acc.hex.toLowerCase()
                          ? 'scale-115 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-transparent'
                          : 'opacity-80 hover:scale-105 hover:opacity-100',
                      )}
                    />
                  ))}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      <ConfirmDeleteDialog {...dialogProps} />
    </section>
  );
}
