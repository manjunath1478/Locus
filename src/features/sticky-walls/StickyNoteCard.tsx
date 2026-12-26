import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Flame,
  LayoutDashboard,
  ListTodo,
  Palette,
  PenTool,
  Pin,
  PinOff,
  RotateCw,
  Shuffle,
  Trash2,
  Type,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { saveToTasks, toastSaveToLocusResult } from '@/lib/ai/saveToLocusTools';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';
import {
  computePointerRotationAngle,
  cycleStickyPriority,
  pickNaturalRandomTilt,
  STICKY_FONT_MAP,
  STICKY_FONTS,
  STICKY_INK_COLORS,
  STICKY_PAPER_COLOR_LIST,
  STICKY_PAPER_THEMES,
  type StickyFontId,
  type StickyPaperColor,
  type WallStickyNote,
} from '@/features/sticky-walls/stickyWallUtils';
import { loadFontFamily } from '@/lib/theme/fontLibrary';
import { cn } from '@/lib/utils';

export type StickyNoteMenuType = 'fonts' | 'colors' | 'inks' | 'tilt';

export interface StickyNoteCardProps {
  note: WallStickyNote;
  isMobile: boolean;
  boardRef: React.RefObject<HTMLDivElement | null>;
  activeMenu: { noteId: string; type: StickyNoteMenuType } | null;
  threadMode?: boolean;
  isThreadSource?: boolean;
  hasThreads?: boolean;
  onThreadSelect?: (noteId: string) => void;
  onToggleMenu: (noteId: string, type: StickyNoteMenuType) => void;
  onCloseMenu: () => void;
  onFocus: (noteId: string) => void;
  onDragLive?: (noteId: string, deltaX: number, deltaY: number) => void;
  onRotateLive?: (noteId: string, angle: number) => void;
  onDragEnd: (noteId: string, offsetX: number, offsetY: number) => void;
  onUpdate: <K extends keyof WallStickyNote>(
    noteId: string,
    key: K,
    value: WallStickyNote[K],
  ) => void;
  onDelete: (noteId: string) => void;
}

