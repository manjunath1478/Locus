import { SectionErrorBoundary } from '@/components/ui/SectionErrorBoundary';
import { Link } from '@tanstack/react-router';
import { TeachBack } from '@/components/study/FeynmanCheckModal';
import {
  buildSourceBacklinkUrl,
  formatSourceBacklinkLabel,
} from '@/lib/ecosystem/bridge';
import { NoteTools } from '@/components/power/NoteTools'
import {VoiceDictationButton} from '../ai/VoiceDictationButton'
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
const LazyAIMathMarkdown = lazy(() =>
  import('@/components/ai-studio/AIMathMarkdown').then((m) => ({ default: m.AIMathMarkdown })),
);
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bold,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Code,
  ExternalLink,
  FileCode2,
  Flag,
  GripVertical,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Lock,
  Mic,
  MoreHorizontal,
  Palette,
  PenTool,
  Pin,
  Plus,
  Quote,
  Share2,
  Sigma,
  Sparkles,
  Square,
  Strikethrough,
  Trash2,
  Underline,
  Unlock,
  X,
} from 'lucide-react';
import {
  NoteExportModal,
  NotePinModal,
  NoteStationeryPopover,
} from '@/components/library/NoteDialogs';
import {
  NoteInlineAudioBlock,
  NoteInlineImageBlock,
  NoteSketchModal,
  NoteVoiceRecorderModal,
  saveCompressedNoteImage,
} from '@/components/library/NoteLocalMedia';
import { NoteMath, RichInlineText } from '@/components/library/NoteRichRenderer';
import { FlowButton } from '@/components/ui/FlowButton';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import { saveNoteMedia, type NoteMediaRecord } from '@/lib/dexie';
import {
  convertBlockToType,
  detectActiveInlineFormats,
  makeNoteBlockId,
  normalizeTagsList,
  NOTE_COLOR_TOKENS,
  NOTE_FONT_FAMILIES,
  parseNoteDocument,
  serializeNoteDocument,
  toggleInlineMarkerInText,
  type ConvertibleNoteBlockTarget,
  type NoteBlock,
  type NoteHighlightColor,
  type NoteMetadata,
} from '@/lib/noteStudioUtils';
import { formatBytes } from '@/lib/pdfUtils';
import { loadFontFamily } from '@/lib/theme/fontLibrary';
import { cn } from '@/lib/utils';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';
import type { Material } from '@/types/database';

export interface NoteEditorProps {
  material: Material;
  onBack: () => void;
  initialAction?: 'sketch' | 'image' | 'voice' | null;
  onConsumeInitialAction?: () => void;
  onOpenAiImport?: () => void;
}

const FONT_SIZE_CLASS: Record<NoteMetadata['fontSize'], string> = {
  sm: 'text-[13.5px] leading-[1.65]',
  md: 'text-[15.5px] leading-[1.72]',
  lg: 'text-[18px] leading-[1.78]',
};

const HIGHLIGHT_OPTIONS: ReadonlyArray<{
  id: NoteHighlightColor;
  label: string;
  swatch: string;
}> = [
  { id: 'yellow', label: 'Yellow', swatch: '#FACC15' },
  { id: 'mint', label: 'Mint', swatch: '#34D399' },
  { id: 'sky', label: 'Sky', swatch: '#38BDF8' },
  { id: 'pink', label: 'Pink', swatch: '#FB7185' },
];

