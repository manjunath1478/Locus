import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Grid2X2,
  Image as ImageIcon,
  Link2,
  Maximize2,
  Plus,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AppleSegmentedControl } from '@/components/ui/apple';
import { AIToolsTriggerButton } from '@/components/ai-drawer';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { ClearBoardModal } from '@/features/sticky-walls/ClearBoardModal';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import {
  StickyNoteCard,
  type StickyNoteMenuType,
} from '@/features/sticky-walls/StickyNoteCard';
import {
  clampNoteCoordinates,
  computeOrganizedGridPositions,
  computeThreadCurve,
  createGuestSeedStickyNotes,
  createGuestSeedStickyThreads,
  dispatchStickyWallChange,
  findOpenStickySlot,
  getNotePushpinAnchor,
  getStickyStorageKeys,
  getWallBackdropStyle,
  MAX_THREAD_LABEL_LENGTH,
  pickNaturalRandomTilt,
  pruneOrphanedThreads,
  sanitizeThreadLabel,
  STICKY_PAPER_COLOR_LIST,
  STICKY_THREAD_COLOR_MAP,
  STICKY_THREAD_COLORS,
  WALL_BACKDROP_PRESETS,
  type Point2D,
  type StickyThread,
  type StickyThreadColor,
  type WallBackdropConfig,
  type WallStickyNote,
} from '@/features/sticky-walls/stickyWallUtils';
import { WallBackdropModal } from '@/features/sticky-walls/WallBackdropModal';
import { cn, safeJsonParse } from '@/lib/utils';
import { subscribeLumiBridge } from '@/lib/lumi/lumiDomBridge';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';

export interface StickyWallsBoardProps {
  workspaceName: string;
}

