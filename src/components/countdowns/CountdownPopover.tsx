import { useEffect, useState, type FormEvent } from 'react';
import { CalendarClock, Palette, Pin, Plus, Trash2, X } from 'lucide-react';
import { CountdownStickerGlyph } from '@/components/countdowns/CountdownStickerGlyph';
import {
  resolveCountdownAccent,
  COUNTDOWN_MATTE_ACCENTS,
  COUNTDOWN_STICKER_ICONS,
  getDefaultStickerMetaForIndex,
  type CountdownStickerIcon,
} from '@/lib/countdownUtils';
import { cn } from '@/lib/utils';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { ExamCountdownCard, DisplayPicker } from './ExamCountdownCard';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';

export interface CountdownPopoverProps {
  onClose: () => void;
}

export function CountdownPopover({ onClose }: CountdownPopoverProps) {
  const items = useCountdownStore((s) => s.items);
  const stickerMetaById = useCountdownStore((s) => s.stickerMetaById);
  const createCountdown = useCountdownStore((s) => s.createCountdown);
  const updateCountdownStyle = useCountdownStore((s) => s.updateCountdownStyle);
  const togglePinCountdown = useCountdownStore((s) => s.togglePinCountdown);
  const deleteCountdown = useCountdownStore((s) => s.deleteCountdown);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [adding, setAdding] = useState(false);
  const { requestDelete, dialogProps } = useDeleteConfirmation();
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [dateInput, setDateInput] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 16);
  });
  const [color, setColor] = useState<string>(COUNTDOWN_MATTE_ACCENTS[3].hex);
  const [stickerIcon, setStickerIcon] = useState<CountdownStickerIcon>('GraduationCap');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateInput) return;
    const parsed = new Date(dateInput);
    if (Number.isNaN(parsed.getTime())) return;
    await createCountdown({
      title: title.trim(),
      targetDateIso: parsed.toISOString(),
      workspaceId: activeWorkspaceId === 'all' ? null : activeWorkspaceId,
      colorToken: color,
      isPinned: true,
      stickerStyle: 'matte-sticker',
      stickerIcon,
    });
    setTitle('');
    setAdding(false);
  };

  const sorted = [...items].sort(
    (a, b) => Date.parse(a.target_date) - Date.parse(b.target_date),
  );

  return (
    <div
      role="dialog"
      aria-label="Exam and milestone countdowns"
      data-testid="countdown-popover"
      className="locus-overlay-safe w-[360px] max-w-[calc(100vw-24px)] rounded-[var(--radius-modal)] border p-3.5"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <h3 className="text-xs font-semibold tracking-wide text-[var(--text-primary)] uppercase">
            Exam &amp; Milestone Countdowns
          </h3>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="countdown-add-toggle"
            onClick={() => setAdding((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>Add</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close countdowns"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {adding ? (
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="mb-3 space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-3"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Physics Mid-Sem, GATE Mock..."
            aria-label="Countdown title"
            data-testid="countdown-title-input"
            className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <input
            type="datetime-local"
            value={dateInput}
            onChange={(e) => setDateInput(e.target.value)}
            aria-label="Target date and time"
            className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />

          {/* Sticker Icon Selector (8 Icons) */}
          <div>
            <span className="block text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Sticker Icon
            </span>
            <div className="mt-1 grid grid-cols-4 gap-1">
              {COUNTDOWN_STICKER_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  aria-label={`Sticker icon ${ic}`}
                  onClick={() => setStickerIcon(ic)}
                  className={cn(
                    'inline-flex h-7 w-full items-center justify-center rounded-locus-sm border transition',
                    stickerIcon === ic
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <CountdownStickerGlyph icon={ic} className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </div>

          {/* Calm Matte Accent Swatches (6) + Save */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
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
                      ? 'scale-110 border-[var(--text-primary)]'
                      : 'border-transparent opacity-75 hover:opacity-100',
                  )}
                  style={{ backgroundColor: acc.hex }}
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={!title.trim()}
              data-testid="countdown-submit-btn"
              className="locus-accent-btn rounded-full px-3.5 py-1 text-[11px] font-semibold disabled:opacity-45"
            >
              Save
            </button>
          </div>
        </form>
      ) : null}

      <div className="max-h-80 space-y-2 overflow-y-auto pr-0.5">
        {sorted.length === 0 ? (
          <p className="py-5 text-center text-xs text-[var(--text-muted)]">
            No countdowns yet. Add an exam or deadline to pin it here.
          </p>
        ) : (
          sorted.map((item, idx) => {
            const meta = stickerMetaById[item.id] ?? getDefaultStickerMetaForIndex(idx);

            const accent = resolveCountdownAccent(item.color_token);
            const isEditing = editingId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-2.5 transition"
              >
                <ExamCountdownCard item={item} nowMs={nowMs}>
                  <button
                    type="button"
                    onClick={() => setEditingId((prev) => (prev === item.id ? null : item.id))}
                    aria-label={`Customize ${item.title} sticker`}
                    title="Customize sticker"
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full transition',
                      isEditing
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Palette className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void togglePinCountdown(item.id)}
                    aria-label={
                      item.is_pinned ? `Unpin ${item.title}` : `Pin ${item.title} to Top Bar`
                    }
                    title={item.is_pinned ? 'Pinned to Top Bar' : 'Pin to Top Bar'}
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full transition',
                      item.is_pinned
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Pin className="h-3 w-3" aria-hidden="true" />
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
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </ExamCountdownCard>

                {isEditing ? (
                  <div className="mt-2.5 space-y-2 border-t border-[var(--border-subtle)] pt-2">
                    <DisplayPicker id={item.id} meta={meta} />
                    <div className="grid grid-cols-4 gap-1 study-ui">
                      {COUNTDOWN_STICKER_ICONS.map((ic) => (
                        <button
                          key={ic}
                          type="button"
                          aria-label={`Set icon ${ic}`}
                          onClick={() =>
                            void updateCountdownStyle(item.id, {
                              stickerIcon: ic,
                            })
                          }
                          className={cn(
                            'inline-flex h-6 w-full items-center justify-center rounded-locus-xs border transition',
                            meta.icon === ic
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]',
                          )}
                        >
                          <CountdownStickerGlyph icon={ic} className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {COUNTDOWN_MATTE_ACCENTS.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          aria-label={`Set accent ${acc.label}`}
                          onClick={() =>
                            void updateCountdownStyle(item.id, {
                              colorToken: acc.hex,
                            })
                          }
                          style={{ backgroundColor: acc.hex }}
                          className={cn(
                            'h-4.5 w-4.5 rounded-full transition-transform',
                            accent.id === acc.id
                              ? 'scale-120 ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-transparent'
                              : 'opacity-70 hover:opacity-100',
                          )}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