export function NoteEditor({
  material,
  onBack,
  initialAction,
  onConsumeInitialAction,
  onOpenAiImport,
}: NoteEditorProps) {
  const updateMarkdownNote = useLibraryStore((s) => s.updateMarkdownNote);
  const trashNote = useLibraryStore((s) => s.trashNote);
  const togglePinNote = useLibraryStore((s) => s.togglePinNote);
  const toggleArchiveNote = useLibraryStore((s) => s.toggleArchiveNote);
  const sendPdfToRevisionQueue = useLibraryStore((s) => s.sendPdfToRevisionQueue);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const colorMode = useThemeStore((s) => s.colorMode);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const isDark = colorMode === 'extra-dark';

  const initialParsed = useMemo(
    () => parseNoteDocument(material.content_md),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [material.id],
  );

  const [title, setTitle] = useState(material.title);
  const [meta, setMeta] = useState<NoteMetadata>(initialParsed.meta);
  const [blocks, setBlocks] = useState<NoteBlock[]>(
    initialParsed.blocks.length > 0
      ? initialParsed.blocks
      : [{ id: makeNoteBlockId('p'), type: 'paragraph', text: '' }],
  );
  const [sourceMarkdownMode, setSourceMarkdownMode] = useState(false);
  const [sourceDraft, setSourceDraft] = useState(material.content_md ?? '');

  const { isEmbeddedInStudyPanel } = useStudySidePanelBridge();
  const isSidebarEmbed =
    isEmbeddedInStudyPanel ||
    (typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('embed') === 'sidebar');

  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [queuedNotice, setQueuedNotice] = useState(false);

  // Active editing & UI popovers
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [activeChecklistItemId, setActiveChecklistItemId] = useState<string | null>(null);
  const [activeListItemKey, setActiveListItemKey] = useState<string | null>(null);
  const [completedOpenByBlock, setCompletedOpenByBlock] = useState<
    Record<string, boolean>
  >({});
  const [dragItemState, setDragItemState] = useState<{
    blockId: string;
    itemId: string;
  } | null>(null);
  const [tagDraft, setTagDraft] = useState('');
  const [addingTag, setAddingTag] = useState(false);

  const [stationeryOpen, setStationeryOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [highlightOpen, setHighlightOpen] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const [pinModalState, setPinModalState] = useState<{
    open: boolean;
    mode: 'set' | 'unlock' | 'remove';
  }>({ open: false, mode: 'unlock' });
  const [unlockedNoteId, setUnlockedNoteId] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const blockInputRefs = useRef<
    Record<string, HTMLTextAreaElement | HTMLInputElement | null>
  >({});
  const lastSelectionRef = useRef<{
    blockId: string;
    itemId?: string;
    itemKey?: string;
    start: number;
    end: number;
  } | null>(null);
  const [selectionSnapshot, setSelectionSnapshot] = useState<{
    blockId: string;
    itemId?: string;
    itemKey?: string;
    start: number;
    end: number;
  } | null>(null);
  const lastSavedSerializedRef = useRef({
    id: material.id,
    title: material.title,
    content: material.content_md ?? '',
  });

  // Reset buffers when switching notes
  useEffect(() => {
    if (lastSavedSerializedRef.current.id !== material.id) {
      const parsed = parseNoteDocument(material.content_md);
      setTitle(material.title);
      setMeta(parsed.meta);
      setBlocks(
        parsed.blocks.length > 0
          ? parsed.blocks
          : [{ id: makeNoteBlockId('p'), type: 'paragraph', text: '' }],
      );
      setSourceDraft(material.content_md ?? '');
      setSourceMarkdownMode(false);
      setSaveState('saved');
      lastSavedSerializedRef.current = {
        id: material.id,
        title: material.title,
        content: material.content_md ?? '',
      };
    }
  }, [material.id, material.title, material.content_md]);

  // Handle Quick Capture initial media actions (sketch/image/voice)
  useEffect(() => {
    if (!initialAction) return;
    if (initialAction === 'sketch') {
      setSketchOpen(true);
    } else if (initialAction === 'voice') {
      setVoiceOpen(true);
    } else if (initialAction === 'image') {
      window.setTimeout(() => imageInputRef.current?.click(), 80);
    }
    onConsumeInitialAction?.();
  }, [initialAction, onConsumeInitialAction]);

  const isLockedGateActive = Boolean(
    meta.isLocked && meta.pinHash && unlockedNoteId !== material.id,
  );

  // Serialize current document & debounce save (320ms)
  const serializedContent = useMemo(
    () => (sourceMarkdownMode ? sourceDraft : serializeNoteDocument(meta, blocks)),
    [sourceMarkdownMode, sourceDraft, meta, blocks],
  );

  useEffect(() => {
    if (
      title === lastSavedSerializedRef.current.title &&
      serializedContent === lastSavedSerializedRef.current.content
    ) {
      return;
    }
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      void updateMarkdownNote(material.id, {
        title: title.trim() || 'Untitled Note',
        contentMd: serializedContent,
      }).then(() => {
        lastSavedSerializedRef.current = {
          id: material.id,
          title,
          content: serializedContent,
        };
        setSaveState('saved');
      });
    }, 320);
    return () => window.clearTimeout(timer);
  }, [title, serializedContent, material.id, updateMarkdownNote]);

  const updateMeta = useCallback((patch: Partial<NoteMetadata>) => {
    setMeta((prev) => ({ ...prev, ...patch }));
  }, []);

  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const toggleSourceMarkdownMode = () => {
    setOverflowOpen(false);
    if (!sourceMarkdownMode) {
      setSourceDraft(serializeNoteDocument(meta, blocks));
      setSourceMarkdownMode(true);
    } else {
      const parsed = parseNoteDocument(sourceDraft);
      setMeta(parsed.meta);
      setBlocks(
        parsed.blocks.length > 0
          ? parsed.blocks
          : [{ id: makeNoteBlockId('p'), type: 'paragraph', text: '' }],
      );
      setSourceMarkdownMode(false);
    }
  };

  // Record caret & selection range so toolbar clicks never lose selection context
  const recordSelection = useCallback(
    (
      blockId: string,
      el: HTMLTextAreaElement | HTMLInputElement | null,
      extra?: { itemId?: string; itemKey?: string },
    ) => {
      if (!el) return;
      const snap = {
        blockId,
        itemId: extra?.itemId,
        itemKey: extra?.itemKey,
        start: el.selectionStart ?? el.value.length,
        end: el.selectionEnd ?? el.value.length,
      };
      lastSelectionRef.current = snap;
      setSelectionSnapshot(snap);
    },
    [],
  );

  // Focus helper for blocks & sub-items
  const focusBlock = useCallback(
    (id: string, refKey?: string) => {
      setActiveBlockId(id);
      if (!refKey) {
        setActiveChecklistItemId(null);
        setActiveListItemKey(null);
      }
      window.requestAnimationFrame(() => {
        const el = blockInputRefs.current[refKey ?? id];
        if (el) {
          el.focus();
          const len = el.value.length;
          if (typeof el.setSelectionRange === 'function') {
            el.setSelectionRange(len, len);
          }
          recordSelection(
            id,
            el,
            refKey && refKey.includes(':')
              ? { itemKey: refKey }
              : refKey
                ? { itemId: refKey }
                : undefined,
          );
        }
      });
    },
    [recordSelection],
  );

  const isDockEventTarget = (related: EventTarget | null): boolean =>
    related instanceof Element &&
    Boolean(related.closest('[data-testid="note-floating-dock"]'));

  // Toggle or wrap inline formatting across heading, paragraph, callout, checklist item, or list item
  const applyInlineFormat = useCallback(
    (prefix: string, suffix: string) => {
      const selSnap = lastSelectionRef.current;
      const candidateBlockId =
        activeBlockId ??
        selSnap?.blockId ??
        blocks.find(
          (b) =>
            b.type === 'paragraph' ||
            b.type === 'callout' ||
            b.type === 'heading' ||
            b.type === 'checklist' ||
            b.type === 'bullet_list' ||
            b.type === 'numbered_list',
        )?.id ??
        null;

      if (!candidateBlockId) {
        const newId = makeNoteBlockId('p');
        const nextText = `${prefix}${suffix}`;
        const caret = prefix.length;
        setBlocks((prev) => [...prev, { id: newId, type: 'paragraph', text: nextText }]);
        setActiveBlockId(newId);
        window.requestAnimationFrame(() => {
          const newEl = blockInputRefs.current[newId];
          if (newEl) {
            newEl.focus();
            newEl.setSelectionRange(caret, caret);
            recordSelection(newId, newEl);
          }
        });
        return;
      }

      const block = blocks.find((b) => b.id === candidateBlockId);
      if (!block) return;

      // Case A: Checklist item text
      if (block.type === 'checklist') {
        const targetItemId =
          activeChecklistItemId ??
          (selSnap?.blockId === block.id ? selSnap.itemId : undefined) ??
          block.items[0]?.id;
        if (!targetItemId) return;
        const item = block.items.find((i) => i.id === targetItemId);
        if (!item) return;

        const el = blockInputRefs.current[targetItemId] ?? null;
        const start =
          el && document.activeElement === el
            ? (el.selectionStart ?? item.text.length)
            : selSnap?.itemId === targetItemId
              ? selSnap.start
              : item.text.length;
        const end =
          el && document.activeElement === el
            ? (el.selectionEnd ?? item.text.length)
            : selSnap?.itemId === targetItemId
              ? selSnap.end
              : item.text.length;

        const res = toggleInlineMarkerInText(item.text, start, end, prefix, suffix);
        setBlocks((prev) =>
          prev.map((b) =>
            b.id === block.id && b.type === 'checklist'
              ? {
                  ...b,
                  items: b.items.map((it) =>
                    it.id === targetItemId ? { ...it, text: res.nextText } : it,
                  ),
                }
              : b,
          ),
        );
        setActiveBlockId(block.id);
        setActiveChecklistItemId(targetItemId);
        const snap = {
          blockId: block.id,
          itemId: targetItemId,
          start: res.nextStart,
          end: res.nextEnd,
        };
        lastSelectionRef.current = snap;
        setSelectionSnapshot(snap);
        window.requestAnimationFrame(() => {
          const targetEl = blockInputRefs.current[targetItemId];
          if (targetEl) {
            targetEl.focus();
            targetEl.setSelectionRange(res.nextStart, res.nextEnd);
          }
        });
        return;
      }

      // Case B: Bullet or numbered list item text
      if (block.type === 'bullet_list' || block.type === 'numbered_list') {
        const fallbackKey = `${block.id}:0`;
        const targetKey =
          activeListItemKey && activeListItemKey.startsWith(`${block.id}:`)
            ? activeListItemKey
            : selSnap?.blockId === block.id && selSnap.itemKey
              ? selSnap.itemKey
              : fallbackKey;
        const idx = Number(targetKey.split(':')[1] ?? 0);
        const itemText = block.items[idx];
        if (itemText === undefined) return;

        const el = blockInputRefs.current[targetKey] ?? null;
        const start =
          el && document.activeElement === el
            ? (el.selectionStart ?? itemText.length)
            : selSnap?.itemKey === targetKey
              ? selSnap.start
              : itemText.length;
        const end =
          el && document.activeElement === el
            ? (el.selectionEnd ?? itemText.length)
            : selSnap?.itemKey === targetKey
              ? selSnap.end
              : itemText.length;

        const res = toggleInlineMarkerInText(itemText, start, end, prefix, suffix);
        setBlocks((prev) =>
          prev.map((b) => {
            if (b.id !== block.id || (b.type !== 'bullet_list' && b.type !== 'numbered_list')) {
              return b;
            }
            const copy = [...b.items];
            copy[idx] = res.nextText;
            return { ...b, items: copy };
          }),
        );
        setActiveBlockId(block.id);
        setActiveListItemKey(targetKey);
        const snap = {
          blockId: block.id,
          itemKey: targetKey,
          start: res.nextStart,
          end: res.nextEnd,
        };
        lastSelectionRef.current = snap;
        setSelectionSnapshot(snap);
        window.requestAnimationFrame(() => {
          const targetEl = blockInputRefs.current[targetKey];
          if (targetEl) {
            targetEl.focus();
            targetEl.setSelectionRange(res.nextStart, res.nextEnd);
          }
        });
        return;
      }

      // Case C: Heading, Paragraph, Callout
      if (!('text' in block)) {
        const newId = makeNoteBlockId('p');
        const nextText = `${prefix}${suffix}`;
        const caret = prefix.length;
        setBlocks((prev) => [...prev, { id: newId, type: 'paragraph', text: nextText }]);
        setActiveBlockId(newId);
        window.requestAnimationFrame(() => {
          const newEl = blockInputRefs.current[newId];
          if (newEl) {
            newEl.focus();
            newEl.setSelectionRange(caret, caret);
            recordSelection(newId, newEl);
          }
        });
        return;
      }

      const el = blockInputRefs.current[block.id] ?? null;
      const start =
        el && document.activeElement === el
          ? (el.selectionStart ?? block.text.length)
          : selSnap?.blockId === block.id
            ? selSnap.start
            : block.text.length;
      const end =
        el && document.activeElement === el
          ? (el.selectionEnd ?? block.text.length)
          : selSnap?.blockId === block.id
            ? selSnap.end
            : block.text.length;

      const res = toggleInlineMarkerInText(block.text, start, end, prefix, suffix);
      setBlocks((prev) =>
        prev.map((b) => (b.id === block.id && 'text' in b ? { ...b, text: res.nextText } : b)),
      );
      setActiveBlockId(block.id);
      const snap = {
        blockId: block.id,
        start: res.nextStart,
        end: res.nextEnd,
      };
      lastSelectionRef.current = snap;
      setSelectionSnapshot(snap);
      window.requestAnimationFrame(() => {
        const targetEl = blockInputRefs.current[block.id];
        if (targetEl) {
          targetEl.focus();
          targetEl.setSelectionRange(res.nextStart, res.nextEnd);
        }
      });
    },
    [activeBlockId, activeChecklistItemId, activeListItemKey, blocks, recordSelection],
  );

  const toggleBlockType = useCallback(
    (target: ConvertibleNoteBlockTarget) => {
      const targetId = activeBlockId ?? lastSelectionRef.current?.blockId ?? null;
      const active = targetId ? blocks.find((b) => b.id === targetId) : undefined;
      const canConvert =
        active &&
        active.type !== 'image' &&
        active.type !== 'sketch' &&
        active.type !== 'audio';

      if (canConvert && active) {
        const converted = convertBlockToType(active, target);
        setBlocks((prev) => prev.map((b) => (b.id === active.id ? converted : b)));
        if (converted.type === 'checklist') {
          const firstItemId = converted.items[0]?.id;
          if (firstItemId) {
            setActiveChecklistItemId(firstItemId);
            setActiveListItemKey(null);
            focusBlock(converted.id, firstItemId);
          } else {
            focusBlock(converted.id);
          }
        } else if (converted.type === 'bullet_list' || converted.type === 'numbered_list') {
          const firstKey = `${converted.id}:0`;
          setActiveListItemKey(firstKey);
          setActiveChecklistItemId(null);
          focusBlock(converted.id, firstKey);
        } else {
          focusBlock(converted.id);
        }
        return;
      }

      const activeIndex = targetId ? blocks.findIndex((b) => b.id === targetId) : blocks.length - 1;
      const insertAt = activeIndex >= 0 ? activeIndex + 1 : blocks.length;
      const seed: NoteBlock = { id: makeNoteBlockId('tmp'), type: 'paragraph', text: '' };
      const converted = convertBlockToType(seed, target);
      const prefix =
        converted.type === 'heading'
          ? 'h'
          : converted.type === 'checklist'
            ? 'chklist'
            : converted.type === 'bullet_list'
              ? 'ul'
              : converted.type === 'numbered_list'
                ? 'ol'
                : converted.type === 'callout'
                  ? 'call'
                  : converted.type === 'code'
                    ? 'code'
                    : converted.type === 'math'
                      ? 'math'
                      : 'p';
      const newBlock: NoteBlock = { ...converted, id: makeNoteBlockId(prefix) };

      setBlocks((prev) => [...prev.slice(0, insertAt), newBlock, ...prev.slice(insertAt)]);
      if (newBlock.type === 'checklist' && newBlock.items[0]) {
        setActiveChecklistItemId(newBlock.items[0].id);
        focusBlock(newBlock.id, newBlock.items[0].id);
      } else if (newBlock.type === 'bullet_list' || newBlock.type === 'numbered_list') {
        const firstKey = `${newBlock.id}:0`;
        setActiveListItemKey(firstKey);
        focusBlock(newBlock.id, firstKey);
      } else {
        focusBlock(newBlock.id);
      }
    },
    [activeBlockId, blocks, focusBlock],
  );

  // Formatting keyboard shortcuts (Ctrl/Cmd + B / I / U, Ctrl/Cmd + Shift + X)
  const handleFormatShortcutKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (!(e.metaKey || e.ctrlKey)) return false;
      const key = e.key.toLowerCase();
      if (!e.shiftKey && key === 'b') {
        e.preventDefault();
        applyInlineFormat('**', '**');
        return true;
      }
      if (!e.shiftKey && key === 'i') {
        e.preventDefault();
        applyInlineFormat('*', '*');
        return true;
      }
      if (!e.shiftKey && key === 'u') {
        e.preventDefault();
        applyInlineFormat('__', '__');
        return true;
      }
      if (e.shiftKey && key === 'x') {
        e.preventDefault();
        applyInlineFormat('~~', '~~');
        return true;
      }
      return false;
    },
    [applyInlineFormat],
  );

  // Derive active block type & active inline formatting states for floating dock highlights
  const activeBlockObj = useMemo(() => {
    const id = activeBlockId ?? selectionSnapshot?.blockId ?? null;
    return id ? blocks.find((b) => b.id === id) ?? null : null;
  }, [activeBlockId, selectionSnapshot, blocks]);

  const activeBlockTarget: ConvertibleNoteBlockTarget | null = useMemo(() => {
    if (!activeBlockObj) return null;
    if (activeBlockObj.type === 'heading') {
      return activeBlockObj.level === 1 ? 'h1' : activeBlockObj.level === 2 ? 'h2' : 'h3';
    }
    if (
      activeBlockObj.type === 'checklist' ||
      activeBlockObj.type === 'bullet_list' ||
      activeBlockObj.type === 'numbered_list' ||
      activeBlockObj.type === 'callout' ||
      activeBlockObj.type === 'code' ||
      activeBlockObj.type === 'math'
    ) {
      return activeBlockObj.type;
    }
    return null;
  }, [activeBlockObj]);

  const activeInlineFormats = useMemo(() => {
    if (!activeBlockObj) {
      return detectActiveInlineFormats('', 0, 0);
    }
    let text = '';
    if ('text' in activeBlockObj) {
      text = activeBlockObj.text;
    } else if (activeBlockObj.type === 'checklist') {
      const targetItemId = activeChecklistItemId ?? selectionSnapshot?.itemId;
      text = activeBlockObj.items.find((i) => i.id === targetItemId)?.text ?? '';
    } else if (activeBlockObj.type === 'bullet_list' || activeBlockObj.type === 'numbered_list') {
      const targetKey = activeListItemKey ?? selectionSnapshot?.itemKey ?? '';
      const idx = Number(targetKey.split(':')[1] ?? -1);
      text = idx >= 0 ? activeBlockObj.items[idx] ?? '' : '';
    }
    const start =
      selectionSnapshot?.blockId === activeBlockObj.id
        ? selectionSnapshot.start
        : text.length;
    const end =
      selectionSnapshot?.blockId === activeBlockObj.id
        ? selectionSnapshot.end
        : text.length;
    return detectActiveInlineFormats(text, start, end);
  }, [activeBlockObj, activeChecklistItemId, activeListItemKey, selectionSnapshot]);

  // Local media insertions (0 KB cloud storage cost)
  const handleInsertImageFiles = async (file: File | undefined) => {
    if (!file) return;
    try {
      const rec = await saveCompressedNoteImage(material.id, file, 'image', '');
      setBlocks((prev) => [
        ...prev,
        { id: makeNoteBlockId('imgblk'), type: 'image', mediaId: rec.id, caption: '' },
      ]);
      updateMeta({ mediaIds: Array.from(new Set([...meta.mediaIds, rec.id])) });
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
      pushSmartToast('Image compressed & saved locally', 'success');
    } catch {
      pushSmartToast('Could not read that image file.', 'info');
    }
  };

  const handleSaveSketch = async (blob: Blob) => {
    const rec = await saveCompressedNoteImage(material.id, blob, 'sketch', 'Handwritten sketch');
    setBlocks((prev) => [
      ...prev,
      {
        id: makeNoteBlockId('sktblk'),
        type: 'sketch',
        mediaId: rec.id,
        caption: 'Handwritten sketch',
      },
    ]);
    updateMeta({ mediaIds: Array.from(new Set([...meta.mediaIds, rec.id])) });
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    pushSmartToast('Sketch saved to note locally', 'success');
  };

  const handleSaveAudio = async (blob: Blob, durationSec: number) => {
    const rec: NoteMediaRecord = {
      id: makeNoteBlockId('aud'),
      noteId: material.id,
      kind: 'audio',
      blob,
      mimeType: blob.type || 'audio/webm',
      sizeBytes: blob.size,
      durationSec,
      createdAt: Date.now(),
    };
    await saveNoteMedia(rec);
    setBlocks((prev) => [
      ...prev,
      {
        id: makeNoteBlockId('audblk'),
        type: 'audio',
        mediaId: rec.id,
        durationSec,
        title: `Voice Memo · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      },
    ]);
    updateMeta({ mediaIds: Array.from(new Set([...meta.mediaIds, rec.id])) });
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    pushSmartToast('Voice memo saved locally', 'success');
  };

  const handleQueueRevision = async () => {
    const firstText =
      blocks.find((b) => 'text' in b && b.text.trim())?.type === 'paragraph'
        ? (blocks.find((b) => b.type === 'paragraph' && b.text.trim()) as Extract<NoteBlock, { type: 'paragraph' }>)?.text
        : title;
    await sendPdfToRevisionQueue({
      material,
      pageNumber: 1,
      excerpt: (firstText || title).slice(0, 140),
      activeWorkspaceId,
      priority: 'high',
    });
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    setQueuedNotice(true);
    window.setTimeout(() => setQueuedNotice(false), 2400);
  };

  const handleMoveToTrash = () => {
    setOverflowOpen(false);
    requestDelete({
      title: 'Move note to Trash?',
      description: `Move "${title.trim() || 'Untitled Note'}" to Trash? You can restore it for 30 days.`,
      confirmLabel: 'Move to Trash',
      onConfirm: async () => {
        await trashNote(material.id);
        playThemeSfx(effectiveTheme, 'tap', sfxOn);
        pushSmartToast('Moved note to Trash (30-day recovery)', 'info');
        onBack();
      },
    });
  };

  const handleAddTag = () => {
    const next = normalizeTagsList([...meta.tags, tagDraft]);
    updateMeta({ tags: next });
    setTagDraft('');
    setAddingTag(false);
  };

  const noteWorkspaces = useMemo(
    () =>
      material.workspace_ids
        .map((id) => workspaces[id])
        .filter((ws): ws is NonNullable<typeof ws> => Boolean(ws)),
    [workspaces, material.workspace_ids],
  );

  // Stationery styling calculation
  const colorToken = NOTE_COLOR_TOKENS[meta.cardColor];
  const fontClass =
    NOTE_FONT_FAMILIES.find((f) => f.id === meta.fontFamily)?.className ?? 'font-sans';

  useEffect(() => {
    if (meta.fontFamily === 'serif') loadFontFamily('lora');
    else if (meta.fontFamily === 'handwritten') loadFontFamily('kalam');
    else if (meta.fontFamily === 'mono') loadFontFamily('jetbrains-mono');
  }, [meta.fontFamily]);
  const fontSizeClass = FONT_SIZE_CLASS[meta.fontSize];

  const paperStyle = useMemo<CSSProperties>(() => {
    const isWarmCream = meta.paperTemplate === 'warm-cream';
    const baseBg = isWarmCream
      ? isDark
        ? '#0F1115'
        : '#FAF5E8'
      : isDark
        ? colorToken.darkCardBg
        : colorToken.lightCardBg;

    const borderColor = isWarmCream
      ? isDark
        ? 'rgba(255, 255, 255, 0.14)'
        : 'rgba(180, 140, 70, 0.25)'
      : isDark
        ? colorToken.darkCardBorder
        : colorToken.lightCardBorder;

    const lineColor = isDark
      ? 'rgba(255, 255, 255, 0.06)'
      : 'rgba(15, 23, 42, 0.065)';

    if (meta.paperTemplate === 'ruled') {
      return {
        backgroundColor: baseBg,
        borderColor,
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, ${lineColor} 31px, ${lineColor} 32px)`,
        backgroundSize: '100% 32px',
      };
    }

    if (meta.paperTemplate === 'dot-grid') {
      return {
        backgroundColor: baseBg,
        borderColor,
        backgroundImage: `radial-gradient(circle, ${lineColor} 1.25px, transparent 1.25px)`,
        backgroundSize: '22px 22px',
      };
    }

    return {
      backgroundColor: baseBg,
      borderColor,
      color: isWarmCream ? (isDark ? '#ECEAE4' : '#2A2419') : undefined,
    };
  }, [meta.paperTemplate, isDark, colorToken]);

  const reorderChecklistItem = (
    blockId: string,
    sourceItemId: string,
    targetItemId: string,
  ) => {
    if (sourceItemId === targetItemId) return;
    setBlocks((prev) =>
      prev.map((blk) => {
        if (blk.id !== blockId || blk.type !== 'checklist') return blk;
        const fromIdx = blk.items.findIndex((i) => i.id === sourceItemId);
        const toIdx = blk.items.findIndex((i) => i.id === targetItemId);
        if (fromIdx === -1 || toIdx === -1) return blk;
        const copy = [...blk.items];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved!);
        return { ...blk, items: copy };
      }),
    );
  };

  const renderInteractiveBlocks = () => (
    <div
      data-testid="note-editor-blocks"
      className={cn('space-y-3', fontClass, fontSizeClass)}
    >
      {blocks.map((block, blockIdx) => {
        const isFocused = activeBlockId === block.id;

        if (block.type === 'heading') {
          const headingSize =
            block.level === 1
              ? 'text-2xl sm:text-3xl font-bold tracking-tight'
              : block.level === 2
                ? 'text-xl font-semibold tracking-tight'
                : 'text-base font-semibold';
          return (
            <div
              key={block.id}
              onClick={() => focusBlock(block.id)}
              className="group relative flex items-center gap-2"
            >
              {isFocused ? (
                <input
                  ref={(el) => {
                    blockInputRefs.current[block.id] = el;
                  }}
                  type="text"
                  value={block.text}
                  onFocus={(e) => {
                    setActiveBlockId(block.id);
                    recordSelection(block.id, e.currentTarget);
                  }}
                  onSelect={(e) => recordSelection(block.id, e.currentTarget)}
                  onKeyUp={(e) => recordSelection(block.id, e.currentTarget)}
                  onMouseUp={(e) => recordSelection(block.id, e.currentTarget)}
                  onBlur={(e) => {
                    if (isDockEventTarget(e.relatedTarget)) return;
                    window.setTimeout(() => {
                      setActiveBlockId((cur) => (cur === block.id ? null : cur));
                    }, 180);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    recordSelection(block.id, e.currentTarget);
                    setBlocks((prev) =>
                      prev.map((b) =>
                        b.id === block.id && b.type === 'heading' ? { ...b, text: val } : b,
                      ),
                    );
                  }}
                  onKeyDown={(e) => {
                    if (handleFormatShortcutKeyDown(e)) return;
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const newId = makeNoteBlockId('p');
                      setBlocks((prev) => [
                        ...prev.slice(0, blockIdx + 1),
                        { id: newId, type: 'paragraph', text: '' },
                        ...prev.slice(blockIdx + 1),
                      ]);
                      focusBlock(newId);
                    } else if (e.key === 'Backspace' && !block.text && blocks.length > 1) {
                      e.preventDefault();
                      setBlocks((prev) => prev.filter((b) => b.id !== block.id));
                    }
                  }}
                  placeholder={`Heading ${block.level}...`}
                  className={cn(
                    'w-full bg-transparent font-display text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none',
                    headingSize,
                  )}
                />
              ) : (
                <div
                  className={cn(
                    'min-h-[1.4em] w-full cursor-text font-display text-[var(--text-primary)]',
                    headingSize,
                  )}
                >
                  {block.text.trim() ? (
                    <RichInlineText text={block.text} material={material} />
                  ) : (
                    <span className="text-[var(--text-muted)]">
                      Heading {block.level}...
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <div
              key={block.id}
              onClick={() => focusBlock(block.id)}
              onPaste={(e) => {
                const file = e.clipboardData?.files?.[0];
                if (file && file.type.startsWith('image/')) {
                  e.preventDefault();
                  void handleInsertImageFiles(file);
                }
              }}
              className="group relative rounded-locus-sm transition"
            >
              {isFocused ? (
                <textarea
                  ref={(el) => {
                    blockInputRefs.current[block.id] = el;
                  }}
                  rows={Math.max(1, block.text.split('\n').length)}
                  value={block.text}
                  onFocus={(e) => {
                    setActiveBlockId(block.id);
                    recordSelection(block.id, e.currentTarget);
                  }}
                  onSelect={(e) => recordSelection(block.id, e.currentTarget)}
                  onKeyUp={(e) => recordSelection(block.id, e.currentTarget)}
                  onMouseUp={(e) => recordSelection(block.id, e.currentTarget)}
                  onBlur={(e) => {
                    if (isDockEventTarget(e.relatedTarget)) return;
                    // Keep activeBlockId briefly for toolbar clicks
                    window.setTimeout(() => {
                      setActiveBlockId((cur) => (cur === block.id ? null : cur));
                    }, 180);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    recordSelection(block.id, e.currentTarget);
                    setBlocks((prev) =>
                      prev.map((b) =>
                        b.id === block.id && b.type === 'paragraph' ? { ...b, text: val } : b,
                      ),
                    );
                  }}
                  onKeyDown={(e) => {
                    if (handleFormatShortcutKeyDown(e)) return;
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      const newId = makeNoteBlockId('p');
                      setBlocks((prev) => [
                        ...prev.slice(0, blockIdx + 1),
                        { id: newId, type: 'paragraph', text: '' },
                        ...prev.slice(blockIdx + 1),
                      ]);
                      focusBlock(newId);
                    } else if (e.key === 'Backspace' && !block.text && blocks.length > 1) {
                      e.preventDefault();
                      const prevBlock = blocks[blockIdx - 1];
                      setBlocks((prev) => prev.filter((b) => b.id !== block.id));
                      if (prevBlock) focusBlock(prevBlock.id);
                    }
                  }}
                  placeholder="Write here... (supports **bold**, __underline__, ==highlight==, $math$, [p. 1])"
                  className="w-full resize-none bg-transparent text-inherit placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              ) : (
                <div className="min-h-[1.7em] cursor-text whitespace-pre-wrap text-[var(--text-primary)]">
                  {block.text.trim() ? (
                    <RichInlineText text={block.text} material={material} />
                  ) : (
                    <span className="text-[var(--text-muted)]">
                      Tap to write a note...
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        }

        if (block.type === 'checklist') {
          const unchecked = block.items.filter((i) => !i.checked);
          const checked = block.items.filter((i) => i.checked);
          const completedOpen = Boolean(completedOpenByBlock[block.id]);

          const renderRow = (item: (typeof block.items)[number]) => {
            const isEditingRow = activeChecklistItemId === item.id;
            return (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDragItemState({ blockId: block.id, itemId: item.id })}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragItemState && dragItemState.blockId === block.id) {
                    reorderChecklistItem(block.id, dragItemState.itemId, item.id);
                  }
                  setDragItemState(null);
                }}
                className="group/chk flex items-center gap-2 rounded-locus-sm px-1.5 py-1 transition hover:bg-black/[0.03] [[data-mode=extra-dark]_&]:hover:bg-white/[0.03]"
              >
                <span
                  className="cursor-grab text-[var(--text-muted)] opacity-45 group-hover/chk:opacity-90"
                  title="Drag to reorder"
                >
                  <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
                </span>

                <button
                  type="button"
                  data-testid={`editor-check-${item.id}`}
                  onClick={() => {
                    setBlocks((prev) =>
                      prev.map((b) => {
                        if (b.id !== block.id || b.type !== 'checklist') return b;
                        return {
                          ...b,
                          items: b.items.map((it) =>
                            it.id === item.id ? { ...it, checked: !it.checked } : it,
                          ),
                        };
                      }),
                    );
                  }}
                  aria-label={item.checked ? 'Mark unchecked' : 'Mark completed'}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                >
                  {item.checked ? (
                    <CheckSquare className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Square className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>

                {isEditingRow ? (
                  <input
                    ref={(el) => {
                      blockInputRefs.current[item.id] = el;
                    }}
                    type="text"
                    autoFocus
                    value={item.text}
                    onFocus={(e) => {
                      setActiveBlockId(block.id);
                      recordSelection(block.id, e.currentTarget, { itemId: item.id });
                    }}
                    onSelect={(e) =>
                      recordSelection(block.id, e.currentTarget, { itemId: item.id })
                    }
                    onKeyUp={(e) =>
                      recordSelection(block.id, e.currentTarget, { itemId: item.id })
                    }
                    onMouseUp={(e) =>
                      recordSelection(block.id, e.currentTarget, { itemId: item.id })
                    }
                    onBlur={(e) => {
                      if (isDockEventTarget(e.relatedTarget)) return;
                      window.setTimeout(() => {
                        setActiveChecklistItemId((cur) => (cur === item.id ? null : cur));
                      }, 160);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      recordSelection(block.id, e.currentTarget, { itemId: item.id });
                      setBlocks((prev) =>
                        prev.map((b) => {
                          if (b.id !== block.id || b.type !== 'checklist') return b;
                          return {
                            ...b,
                            items: b.items.map((it) =>
                              it.id === item.id ? { ...it, text: val } : it,
                            ),
                          };
                        }),
                      );
                    }}
                    onKeyDown={(e) => {
                      if (handleFormatShortcutKeyDown(e)) return;
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const newItemId = makeNoteBlockId('chk');
                        setBlocks((prev) =>
                          prev.map((b) => {
                            if (b.id !== block.id || b.type !== 'checklist') return b;
                            const idx = b.items.findIndex((i) => i.id === item.id);
                            const copy = [...b.items];
                            copy.splice(idx + 1, 0, {
                              id: newItemId,
                              text: '',
                              checked: false,
                            });
                            return { ...b, items: copy };
                          }),
                        );
                        setActiveChecklistItemId(newItemId);
                        window.requestAnimationFrame(() =>
                          blockInputRefs.current[newItemId]?.focus(),
                        );
                      } else if (e.key === 'Backspace' && !item.text) {
                        e.preventDefault();
                        setActiveChecklistItemId(null);
                        setBlocks((prev) =>
                          prev
                            .map((b) => {
                              if (b.id !== block.id || b.type !== 'checklist') return b;
                              return {
                                ...b,
                                items: b.items.filter((it) => it.id !== item.id),
                              };
                            })
                            .filter((b) => b.type !== 'checklist' || b.items.length > 0),
                        );
                      }
                    }}
                    placeholder="List item..."
                    className={cn(
                      'min-w-0 flex-1 bg-transparent focus:outline-none',
                      item.checked
                        ? 'line-through opacity-60 text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]',
                    )}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveBlockId(block.id);
                      setActiveChecklistItemId(item.id);
                      window.requestAnimationFrame(() =>
                        blockInputRefs.current[item.id]?.focus(),
                      );
                    }}
                    className={cn(
                      'min-w-0 flex-1 cursor-text text-left',
                      item.checked
                        ? 'line-through opacity-60 text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]',
                    )}
                  >
                    {item.text.trim() ? (
                      <RichInlineText text={item.text} material={material} />
                    ) : (
                      <span className="text-[var(--text-muted)]">List item...</span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setBlocks((prev) =>
                      prev
                        .map((b) =>
                          b.id === block.id && b.type === 'checklist'
                            ? { ...b, items: b.items.filter((it) => it.id !== item.id) }
                            : b,
                        )
                        .filter((b) => b.type !== 'checklist' || b.items.length > 0),
                    )
                  }
                  aria-label="Remove checklist item"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-muted)] opacity-0 transition group-hover/chk:opacity-100 hover:text-rose-500"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          };

          return (
            <div
              key={block.id}
              data-testid={`checklist-block-${block.id}`}
              className="rounded-locus-md border border-[var(--border-subtle)] bg-black/[0.02] p-2.5 [[data-mode=extra-dark]_&]:bg-white/[0.02]"
            >
              <div className="space-y-0.5">{unchecked.map(renderRow)}</div>

              <button
                type="button"
                onClick={() => {
                  const newItemId = makeNoteBlockId('chk');
                  setBlocks((prev) =>
                    prev.map((b) =>
                      b.id === block.id && b.type === 'checklist'
                        ? {
                            ...b,
                            items: [
                              ...b.items,
                              { id: newItemId, text: '', checked: false },
                            ],
                          }
                        : b,
                    ),
                  );
                  setActiveChecklistItemId(newItemId);
                  window.requestAnimationFrame(() =>
                    blockInputRefs.current[newItemId]?.focus(),
                  );
                }}
                className="mt-1 inline-flex items-center gap-1.5 rounded-locus-sm px-2 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-primary)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add item</span>
              </button>

              {checked.length > 0 ? (
                <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
                  <button
                    type="button"
                    data-testid={`checklist-completed-toggle-${block.id}`}
                    onClick={() =>
                      setCompletedOpenByBlock((prev) => ({
                        ...prev,
                        [block.id]: !prev[block.id],
                      }))
                    }
                    className="flex w-full items-center gap-1.5 rounded-locus-sm px-2 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {completedOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Completed ({checked.length})</span>
                  </button>
                  {completedOpen ? (
                    <div className="mt-1 space-y-0.5">{checked.map(renderRow)}</div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        }

        if (block.type === 'bullet_list' || block.type === 'numbered_list') {
          const isNum = block.type === 'numbered_list';
          return (
            <div key={block.id} className="space-y-1 pl-1">
              {block.items.map((item, idx) => {
                const itemKey = `${block.id}:${idx}`;
                const isEditingItem = activeListItemKey === itemKey;
                return (
                  <div key={itemKey} className="flex items-start gap-2.5">
                    <span className="mt-0.5 w-5 shrink-0 font-mono text-xs font-semibold text-[var(--accent-primary)]">
                      {isNum ? `${idx + 1}.` : '•'}
                    </span>
                    {isEditingItem ? (
                      <input
                        ref={(el) => {
                          blockInputRefs.current[itemKey] = el;
                        }}
                        type="text"
                        autoFocus
                        value={item}
                        onFocus={(e) => {
                          setActiveBlockId(block.id);
                          recordSelection(block.id, e.currentTarget, { itemKey });
                        }}
                        onSelect={(e) =>
                          recordSelection(block.id, e.currentTarget, { itemKey })
                        }
                        onKeyUp={(e) =>
                          recordSelection(block.id, e.currentTarget, { itemKey })
                        }
                        onMouseUp={(e) =>
                          recordSelection(block.id, e.currentTarget, { itemKey })
                        }
                        onBlur={(e) => {
                          if (isDockEventTarget(e.relatedTarget)) return;
                          window.setTimeout(() => {
                            setActiveListItemKey((cur) => (cur === itemKey ? null : cur));
                          }, 160);
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          recordSelection(block.id, e.currentTarget, { itemKey });
                          setBlocks((prev) =>
                            prev.map((b) => {
                              if (b.id !== block.id || (b.type !== 'bullet_list' && b.type !== 'numbered_list')) {
                                return b;
                              }
                              const copy = [...b.items];
                              copy[idx] = val;
                              return { ...b, items: copy };
                            }),
                          );
                        }}
                        onKeyDown={(e) => {
                          if (handleFormatShortcutKeyDown(e)) return;
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const nextKey = `${block.id}:${idx + 1}`;
                            setBlocks((prev) =>
                              prev.map((b) => {
                                if (b.id !== block.id || (b.type !== 'bullet_list' && b.type !== 'numbered_list')) {
                                  return b;
                                }
                                const copy = [...b.items];
                                copy.splice(idx + 1, 0, '');
                                return { ...b, items: copy };
                              }),
                            );
                            setActiveListItemKey(nextKey);
                            window.requestAnimationFrame(() =>
                              blockInputRefs.current[nextKey]?.focus(),
                            );
                          } else if (e.key === 'Backspace' && !item) {
                            e.preventDefault();
                            setActiveListItemKey(null);
                            setBlocks((prev) =>
                              prev
                                .map((b) => {
                                  if (b.id !== block.id || (b.type !== 'bullet_list' && b.type !== 'numbered_list')) {
                                    return b;
                                  }
                                  return {
                                    ...b,
                                    items: b.items.filter((_, i) => i !== idx),
                                  };
                                })
                                .filter(
                                  (b) =>
                                    (b.type !== 'bullet_list' && b.type !== 'numbered_list') ||
                                    b.items.length > 0,
                                ),
                            );
                          }
                        }}
                        placeholder="List point..."
                        className="min-w-0 flex-1 bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveBlockId(block.id);
                          setActiveListItemKey(itemKey);
                          window.requestAnimationFrame(() =>
                            blockInputRefs.current[itemKey]?.focus(),
                          );
                        }}
                        className="min-w-0 flex-1 cursor-text text-left text-[var(--text-primary)]"
                      >
                        {item.trim() ? (
                          <RichInlineText text={item} material={material} />
                        ) : (
                          <span className="text-[var(--text-muted)]">List point...</span>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        }

        if (block.type === 'callout') {
          return (
            <div
              key={block.id}
              onClick={() => focusBlock(block.id)}
              className="rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3"
            >
              {isFocused ? (
                <textarea
                  ref={(el) => {
                    blockInputRefs.current[block.id] = el;
                  }}
                  rows={Math.max(1, block.text.split('\n').length)}
                  value={block.text}
                  onFocus={(e) => {
                    setActiveBlockId(block.id);
                    recordSelection(block.id, e.currentTarget);
                  }}
                  onSelect={(e) => recordSelection(block.id, e.currentTarget)}
                  onKeyUp={(e) => recordSelection(block.id, e.currentTarget)}
                  onMouseUp={(e) => recordSelection(block.id, e.currentTarget)}
                  onBlur={(e) => {
                    if (isDockEventTarget(e.relatedTarget)) return;
                    window.setTimeout(() => {
                      setActiveBlockId((cur) => (cur === block.id ? null : cur));
                    }, 180);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    recordSelection(block.id, e.currentTarget);
                    setBlocks((prev) =>
                      prev.map((b) =>
                        b.id === block.id && b.type === 'callout' ? { ...b, text: val } : b,
                      ),
                    );
                  }}
                  onKeyDown={(e) => {
                    void handleFormatShortcutKeyDown(e);
                  }}
                  placeholder="Important takeaway or exam checkpoint..."
                  className="w-full resize-none bg-transparent text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              ) : (
                <div className="cursor-text whitespace-pre-wrap text-sm font-medium text-[var(--text-primary)]">
                  {block.text.trim() ? (
                    <RichInlineText text={block.text} material={material} />
                  ) : (
                    <span className="text-[var(--text-muted)]">
                      Tap to write a callout note...
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        }

        if (block.type === 'divider') {
          return (
            <div key={block.id} className="group/hr relative flex items-center py-2">
              <hr className="w-full border-0 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => setBlocks((prev) => prev.filter((b) => b.id !== block.id))}
                aria-label="Remove divider"
                className="ml-2 opacity-0 transition group-hover/hr:opacity-100 text-[var(--text-muted)] hover:text-rose-500"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          );
        }

        if (block.type === 'table') {
          const editing = activeBlockId === block.id;
          const cellEditor = (value: string, col: number, row = -1) =>
            editing ? <textarea rows={1} value={value}
              aria-label={row < 0 ? `Header ${col + 1}` : `Row ${row + 1}, column ${col + 1}`}
              className="min-h-10 w-full min-w-32 rounded-locus-xs bg-[var(--bg-input)] p-2"
              onChange={event => {
                const text = event.currentTarget.value;
                setBlocks(prev => prev.map(b => b.id !== block.id || b.type !== 'table' ? b :
                  row < 0 ? { ...b, headers: b.headers.map((v, i) => col === i ? text : v) } :
                  { ...b, rows: b.rows.map((cells, j) => j !== row ? cells :
                    cells.map((v, i) => i === col ? text : v)) }));
              }} /> : <RichInlineText text={value} material={material} />;
          return (
            <div
              key={block.id}
              className="group/tbl relative min-w-0 max-w-full overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70"
            >
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75">
                      {block.headers.map((header, hIdx) => (
                        <th
                          key={hIdx}
                          className="px-3 py-2 font-semibold text-[var(--text-primary)] whitespace-nowrap"
                        >
                          {cellEditor(header, hIdx)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-[var(--bg-pill-track)]/35">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 text-[var(--text-secondary)] align-top">
                            {cellEditor(cell, cIdx, rIdx)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button type="button" onClick={() => setActiveBlockId(editing ? null : block.id)}
                className="min-h-10 px-3 text-xs font-medium text-[var(--accent-primary)]">
                {editing ? 'Done' : 'Edit table'}
              </button>
              <button
                type="button"
                onClick={() =>
                  requestDelete({
                    title: 'Remove table?',
                    description: 'Delete this table from the note?',
                    confirmLabel: 'Remove Table',
                    onConfirm: () => setBlocks((prev) => prev.filter((b) => b.id !== block.id)),
                  })
                }
                aria-label="Remove table"
                className="absolute bottom-0 right-0 rounded p-3 text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-rose-500"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        }

        if (block.type === 'code') {
          const langLower = (block.language || '').trim().toLowerCase();
          const trimmedCode = block.code.trim();
          const isRichAiVisual =
            langLower === 'locus-chart' ||
            langLower === 'locus-graph' ||
            langLower === 'locus-interactive' ||
            langLower === 'mermaid';
          let parsedJsonRows: Array<Record<string, unknown>> | null = null;
          if (!isRichAiVisual && (langLower === 'json' || !langLower) && /^[[{]/.test(trimmedCode)) {
            try {
              const parsed = JSON.parse(trimmedCode) as unknown;
              if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
                parsedJsonRows = parsed as Array<Record<string, unknown>>;
              } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Array.isArray((parsed as { data?: unknown }).data)) {
                const arr = (parsed as { data: unknown[] }).data;
                if (arr.length > 0 && arr.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
                  parsedJsonRows = arr as Array<Record<string, unknown>>;
                }
              }
            } catch {
              parsedJsonRows = null;
            }
          }
          if (isRichAiVisual && activeBlockId !== block.id) {
            const fenced = `\`\`\`${langLower}\n${block.code}\n\`\`\``;
            return (
              <div
                key={block.id}
                className="group/vis relative overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-2"
              >
                <Suspense fallback={<div className="p-3 text-xs text-[var(--text-muted)]">Rendering visual…</div>}>
                  <SectionErrorBoundary key={fenced} compact sectionName="Visual">
                    <div className="max-w-full overflow-auto"><LazyAIMathMarkdown content={fenced} /></div>
                  </SectionErrorBoundary>
                </Suspense>
                <div className="mt-1 flex justify-end gap-1.5 px-1">
                  <button
                    type="button"
                    onClick={() => setActiveBlockId(block.id)}
                    className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Edit Source
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlocks((prev) => prev.filter((b) => b.id !== block.id))}
                    aria-label="Remove visual block"
                    className="rounded-full border border-[var(--border-subtle)] p-1 text-[var(--text-muted)] hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          }
          if (parsedJsonRows && parsedJsonRows.length <= 500 && activeBlockId !== block.id) {
            const cols = Array.from(new Set(parsedJsonRows.flatMap((r) => Object.keys(r))));
            if (cols.length && cols.length <= 40) {
            return (
              <div
                key={block.id}
                className="overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75"
              >
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs [overflow-wrap:anywhere]">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75">
                        {cols.map((col) => (
                          <th key={col} className="px-3 py-2 font-semibold capitalize text-[var(--text-primary)] whitespace-nowrap">
                            {col.replace(/[_-]+/g, ' ')}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {parsedJsonRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[var(--bg-pill-track)]/35">
                          {cols.map((col) => (
                            <td key={col} className="px-3 py-2 text-[var(--text-secondary)]">
                              {typeof row[col] === 'object' && row[col] !== null ? JSON.stringify(row[col]) : String(Object.hasOwn(row, col) ? row[col] ?? '' : '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end gap-1.5 border-t border-[var(--border-subtle)] px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setActiveBlockId(block.id)}
                    className="min-h-9 px-2 text-xs font-medium text-[var(--accent-primary)]"
                  >
                    View Raw JSON
                  </button>
                </div>
              </div>
            );
            }
          }
          return (
            <div
              key={block.id}
              className="min-w-0 overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-input)]"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5">
                <input
                  type="text"
                  value={block.language}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBlocks((prev) =>
                      prev.map((b) =>
                        b.id === block.id && b.type === 'code' ? { ...b, language: val } : b,
                      ),
                    );
                  }}
                  placeholder="code"
                  className="w-24 bg-transparent font-mono text-[11px] font-medium text-[var(--text-muted)] focus:outline-none"
                />
                {isFocused && (parsedJsonRows || isRichAiVisual) && (
                  <button type="button" onClick={() => setActiveBlockId(null)}
                    className="min-h-9 px-2 text-xs font-medium text-[var(--accent-primary)]">
                    Preview
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    requestDelete({
                      title: 'Remove code block?',
                      description: 'Delete this code block from the note?',
                      confirmLabel: 'Remove Block',
                      onConfirm: () =>
                        setBlocks((prev) => prev.filter((b) => b.id !== block.id)),
                    })
                  }
                  aria-label="Remove code block"
                  className="text-[var(--text-muted)] hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <textarea
                ref={(el) => {
                  blockInputRefs.current[block.id] = el;
                }}
                rows={Math.max(2, block.code.split('\n').length)}
                value={block.code}
                onFocus={() => setActiveBlockId(block.id)}
                onChange={(e) => {
                  const val = e.target.value;
                  setBlocks((prev) =>
                    prev.map((b) =>
                      b.id === block.id && b.type === 'code' ? { ...b, code: val } : b,
                    ),
                  );
                }}
                placeholder="Paste pseudocode or snippet..."
                className="w-full resize-y bg-transparent p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none"
              />
            </div>
          );
        }

        if (block.type === 'math') {
          return (
            <div
              key={block.id}
              className="rounded-locus-md border border-[var(--border-subtle)] bg-black/[0.02] p-3 [[data-mode=extra-dark]_&]:bg-white/[0.02]"
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  Math Equation
                </span>
                <button
                  type="button"
                  onClick={() =>
                    requestDelete({
                      title: 'Remove math block?',
                      description: 'Delete this math equation block from the note?',
                      confirmLabel: 'Remove Block',
                      onConfirm: () =>
                        setBlocks((prev) => prev.filter((b) => b.id !== block.id)),
                    })
                  }
                  aria-label="Remove math block"
                  className="text-[var(--text-muted)] hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <input
                ref={(el) => {
                  blockInputRefs.current[block.id] = el;
                }}
                type="text"
                value={block.latex}
                onFocus={() => setActiveBlockId(block.id)}
                onChange={(e) => {
                  const val = e.target.value;
                  setBlocks((prev) =>
                    prev.map((b) =>
                      b.id === block.id && b.type === 'math' ? { ...b, latex: val } : b,
                    ),
                  );
                }}
                placeholder="e.g. \\int_{0}^{\\infty} e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}"
                className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {block.latex.trim() ? (
                <div className="mt-2.5 py-1">
                  <NoteMath latex={block.latex} displayMode />
                </div>
              ) : null}
            </div>
          );
        }

        if (block.type === 'image' || block.type === 'sketch') {
          return (
            <NoteInlineImageBlock
              key={block.id}
              mediaId={block.mediaId}
              kind={block.type}
              caption={block.caption}
              onChangeCaption={(nextCap) =>
                setBlocks((prev) =>
                  prev.map((b) =>
                    b.id === block.id && (b.type === 'image' || b.type === 'sketch')
                      ? { ...b, caption: nextCap }
                      : b,
                  ),
                )
              }
              onRemove={() => setBlocks((prev) => prev.filter((b) => b.id !== block.id))}
            />
          );
        }

        if (block.type === 'audio') {
          return (
            <NoteInlineAudioBlock
              key={block.id}
              mediaId={block.mediaId}
              durationSec={block.durationSec}
              title={block.title}
              onChangeTitle={(nextTitle) =>
                setBlocks((prev) =>
                  prev.map((b) =>
                    b.id === block.id && b.type === 'audio' ? { ...b, title: nextTitle } : b,
                  ),
                )
              }
              onRemove={() => setBlocks((prev) => prev.filter((b) => b.id !== block.id))}
            />
          );
        }

        return null;
      })}

      {/* Quick Tap Area Below Last Block */}
      <button
        type="button"
        onClick={() => {
          const newId = makeNoteBlockId('p');
          setBlocks((prev) => [...prev, { id: newId, type: 'paragraph', text: '' }]);
          focusBlock(newId);
        }}
        className="w-full py-3 text-left text-xs text-[var(--text-muted)] opacity-60 transition hover:opacity-100"
      >
        + Tap to add paragraph...
      </button>
    </div>
  );

  useEffect(() => {
    if (!stationeryOpen && !overflowOpen && !exportOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setStationeryOpen(false);
        setOverflowOpen(false);
        setExportOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stationeryOpen, overflowOpen, exportOpen]);

  return (
    <div
      data-testid="note-editor"
      className="mx-auto flex w-full max-w-[1160px] flex-col gap-3.5 pb-32 lg:pb-36"
    >
      {/* Print Styling */}
      <style>{`@media print { .no-print { display: none !important; } body { background: #fff !important; color: #000 !important; } }`}</style>

      {/* Top OriginOS Studio Header */}
      <div className="no-print locus-cq-notes-bar relative flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex w-full min-w-0 items-center gap-2.5 sm:w-auto sm:flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Library"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label="Note title"
              data-testid="note-editor-title"
              placeholder="Note title..."
              className="min-w-0 flex-1 bg-transparent font-display text-lg font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:text-xl"
            />
          </div>

          <div className="relative flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto">
            <span
              data-testid="note-save-status"
              className="mr-1 inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]"
            >
              {saveState === 'saved' ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{formatBytes(serializedContent.length)}</span>
                </>
              ) : (
                <span>Saving...</span>
              )}
            </span>

            <button
              type="button"
              onClick={() => {
                updateMeta({ isPinned: !meta.isPinned });
                void togglePinNote(material.id);
              }}
              aria-label={meta.isPinned ? 'Unpin note' : 'Pin note'}
              data-testid="editor-pin-btn"
              className={cn(
                'inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border transition',
                meta.isPinned
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              <Pin className={cn('h-4 w-4', meta.isPinned && 'fill-current')} aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="note-stationery-btn"
              onClick={() => {
                setStationeryOpen((v) => !v);
                setOverflowOpen(false);
              }}
              aria-label="Paper template and typography"
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-locus-sm border px-2.5 text-xs font-medium transition',
                stationeryOpen
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="cq-notes-label">Style</span>
            </button>

            <FlowButton
              variant="secondary"
              size="sm"
              onClick={() => void handleQueueRevision()}
              leadingIcon={
                <Flag className="h-3.5 w-3.5 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-400" />
              }
              className="min-h-[36px] px-2.5 text-xs"
            >
              <span className="cq-notes-label">
                {queuedNotice ? 'Sent to Queue' : 'Exam Queue'}
              </span>
            </FlowButton>

            <button
              type="button"
              data-testid="note-export-btn"
              onClick={() => {
                setStationeryOpen(false);
                setOverflowOpen(false);
                setExportOpen(true);
              }}
              aria-label="Export and share note"
              className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="note-overflow-btn"
              onClick={() => {
                setOverflowOpen((v) => !v);
                setStationeryOpen(false);
              }}
              aria-label="More note options"
              className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            <NoteStationeryPopover
              open={stationeryOpen}
              onClose={() => setStationeryOpen(false)}
              meta={meta}
              onUpdateMeta={updateMeta}
            />

            {overflowOpen ? (
              <div
                role="menu"
                data-testid="note-overflow-menu"
                className="locus-overlay-safe absolute top-full right-0 z-40 mt-2 w-56 rounded-locus-md p-1.5 text-xs text-[var(--text-primary)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid="toggle-source-markdown-btn"
                  onClick={toggleSourceMarkdownMode}
                  className="flex w-full items-center gap-2.5 rounded-locus-sm px-3 py-2 text-left hover:bg-[var(--bg-pill-track)]"
                >
                  <FileCode2 className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>
                    {sourceMarkdownMode ? 'Rich Notes View' : 'Source Markdown'}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  data-testid="note-lock-menu-btn"
                  onClick={() => {
                    setOverflowOpen(false);
                    setPinModalState({
                      open: true,
                      mode: meta.isLocked ? 'remove' : 'set',
                    });
                  }}
                  className="flex w-full items-center gap-2.5 rounded-locus-sm px-3 py-2 text-left hover:bg-[var(--bg-pill-track)]"
                >
                  {meta.isLocked ? (
                    <>
                      <Unlock className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                      <span>Remove PIN Lock</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4 text-amber-500" aria-hidden="true" />
                      <span>Lock Note (4-Digit PIN)</span>
                    </>
                  )}
                </button>

                {onOpenAiImport ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOverflowOpen(false);
                      onOpenAiImport();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-locus-sm px-3 py-2 text-left hover:bg-[var(--bg-pill-track)]"
                  >
                    <Sparkles className="h-4 w-4 text-violet-400" aria-hidden="true" />
                    <span>Import Notes from AI</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOverflowOpen(false);
                    updateMeta({ isArchived: !meta.isArchived });
                    void toggleArchiveNote(material.id);
                    onBack();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-locus-sm px-3 py-2 text-left hover:bg-[var(--bg-pill-track)]"
                >
                  {meta.isArchived ? (
                    <>
                      <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                      <span>Unarchive Note</span>
                    </>
                  ) : (
                    <>
                      <Archive className="h-4 w-4" aria-hidden="true" />
                      <span>Archive Note</span>
                    </>
                  )}
                </button>

                <div className="my-1 border-t border-[var(--border-subtle)]" />

                <button
                  type="button"
                  role="menuitem"
                  data-testid="note-move-trash-btn"
                  onClick={() => void handleMoveToTrash()}
                  className="flex w-full items-center gap-2.5 rounded-locus-sm px-3 py-2 text-left text-rose-500 hover:bg-rose-500/12"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Move to Trash</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Tags & Workspaces Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {meta.sourceBacklink ? (
              <Link
                to={buildSourceBacklinkUrl(meta.sourceBacklink) as never}
                data-testid="note-source-backlink"
                className="inline-flex items-center gap-1 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] transition hover:brightness-110"
              >
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[220px]">
                  {formatSourceBacklinkLabel(meta.sourceBacklink)}
                </span>
              </Link>
            ) : null}
            {meta.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]"
              >
                <span>{tag}</span>
                <button
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() =>
                    updateMeta({ tags: meta.tags.filter((t) => t !== tag) })
                  }
                  className="text-[var(--text-muted)] hover:text-rose-500"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}

            {addingTag ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddTag();
                }}
                className="inline-flex items-center gap-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onBlur={() => {
                    if (tagDraft.trim()) handleAddTag();
                    else setAddingTag(false);
                  }}
                  placeholder="#Tag"
                  className="h-6 w-24 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-primary)] focus:outline-none"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingTag(true)}
                className="inline-flex items-center gap-1 rounded-locus-sm border border-dashed border-[var(--border-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Label</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            {noteWorkspaces.map((ws, idx) => (
              <span key={ws.id} className="inline-flex items-center gap-1.5">
                {idx > 0 ? <span aria-hidden="true">·</span> : null}
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: ws.badge_color }}
                />
                <span>{ws.name}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {!isLockedGateActive && <TeachBack key={material.id} topic={title} context={sourceMarkdownMode?sourceDraft:serializedContent} workspace={material.workspace_ids[0]}/>}
      {!isLockedGateActive&&<NoteTools key={material.id} id={material.id} title={title} body={serializedContent} append={text=>{if(sourceMarkdownMode)setSourceDraft(s=>s+'\n\n'+text);else setBlocks(prev=>[...prev,{id:makeNoteBlockId('p'),type:'paragraph',text}])}}/>}
      <div className="note-sheet min-w-0">
      {/* Main Stationery Sheet OR PIN Lock Gate */}
      {isLockedGateActive ? (
        <div
          data-testid="note-lock-gate"
          className="flex min-h-[54dvh] flex-col items-center justify-center rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center"
        >
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            This note is locked
          </h2>
          <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
            Enter your 4-digit local PIN to read or edit this note.
          </p>
          <FlowButton
            variant="accent"
            size="md"
            data-testid="note-unlock-trigger-btn"
            onClick={() => setPinModalState({ open: true, mode: 'unlock' })}
            className="mt-4"
          >
            Enter 4-Digit PIN
          </FlowButton>
        </div>
      ) : sourceMarkdownMode ? (
        <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2">
            <span className="font-mono text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
              Source Markdown
            </span>
            <button
              type="button"
              onClick={toggleSourceMarkdownMode}
              className="text-xs font-semibold text-[var(--accent-primary)]"
            >
              Return to Rich Studio
            </button>
          </div>
          <textarea
            data-testid="note-editor-textarea"
            value={sourceDraft}
            onChange={(e) => setSourceDraft(e.target.value)}
            className="min-h-[58dvh] w-full resize-none bg-transparent p-4 font-mono text-sm leading-relaxed text-[var(--text-primary)] focus:outline-none"
          />
        </div>
      ) : (
        <div
          style={paperStyle}
          data-testid="note-stationery-sheet"
          className="min-h-[58dvh] rounded-[var(--radius-card)] border p-5 shadow-sm transition-colors sm:p-8"
        >
          {meta.paperTemplate === 'cornell' ? (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                <div className="border-b border-[var(--border-subtle)] pb-4 md:col-span-4 md:border-r md:border-b-0 md:pr-5 md:pb-0">
                  <p className="mb-2 font-mono text-[10.5px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
                    Cues &amp; Key Questions
                  </p>
                  <textarea
                    rows={10}
                    value={meta.cornellCue}
                    onChange={(e) => updateMeta({ cornellCue: e.target.value })}
                    placeholder="Key terms, exam prompts, questions..."
                    className={cn(
                      'w-full resize-none bg-transparent text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:outline-none',
                      fontClass,
                      fontSizeClass,
                    )}
                  />
                </div>
                <div className="md:col-span-8">
                  <p className="mb-2 font-mono text-[10.5px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    Main Study Notes
                  </p>
                  {renderInteractiveBlocks()}
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <p className="mb-1.5 font-mono text-[10.5px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
                  Summary
                </p>
                <textarea
                  rows={3}
                  value={meta.cornellSummary}
                  onChange={(e) => updateMeta({ cornellSummary: e.target.value })}
                  placeholder="Synthesize this page in 2–3 sentences..."
                  className={cn(
                    'w-full resize-none bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none',
                    fontClass,
                    fontSizeClass,
                  )}
                />
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[68ch] text-[15px] leading-relaxed">
              {renderInteractiveBlocks()}
            </div>
          )}
        </div>
      )}

      </div>
      {/* Floating Bottom Formatting Dock (.locus-overlay-safe) — sticky bottom-2 inside narrow sidebars */}
      {!isLockedGateActive && !sourceMarkdownMode ? (
        <div
          data-testid="note-floating-dock"
          className={cn(
            'no-print locus-cq-notes-bar sticky z-30 mx-auto flex w-full max-w-full justify-center',
            isSidebarEmbed ? 'bottom-2' : 'bottom-[86px] lg:bottom-[92px]',
          )}
        >
          {highlightOpen ? (
            <div
              data-testid="dock-highlight-popover"
              className="locus-overlay-safe absolute bottom-full left-1/2 z-40 mb-2 flex -translate-x-1/2 items-center gap-2 rounded-locus-md px-2.5 py-2"
            >
              {HIGHLIGHT_OPTIONS.map((hl) => (
                <button
                  key={hl.id}
                  type="button"
                  data-testid={`dock-highlight-${hl.id}`}
                  title={`Highlight ${hl.label}`}
                  aria-label={`Highlight ${hl.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setHighlightOpen(false);
                    applyInlineFormat(`==${hl.id}:`, '==');
                  }}
                  className={cn(
                    'h-7 w-7 rounded-full border transition hover:scale-110',
                    activeInlineFormats.highlight === hl.id
                      ? 'scale-110 border-[var(--text-primary)] ring-2 ring-[var(--accent-primary)]'
                      : 'border-white/60',
                  )}
                  style={{ backgroundColor: hl.swatch }}
                />
              ))}
            </div>
          ) : null}

          <div className="liquid-glass locus-no-scrollbar relative flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-locus-md px-2.5 py-1.5">
            {/* Headings */}
            {(
              [
                { id: 'h1', label: 'H1', aria: 'Heading 1' },
                { id: 'h2', label: 'H2', aria: 'Heading 2' },
                { id: 'h3', label: 'H3', aria: 'Heading 3' },
              ] as const
            ).map((h) => {
              const isActive = activeBlockTarget === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  data-testid={`dock-${h.id}-btn`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggleBlockType(h.id)}
                  aria-label={h.aria}
                  aria-pressed={isActive}
                  className={cn(
                    'inline-flex h-8 shrink-0 items-center justify-center rounded-locus-sm px-2 font-mono text-xs font-bold transition',
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {h.label}
                </button>
              );
            })}

            <span className="mx-1 h-4 w-px shrink-0 bg-[var(--border-subtle)]" />

            {/* Inline Styles */}
            <button
              type="button"
              data-testid="dock-bold-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyInlineFormat('**', '**')}
              aria-label="Bold"
              aria-pressed={activeInlineFormats.bold}
              title="Bold (Ctrl/Cmd+B)"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeInlineFormats.bold
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Bold className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="dock-italic-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyInlineFormat('*', '*')}
              aria-label="Italic"
              aria-pressed={activeInlineFormats.italic}
              title="Italic (Ctrl/Cmd+I)"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeInlineFormats.italic
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Italic className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="dock-underline-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyInlineFormat('__', '__')}
              aria-label="Underline"
              aria-pressed={activeInlineFormats.underline}
              title="Underline (Ctrl/Cmd+U)"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeInlineFormats.underline
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Underline className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="dock-strike-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyInlineFormat('~~', '~~')}
              aria-label="Strikethrough"
              aria-pressed={activeInlineFormats.strike}
              title="Strikethrough (Ctrl/Cmd+Shift+X)"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeInlineFormats.strike
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Strikethrough className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {/* 4-Color Highlighter Trigger */}
            <button
              type="button"
              data-testid="dock-highlight-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setHighlightOpen((v) => !v)}
              aria-label="Highlight color"
              aria-pressed={Boolean(activeInlineFormats.highlight)}
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                highlightOpen || activeInlineFormats.highlight
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <span className="mx-1 h-4 w-px shrink-0 bg-[var(--border-subtle)]" />

            {/* Structured Blocks */}
            <button
              type="button"
              data-testid="dock-checklist-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleBlockType('checklist')}
              aria-label="Checklist"
              aria-pressed={activeBlockTarget === 'checklist'}
              title="Checklist"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeBlockTarget === 'checklist'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="dock-bullet-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleBlockType('bullet_list')}
              aria-label="Bullet list"
              aria-pressed={activeBlockTarget === 'bullet_list'}
              title="Bullet list"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeBlockTarget === 'bullet_list'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="dock-numbered-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleBlockType('numbered_list')}
              aria-label="Numbered list"
              aria-pressed={activeBlockTarget === 'numbered_list'}
              title="Numbered list"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeBlockTarget === 'numbered_list'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="dock-callout-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleBlockType('callout')}
              aria-label="Callout box"
              aria-pressed={activeBlockTarget === 'callout'}
              title="OriginOS Callout"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeBlockTarget === 'callout'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Quote className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="dock-code-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleBlockType('code')}
              aria-label="Code block"
              aria-pressed={activeBlockTarget === 'code'}
              title="Code block"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeBlockTarget === 'code'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Code className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="dock-math-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleBlockType('math')}
              aria-label="Math equation block"
              aria-pressed={activeBlockTarget === 'math'}
              title="Math Equation (KaTeX)"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm transition',
                activeBlockTarget === 'math'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <span className="mx-1 h-4 w-px shrink-0 bg-[var(--border-subtle)]" />

            {/* Local Media Blocks (Dexie, 0 KB Cloud) */}
            <button
              type="button"
              data-testid="dock-image-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => imageInputRef.current?.click()}
              aria-label="Insert local image"
              title="Insert Image (Local)"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="dock-sketch-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setSketchOpen(true)}
              aria-label="Draw inline sketch"
              title="Inline Sketch Canvas"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
            >
              <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <VoiceDictationButton onText={text=>sourceMarkdownMode?setSourceDraft(prev=>prev+"\n"+text):setBlocks(prev=>[...prev,{id:crypto.randomUUID(),type:"paragraph",text}])}/>
            <button
              type="button"
              data-testid="dock-voice-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setVoiceOpen(true)}
              aria-label="Record voice memo"
              title="Record Voice Memo"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
            >
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => {
          void handleInsertImageFiles(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="hidden"
      />

      <NoteSketchModal
        open={sketchOpen}
        onClose={() => setSketchOpen(false)}
        onSaveSketch={handleSaveSketch}
      />

      <NoteVoiceRecorderModal
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onSaveAudio={handleSaveAudio}
      />

      <NotePinModal
        open={pinModalState.open}
        mode={pinModalState.mode}
        expectedHash={meta.pinHash}
        onClose={() => setPinModalState((prev) => ({ ...prev, open: false }))}
        onSuccess={(pinHash) => {
          if (pinModalState.mode === 'set' && pinHash) {
            updateMeta({ isLocked: true, pinHash });
            setUnlockedNoteId(material.id);
            pushSmartToast('4-digit PIN lock enabled locally', 'success');
          } else if (pinModalState.mode === 'remove') {
            updateMeta({ isLocked: false, pinHash: null });
            pushSmartToast('PIN lock removed', 'info');
          } else {
            setUnlockedNoteId(material.id);
          }
        }}
      />

      <NoteExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={title}
        meta={meta}
        blocks={blocks}
        isDarkMode={isDark}
      />
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
