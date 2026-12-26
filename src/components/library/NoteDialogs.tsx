import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  FileText,
  ImageDown,
  KeyRound,
  Lock,
  Palette,
  Printer,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { FlowButton } from '@/components/ui/FlowButton';
import { getNoteMedia } from '@/lib/dexie';
import {
  hashNotePin,
  NOTE_COLOR_TOKENS,
  NOTE_FONT_FAMILIES,
  NOTE_FONT_SIZES,
  NOTE_PAPER_TEMPLATES,
  serializeBlocksToMarkdown,
  type NoteBlock,
  type NoteColorKey,
  type NoteMetadata,
} from '@/lib/noteStudioUtils';
import { cn } from '@/lib/utils';
import { triggerTextDownload } from '@/utils/smartImportParser';

export function NoteStationeryPopover({
  open,
  onClose,
  meta,
  onUpdateMeta,
}: {
  open: boolean;
  onClose: () => void;
  meta: NoteMetadata;
  onUpdateMeta: (patch: Partial<NoteMetadata>) => void;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Paper template and typography settings"
      data-testid="note-stationery-popover"
      className="locus-overlay-safe absolute top-full right-0 z-40 mt-2 w-[310px] max-w-[92vw] rounded-locus-md p-4 text-[var(--text-primary)] sm:w-[340px]"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-display text-xs font-semibold">
          <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Stationery &amp; Typography</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close stationery panel"
          className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* 8 Card Colors */}
      <div className="mb-3.5">
        <p className="mb-2 text-[11px] font-medium text-[var(--text-muted)]">
          Card Accent
        </p>
        <div className="grid grid-cols-8 gap-1.5">
          {(Object.keys(NOTE_COLOR_TOKENS) as NoteColorKey[]).map((key) => {
            const token = NOTE_COLOR_TOKENS[key];
            const selected = meta.cardColor === key;
            return (
              <button
                key={key}
                type="button"
                title={token.label}
                aria-label={token.label}
                aria-pressed={selected}
                onClick={() => onUpdateMeta({ cardColor: key })}
                className={cn(
                  'relative flex h-7 w-7 items-center justify-center rounded-full border transition',
                  selected
                    ? 'scale-110 border-[var(--accent-primary)] ring-2 ring-[var(--accent-soft)]'
                    : 'border-[var(--border-strong)] hover:scale-105',
                )}
                style={{ backgroundColor: token.swatchHex }}
              >
                {selected ? (
                  <Check className="h-3.5 w-3.5 text-white drop-shadow" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5 Paper Templates */}
      <div className="mb-3.5">
        <p className="mb-2 text-[11px] font-medium text-[var(--text-muted)]">
          Paper Template
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {NOTE_PAPER_TEMPLATES.map((tpl) => {
            const active = meta.paperTemplate === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                data-testid={`paper-template-${tpl.id}`}
                onClick={() => onUpdateMeta({ paperTemplate: tpl.id })}
                className={cn(
                  'rounded-locus-sm border px-2.5 py-2 text-left transition',
                  active
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <div className="text-[11px] font-semibold leading-tight">
                  {tpl.label}
                </div>
                <div className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                  {tpl.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Curated Fonts */}
      <div className="mb-3.5">
        <p className="mb-2 text-[11px] font-medium text-[var(--text-muted)]">
          Font Style
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {NOTE_FONT_FAMILIES.map((f) => {
            const active = meta.fontFamily === f.id;
            return (
              <button
                key={f.id}
                type="button"
                data-testid={`note-font-${f.id}`}
                onClick={() => onUpdateMeta({ fontFamily: f.id })}
                className={cn(
                  'rounded-locus-sm border px-2.5 py-1.5 text-xs transition',
                  f.className,
                  active
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 Readable Sizes */}
      <div>
        <p className="mb-2 text-[11px] font-medium text-[var(--text-muted)]">
          Text Size
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {NOTE_FONT_SIZES.map((sz) => {
            const active = meta.fontSize === sz.id;
            return (
              <button
                key={sz.id}
                type="button"
                data-testid={`note-size-${sz.id}`}
                onClick={() => onUpdateMeta({ fontSize: sz.id })}
                className={cn(
                  'rounded-locus-sm border py-1.5 text-xs font-medium transition',
                  active
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                )}
              >
                {sz.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* =============================================================================
   4-DIGIT LOCAL PIN LOCK MODAL (SHA-256 via crypto.subtle)
   ============================================================================= */

export function NotePinModal({
  open,
  mode,
  expectedHash,
  onClose,
  onSuccess,
}: {
  open: boolean;
  mode: 'set' | 'unlock' | 'remove';
  expectedHash: string | null;
  onClose: () => void;
  onSuccess: (pinHash: string | null) => void;
}) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open || typeof document === 'undefined') return null;

  const handleSubmit = async () => {
    setError(null);
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter a 4-digit numeric PIN.');
      return;
    }

    const digest = await hashNotePin(pin);

    if (mode === 'set') {
      if (pin !== confirmPin) {
        setError('PIN entries do not match.');
        return;
      }
      setPin('');
      setConfirmPin('');
      onSuccess(digest);
      onClose();
      return;
    }

    if (expectedHash && digest !== expectedHash) {
      setError('Incorrect 4-digit PIN.');
      return;
    }

    setPin('');
    setConfirmPin('');
    onSuccess(mode === 'remove' ? null : digest);
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Note PIN Lock"
      data-testid="note-pin-modal"
      className="fixed inset-0 z-[92] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
    >
      <div className="locus-overlay-safe max-h-[90dvh] w-full max-w-xs overflow-y-auto rounded-locus-lg p-5 text-[var(--text-primary)]">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              {mode === 'set' ? (
                <Lock className="h-4 w-4" aria-hidden="true" />
              ) : mode === 'remove' ? (
                <Unlock className="h-4 w-4" aria-hidden="true" />
              ) : (
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <h2 className="font-display text-sm font-semibold">
              {mode === 'set'
                ? 'Lock Note with PIN'
                : mode === 'remove'
                  ? 'Remove PIN Lock'
                  : 'Unlock Private Note'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PIN modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              {mode === 'set' ? 'Choose 4-digit PIN' : 'Enter 4-digit PIN'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              data-testid="note-pin-input"
              className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-center font-mono text-lg tracking-[0.5em] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {mode === 'set' ? (
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                Confirm 4-digit PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) =>
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="••••"
                data-testid="note-pin-confirm-input"
                className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-center font-mono text-lg tracking-[0.5em] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          ) : null}

          {error ? (
            <p className="text-xs font-medium text-rose-500">{error}</p>
          ) : (
            <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
              <span>Hashed locally using SHA-256.</span>
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <FlowButton type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </FlowButton>
            <FlowButton type="submit" variant="accent" size="sm">
              {mode === 'set' ? 'Set Lock' : mode === 'remove' ? 'Remove Lock' : 'Unlock'}
            </FlowButton>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

/* =============================================================================
   ORIGINOS LONG SHARE IMAGE EXPORTER & PRINT PDF MODAL
   ============================================================================= */

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const clean = text
    .replace(/==(?:yellow:|mint:|sky:|pink:)?([^=]+)==/g, '$1')
    .replace(/\*\*|~~|`|<\/?u>/gi, '');
  const paragraphs = clean.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export async function exportNoteAsLongImage({
  title,
  meta,
  blocks,
  isDarkMode,
}: {
  title: string;
  meta: NoteMetadata;
  blocks: NoteBlock[];
  isDarkMode: boolean;
}): Promise<string> {
  const width = 920;
  const paddingX = 64;
  const contentWidth = width - paddingX * 2;
  const colorToken = NOTE_COLOR_TOKENS[meta.cardColor];

  const isWarmCream = meta.paperTemplate === 'warm-cream';
  const bg = isWarmCream
    ? isDarkMode
      ? '#111318'
      : '#FAF5E8'
    : isDarkMode
      ? '#0A0B0E'
      : '#FFFFFF';
  const fg = isWarmCream
    ? isDarkMode
      ? '#ECEAE4'
      : '#2A2419'
    : isDarkMode
      ? '#F8FAFC'
      : '#0F172A';
  const muted = isDarkMode ? '#94A3B8' : '#64748B';

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;

  type DrawOp =
    | { kind: 'heading'; level: 1 | 2 | 3; lines: string[] }
    | { kind: 'text'; lines: string[]; callout?: boolean }
    | { kind: 'checklist'; checked: boolean; lines: string[] }
    | { kind: 'code'; lines: string[] }
    | { kind: 'image'; img: HTMLImageElement; width: number; height: number; caption: string };

  const ops: DrawOp[] = [];
  let cursorY = 148;

  for (const block of blocks) {
    if (block.type === 'heading') {
      mCtx.font = block.level === 1 ? '700 28px Georgia, serif' : '700 22px Georgia, serif';
      const lines = wrapCanvasLines(mCtx, block.text, contentWidth);
      ops.push({ kind: 'heading', level: block.level, lines });
      cursorY += lines.length * (block.level === 1 ? 36 : 30) + 18;
    } else if (block.type === 'paragraph') {
      mCtx.font = '400 18px "Plus Jakarta Sans", sans-serif';
      const lines = wrapCanvasLines(mCtx, block.text, contentWidth);
      ops.push({ kind: 'text', lines });
      cursorY += lines.length * 28 + 16;
    } else if (block.type === 'callout') {
      mCtx.font = '500 18px "Plus Jakarta Sans", sans-serif';
      const lines = wrapCanvasLines(mCtx, block.text, contentWidth - 40);
      ops.push({ kind: 'text', lines, callout: true });
      cursorY += lines.length * 28 + 34;
    } else if (block.type === 'checklist') {
      mCtx.font = '400 18px "Plus Jakarta Sans", sans-serif';
      for (const item of block.items) {
        const lines = wrapCanvasLines(mCtx, item.text || 'Untitled item', contentWidth - 36);
        ops.push({ kind: 'checklist', checked: item.checked, lines });
        cursorY += lines.length * 27 + 10;
      }
      cursorY += 10;
    } else if (block.type === 'bullet_list' || block.type === 'numbered_list') {
      mCtx.font = '400 18px "Plus Jakarta Sans", sans-serif';
      block.items.forEach((it, idx) => {
        const prefix = block.type === 'numbered_list' ? `${idx + 1}. ` : '• ';
        const lines = wrapCanvasLines(mCtx, `${prefix}${it}`, contentWidth - 16);
        ops.push({ kind: 'text', lines });
        cursorY += lines.length * 27 + 8;
      });
      cursorY += 10;
    } else if (block.type === 'code' || block.type === 'math') {
      mCtx.font = '400 15px "JetBrains Mono", monospace';
      const codeStr = block.type === 'math' ? block.latex : block.code;
      const lines = wrapCanvasLines(mCtx, codeStr, contentWidth - 36);
      ops.push({ kind: 'code', lines });
      cursorY += lines.length * 22 + 34;
    } else if (block.type === 'image' || block.type === 'sketch') {
      const rec = await getNoteMedia(block.mediaId);
      if (rec?.blob) {
        const url = URL.createObjectURL(rec.blob);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = url;
          });
          const scale = Math.min(1, contentWidth / Math.max(1, img.naturalWidth));
          const drawW = Math.round(img.naturalWidth * scale);
          const drawH = Math.min(520, Math.round(img.naturalHeight * scale));
          ops.push({ kind: 'image', img, width: drawW, height: drawH, caption: block.caption });
          cursorY += drawH + (block.caption ? 42 : 24);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
    } else if (block.type === 'audio') {
      mCtx.font = '500 16px "Plus Jakarta Sans", sans-serif';
      const lines = [`Voice Memo: ${block.title || 'Recording'}`];
      ops.push({ kind: 'text', lines, callout: true });
      cursorY += 62;
    }
  }

  const totalHeight = Math.max(460, cursorY + 84);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, totalHeight);

  // Subtle top accent bar
  ctx.fillStyle = colorToken.swatchHex;
  ctx.fillRect(0, 0, width, 8);

  // Title + Tag strip
  ctx.fillStyle = fg;
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText(title || 'Untitled Note', paddingX, 74, contentWidth);

  ctx.fillStyle = muted;
  ctx.font = '500 14px "JetBrains Mono", monospace';
  const tagText = meta.tags.length > 0 ? meta.tags.join('  ') : 'LOCUS Notes Studio';
  ctx.fillText(tagText, paddingX, 108, contentWidth);

  ctx.strokeStyle = isDarkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)';
  ctx.beginPath();
  ctx.moveTo(paddingX, 126);
  ctx.lineTo(width - paddingX, 126);
  ctx.stroke();

  let y = 166;
  for (const op of ops) {
    if (op.kind === 'heading') {
      ctx.fillStyle = fg;
      ctx.font = op.level === 1 ? '700 28px Georgia, serif' : '700 22px Georgia, serif';
      const lh = op.level === 1 ? 36 : 30;
      for (const line of op.lines) {
        ctx.fillText(line, paddingX, y);
        y += lh;
      }
      y += 18;
    } else if (op.kind === 'text') {
      if (op.callout) {
        const boxH = op.lines.length * 28 + 20;
        ctx.fillStyle = isDarkMode ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)';
        ctx.fillRect(paddingX, y - 22, contentWidth, boxH);
        ctx.strokeStyle = colorToken.swatchHex;
        ctx.strokeRect(paddingX, y - 22, contentWidth, boxH);
        ctx.fillStyle = fg;
        ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
        for (const line of op.lines) {
          ctx.fillText(line, paddingX + 18, y);
          y += 28;
        }
        y += 22;
      } else {
        ctx.fillStyle = fg;
        ctx.font = '400 18px "Plus Jakarta Sans", sans-serif';
        for (const line of op.lines) {
          ctx.fillText(line, paddingX, y);
          y += 28;
        }
        y += 16;
      }
    } else if (op.kind === 'checklist') {
      ctx.strokeStyle = colorToken.swatchHex;
      ctx.lineWidth = 2;
      ctx.strokeRect(paddingX, y - 15, 16, 16);
      if (op.checked) {
        ctx.fillStyle = colorToken.swatchHex;
        ctx.fillRect(paddingX + 3, y - 12, 10, 10);
      }
      ctx.fillStyle = op.checked ? muted : fg;
      ctx.font = '400 18px "Plus Jakarta Sans", sans-serif';
      for (const line of op.lines) {
        ctx.fillText(line, paddingX + 28, y);
        y += 27;
      }
      y += 10;
    } else if (op.kind === 'code') {
      const boxH = op.lines.length * 22 + 20;
      ctx.fillStyle = isDarkMode ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)';
      ctx.fillRect(paddingX, y - 20, contentWidth, boxH);
      ctx.fillStyle = fg;
      ctx.font = '400 15px "JetBrains Mono", monospace';
      for (const line of op.lines) {
        ctx.fillText(line, paddingX + 16, y);
        y += 22;
      }
      y += 24;
    } else if (op.kind === 'image') {
      ctx.drawImage(op.img, paddingX, y - 12, op.width, op.height);
      y += op.height + 12;
      if (op.caption) {
        ctx.fillStyle = muted;
        ctx.font = 'italic 14px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(op.caption, paddingX, y);
        y += 24;
      }
    }
  }

  ctx.fillStyle = muted;
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillText(
    `LOCUS Notes Studio · ${new Date().toLocaleDateString()}`,
    paddingX,
    totalHeight - 32,
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'locus-note';
  const filename = `${slug}-share.png`;
  if (blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return filename;
}

export function NoteExportModal({
  open,
  onClose,
  title,
  meta,
  blocks,
  isDarkMode,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  meta: NoteMetadata;
  blocks: NoteBlock[];
  isDarkMode: boolean;
}) {
  const [exportingImage, setExportingImage] = useState(false);

  if (!open || typeof document === 'undefined') return null;

  const handleLongImage = async () => {
    setExportingImage(true);
    try {
      await exportNoteAsLongImage({ title, meta, blocks, isDarkMode });
      onClose();
    } finally {
      setExportingImage(false);
    }
  };

  const handleDownloadMarkdown = () => {
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'locus-note';
    const body = `# ${title || 'Untitled Note'}\n\n${serializeBlocksToMarkdown(blocks)}`;
    triggerTextDownload(body, `${slug}.md`, 'text/markdown;charset=utf-8');
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export and share note"
      data-testid="note-export-modal"
      className="fixed inset-0 z-[92] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
    >
      <div className="locus-overlay-safe max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-locus-lg p-5 text-[var(--text-primary)]">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Download className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="font-display text-sm font-semibold">
              Export &amp; Share Note
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export sheet"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={exportingImage}
            data-testid="export-long-image-btn"
            onClick={() => void handleLongImage()}
            className="flex w-full items-center gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-3 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <ImageDown className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold">
                {exportingImage ? 'Rendering Long Image...' : 'OriginOS Long Share Image (.png)'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                High-DPI stationery sheet with sketches &amp; checklists
              </p>
            </div>
          </button>

          <button
            type="button"
            data-testid="export-print-pdf-btn"
            onClick={() => {
              onClose();
              window.setTimeout(() => window.print(), 120);
            }}
            className="flex w-full items-center gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-3 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm bg-sky-500/15 text-sky-500">
              <Printer className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold">Printable PDF Sheet</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Clean page-break layout via browser Print to PDF
              </p>
            </div>
          </button>

          <button
            type="button"
            data-testid="export-markdown-btn"
            onClick={handleDownloadMarkdown}
            className="flex w-full items-center gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-3 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm bg-emerald-500/15 text-emerald-500">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold">Markdown File (.md)</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Portable plain-text &amp; math backup
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