export function StickyNoteCard({
  note,
  isMobile,
  boardRef: _boardRef,
  activeMenu,
  threadMode = false,
  isThreadSource = false,
  hasThreads = false,
  onThreadSelect,
  onToggleMenu,
  onCloseMenu,
  onFocus,
  onDragLive,
  onRotateLive,
  onDragEnd,
  onUpdate,
  onDelete,
}: StickyNoteCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragDelta, setDragDelta] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [isRotating, setIsRotating] = useState(false);
  const [liveRotation, setLiveRotation] = useState<number | null>(null);

  const cardDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    lastDx: number;
    lastDy: number;
  } | null>(null);

  const rotateDragRef = useRef<{
    pointerId: number;
    centerX: number;
    centerY: number;
    startX: number;
    startY: number;
    initialRotation: number;
    moved: boolean;
    lastAngle: number;
  } | null>(null);

  const theme = STICKY_PAPER_THEMES[note.color] ?? STICKY_PAPER_THEMES.yellow;
  const fontMeta = STICKY_FONT_MAP[note.fontFamily] ?? STICKY_FONT_MAP.caveat;
  const isHighPriority = note.priority === 'High';
  const activeInkHex = note.textColor || theme.defaultInkHex;
  const displayedRotation = liveRotation !== null ? liveRotation : note.rotation;
  const displayX = note.x + dragDelta.x;
  const displayY = note.y + dragDelta.y;

  const isMenuOpen = (type: StickyNoteMenuType) =>
    activeMenu?.noteId === note.id && activeMenu.type === type;

  // Keep liveRotation clean when external note rotation changes
  useEffect(() => {
    if (!isRotating) {
      setLiveRotation(null);
    }
  }, [note.rotation, isRotating]);

  // Lazily load sticky font stylesheet only when rendered
  useEffect(() => {
    const map: Record<StickyFontId, string | null> = {
      caveat: 'caveat',
      architects: 'architects-daughter',
      kalam: 'kalam',
      patrick: 'patrick-hand',
      lora: 'lora',
      mono: 'jetbrains-mono',
      sans: null,
    };
    const target = map[note.fontFamily];
    if (target) loadFontFamily(target);
  }, [note.fontFamily]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(155, el.scrollHeight)}px`;
  }, [note.text, note.fontFamily]);

  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    onFocus(note.id);
    if (isMobile || note.pinned || isRotating || threadMode || e.button !== 0) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, textarea, input, select, a, [data-no-drag="true"]',
      )
    ) {
      return;
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }

    cardDragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
      lastDx: 0,
      lastDy: 0,
    };
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = cardDragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startClientX;
    const dy = e.clientY - state.startClientY;

    if (!state.moved && Math.hypot(dx, dy) < 4) {
      return;
    }

    if (!state.moved) {
      state.moved = true;
      setIsDragging(true);
      onCloseMenu();
    }

    state.lastDx = dx;
    state.lastDy = dy;
    setDragDelta({ x: dx, y: dy });
    onDragLive?.(note.id, dx, dy);
  };

  const handleCardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = cardDragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore if already released
    }

    cardDragRef.current = null;
    setIsDragging(false);
    setDragDelta({ x: 0, y: 0 });

    if (state.moved) {
      onDragEnd(note.id, state.lastDx, state.lastDy);
    }
  };

  const handleRotatePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (note.pinned) return;
    onFocus(note.id);

    const cardEl = cardRef.current;
    if (!cardEl) return;
    const rect = cardEl.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    e.currentTarget.setPointerCapture(e.pointerId);
    rotateDragRef.current = {
      pointerId: e.pointerId,
      centerX,
      centerY,
      startX: e.clientX,
      startY: e.clientY,
      initialRotation: note.rotation,
      moved: false,
      lastAngle: note.rotation,
    };
  };

  const handleRotatePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = rotateDragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const dist = Math.hypot(
      e.clientX - state.startX,
      e.clientY - state.startY,
    );
    if (!state.moved && dist < 5) {
      return;
    }

    if (!state.moved) {
      state.moved = true;
      setIsRotating(true);
      onCloseMenu();
    }

    const nextAngle = computePointerRotationAngle({
      centerX: state.centerX,
      centerY: state.centerY,
      startX: state.startX,
      startY: state.startY,
      currentX: e.clientX,
      currentY: e.clientY,
      initialRotation: state.initialRotation,
    });
    state.lastAngle = nextAngle;
    setLiveRotation(nextAngle);
    onRotateLive?.(note.id, nextAngle);
  };

  const handleRotatePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = rotateDragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    e.stopPropagation();

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }

    rotateDragRef.current = null;

    if (state.moved) {
      setIsRotating(false);
      setLiveRotation(null);
      onUpdate(note.id, 'rotation', state.lastAngle);
    } else {
      // Single click/tap without dragging opens the 1-tap Smooth-Tilt Presets popover
      onToggleMenu(note.id, 'tilt');
    }
  };

  const applyPresetTilt = (deg: number) => {
    onUpdate(note.id, 'rotation', deg);
    onCloseMenu();
  };

  return (
    <div
      ref={cardRef}
      data-testid={`sticky-wall-note-${note.id}`}
      data-lumi-id={note.id}
      data-rotation={String(displayedRotation)}
      data-font={note.fontFamily}
      data-pinned={note.pinned ? 'true' : 'false'}
      data-dashboard-pinned={note.pinnedToDashboard ? 'true' : 'false'}
      data-pos-x={String(Math.round(displayX))}
      data-pos-y={String(Math.round(displayY))}
      onPointerDown={handleCardPointerDown}
      onPointerMove={handleCardPointerMove}
      onPointerUp={handleCardPointerUp}
      onPointerCancel={handleCardPointerUp}
      onClick={(e) => {
        if (threadMode && onThreadSelect) {
          e.stopPropagation();
          onThreadSelect(note.id);
        }
      }}
      style={{
        position: isMobile ? 'relative' : 'absolute',
        left: isMobile ? undefined : 0,
        top: isMobile ? undefined : 0,
        transform: isMobile
          ? `rotate(${displayedRotation}deg)`
          : `translate3d(${displayX}px, ${displayY}px, 0) rotate(${displayedRotation}deg) scale(${isDragging ? 1.03 : 1})`,
        transition:
          isDragging || isRotating
            ? 'none'
            : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease',
        willChange: isDragging || isRotating ? 'transform' : 'auto',
        zIndex: isMobile
          ? undefined
          : isDragging || isRotating
            ? 24
            : Math.min(20, note.zIndex),
        background: theme.surfaceStyle,
        borderColor: isHighPriority ? 'rgba(225, 29, 72, 0.55)' : theme.borderColor,
        boxShadow: isDragging
          ? theme.shadowDrag
          : isHighPriority
            ? `${theme.shadowIdle}, 0 12px 28px -8px rgba(0, 0, 0, 0.28), 0 0 0 2px rgba(244, 63, 94, 0.42)`
            : note.pinned
              ? `${theme.shadowIdle}, 0 10px 24px -10px rgba(0, 0, 0, 0.22)`
              : note.priority === 'Low'
                ? '0 2px 8px -2px rgba(0, 0, 0, 0.12)'
                : theme.shadowIdle,
        color: theme.defaultInkHex,
      }}
      className={cn(
        'group flex flex-col justify-between rounded-locus-md border p-3.5 select-none transition-opacity',
        isMobile
          ? 'min-h-[240px] w-full'
          : 'min-h-[272px] w-64 touch-none',
        !isDragging && !isRotating && !note.pinned && note.priority === 'Low'
          ? 'opacity-85 hover:opacity-100'
          : 'opacity-100',
        threadMode
          ? 'cursor-crosshair transition-shadow hover:ring-2 hover:ring-[var(--accent-primary)]'
          : !isMobile && !note.pinned
            ? 'cursor-grab active:cursor-grabbing'
            : 'cursor-default',
        isThreadSource &&
          'ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-transparent',
      )}
    >
      {/* Dedicated Top-Center Pushpin Anchor Element (rotates with card for exact DOM rect measurement) */}
      <span
        data-pushpin-id={note.id}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 h-1 w-1 -translate-x-1/2"
      />

      {/* Full-card transparent selection overlay during Thread Mode */}
      {threadMode ? (
        <button
          type="button"
          data-testid={`note-thread-select-overlay-${note.id}`}
          aria-label="Select sticky note for thread connection"
          onClick={(e) => {
            e.stopPropagation();
            onThreadSelect?.(note.id);
          }}
          className="absolute inset-0 z-40 cursor-crosshair rounded-locus-md bg-transparent"
        />
      ) : null}

      {/* Top Pushpin Indicator when Pinned or Anchored by Corkboard Threads */}
      {note.pinned ? (
        <button
          type="button"
          onClick={(e) => {
            if (threadMode) return;
            e.stopPropagation();
            onUpdate(note.id, 'pinned', false);
          }}
          aria-label="Unpin sticky note"
          title="Unpin note"
          className="absolute -top-3.5 left-1/2 z-30 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full bg-white/95 shadow-md ring-1 ring-black/15 transition-transform hover:scale-110 active:scale-95"
        >
          <Pin
            className={cn(
              'h-4 w-4 rotate-45 fill-current',
              isHighPriority ? 'text-rose-600' : 'text-amber-600',
            )}
            aria-hidden="true"
          />
        </button>
      ) : hasThreads ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 left-1/2 z-30 h-4 w-4 -translate-x-1/2 rounded-full border border-black/25 bg-stone-800 shadow-sm"
        />
      ) : null}

      {/* Top Controls Bar */}
      <div
        className="relative z-20 flex items-center justify-between gap-1 border-b border-black/[0.08] pb-2"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Left Tools: Pin, Pin to Dashboard, Font Picker, Paper Color, Ink Color */}
        <div className="flex items-center gap-0.5">
          {!note.pinned ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpdate(note.id, 'pinned', true);
              }}
              aria-label="Pin sticky note"
              title="Pin note in place"
              className="flex h-7 w-7 items-center justify-center rounded-locus-sm text-black/45 transition hover:bg-black/[0.07] hover:text-black/85"
            >
              <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}

          <button
            type="button"
            data-testid={`note-dash-pin-btn-${note.id}`}
            aria-pressed={Boolean(note.pinnedToDashboard)}
            aria-label={
              note.pinnedToDashboard
                ? 'Unpin note from Dashboard'
                : 'Pin note to Dashboard'
            }
            title={
              note.pinnedToDashboard
                ? 'Pinned to Dashboard (click to unpin)'
                : 'Pin to Dashboard'
            }
            onClick={(e) => {
              e.stopPropagation();
              onUpdate(note.id, 'pinnedToDashboard', !note.pinnedToDashboard);
            }}
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-locus-sm transition',
              note.pinnedToDashboard
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-black/45 hover:bg-black/[0.07] hover:text-black/85',
            )}
          >
            <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* 7-Font Picker Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              data-testid={`note-font-btn-${note.id}`}
              aria-expanded={isMenuOpen('fonts')}
              aria-label="Choose writing font"
              title={`Font: ${fontMeta.label}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleMenu(note.id, 'fonts');
              }}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-locus-sm transition',
                isMenuOpen('fonts')
                  ? 'bg-black/12 text-black'
                  : 'text-black/55 hover:bg-black/[0.07] hover:text-black/90',
              )}
            >
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {isMenuOpen('fonts') ? (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  onClick={(e) => e.stopPropagation()}
                  data-testid={`note-font-popover-${note.id}`}
                  className="absolute top-[calc(100%+8px)] left-0 z-50 w-56 rounded-locus-md border border-black/15 bg-white/98 p-1.5 text-slate-900 shadow-2xl backdrop-blur-xl"
                >
                  <p className="px-2.5 py-1 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                    Writing Style (7)
                  </p>
                  <div className="space-y-0.5">
                    {STICKY_FONTS.map((font) => {
                      const active = note.fontFamily === font.id;
                      return (
                        <button
                          key={font.id}
                          type="button"
                          data-testid={`font-opt-${font.id}`}
                          onClick={() => {
                            onUpdate(note.id, 'fontFamily', font.id as StickyFontId);
                            onCloseMenu();
                          }}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-1.5 text-left transition',
                            active
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-800 hover:bg-slate-100',
                          )}
                        >
                          <span
                            className={cn(
                              'truncate text-[15px] leading-tight',
                              font.className,
                            )}
                          >
                            {font.label}
                          </span>
                          {active ? (
                            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {/* Paper Color Swatch Picker */}
          <div className="relative">
            <button
              type="button"
              data-testid={`note-color-btn-${note.id}`}
              aria-expanded={isMenuOpen('colors')}
              aria-label="Choose paper color"
              title="Paper color"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMenu(note.id, 'colors');
              }}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-locus-sm transition',
                isMenuOpen('colors')
                  ? 'bg-black/12 text-black'
                  : 'text-black/55 hover:bg-black/[0.07] hover:text-black/90',
              )}
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {isMenuOpen('colors') ? (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-[calc(100%+8px)] left-0 z-50 flex items-center gap-1.5 rounded-locus-md border border-black/15 bg-white/98 p-2 shadow-2xl backdrop-blur-xl"
                >
                  {STICKY_PAPER_COLOR_LIST.map((colorKey) => {
                    const swatch = STICKY_PAPER_THEMES[colorKey];
                    const selected = note.color === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        aria-label={`Set paper color to ${swatch.label}`}
                        onClick={() => {
                          onUpdate(note.id, 'color', colorKey as StickyPaperColor);
                          onCloseMenu();
                        }}
                        style={{ backgroundColor: swatch.swatchHex }}
                        className={cn(
                          'flex h-6 w-6 items-center justify-center rounded-full border border-black/20 transition-transform hover:scale-110',
                          selected && 'ring-2 ring-slate-900 ring-offset-1',
                        )}
                      >
                        {selected ? (
                          <Check className="h-3 w-3 text-slate-900" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {/* Ink Color Picker */}
          <div className="relative">
            <button
              type="button"
              data-testid={`note-ink-btn-${note.id}`}
              aria-expanded={isMenuOpen('inks')}
              aria-label="Choose ink color"
              title="Ink color"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMenu(note.id, 'inks');
              }}
              style={{ color: note.textColor || undefined }}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-locus-sm transition',
                isMenuOpen('inks')
                  ? 'bg-black/12'
                  : 'text-black/55 hover:bg-black/[0.07] hover:text-black/90',
              )}
            >
              <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {isMenuOpen('inks') ? (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-[calc(100%+8px)] left-0 z-50 flex items-center gap-1.5 rounded-locus-md border border-black/15 bg-white/98 p-2 shadow-2xl backdrop-blur-xl"
                >
                  {STICKY_INK_COLORS.map((ink) => {
                    const selected = note.textColor === ink.hex;
                    return (
                      <button
                        key={ink.id}
                        type="button"
                        aria-label={`Set ink color to ${ink.name}`}
                        title={ink.name}
                        onClick={() => {
                          onUpdate(note.id, 'textColor', ink.hex);
                          onCloseMenu();
                        }}
                        style={{ backgroundColor: ink.hex }}
                        className="flex h-5 w-5 items-center justify-center rounded-full border border-black/25 transition-transform hover:scale-110"
                      >
                        {selected ? (
                          <Check className="h-3 w-3 text-white" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      onUpdate(note.id, 'textColor', undefined);
                      onCloseMenu();
                    }}
                    className="ml-0.5 rounded-locus-xs px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    Auto
                  </button>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>

        {/* Right Tools: Priority Cycle + Delete */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid={`note-priority-btn-${note.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onUpdate(note.id, 'priority', cycleStickyPriority(note.priority));
            }}
            aria-label={`Priority ${note.priority}. Click to cycle`}
            title="Cycle priority"
            style={
              isHighPriority
                ? {
                    backgroundColor: 'rgba(225, 29, 72, 0.15)',
                    color: '#9f1239',
                  }
                : {
                    backgroundColor: theme.badgeBg,
                    color: theme.badgeText,
                  }
            }
            className="inline-flex h-6 items-center gap-1 rounded-locus-xs px-1.5 text-[10px] font-semibold transition hover:brightness-95"
          >
            {isHighPriority ? (
              <Flame className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
            ) : null}
            <span>{note.priority}</span>
          </button>

          <button
            type="button"
            data-testid={`note-to-task-btn-${note.id}`}
            onClick={async (e) => {
              e.stopPropagation();
              const titleLine =
                note.text
                  .split('\n')
                  .map((l) => l.replace(/^-\s*\[[ xX]\]\s*/, '').trim())
                  .find(Boolean) || 'Sticky note task';
              const res = await saveToTasks({
                tasks: [{ title: titleLine.slice(0, 120), priority: note.priority === 'High' ? 'high' : 'medium' }],
              });
              toastSaveToLocusResult(res);
            }}
            aria-label="Convert sticky note to task"
            title="Convert to Task"
            className="flex h-7 w-7 items-center justify-center rounded-locus-sm text-black/45 transition hover:bg-black/10 hover:text-black"
          >
            <ListTodo className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid={`note-delete-btn-${note.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(note.id);
            }}
            aria-label="Delete sticky note"
            title="Delete note"
            className="flex h-7 w-7 items-center justify-center rounded-locus-sm text-black/45 transition hover:bg-rose-500/15 hover:text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Editable Handwriting Surface + Inline Checklists */}
      <div
        className={cn(
          'relative flex flex-1 flex-col py-2.5',
          threadMode && 'pointer-events-none',
        )}
        onPointerDown={(e) => {
          if (!threadMode) e.stopPropagation();
        }}
      >
        <textarea
          ref={textareaRef}
          value={note.text}
          readOnly={threadMode}
          onChange={(e) => onUpdate(note.id, 'text', e.target.value)}
          placeholder="Write a note or `- [ ]` checklist..."
          aria-label="Sticky note content"
          spellCheck={false}
          style={{ color: activeInkHex }}
          className={cn(
            'min-h-[120px] w-full flex-1 resize-none overflow-hidden border-none bg-transparent outline-none placeholder:text-black/35 focus:ring-0 transition-[font-family] duration-150',
            fontMeta.className,
            fontMeta.textSizeClass,
          )}
        />

        {/* Interactive Clickable Checklist Rows parsed from `- [ ]` / `- [x]` lines */}
        {(() => {
          const lines = note.text.split('\n');
          const checklistIndices = lines
            .map((line, lineIdx) => ({
              lineIdx,
              m: line.match(/^\s*-\s*\[([ xX])\]\s+(.+)$/),
            }))
            .filter((x): x is { lineIdx: number; m: RegExpMatchArray } => Boolean(x.m));

          if (checklistIndices.length === 0) return null;

          return (
            <div className="mt-1.5 space-y-1 border-t border-black/[0.07] pt-1.5">
              {checklistIndices.map(({ lineIdx, m }) => {
                const checked = m[1]?.toLowerCase() === 'x';
                const labelText = m[2] ?? '';
                return (
                  <button
                    key={lineIdx}
                    type="button"
                    data-testid={`sticky-checklist-toggle-${note.id}-${lineIdx}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const nextLines = [...lines];
                      nextLines[lineIdx] = `- [${checked ? ' ' : 'x'}] ${labelText}`;
                      onUpdate(note.id, 'text', nextLines.join('\n'));
                      if (!checked) {
                        useLumiPresenceStore.getState().emitLumiEvent('sticky_nod', 1200);
                      }
                    }}
                    style={{ color: activeInkHex }}
                    className="flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left text-xs transition hover:bg-black/5"
                  >
                    <span
                      className={cn(
                        'inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border border-black/35',
                        checked && 'bg-emerald-600 border-emerald-600 text-white',
                      )}
                    >
                      {checked ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                    </span>
                    <span className={cn('truncate', checked && 'line-through opacity-55')}>
                      {labelText}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* Subtle Footer + Tactile Corner Rotate Handle & Quick Smooth-Tilt Popover */}
      <div
        className="relative flex items-center justify-between border-t border-black/[0.06] pt-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span
          style={{ color: theme.mutedInkHex }}
          className="truncate pr-2 text-[10px] font-medium opacity-70"
        >
          {fontMeta.label}
        </span>

        {/* Live Degree Readout Pill while Drag-Rotating */}
        <AnimatePresence>
          {isRotating ? (
            <motion.span
              key="degree-pill"
              initial={{ opacity: 0, scale: 0.85, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85 }}
              data-testid={`note-degree-pill-${note.id}`}
              className={cn(
                'pointer-events-none absolute -top-9 right-0 z-50 rounded-locus-sm px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums shadow-lg',
                displayedRotation === 0
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 text-white',
              )}
            >
              {displayedRotation > 0
                ? `+${displayedRotation}°`
                : `${displayedRotation}°`}
            </motion.span>
          ) : null}
        </AnimatePresence>

        {/* Bottom-Right Tactile Corner Rotate Handle (Drag OR 1-Tap Quick Presets) */}
        {!note.pinned ? (
          <div className="relative">
            <button
              type="button"
              data-testid={`note-rotate-handle-${note.id}`}
              aria-label="Drag to rotate or tap for tilt presets"
              aria-expanded={isMenuOpen('tilt')}
              title="Drag to rotate smoothly, or tap for instant tilt presets"
              onPointerDown={handleRotatePointerDown}
              onPointerMove={handleRotatePointerMove}
              onPointerUp={handleRotatePointerUp}
              onPointerCancel={handleRotatePointerUp}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                'flex h-7 w-7 touch-none items-center justify-center rounded-full border border-black/15 bg-white/80 text-slate-800 shadow-sm transition-all hover:scale-110 hover:bg-white focus-visible:opacity-100',
                isRotating || isMenuOpen('tilt')
                  ? 'scale-110 opacity-100 ring-2 ring-slate-900/35'
                  : isMobile
                    ? 'opacity-95'
                    : 'opacity-40 group-focus-within:opacity-100 group-hover:opacity-100',
              )}
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {/* 1-Tap Quick Smooth-Tilt Presets Popover */}
            <AnimatePresence>
              {isMenuOpen('tilt') ? (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.95 }}
                  transition={{ duration: 0.14 }}
                  onClick={(e) => e.stopPropagation()}
                  data-testid={`note-tilt-popover-${note.id}`}
                  className="absolute right-0 bottom-[calc(100%+10px)] z-50 w-52 rounded-locus-md border border-black/15 bg-white/98 p-2 text-slate-900 shadow-2xl backdrop-blur-xl"
                >
                  <div className="mb-1.5 flex items-center justify-between px-1">
                    <span className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                      Quick Tilt
                    </span>
                    <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-700">
                      {note.rotation > 0 ? `+${note.rotation}°` : `${note.rotation}°`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid={`tilt-preset-left-${note.id}`}
                      onClick={() => applyPresetTilt(-6)}
                      className={cn(
                        'rounded-locus-sm border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition',
                        note.rotation === -6
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100',
                      )}
                    >
                      -6° Left
                    </button>
                    <button
                      type="button"
                      data-testid={`tilt-preset-straight-${note.id}`}
                      onClick={() => applyPresetTilt(0)}
                      className={cn(
                        'rounded-locus-sm border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition',
                        note.rotation === 0
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100',
                      )}
                    >
                      0° Straight
                    </button>
                    <button
                      type="button"
                      data-testid={`tilt-preset-right-${note.id}`}
                      onClick={() => applyPresetTilt(6)}
                      className={cn(
                        'rounded-locus-sm border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition',
                        note.rotation === 6
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100',
                      )}
                    >
                      +6° Right
                    </button>
                    <button
                      type="button"
                      data-testid={`tilt-preset-random-${note.id}`}
                      onClick={() => applyPresetTilt(pickNaturalRandomTilt())}
                      className="inline-flex items-center justify-center gap-1 rounded-locus-sm border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap text-slate-800 transition hover:bg-slate-100"
                    >
                      <Shuffle className="h-3 w-3" aria-hidden="true" />
                      <span>Natural</span>
                    </button>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : (
          <span
            style={{ color: theme.mutedInkHex }}
            className="font-mono text-[10px] opacity-60"
          >
            Locked
          </span>
        )}
      </div>
    </div>
  );
}