export function StickyWallsBoard({ workspaceName }: StickyWallsBoardProps) {
  const user = useAuthStore((s) => s.user);
  const isAnonymous = useAuthStore((s) => s.isAnonymous);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const userId = user?.id || 'guest_default';
  const isGuestSession = isAnonymous || isDemoMode || !user;

  const { notesKey, threadsKey, bgKey } = useMemo(
    () => getStickyStorageKeys(userId, activeWorkspaceId),
    [userId, activeWorkspaceId],
  );

  const boardRef = useRef<HTMLDivElement | null>(null);
  const [notes, setNotes] = useState<WallStickyNote[]>([]);
  const [threads, setThreads] = useState<StickyThread[]>([]);
  const [dragOffsets, setDragOffsets] = useState<Record<string, Point2D>>({});
  const [liveRotations, setLiveRotations] = useState<Record<string, number>>({});
  const [boardSize, setBoardSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [pushpinAnchors, setPushpinAnchors] = useState<Record<string, Point2D>>(
    {},
  );

  // Corkboard Thread Mode & Top Toolbar Thread Options state
  const [threadMode, setThreadMode] = useState(false);
  const [threadColor, setThreadColor] = useState<StickyThreadColor>('red');
  const [threadSourceId, setThreadSourceId] = useState<string | null>(null);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [hoveredThreadId, setHoveredThreadId] = useState<string | null>(null);
  const [threadLabelDraft, setThreadLabelDraft] = useState('');

  const [selectedBg, setSelectedBg] = useState<WallBackdropConfig>({
    id: WALL_BACKDROP_PRESETS[0].id,
    name: WALL_BACKDROP_PRESETS[0].name,
    type: 'preset',
  });
  const [maxZIndex, setMaxZIndex] = useState(14);
  const [isMobile, setIsMobile] = useState(false);

  const [activeMenu, setActiveMenu] = useState<{
    noteId: string;
    type: StickyNoteMenuType;
  } | null>(null);
  const [bgModalOpen, setBgModalOpen] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const measureBoardAndAnchors = useCallback(() => {
    const boardEl = boardRef.current;
    if (!boardEl) return;
    const boardRect = boardEl.getBoundingClientRect();
    if (boardRect.width > 0 && boardRect.height > 0) {
      setBoardSize((prev) =>
        prev.width === Math.round(boardRect.width) &&
        prev.height === Math.round(boardRect.height)
          ? prev
          : {
              width: Math.round(boardRect.width),
              height: Math.round(boardRect.height),
            },
      );
    }

    if (boardRect.width <= 0) return;

    const pinEls = boardEl.querySelectorAll<HTMLElement>('[data-pushpin-id]');
    if (pinEls.length === 0) return;

    const measured: Record<string, Point2D> = {};
    pinEls.forEach((pinEl) => {
      const id = pinEl.dataset.pushpinId;
      if (!id) return;
      const pinRect = pinEl.getBoundingClientRect();
      if (pinRect.width === 0 && pinRect.height === 0) return;
      measured[id] = {
        x: Math.round(pinRect.left + pinRect.width / 2 - boardRect.left),
        y: Math.round(pinRect.top + pinRect.height / 2 - boardRect.top),
      };
    });

    setPushpinAnchors(measured);
  }, []);

  // Measure pushpin anchors & board dimensions on resize and note/thread updates
  useEffect(() => {
    measureBoardAndAnchors();
    const rafId = window.requestAnimationFrame(measureBoardAndAnchors);
    const settleTimer = window.setTimeout(measureBoardAndAnchors, 320);

    const boardEl = boardRef.current;
    let observer: ResizeObserver | null = null;
    if (boardEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        measureBoardAndAnchors();
      });
      observer.observe(boardEl);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      observer?.disconnect();
    };
  }, [notes, threads, dragOffsets, liveRotations, isMobile, measureBoardAndAnchors]);

  // Load workspace-scoped notes, threads & user-scoped wall backdrop
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const rawBg = window.localStorage.getItem(bgKey);
    if (rawBg) {
      const parsedBg = safeJsonParse<WallBackdropConfig>(rawBg, {
        id: WALL_BACKDROP_PRESETS[0].id,
        name: WALL_BACKDROP_PRESETS[0].name,
        type: 'preset',
      });
      setSelectedBg(parsedBg);
    } else {
      setSelectedBg({
        id: WALL_BACKDROP_PRESETS[0].id,
        name: WALL_BACKDROP_PRESETS[0].name,
        type: 'preset',
      });
    }

    let loadedNotes: WallStickyNote[] = [];
    const rawNotes = window.localStorage.getItem(notesKey);
    if (rawNotes !== null) {
      loadedNotes = safeJsonParse<WallStickyNote[]>(rawNotes, []);
      setNotes(loadedNotes);
      if (loadedNotes.length > 0) {
        setMaxZIndex(Math.max(14, ...loadedNotes.map((n) => n.zIndex || 10)));
      }
    } else if (isGuestSession) {
      loadedNotes = createGuestSeedStickyNotes();
      setNotes(loadedNotes);
      setMaxZIndex(14);
      try {
        window.localStorage.setItem(notesKey, JSON.stringify(loadedNotes));
        dispatchStickyWallChange();
      } catch {
        // ignore storage quota errors
      }
    } else {
      setNotes([]);
      try {
        window.localStorage.setItem(notesKey, JSON.stringify([]));
      } catch {
        // ignore
      }
    }

    const validIds = new Set(loadedNotes.map((n) => n.id));
    const rawThreads = window.localStorage.getItem(threadsKey);
    if (rawThreads !== null) {
      const parsedThreads = safeJsonParse<StickyThread[]>(rawThreads, []);
      setThreads(pruneOrphanedThreads(parsedThreads, validIds));
    } else if (isGuestSession && loadedNotes.length >= 2) {
      const seedThreads = pruneOrphanedThreads(
        createGuestSeedStickyThreads(activeWorkspaceId),
        validIds,
      );
      setThreads(seedThreads);
      try {
        window.localStorage.setItem(threadsKey, JSON.stringify(seedThreads));
      } catch {
        // ignore
      }
    } else {
      setThreads([]);
    }

    setThreadSourceId(null);
    setSelectedThreadId(null);
    setHoveredThreadId(null);
    setDragOffsets({});
    setLiveRotations({});
  }, [notesKey, threadsKey, bgKey, isGuestSession, activeWorkspaceId]);

  useEffect(() => {
    const refreshFromStorage = () => {
      if (typeof window === 'undefined') return;
      const rawNotes = window.localStorage.getItem(notesKey);
      if (rawNotes !== null) {
        const loaded = safeJsonParse<WallStickyNote[]>(rawNotes, []);
        setNotes(loaded);
        if (loaded.length > 0) {
          setMaxZIndex(Math.max(14, ...loaded.map((n) => n.zIndex || 10)));
        }
      }
      return true;
    };
    return subscribeLumiBridge('sticky:refresh', refreshFromStorage);
  }, [notesKey]);

  // Escape cancels Thread Mode, selected thread, or active popovers
  useEffect(() => {
    const onGlobalClick = () => {
      if (activeMenu) setActiveMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeMenu) setActiveMenu(null);
        if (selectedThreadId) setSelectedThreadId(null);
        if (threadMode) {
          setThreadMode(false);
          setThreadSourceId(null);
        }
      }
    };
    window.addEventListener('click', onGlobalClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', onGlobalClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeMenu, selectedThreadId, threadMode]);

  const persistNotes = useCallback(
    (next: WallStickyNote[]) => {
      setNotes(next);
      try {
        window.localStorage.setItem(notesKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      dispatchStickyWallChange();
    },
    [notesKey],
  );

  const persistThreads = useCallback(
    (next: StickyThread[]) => {
      setThreads(next);
      try {
        window.localStorage.setItem(threadsKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    },
    [threadsKey],
  );

  const persistBg = useCallback(
    (nextBg: WallBackdropConfig) => {
      setSelectedBg(nextBg);
      try {
        window.localStorage.setItem(bgKey, JSON.stringify(nextBg));
      } catch {
        // ignore
      }
    },
    [bgKey],
  );

  // Compute dynamic minimum canvas height so organized multi-row grids never clip vertically
  const dynamicMinHeight = useMemo(() => {
    if (isMobile || notes.length === 0) return 600;
    const maxBottom = Math.max(...notes.map((n) => n.y + 320));
    return Math.max(600, maxBottom + 56);
  }, [isMobile, notes]);

  const addNoteAt = useCallback(
    (rawX?: number, rawY?: number) => {
      const rect = boardRef.current?.getBoundingClientRect();
      const boardW = rect?.width && rect.width > 0 ? rect.width : 1080;
      const boardH =
        rect?.height && rect.height > 0
          ? Math.max(rect.height, dynamicMinHeight)
          : Math.max(640, dynamicMinHeight);

      const isExplicitCoordinate = rawX !== undefined && rawY !== undefined;
      const placement = isExplicitCoordinate
        ? clampNoteCoordinates(
            rawX,
            rawY,
            boardW,
            boardH,
            256,
            272,
            20,
            24,
          )
        : findOpenStickySlot(notes, boardW, 256, 272);

      const nextZ = maxZIndex + 1;
      setMaxZIndex(nextZ);

      const color =
        STICKY_PAPER_COLOR_LIST[notes.length % STICKY_PAPER_COLOR_LIST.length];

      const created: WallStickyNote = {
        id: `sticky-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text: '',
        color,
        x: placement.x,
        y: placement.y,
        priority: 'Medium',
        pinned: false,
        pinnedToDashboard: false,
        fontFamily: 'caveat',
        zIndex: nextZ,
        rotation: pickNaturalRandomTilt(),
        createdAt: Date.now(),
      };

      persistNotes([...notes, created]);
      playThemeSfx(effectiveTheme, 'tap', sfxOn);

      if (!isExplicitCoordinate && typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          const el = document.querySelector<HTMLElement>(
            `[data-testid="sticky-wall-note-${created.id}"]`,
          );
          if (el && typeof el.scrollIntoView === 'function') {
            const box = el.getBoundingClientRect();
            if (box.bottom > window.innerHeight || box.top < 0) {
              el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          }
        });
      }
    },
    [notes, maxZIndex, dynamicMinHeight, persistNotes, effectiveTheme, sfxOn],
  );

  const handleBoardDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isMobile || threadMode) return;
    const target = e.target as HTMLElement | null;
    if (
      e.target !== boardRef.current &&
      target?.dataset?.canvasSurface !== 'true'
    ) {
      return;
    }
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left - 128;
    const y = e.clientY - rect.top - 136;
    addNoteAt(x, y);
  };

  const handleFocusNote = useCallback(
    (noteId: string) => {
      setNotes((prev) => {
        const target = prev.find((n) => n.id === noteId);
        if (!target || target.zIndex >= maxZIndex) return prev;
        const nextZ = maxZIndex + 1;
        setMaxZIndex(nextZ);
        const updated = prev.map((n) =>
          n.id === noteId ? { ...n, zIndex: nextZ } : n,
        );
        try {
          window.localStorage.setItem(notesKey, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
    },
    [maxZIndex, notesKey],
  );

  const handleDragLive = useCallback(
    (noteId: string, deltaX: number, deltaY: number) => {
      setDragOffsets((prev) => ({
        ...prev,
        [noteId]: { x: deltaX, y: deltaY },
      }));
      window.requestAnimationFrame(measureBoardAndAnchors);
    },
    [measureBoardAndAnchors],
  );

  const handleRotateLive = useCallback(
    (noteId: string, angle: number) => {
      setLiveRotations((prev) => ({
        ...prev,
        [noteId]: angle,
      }));
      window.requestAnimationFrame(measureBoardAndAnchors);
    },
    [measureBoardAndAnchors],
  );

  const handleDragEnd = useCallback(
    (noteId: string, offsetX: number, offsetY: number) => {
      setDragOffsets((prev) => {
        if (!(noteId in prev)) return prev;
        const next = { ...prev };
        delete next[noteId];
        return next;
      });

      const rect = boardRef.current?.getBoundingClientRect();
      const boardW = rect?.width && rect.width > 0 ? rect.width : 1080;
      const boardH =
        rect?.height && rect.height > 0
          ? Math.max(rect.height, dynamicMinHeight)
          : Math.max(640, dynamicMinHeight);

      const updated = notes.map((n) => {
        if (n.id !== noteId) return n;
        const clamped = clampNoteCoordinates(
          n.x + offsetX,
          n.y + offsetY,
          boardW,
          boardH,
          256,
          272,
          20,
          24,
        );
        return { ...n, x: clamped.x, y: clamped.y };
      });
      persistNotes(updated);
      window.requestAnimationFrame(measureBoardAndAnchors);
    },
    [notes, dynamicMinHeight, persistNotes, measureBoardAndAnchors],
  );

  const handleUpdateNote = useCallback(
    <K extends keyof WallStickyNote>(
      noteId: string,
      key: K,
      value: WallStickyNote[K],
    ) => {
      if (key === 'rotation') {
        setLiveRotations((prev) => {
          if (!(noteId in prev)) return prev;
          const next = { ...prev };
          delete next[noteId];
          return next;
        });
      }
      const updated = notes.map((n) =>
        n.id === noteId ? { ...n, [key]: value } : n,
      );
      persistNotes(updated);
      window.requestAnimationFrame(measureBoardAndAnchors);
    },
    [notes, persistNotes, measureBoardAndAnchors],
  );

  const handleDeleteNote = useCallback(
    (noteId: string) => {
      const removedNote = notes.find((n) => n.id === noteId);
      requestDelete({
        title: 'Delete sticky note?',
        description: removedNote?.text?.trim()
          ? `Remove "${removedNote.text.trim().slice(0, 72)}" from this wall?`
          : 'Remove this sticky note from the wall?',
        confirmLabel: 'Delete Note',
        onConfirm: () => {
          const prevThreads = threads;
          const nextNotes = notes.filter((n) => n.id !== noteId);
          const validIds = new Set(nextNotes.map((n) => n.id));
          const nextThreads = pruneOrphanedThreads(threads, validIds);
          persistNotes(nextNotes);
          persistThreads(nextThreads);
          if (threadSourceId === noteId) {
            setThreadSourceId(null);
          }
          if (
            selectedThreadId &&
            !nextThreads.some((t) => t.id === selectedThreadId)
          ) {
            setSelectedThreadId(null);
          }
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          if (removedNote) {
            pushSmartToast('Sticky note removed', 'info', {
              actionLabel: 'Undo',
              onAction: () => {
                persistNotes([...nextNotes, removedNote]);
                persistThreads(prevThreads);
              },
            });
          }
        },
      });
    },
    [
      notes,
      threads,
      threadSourceId,
      selectedThreadId,
      persistNotes,
      persistThreads,
      effectiveTheme,
      sfxOn,
    ],
  );

  const handleOrganizeGrid = useCallback(() => {
    if (notes.length === 0) return;
    const boardWidth = boardRef.current?.getBoundingClientRect().width ?? 1080;
    const organized = computeOrganizedGridPositions(notes, boardWidth, {
      minX: 28,
      startY: 28,
    });
    persistNotes(organized);
    window.requestAnimationFrame(measureBoardAndAnchors);
    window.setTimeout(measureBoardAndAnchors, 320);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
  }, [notes, persistNotes, measureBoardAndAnchors, effectiveTheme, sfxOn]);

  const handleToggleMenu = useCallback(
    (noteId: string, type: StickyNoteMenuType) => {
      setActiveMenu((prev) =>
        prev && prev.noteId === noteId && prev.type === type
          ? null
          : { noteId, type },
      );
    },
    [],
  );

  const handleThreadSelectNote = useCallback(
    (noteId: string) => {
      if (!threadMode) return;
      if (!threadSourceId) {
        setThreadSourceId(noteId);
        playThemeSfx(effectiveTheme, 'tap', sfxOn);
        return;
      }
      if (threadSourceId === noteId) {
        setThreadSourceId(null);
        return;
      }

      const cleanLabel = sanitizeThreadLabel(threadLabelDraft);

      // Check if an identical undirected thread already exists
      const existing = threads.find(
        (t) =>
          (t.fromNoteId === threadSourceId && t.toNoteId === noteId) ||
          (t.fromNoteId === noteId && t.toNoteId === threadSourceId),
      );

      if (existing) {
        const updated = threads.map((t) =>
          t.id === existing.id
            ? {
                ...t,
                color: threadColor,
                label: cleanLabel || t.label || undefined,
              }
            : t,
        );
        persistThreads(updated);
      } else {
        const created: StickyThread = {
          id: `thread-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          workspaceId: activeWorkspaceId,
          fromNoteId: threadSourceId,
          toNoteId: noteId,
          color: threadColor,
          label: cleanLabel || undefined,
          createdAt: new Date().toISOString(),
        };
        persistThreads([...threads, created]);
      }

      // Pure note-selection mode: zero popups on the wall, stay in threadMode ready for next pair
      setThreadSourceId(null);
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
    },
    [
      threadMode,
      threadSourceId,
      threadLabelDraft,
      threads,
      threadColor,
      activeWorkspaceId,
      persistThreads,
      effectiveTheme,
      sfxOn,
    ],
  );

  const handleSelectThread = useCallback((thread: StickyThread) => {
    setSelectedThreadId((prev) => {
      const next = prev === thread.id ? null : thread.id;
      if (next) {
        setThreadColor(thread.color);
        setThreadLabelDraft(thread.label ?? '');
      }
      return next;
    });
  }, []);

  const handleToolbarThreadColorChange = useCallback(
    (nextColor: StickyThreadColor) => {
      setThreadColor(nextColor);
      if (selectedThreadId) {
        const updated = threads.map((t) =>
          t.id === selectedThreadId ? { ...t, color: nextColor } : t,
        );
        persistThreads(updated);
      }
    },
    [selectedThreadId, threads, persistThreads],
  );

  const handleToolbarThreadLabelChange = useCallback(
    (rawValue: string) => {
      const capped = rawValue.slice(0, MAX_THREAD_LABEL_LENGTH);
      setThreadLabelDraft(capped);
      if (selectedThreadId) {
        const clean = sanitizeThreadLabel(capped);
        const updated = threads.map((t) =>
          t.id === selectedThreadId ? { ...t, label: clean || undefined } : t,
        );
        persistThreads(updated);
      }
    },
    [selectedThreadId, threads, persistThreads],
  );

  const handleDeleteThread = useCallback(
    (threadId: string) => {
      const target = threads.find((t) => t.id === threadId);
      requestDelete({
        title: 'Remove thread connection?',
        description: target?.label
          ? `Delete the connection "${target.label}" between notes?`
          : 'Remove this thread connection between sticky notes?',
        confirmLabel: 'Remove Thread',
        onConfirm: () => {
          persistThreads(threads.filter((t) => t.id !== threadId));
          if (selectedThreadId === threadId) {
            setSelectedThreadId(null);
            setThreadLabelDraft('');
          }
          if (hoveredThreadId === threadId) {
            setHoveredThreadId(null);
          }
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
        },
      });
    },
    [
      threads,
      selectedThreadId,
      hoveredThreadId,
      persistThreads,
      effectiveTheme,
      sfxOn,
      requestDelete,
    ],
  );

  const activePreset = useMemo(
    () =>
      WALL_BACKDROP_PRESETS.find((p) => p.id === selectedBg.id) ??
      WALL_BACKDROP_PRESETS[0],
    [selectedBg.id],
  );

  const backdropLayerStyle = useMemo<React.CSSProperties>(() => {
    if (selectedBg.type === 'custom' && selectedBg.imageUrl) {
      return {
        backgroundImage: `url("${selectedBg.imageUrl.replace(/"/g, '%22')}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    return getWallBackdropStyle(activePreset.id);
  }, [selectedBg, activePreset.id]);

  const notesById = useMemo(() => {
    const map = new Map<string, WallStickyNote>();
    for (const n of notes) map.set(n.id, n);
    return map;
  }, [notes]);

  const threadedNoteIds = useMemo(() => {
    const set = new Set<string>();
    for (const t of threads) {
      set.add(t.fromNoteId);
      set.add(t.toNoteId);
    }
    return set;
  }, [threads]);

  const renderedThreads = useMemo(() => {
    if (isMobile) return [];
    return threads
      .map((thread) => {
        const fromNote = notesById.get(thread.fromNoteId);
        const toNote = notesById.get(thread.toNoteId);
        if (!fromNote || !toNote) return null;

        const fromDrag = dragOffsets[fromNote.id];
        const toDrag = dragOffsets[toNote.id];
        const fromLiveRot = liveRotations[fromNote.id];
        const toLiveRot = liveRotations[toNote.id];

        const from =
          !fromDrag &&
          fromLiveRot === undefined &&
          pushpinAnchors[fromNote.id]
            ? pushpinAnchors[fromNote.id]!
            : getNotePushpinAnchor(
                {
                  x: fromNote.x,
                  y: fromNote.y,
                  rotation:
                    fromLiveRot !== undefined ? fromLiveRot : fromNote.rotation,
                },
                fromDrag,
              );

        const to =
          !toDrag && toLiveRot === undefined && pushpinAnchors[toNote.id]
            ? pushpinAnchors[toNote.id]!
            : getNotePushpinAnchor(
                {
                  x: toNote.x,
                  y: toNote.y,
                  rotation:
                    toLiveRot !== undefined ? toLiveRot : toNote.rotation,
                },
                toDrag,
              );

        const curve = computeThreadCurve(from, to);
        const palette =
          STICKY_THREAD_COLOR_MAP[thread.color] ?? STICKY_THREAD_COLOR_MAP.red;
        return { thread, from, to, curve, palette };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [
    isMobile,
    threads,
    notesById,
    dragOffsets,
    liveRotations,
    pushpinAnchors,
  ]);

  const pinnedCount = notes.filter((n) => n.pinned).length;
  const isDarkWallSurface =
    selectedBg.type === 'custom' || activePreset.isDarkSurface;
  const [wallView, setWallView] = useState<'canvas' | 'masonry'>('canvas');
  const [canvasZoom, setCanvasZoom] = useState(1);

  const handleClusterByColor = useCallback(() => {
    if (notes.length === 0) return;
    const sorted = [...notes].sort(
      (a, b) =>
        STICKY_PAPER_COLOR_LIST.indexOf(a.color) -
        STICKY_PAPER_COLOR_LIST.indexOf(b.color),
    );
    const boardWidth = boardRef.current?.getBoundingClientRect().width ?? 1080;
    const clustered = computeOrganizedGridPositions(sorted, boardWidth, {
      minX: 28,
      startY: 28,
    });
    persistNotes(clustered);
    pushSmartToast('Clustered notes by color & subject', 'success');
  }, [notes, persistNotes]);

  const showToolbarThreadOptions =
    !isMobile && (threadMode || selectedThreadId !== null);

  return (
    <div className="relative w-full space-y-3">
      {/* Single-Row Inline Header + Action Toolbar (switches to Exclusive Connect Thread Toolbar when active) */}
      <header
        data-testid="sticky-walls-toolbar"
        data-thread-toolbar-mode={showToolbarThreadOptions ? 'active' : 'standard'}
        className="relative z-30 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-[26px]">
            Sticky Walls
          </h1>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {workspaceName}
          </span>
          <span className="hidden font-mono text-[11px] tabular-nums whitespace-nowrap text-[var(--text-muted)] sm:inline">
            · {notes.length} {notes.length === 1 ? 'note' : 'notes'}
            {threads.length > 0
              ? ` · ${threads.length} ${threads.length === 1 ? 'thread' : 'threads'}`
              : ''}
            {pinnedCount > 0 ? ` · ${pinnedCount} pinned` : ''}
          </span>
        </div>

        <div className="glass-card flex flex-wrap items-center gap-1.5 rounded-locus-md border border-[var(--border-subtle)] px-2.5 py-1.5">
          {showToolbarThreadOptions ? (
            /* EXCLUSIVE CONNECT THREAD TOOLBAR MODE */
            <>
              <div
                data-testid="sticky-thread-color-picker"
                className="flex items-center gap-1.5 px-1"
              >
                {STICKY_THREAD_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    data-testid={`thread-color-${c.id}`}
                    aria-label={`Thread color ${c.label}`}
                    aria-pressed={threadColor === c.id}
                    title={c.label}
                    onClick={() => handleToolbarThreadColorChange(c.id)}
                    style={{ backgroundColor: c.hex }}
                    className={cn(
                      'h-7 w-7 rounded-full transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-primary)]',
                      threadColor === c.id
                        ? 'scale-125 ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-transparent'
                        : 'opacity-70 hover:scale-110 hover:opacity-100',
                    )}
                  />
                ))}
              </div>

              <span
                aria-hidden="true"
                className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]"
              />

              <input
                type="text"
                maxLength={MAX_THREAD_LABEL_LENGTH}
                value={threadLabelDraft}
                onChange={(e) => handleToolbarThreadLabelChange(e.target.value)}
                placeholder="Optional label..."
                aria-label="Optional thread connection label"
                data-testid="toolbar-thread-label-input"
                className="h-7 w-36 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />

              {selectedThreadId ? (
                <button
                  type="button"
                  data-testid="toolbar-thread-delete-btn"
                  onClick={() => handleDeleteThread(selectedThreadId)}
                  aria-label="Delete selected thread"
                  title="Delete selected thread"
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-locus-sm border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-semibold text-rose-500 transition hover:bg-rose-500/20 active:scale-[0.98]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              ) : (
                <span
                  data-testid="thread-mode-status-cue"
                  className="px-1.5 text-[11px] font-medium whitespace-nowrap text-[var(--text-secondary)]"
                >
                  {threadSourceId ? 'Select 2nd note' : 'Select 1st note'}
                </span>
              )}

              <button
                type="button"
                data-testid="sticky-connect-thread-btn"
                aria-pressed={true}
                onClick={() => {
                  setThreadMode(false);
                  setThreadSourceId(null);
                  setSelectedThreadId(null);
                  setThreadLabelDraft('');
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                }}
                className="locus-accent-btn inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-locus-sm px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition hover:brightness-110 active:scale-[0.98]"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Done Threading</span>
              </button>
            </>
          ) : (
            /* SINGLE-ROW TOP OPTIONS PILL (+ Add Note · Connect Thread · Organize Grid · Wall Backdrop · AI Tools · Clear Board) */
            <>
              <AppleSegmentedControl<'canvas' | 'masonry'>
                size="sm"
                layoutId="sticky-wall-view-switch"
                ariaLabel="Sticky wall layout"
                value={wallView}
                onChange={setWallView}
                items={[
                  { id: 'canvas', label: 'Freeform Canvas', testId: 'sticky-view-canvas' },
                  { id: 'masonry', label: 'Masonry', testId: 'sticky-view-masonry' },
                ]}
              />

              <button
                type="button"
                data-testid="sticky-add-note-btn"
                onClick={() => addNoteAt()}
                className="locus-accent-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-locus-sm px-3.5 text-xs font-semibold whitespace-nowrap transition hover:brightness-110 active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Note</span>
              </button>

              {!isMobile && wallView === 'canvas' ? (
                <div className="inline-flex h-9 items-center gap-0.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-1">
                  <button
                    type="button"
                    aria-label="Zoom out canvas"
                    onClick={() => setCanvasZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="px-1.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {Math.round(canvasZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom in canvas"
                    onClick={() => setCanvasZoom((z) => Math.min(1.75, Number((z + 0.15).toFixed(2))))}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Reset zoom (Fit All)"
                    onClick={() => setCanvasZoom(1)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              {!isMobile ? (
                <button
                  type="button"
                  data-testid="sticky-cluster-btn"
                  disabled={notes.length < 2}
                  onClick={handleClusterByColor}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-pill-active)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Grid2X2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cluster</span>
                </button>
              ) : null}

              {!isMobile ? (
                <button
                  type="button"
                  data-testid="sticky-connect-thread-btn"
                  disabled={notes.length < 2}
                  aria-pressed={false}
                  onClick={() => {
                    setThreadMode(true);
                    setSelectedThreadId(null);
                    setThreadSourceId(null);
                    playThemeSfx(effectiveTheme, 'tap', sfxOn);
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-pill-active)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Connect Thread</span>
                </button>
              ) : null}

              {!isMobile ? (
                <button
                  type="button"
                  data-testid="sticky-organize-grid-btn"
                  disabled={notes.length === 0}
                  onClick={handleOrganizeGrid}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-pill-active)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Grid2X2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Organize Grid</span>
                </button>
              ) : null}

              <button
                type="button"
                data-testid="sticky-wall-bg-btn"
                onClick={() => setBgModalOpen(true)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-pill-active)] active:scale-[0.98]"
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Wall Backdrop</span>
              </button>

              <AIToolsTriggerButton
                toolId="mind-map-expander"
                testId="sticky-ai-tools-btn"
              />

              <button
                type="button"
                data-testid="sticky-clear-board-btn"
                disabled={notes.length === 0 && threads.length === 0}
                onClick={() => setClearModalOpen(true)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-locus-sm border border-rose-500/25 bg-rose-500/10 px-3 text-xs font-medium text-rose-500 whitespace-nowrap transition hover:border-rose-500/40 hover:bg-rose-500/15 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Board</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Pure Physical Wall Canvas Container (Isolated Stacking Context Below Modals) */}
      <div className="sticky-pan" tabIndex={0} role="region" aria-label="Scrollable sticky wall">
      <div
        ref={boardRef}
        data-testid="sticky-walls-canvas"
        data-backdrop={selectedBg.id}
        onDoubleClick={handleBoardDoubleClick}
        style={{
          minWidth: isMobile ? undefined : Math.max(0, ...notes.map(note => note.x + 280)),
          minHeight: isMobile ? 'max(16rem, calc(var(--workspace-height, 100dvh) - 9rem))' : `max(calc(var(--workspace-height, 100dvh) - 8rem), ${dynamicMinHeight}px)`,
          transform: !isMobile && wallView === 'canvas' && canvasZoom !== 1 ? `scale(${canvasZoom})` : undefined,
          transformOrigin: 'top left',
        }}
        className="relative isolate w-full rounded-locus-lg border border-[var(--border-subtle)] transition-colors duration-300"
      >
        {/* Dedicated Clipped Backdrop Surface Layer */}
        <div
          aria-hidden="true"
          data-canvas-surface="true"
          style={backdropLayerStyle}
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-locus-lg transition-[background-color] duration-300"
        >
          {selectedBg.type === 'preset' && selectedBg.id === 'space' ? (
            <>
              <motion.div
                animate={{ x: [0, 28, 0], y: [0, -18, 0], scale: [1, 1.08, 1] }}
                transition={{
                  duration: 16,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute top-[12%] left-[8%] h-72 w-72 rounded-full bg-violet-500/20 blur-[110px]"
              />
              <motion.div
                animate={{ x: [0, -24, 0], y: [0, 22, 0], scale: [1, 1.1, 1] }}
                transition={{
                  duration: 20,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute right-[10%] bottom-[12%] h-80 w-80 rounded-full bg-sky-500/18 blur-[120px]"
              />
            </>
          ) : null}
        </div>

        {/* Empty-State Guide when 0 notes exist */}
        {notes.length === 0 ? (
          <div
            data-testid="sticky-walls-empty"
            className="relative z-10 flex min-h-[460px] flex-col items-center justify-center px-6 py-16 text-center"
          >
            <div
              className={cn(
                'flex h-14 w-14 items-center justify-center rounded-locus-md border',
                isDarkWallSurface
                  ? 'border-white/15 bg-white/10 text-slate-200'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]',
              )}
            >
              <Plus className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3
              className={cn(
                'font-display mt-4 text-xl font-semibold',
                isDarkWallSurface
                  ? 'text-slate-100'
                  : 'text-[var(--text-primary)]',
              )}
            >
              Your Sticky Wall is Clear
            </h3>
            <p
              className={cn(
                'mt-1.5 max-w-sm text-xs leading-relaxed',
                isDarkWallSurface
                  ? 'text-slate-300/80'
                  : 'text-[var(--text-muted)]',
              )}
            >
              {isMobile
                ? 'Tap "Add Note" above to jot down formulas, flashcards, or quick thoughts.'
                : 'Double-click anywhere on the wall or click "Add Note" above to drop your first sticky note.'}
            </p>
            <button
              type="button"
              onClick={() => addNoteAt()}
              className="locus-accent-btn mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-locus-sm px-4 py-2 text-xs font-semibold shadow-md transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create First Note</span>
            </button>
          </div>
        ) : isMobile || wallView === 'masonry' ? (
          <div
            data-testid="sticky-masonry-grid"
            className="relative z-10 columns-1 gap-4 space-y-4 px-4 pt-5 pb-8 sm:columns-2 lg:columns-3"
          >
            {notes.map((note) => (
              <div key={note.id} className="break-inside-avoid">
                <StickyNoteCard
                  note={note}
                  isMobile
                  boardRef={boardRef}
                  activeMenu={activeMenu}
                  onToggleMenu={handleToggleMenu}
                  onCloseMenu={() => setActiveMenu(null)}
                  onFocus={handleFocusNote}
                  onDragEnd={handleDragEnd}
                  onUpdate={handleUpdateNote}
                  onDelete={handleDeleteNote}
                />
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Desktop Freeform Spatial Pinboard Notes */}
            {notes.map((note) => (
              <StickyNoteCard
                key={note.id}
                note={note}
                isMobile={false}
                boardRef={boardRef}
                activeMenu={activeMenu}
                threadMode={threadMode}
                isThreadSource={threadSourceId === note.id}
                hasThreads={threadedNoteIds.has(note.id)}
                onThreadSelect={handleThreadSelectNote}
                onToggleMenu={handleToggleMenu}
                onCloseMenu={() => setActiveMenu(null)}
                onFocus={handleFocusNote}
                onDragLive={handleDragLive}
                onRotateLive={handleRotateLive}
                onDragEnd={handleDragEnd}
                onUpdate={handleUpdateNote}
                onDelete={handleDeleteNote}
              />
            ))}

            {/* Interactive SVG Corkboard Threads Layer (Isolated z-[25] Inside Canvas) */}
            {renderedThreads.length > 0 ? (
              <svg
                data-testid="sticky-threads-svg"
                aria-hidden="true"
                width={boardSize.width || undefined}
                height={boardSize.height || undefined}
                viewBox={
                  boardSize.width > 0 && boardSize.height > 0
                    ? `0 0 ${boardSize.width} ${boardSize.height}`
                    : undefined
                }
                overflow="visible"
                className="pointer-events-none absolute inset-0 z-[12] h-full w-full overflow-visible"
              >
                {renderedThreads.map(({ thread, from, to, curve, palette }) => {
                  const isSelected = selectedThreadId === thread.id;
                  return (
                    <g key={thread.id} data-testid={`sticky-thread-${thread.id}`}>
                      {/* Soft drop-shadow strand */}
                      <path
                        d={curve.path}
                        fill="none"
                        stroke="rgba(0, 0, 0, 0.28)"
                        strokeWidth={isSelected ? '4.5' : '3.5'}
                        strokeLinecap="round"
                        transform="translate(0, 2.5)"
                      />
                      {/* Tactile matte colored thread */}
                      <path
                        d={curve.path}
                        fill="none"
                        stroke={palette.hex}
                        strokeWidth={isSelected ? '3.2' : '2.4'}
                        strokeLinecap="round"
                      />
                      {/* Wide transparent hit target so unlabeled threads can be hovered or selected */}
                      <path
                        d={curve.path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth="18"
                        strokeLinecap="round"
                        className="pointer-events-auto cursor-pointer"
                        onMouseEnter={() => setHoveredThreadId(thread.id)}
                        onMouseLeave={() =>
                          setHoveredThreadId((prev) =>
                            prev === thread.id ? null : prev,
                          )
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectThread(thread);
                        }}
                      />
                      {/* Anchor rings on top pushpins */}
                      <circle
                        cx={from.x}
                        cy={from.y}
                        r="4"
                        fill={palette.hex}
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="1.5"
                      />
                      <circle
                        cx={to.x}
                        cy={to.y}
                        r="4"
                        fill={palette.hex}
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="1.5"
                      />
                    </g>
                  );
                })}
              </svg>
            ) : null}

            {/* Thread Midpoint Pills (Only when labeled) + Unobtrusive Delete Controls (z-[30] Inside Canvas) */}
            {renderedThreads.length > 0 ? (
              <div className="pointer-events-none absolute inset-0 z-[30]">
                {renderedThreads.map(({ thread, curve, palette }) => {
                  const cleanLabel = thread.label?.trim() || '';
                  const isHoveredOrSelected =
                    hoveredThreadId === thread.id ||
                    selectedThreadId === thread.id;

                  if (!cleanLabel && !isHoveredOrSelected) {
                    return null;
                  }

                  return (
                    <div
                      key={thread.id}
                      style={{
                        left: `${curve.midX}px`,
                        top: `${curve.midY}px`,
                      }}
                      onMouseEnter={() => setHoveredThreadId(thread.id)}
                      onMouseLeave={() =>
                        setHoveredThreadId((prev) =>
                          prev === thread.id ? null : prev,
                        )
                      }
                      className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
                    >
                      {cleanLabel ? (
                        <div
                          className={cn(
                            'group/thread flex items-center gap-1 rounded-full border px-2 py-0.5 shadow-md transition-transform hover:scale-105',
                            selectedThreadId === thread.id
                              ? 'border-white/50 ring-2 ring-[var(--accent-primary)]'
                              : 'border-white/15',
                          )}
                          style={{
                            backgroundColor: palette.pillBg,
                            color: palette.pillText,
                          }}
                        >
                          <button
                            type="button"
                            data-testid={`thread-pill-${thread.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectThread(thread);
                            }}
                            title="Click to edit thread color or label in top toolbar"
                            className="max-w-[140px] truncate text-[10px] font-semibold tracking-wide"
                          >
                            {cleanLabel}
                          </button>
                          <button
                            type="button"
                            data-testid={`thread-remove-${thread.id}`}
                            aria-label="Remove thread connection"
                            title="Remove thread"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteThread(thread.id);
                            }}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full opacity-80 transition hover:bg-white/15 hover:opacity-100"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid={`thread-remove-${thread.id}`}
                          aria-label="Remove thread connection"
                          title="Remove thread"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteThread(thread.id);
                          }}
                          style={{
                            backgroundColor: palette.pillBg,
                            color: palette.pillText,
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/25 shadow-md transition hover:scale-110"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </>
        )}

        {/* Quiet Desktop Canvas Hint (bottom-right) */}
        {!isMobile && notes.length > 0 ? (
          <p
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute right-4 bottom-3 z-10 text-[11px]',
              isDarkWallSurface
                ? 'text-slate-300/60'
                : 'text-[var(--text-muted)]',
            )}
          >
            Double-click canvas to add · Drag corner handle to rotate
          </p>
        ) : null}
      </div>

      </div>

      {/* Modals */}
      <WallBackdropModal
        open={bgModalOpen}
        selectedBg={selectedBg}
        onSelectBg={persistBg}
        onClose={() => setBgModalOpen(false)}
      />

      <ClearBoardModal
        open={clearModalOpen}
        noteCount={notes.length}
        workspaceName={workspaceName}
        onConfirm={() => {
          persistNotes([]);
          persistThreads([]);
          setThreadMode(false);
          setThreadSourceId(null);
          setSelectedThreadId(null);
          setThreadLabelDraft('');
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
        }}
        onClose={() => setClearModalOpen(false)}
      />
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
