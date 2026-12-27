import { askLumiWithContext, sendSnippetToNote } from '@/lib/stageContextBridge';
import {
  sendPdfSnippetToFlashcard,
  sendPdfSnippetToStickyWall,
} from '@/lib/ecosystem/bridge';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  CloudOff,
  Columns2,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  FileDown,
  Flag,
  Highlighter,
  Layers,
  Minus,
  Moon,
  MoreHorizontal,
  NotebookPen,
  PanelLeft,
  PanelRight,
  PenTool,
  PictureInPicture2,
  Pin,
  Plus,
  Printer,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Star,
  Sun,
  SunMedium,
  Type,
  X,
} from 'lucide-react';
import { PdfMarkupPill } from '@/components/pdf/PdfMarkupPill';
import {
  PdfRightPane,
  type PdfLinkedLecture,
  type PdfRightPaneTab,
} from '@/components/pdf/PdfRightPane';
import { PdfSearchBar } from '@/components/pdf/PdfSearchBar';
import { PdfSidebar } from '@/components/pdf/PdfSidebar';
import {
  capturePdfPageSnip,
  extractDocumentSearchMatches,
  VirtualPdfCanvas,
  type PdfOutlineEntry,
  type PdfTextSelectionInfo,
} from '@/components/pdf/VirtualPdfCanvas';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { GlassCard } from '@/components/ui/GlassCard';
import type { EmbeddedPdfTutorSnippet } from '@/features/ai-playground/PlaygroundPage';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import { exportAnnotatedPdfBytes, triggerPdfDownload } from '@/lib/pdfExport';
import {
  clampSplitRatio,
  getPresetMaxPageWidth,
  nextRotationCcw,
  nextRotationCw,
  type NormalizedRect,
  type PageAnnotationPayload,
  type PdfCommentPin,
  type PdfReadingMode,
  type PdfRotation,
  type PdfSearchMatch,
  type PdfShapeType,
  type PdfTextHighlightRect,
  type PdfToolMode,
  type PdfViewLayout,
  type PdfWidthPreset,
} from '@/lib/pdfUtils';
import { cn } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import {
  annotationKey,
  extractPageAnnotationPayload,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import { usePdfWorkbenchStore } from '@/stores/usePdfWorkbenchStore';
import { useThemeStore } from '@/stores/useThemeStore';
import {updateTargetWorkspaceCollectionPayload} from '@/lib/toolCollections'
import {pushSmartToast} from '@/components/ui/SmartToast'
import {buildAnnotationDigestMarkdown} from '@/lib/pdfUtils'
import {runPageOcr} from '@/lib/pdfOcr'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';


const SELECTION_HIGHLIGHT_COLORS = ['#FACC15', '#4ADE80', '#38BDF8', '#F472B6'];

export interface PdfStudioProps {
  materialId: string;
  initialPage?: number;
  compact?: boolean;
  onBack?: () => void;
}

interface HistorySnapshot {
  materialId: string;
  pageNumber: number;
  before: PageAnnotationPayload;
  after: PageAnnotationPayload;
}

interface ActiveSnipPreview {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export function PdfStudio({
  materialId,
  initialPage,
  compact = false,
  onBack,
}: PdfStudioProps) {
  const navigate = useNavigate();
  const {
    isEmbeddedInStudyPanel,
    openBatchInPanel,
    openLibraryInPanel,
  } = useStudySidePanelBridge();

  const materialsById = useLibraryStore((s) => s.materialsById);
  const materialOrder = useLibraryStore((s) => s.materialOrder);
  const annotationsByKey = useLibraryStore((s) => s.annotationsByKey);
  const resolvePdfBytes = useLibraryStore((s) => s.resolvePdfBytes);
  const toggleOfflinePin = useLibraryStore((s) => s.toggleOfflinePin);
  const savePageAnnotation = useLibraryStore((s) => s.savePageAnnotation);
  const sendPdfToRevisionQueue = useLibraryStore((s) => s.sendPdfToRevisionQueue);
  const createMarkdownNote = useLibraryStore((s) => s.createMarkdownNote);
  const updateMarkdownNote = useLibraryStore((s) => s.updateMarkdownNote);

  const batches = useBatchStore((s) => s.batches);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);
  const notesByVideo = useBatchStore((s) => s.notesByVideo);
  const revisionQueue = useBatchStore((s) => s.revisionQueue);

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const {readingFilter,setReadingFilter,viewMode,toggleViewMode}=usePdfWorkbenchStore()
  const [markupHidden,hideMarkup]=useState(false)
  useEffect(()=>{
    const query=window.matchMedia('(min-width:768px)')
    const restore=()=>hideMarkup(false)
    query.addEventListener('change',restore)
    return ()=>query.removeEventListener('change',restore)
  },[])
  const [progress,report]=useState<number|null>(null)
  const [ocr,showOcr]=useState<{id:string;page:number;text:string}|null>(null)
  const [digest,showDigest]=useState(false)


  // Workbench Store (Multi-PDF Tabs, Split View, Pop-Out, Immersive, Bookmarks)
  const tabs = usePdfWorkbenchStore((s) => s.tabs);
  const activeTabId = usePdfWorkbenchStore((s) => s.activeTabId);
  const splitMaterialId = usePdfWorkbenchStore((s) => s.splitMaterialId);
  const splitRatio = usePdfWorkbenchStore((s) => s.splitRatio);
  const immersiveHidden = usePdfWorkbenchStore((s) => s.immersiveHidden);
  const popout = usePdfWorkbenchStore((s) => s.popout);
  const bookmarksByMaterial = usePdfWorkbenchStore((s) => s.bookmarksByMaterial);
  const companionNoteIdByMaterial = usePdfWorkbenchStore(
    (s) => s.companionNoteIdByMaterial,
  );

  const openTab = usePdfWorkbenchStore((s) => s.openTab);
  const closeTab = usePdfWorkbenchStore((s) => s.closeTab);
  const setActiveTab = usePdfWorkbenchStore((s) => s.setActiveTab);
  const updateTabMeta = usePdfWorkbenchStore((s) => s.updateTabMeta);
  const openSplitWith = usePdfWorkbenchStore((s) => s.openSplitWith);
  const closeSplit = usePdfWorkbenchStore((s) => s.closeSplit);
  const swapSplitPanes = usePdfWorkbenchStore((s) => s.swapSplitPanes);
  const setSplitRatio = usePdfWorkbenchStore((s) => s.setSplitRatio);
  const setImmersiveHidden = usePdfWorkbenchStore((s) => s.setImmersiveHidden);
  const toggleImmersiveHidden = usePdfWorkbenchStore((s) => s.toggleImmersiveHidden);
  const popOutPdf = usePdfWorkbenchStore((s) => s.popOutPdf);
  const toggleBookmark = usePdfWorkbenchStore((s) => s.toggleBookmark);
  const setCompanionNoteId = usePdfWorkbenchStore((s) => s.setCompanionNoteId);

  const primaryMaterial = materialsById[materialId];

  // Sync incoming materialId prop into Multi-PDF tab strip (only in full mode)
  useEffect(() => {
    if (compact || !primaryMaterial) return;
    openTab({
      materialId: primaryMaterial.id,
      title: primaryMaterial.title,
      initialPage,
    });
  }, [compact, primaryMaterial, initialPage, openTab]);

  // Determine focused PDF pane ('primary' | 'split')
  const [focusedPane, setFocusedPane] = useState<'primary' | 'split'>('primary');
  useEffect(() => {
    if (!splitMaterialId) setFocusedPane('primary');
  }, [splitMaterialId]);

  const effectivePrimaryId = compact ? materialId : activeTabId || materialId;
  const focusedMaterialId =
    !compact && focusedPane === 'split' && splitMaterialId
      ? splitMaterialId
      : effectivePrimaryId;
  const focusedMaterial = materialsById[focusedMaterialId] ?? primaryMaterial;

  // All PDF materials in Library for Tab Picker / Split Picker
  const allPdfMaterials = useMemo(
    () =>
      materialOrder
        .map((id) => materialsById[id])
        .filter((m): m is NonNullable<typeof m> => Boolean(m && m.file_type === 'pdf')),
    [materialOrder, materialsById],
  );

  // Loaded bytes & pdfDoc ONLY for mounted visible pane(s) (Memory Guard!)
  const [primaryBytes, setPrimaryBytes] = useState<Uint8Array | null>(null);
  const [splitBytes, setSplitBytes] = useState<Uint8Array | null>(null);
  const [primaryDoc, setPrimaryDoc] = useState<PDFDocumentProxy | null>(null);
  const [splitDoc, setSplitDoc] = useState<PDFDocumentProxy | null>(null);
  const [primaryOutline, setPrimaryOutline] = useState<PdfOutlineEntry[]>([]);
  const [splitOutline, setSplitOutline] = useState<PdfOutlineEntry[]>([]);

  // Per-pane runtime page state (backed by tab metadata in store)
  const primaryTabMeta = tabs.find((t) => t.materialId === effectivePrimaryId);
  const splitTabMeta = splitMaterialId
    ? tabs.find((t) => t.materialId === splitMaterialId)
    : undefined;

  const [compactNumPages, setCompactNumPages] = useState(1);
  const [compactPage, setCompactPage] = useState(
    initialPage && initialPage >= 1 ? initialPage : 1,
  );
  const [compactPageInput, setCompactPageInput] = useState(
    String(initialPage && initialPage >= 1 ? initialPage : 1),
  );
  const compactReadingMode:PdfReadingMode=readingFilter==='smart-oled'?'oled':readingFilter
  const setCompactReadingMode=(mode:PdfReadingMode)=>setReadingFilter(mode==='oled'?'smart-oled':mode)
  const [compactZoom, setCompactZoom] = useState(1);
  const [compactRotation, setCompactRotation] = useState<0 | 90 | 180 | 270>(0);
  const [compactMarkupOpen, setCompactMarkupOpen] = useState(false);

  useEffect(() => {
    setCompactPageInput(String(compactPage));
  }, [compactPage]);

  const [primaryJump, setPrimaryJump] = useState<{ page: number | null; nonce: number }>({
    page: initialPage && initialPage >= 1 ? initialPage : null,
    nonce: 0,
  });
  const [splitJump, setSplitJump] = useState<{ page: number | null; nonce: number }>({
    page: null,
    nonce: 0,
  });

  // Load binary PDF bytes for primary visible pane
  const primaryMatObj = materialsById[effectivePrimaryId];
  useEffect(() => {
    let cancelled = false;
    if (!primaryMatObj) {
      setPrimaryBytes(null);
      return;
    }
    void resolvePdfBytes(primaryMatObj).then(({ bytes }) => {
      if (!cancelled) setPrimaryBytes(bytes);
    });
    return () => {
      cancelled = true;
    };
  }, [primaryMatObj, resolvePdfBytes]);

  // Load binary PDF bytes ONLY if splitMaterialId is active
  const splitMatObj = splitMaterialId ? materialsById[splitMaterialId] : undefined;
  useEffect(() => {
    let cancelled = false;
    if (!splitMatObj || compact) {
      setSplitBytes(null);
      setSplitDoc(null);
      return;
    }
    void resolvePdfBytes(splitMatObj).then(({ bytes }) => {
      if (!cancelled) setSplitBytes(bytes);
    });
    return () => {
      cancelled = true;
    };
  }, [splitMatObj, compact, resolvePdfBytes]);

  // Clear immersive mode when leaving PdfStudio
  useEffect(() => {
    return () => {
      setImmersiveHidden(false);
    };
  }, [setImmersiveHidden]);

  // Focused pane properties
  const activeTabMeta =
    focusedPane === 'split' && splitTabMeta ? splitTabMeta : primaryTabMeta;
  const currentPage = compact
    ? compactPage
    : activeTabMeta?.currentPage ?? 1;
  const numPages = compact
    ? compactNumPages
    : activeTabMeta?.numPages ?? 1;
  const zoom = activeTabMeta?.zoom ?? 1;
  const readingMode=compactReadingMode
  const rotation: PdfRotation = activeTabMeta?.rotation ?? 0;
  const viewLayout: PdfViewLayout = activeTabMeta?.viewLayout ?? 'single';
  const widthPreset: PdfWidthPreset = activeTabMeta?.widthPreset ?? 'standard';
  const activeOutline =
    focusedPane === 'split' && splitMaterialId ? splitOutline : primaryOutline;
  const activePdfDoc =
    focusedPane === 'split' && splitMaterialId ? splitDoc : primaryDoc;

  // Custom dragged in-page width override (desktop)
  const [customMaxWidth, setCustomMaxWidth] = useState<number | null>(null);
  const resolvedMaxPageWidth =
    customMaxWidth ?? getPresetMaxPageWidth(widthPreset);

  // Panels & Popovers
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(false);
  const [rightPaneOpen, setRightPaneOpen] = useState(false);
  const [rightPaneTab, setRightPaneTab] = useState<PdfRightPaneTab>('notes');
  const [rightPaneWidth, setRightPaneWidth] = useState(360);
  const [mobileRightSheetOpen, setMobileRightSheetOpen] = useState(false);
  const [mobileLeftSheetOpen, setMobileLeftSheetOpen] = useState(false);
  const [markupOpen, setMarkupOpen] = useState(false);
  useEffect(()=>hideMarkup(false),[markupOpen])
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [tabPickerMode, setTabPickerMode] = useState<'new' | 'split' | null>(null);
  const [scrubberOpen, setScrubberOpen] = useState(false);

  // Annotation Tool State
  const [tool, setTool] = useState<PdfToolMode>('select');
  const [shapeType, setShapeType] = useState<PdfShapeType>('rect');
  const [penColor, setPenColor] = useState('#38BDF8');
  const [penThickness, setPenThickness] = useState(3);
  const [highlightColor, setHighlightColor] = useState('#FACC15');
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  // Search State (Ctrl/Cmd+F)
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<PdfSearchMatch[]>([]);
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [searchingDoc, setSearchingDoc] = useState(false);

  // Text Selection & Area Snip Popovers
  const [textSelection, setTextSelection] = useState<PdfTextSelectionInfo | null>(
    null,
  );
  const [snipPreview, setSnipPreview] = useState<ActiveSnipPreview | null>(null);
  const [incomingAiSnippet, setIncomingAiSnippet] =
    useState<EmbeddedPdfTutorSnippet | null>(null);

  // Sticky comments & companion note state
  const [commentDraft, setCommentDraft] = useState('');
  const [pendingPinCoords, setPendingPinCoords] = useState<{
    page: number;
    x: number;
    y: number;
  } | null>(null);
  const [selectedCommentId, setSelectedCommentId] = useState<string | null>(null);
  const [noteSaveState, setNoteSaveState] = useState<'saved' | 'saving'>('saved');

  // Toast & Busy flags
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const stageSplitContainerRef = useRef<HTMLDivElement | null>(null);
  const primaryStageRef = useRef<HTMLDivElement | null>(null);
  const splitStageRef = useRef<HTMLDivElement | null>(null);
  const overflowMenuRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Close overflow menu on outside click
  useEffect(() => {
    if (!overflowOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        overflowMenuRef.current &&
        !overflowMenuRef.current.contains(e.target as Node)
      ) {
        setOverflowOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [overflowOpen]);

  // Keyboard shortcuts: Ctrl/Cmd+F for search, Esc to exit search / immersive / menus
  useEffect(() => {
    if (compact) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setImmersiveHidden(false);
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (overflowOpen) setOverflowOpen(false);
        else if (tabPickerMode) setTabPickerMode(null);
        else if (snipPreview) setSnipPreview(null);
        else if (immersiveHidden) setImmersiveHidden(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    compact,
    immersiveHidden,
    overflowOpen,
    searchOpen,
    setImmersiveHidden,
    snipPreview,
    tabPickerMode,
  ]);

  // Run full-text search across focused pdfDoc
  useEffect(() => {
    if (!searchOpen || !activePdfDoc || !searchQuery.trim()) {
      setSearchMatches([]);
      setActiveSearchIndex(0);
      setSearchingDoc(false);
      return;
    }

    let cancelled = false;
    setSearchingDoc(true);
    const timer = window.setTimeout(() => {
      void extractDocumentSearchMatches(activePdfDoc, searchQuery).then((res) => {
        if (cancelled) return;
        setSearchMatches(res);
        setActiveSearchIndex(0);
        setSearchingDoc(false);
        if (res[0]) {
          jumpTo(res[0].pageNumber);
        }
      });
    }, 160);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, searchOpen, activePdfDoc]);

  const jumpTo = useCallback(
    (target: number, targetPane: 'primary' | 'split' = focusedPane) => {
      if (compact) {
        const clamped = Math.max(1, Math.min(compactNumPages || 1, Math.floor(target)));
        setCompactPage(clamped);
        setPrimaryJump((prev) => ({ page: clamped, nonce: prev.nonce + 1 }));
        return;
      }

      const isSplitTarget = targetPane === 'split' && Boolean(splitMaterialId);
      const targetMatId = isSplitTarget ? splitMaterialId! : effectivePrimaryId;
      const maxP = isSplitTarget
        ? splitTabMeta?.numPages ?? 1
        : primaryTabMeta?.numPages ?? 1;
      const clamped = Math.max(1, Math.min(maxP || 1, Math.floor(target)));
      updateTabMeta(targetMatId, { currentPage: clamped });

      if (isSplitTarget) {
        setSplitJump((prev) => ({ page: clamped, nonce: prev.nonce + 1 }));
      } else {
        setPrimaryJump((prev) => ({ page: clamped, nonce: prev.nonce + 1 }));
      }
    },
    [
      compact,
      compactNumPages,
      effectivePrimaryId,
      focusedPane,
      primaryTabMeta?.numPages,
      splitMaterialId,
      splitTabMeta?.numPages,
      updateTabMeta,
    ],
  );

  // Honor ?page= deep-links on initial load
  useEffect(() => {
    if (initialPage && initialPage >= 1) {
      setPrimaryJump((prev) => ({ page: initialPage, nonce: prev.nonce + 1 }));
    }
  }, [initialPage, materialId]);

  const updateFocusedTab = useCallback(
    (patch: Parameters<typeof updateTabMeta>[1]) => {
      if (compact) {
        if (patch.readingMode) setReadingFilter(patch.readingMode==="oled"?"smart-oled":patch.readingMode);
        return;
      }
      updateTabMeta(focusedMaterialId, patch);
    },
    [compact, focusedMaterialId, updateTabMeta],
  );

  const getPageAnnotation = useCallback(
    (matId: string, pageNumber: number): PageAnnotationPayload => {
      return extractPageAnnotationPayload(
        annotationsByKey[annotationKey(matId, pageNumber)],
      );
    },
    [annotationsByKey],
  );

  const commitPageAnnotation = useCallback(
    (matId: string, pageNumber: number, next: PageAnnotationPayload) => {
      const before = getPageAnnotation(matId, pageNumber);
      setUndoStack((prev) => [
        ...prev.slice(-24),
        { materialId: matId, pageNumber, before, after: next },
      ]);
      setRedoStack([]);
      void savePageAnnotation(matId, pageNumber, next);
    },
    [getPageAnnotation, savePageAnnotation],
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1]!;
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, last]);
    void savePageAnnotation(last.materialId, last.pageNumber, last.before);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  }, [undoStack, effectiveTheme, savePageAnnotation, sfxOn]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const last = redoStack[redoStack.length - 1]!;
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, last]);
    void savePageAnnotation(last.materialId, last.pageNumber, last.after);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  }, [redoStack, effectiveTheme, savePageAnnotation, sfxOn]);

  const openRightStudyPanel = useCallback(
    (tab: PdfRightPaneTab) => {
      setRightPaneTab(tab);
      setImmersiveHidden(false);
      if (window.innerWidth < 768) {
        setMobileRightSheetOpen(true);
      } else if (!compact) {
        setRightPaneOpen(true);
      }
    },
    [compact, setImmersiveHidden],
  );

  const handleAddCommentPin = useCallback(
    (pane: 'primary' | 'split', pageNumber: number, x: number, y: number) => {
      setFocusedPane(pane);
      setPendingPinCoords({ page: pageNumber, x, y });
      const matId =
        pane === 'split' && splitMaterialId ? splitMaterialId : effectivePrimaryId;
      updateTabMeta(matId, { currentPage: pageNumber });
      openRightStudyPanel('notes');
      playThemeSfx(effectiveTheme, 'tap', sfxOn);
    },
    [
      effectivePrimaryId,
      effectiveTheme,
      openRightStudyPanel,
      sfxOn,
      splitMaterialId,
      updateTabMeta,
    ],
  );

  const handleSelectCommentPin = useCallback(
    (pane: 'primary' | 'split', pageNumber: number, pin: PdfCommentPin) => {
      setFocusedPane(pane);
      setSelectedCommentId(pin.id);
      const matId =
        pane === 'split' && splitMaterialId ? splitMaterialId : effectivePrimaryId;
      updateTabMeta(matId, { currentPage: pageNumber });
      openRightStudyPanel('notes');
    },
    [effectivePrimaryId, openRightStudyPanel, splitMaterialId, updateTabMeta],
  );

  const handleSaveComment = () => {
    if (!commentDraft.trim() || !focusedMaterial) return;
    const targetPage = pendingPinCoords?.page ?? currentPage;
    const current = getPageAnnotation(focusedMaterial.id, targetPage);
    const newPin: PdfCommentPin = {
      id: `cmt-${Date.now().toString(36)}`,
      x: pendingPinCoords?.x ?? 0.82,
      y: pendingPinCoords?.y ?? 0.22,
      text: commentDraft.trim(),
      createdAt: new Date().toISOString(),
    };
    commitPageAnnotation(focusedMaterial.id, targetPage, {
      ...current,
      comments: [...current.comments, newPin],
    });
    setCommentDraft('');
    setPendingPinCoords(null);
    setSelectedCommentId(newPin.id);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
  };

  const handleDeleteComment = (pinId: string) => {
    if (!focusedMaterial) return;
    const current = getPageAnnotation(focusedMaterial.id, currentPage);
    commitPageAnnotation(focusedMaterial.id, currentPage, {
      ...current,
      comments: current.comments.filter((c) => c.id !== pinId),
    });
  };

  // Companion Note resolution & auto-link for focusedMaterial
  const cleanFocusedTitle = (focusedMaterial?.title ?? 'PDF').replace(/\.pdf$/i, '');
  const expectedNoteTitle = `${cleanFocusedTitle} — Notes`;
  const linkedNoteId = focusedMaterial
    ? companionNoteIdByMaterial[focusedMaterial.id]
    : undefined;
  const companionNote = useMemo(() => {
    if (!focusedMaterial) return null;
    if (linkedNoteId && materialsById[linkedNoteId]) {
      return materialsById[linkedNoteId];
    }
    const foundByTitle = Object.values(materialsById).find(
      (m) =>
        m.file_type === 'note' &&
        m.title.trim().toLowerCase() === expectedNoteTitle.trim().toLowerCase(),
    );
    return foundByTitle ?? null;
  }, [expectedNoteTitle, focusedMaterial, linkedNoteId, materialsById]);

  const [noteDraftContent, setNoteDraftContent] = useState(
    companionNote?.content_md ?? '',
  );
  const noteSaveTimerRef = useRef<number | null>(null);
  const lastCompanionIdRef = useRef<string | null>(companionNote?.id ?? null);

  useEffect(() => {
    if (lastCompanionIdRef.current !== (companionNote?.id ?? null)) {
      lastCompanionIdRef.current = companionNote?.id ?? null;
      setNoteDraftContent(companionNote?.content_md ?? '');
    } else if (companionNote && companionNote.content_md !== noteDraftContent && noteSaveState === 'saved') {
      setNoteDraftContent(companionNote.content_md ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companionNote?.id, companionNote?.content_md, focusedMaterialId]);

  const ensureAndAppendNote = useCallback(
    async (markdownSnippet: string) => {
      if (!focusedMaterial) return;
      const wsIds =
        focusedMaterial.workspace_ids.length > 0
          ? focusedMaterial.workspace_ids
          : activeWorkspaceId !== 'all'
            ? [activeWorkspaceId]
            : ['ws-exam'];

      if (companionNote) {
        if(noteSaveTimerRef.current!==null)clearTimeout(noteSaveTimerRef.current)
        const nextMd = `${noteDraftContent.trimEnd()}\n\n${markdownSnippet.trim()}\n`;
        setNoteDraftContent(nextMd);
        setNoteSaveState('saving');
        await updateMarkdownNote(companionNote.id, { contentMd: nextMd });
        setNoteSaveState('saved');
      } else {
        const initialMd = `# ${expectedNoteTitle}\n\n${markdownSnippet.trim()}\n`;
        const created = await createMarkdownNote({
          title: expectedNoteTitle,
          folderId: focusedMaterial.folder_id,
          workspaceIds: wsIds,
          contentMd: initialMd,
        });
        setCompanionNoteId(focusedMaterial.id, created.id);
        setNoteDraftContent(initialMd);
        setNoteSaveState('saved');
      }
    },
    [
      activeWorkspaceId,
      companionNote,
      createMarkdownNote,
      expectedNoteTitle,
      focusedMaterial,
      noteDraftContent,
      setCompanionNoteId,
      updateMarkdownNote,
    ],
  );

  const handleCompanionNoteChange = useCallback(
    (nextMd: string) => {
      setNoteDraftContent(nextMd);
      setNoteSaveState('saving');
      if (noteSaveTimerRef.current !== null) {
        window.clearTimeout(noteSaveTimerRef.current);
      }
      noteSaveTimerRef.current = window.setTimeout(() => {
        void (async () => {
          if (!focusedMaterial) return;
          if (companionNote) {
            await updateMarkdownNote(companionNote.id, { contentMd: nextMd });
          } else {
            const wsIds =
              focusedMaterial.workspace_ids.length > 0
                ? focusedMaterial.workspace_ids
                : activeWorkspaceId !== 'all'
                  ? [activeWorkspaceId]
                  : ['ws-exam'];
            const created = await createMarkdownNote({
              title: expectedNoteTitle,
              folderId: focusedMaterial.folder_id,
              workspaceIds: wsIds,
              contentMd: nextMd,
            });
            setCompanionNoteId(focusedMaterial.id, created.id);
          }
          setNoteSaveState('saved');
        })();
      }, 360);
    },
    [
      activeWorkspaceId,
      companionNote,
      createMarkdownNote,
      expectedNoteTitle,
      focusedMaterial,
      setCompanionNoteId,
      updateMarkdownNote,
    ],
  );

  // Floating Text Selection Actions
  const handleHighlightSelection = (hex: string) => {
    if (!textSelection || !focusedMaterial) return;
    const current = getPageAnnotation(
      focusedMaterial.id,
      textSelection.pageNumber,
    );
    const nextItem: PdfTextHighlightRect = {
      id: `thl-${Date.now().toString(36)}`,
      kind: 'text_highlight',
      color: hex,
      rects: textSelection.rects,
      text: textSelection.text.slice(0, 260),
      createdAt: new Date().toISOString(),
    };
    commitPageAnnotation(focusedMaterial.id, textSelection.pageNumber, {
      ...current,
      textHighlights: [...(current.textHighlights ?? []), nextItem],
    });
    window.getSelection()?.removeAllRanges();
    setTextSelection(null);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    showToast('Highlighted selection');
  };

  const handleCopySelection = async () => {
    if (!textSelection) return;
    try {
      await navigator.clipboard.writeText(textSelection.text);
      showToast('Copied text');
    } catch {
      showToast('Copy unavailable');
    }
    window.getSelection()?.removeAllRanges();
    setTextSelection(null);
  };

  function askAi(text:string,page:number){
    void navigate({to:'/ai-studio',search:{prompt:'Explain this concept from "'+focusedMaterial.title+'" (Page '+page+') clearly with an example.\n\n"'+text+'"'}})
  }
  function clearSelection(){window.getSelection()?.removeAllRanges();setTextSelection(null)}
  function handleAskAiSelection(){if(textSelection){askAi(textSelection.text,textSelection.pageNumber);clearSelection()}}
  async function studyAction(kind:'flashcards'|'formulas'|'revision'|'sticky'){
    if(!textSelection||!focusedMaterial)return
    const {pageNumber,text}=textSelection
    const source=focusedMaterial.title+' · p. '+pageNumber
    const id=crypto.randomUUID()
    try{
      if(kind==='revision')await sendPdfToRevisionQueue({material:focusedMaterial,pageNumber,excerpt:text,activeWorkspaceId,priority:'high'})
      else if(kind==='flashcards'){
        await sendPdfSnippetToFlashcard({
          workspaceId: activeWorkspaceId,
          docId: focusedMaterial.id,
          docTitle: cleanFocusedTitle,
          pageNum: pageNumber,
          snippet: text,
        });
      }else if(kind==='sticky'){
        await sendPdfSnippetToStickyWall({
          workspaceId: activeWorkspaceId,
          docId: focusedMaterial.id,
          docTitle: cleanFocusedTitle,
          pageNum: pageNumber,
          snippet: text,
        });
      }else{
        const formula={id,subject:cleanFocusedTitle,title:source,expression:text,note:source}
        await updateTargetWorkspaceCollectionPayload('formulas',activeWorkspaceId,{formulas:[] as typeof formula[]},existing=>({...existing,formulas:[formula,...existing.formulas??[]]}))
      }
      clearSelection()
      showToast(kind==='revision'?'Added page '+pageNumber+' to revision':kind==='formulas'?'Saved to Formula Sheets':kind==='sticky'?'Pinned to Sticky Wall':'Flashcard saved')
    }catch{showToast('Could not save selection. Please retry.')}
  }

  async function recognize(){
    const root=focusedPane==='split'?splitStageRef.current:primaryStageRef.current
    const canvas=root?.querySelector<HTMLCanvasElement>('[data-testid="pdf-canvas-page-'+currentPage+'"]')
    if(!canvas){showToast('Wait for the current page to render.');return}
    try{
      const text=await runPageOcr(canvas,report)
      if(text){showOcr({id:focusedMaterial.id,page:currentPage,text});setOverflowOpen(false)}
      else showToast('No English text detected on this page.')
    }catch{showToast('OCR unavailable. Check your connection for the first download.')}
    finally{report(null)}
  }
  async function exportDigest(save:boolean){
    const grouped:Record<number,PageAnnotationPayload>={}
    for(const item of Object.values(annotationsByKey))if(item.material_id===focusedMaterial.id)grouped[item.page_number]=extractPageAnnotationPayload(item)
    const md=buildAnnotationDigestMarkdown(focusedMaterial.title,focusedMaterial.id,grouped,focusedBookmarks)
    const title=cleanFocusedTitle+' — Study Digest'
    if(save){
      const note=await createMarkdownNote({title,contentMd:md,folderId:focusedMaterial.folder_id,workspaceIds:focusedMaterial.workspace_ids,openImmediately:false})
      pushSmartToast('Study digest saved','success',{actionLabel:'Open Note',onAction:()=>void navigate({to:'/library',search:{materialId:note.id}})})
    }else{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([md],{type:'text/markdown;charset=utf-8'}))
      a.download=title+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
    showDigest(false)
  }

  const handleSendSelectionToNotes = async () => {
    if (!textSelection) return;
    const quoteMd = `> ${textSelection.text.replace(/\n+/g, ' ')} [p. ${textSelection.pageNumber}]`;
    await ensureAndAppendNote(quoteMd);
    window.getSelection()?.removeAllRanges();
    setTextSelection(null);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    showToast(`Sent quote [p. ${textSelection.pageNumber}] to Notes`);
    openRightStudyPanel('notes');
  };

  // Area Snip Handler
  const handleSnipRegion = useCallback(
    (pane: 'primary' | 'split', pageNumber: number, rect: NormalizedRect) => {
      setFocusedPane(pane);
      const root =
        pane === 'split' ? splitStageRef.current : primaryStageRef.current;
      const cropped = capturePdfPageSnip(pageNumber, rect, root);
      if (!cropped) {
        showToast('Scroll the page fully into view and try again.');
        return;
      }
      setSnipPreview({
        pageNumber,
        dataUrl: cropped.dataUrl,
        width: cropped.width,
        height: cropped.height,
      });
      setTool('select');
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
    },
    [effectiveTheme, sfxOn, showToast],
  );

  // Offline Pin Toggle
  const handleToggleOfflinePin = async () => {
    if (!focusedMaterial || offlineBusy) return;
    setOfflineBusy(true);
    const res = await toggleOfflinePin(focusedMaterial.id);
    setOfflineBusy(false);
    if (res.error) {
      showToast(res.error);
      return;
    }
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    showToast(
      res.pinned ? 'Saved for offline reading.' : 'Removed offline copy.',
    );
  };

  // Exam Revision Queue
  const handleSendToRevision = async () => {
    if (!focusedMaterial) return;
    const pagePayload = getPageAnnotation(focusedMaterial.id, currentPage);
    const excerpt =
      pagePayload.comments[0]?.text ||
      pagePayload.textHighlights?.[0]?.text ||
      `Review ${cleanFocusedTitle} — Page ${currentPage}`;
    await sendPdfToRevisionQueue({
      material: focusedMaterial,
      pageNumber: currentPage,
      excerpt,
      activeWorkspaceId,
      priority: 'high',
    });
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    showToast(`Page ${currentPage} sent to Exam Revision Queue.`);
  };

  // Export Annotated PDF using lazy-loaded pdf-lib
  const handleExportAnnotatedPdf = async () => {
    if (!focusedMaterial || exportingPdf) return;
    const bytes = focusedPane === 'split' && splitBytes ? splitBytes : primaryBytes;
    if (!bytes) return;
    setExportingPdf(true);
    setOverflowOpen(false);
    try {
      const exported = await exportAnnotatedPdfBytes({
        sourceBytes: bytes,
        getPageAnnotation: (p) => getPageAnnotation(focusedMaterial.id, p),
        rotation,
      });
      triggerPdfDownload(`${cleanFocusedTitle}-annotated.pdf`, exported);
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
      showToast('Exported annotated PDF.');
    } catch {
      showToast('Could not export annotated PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  // Print clean PDF document
  const handlePrintPdf = () => {
    const bytes = focusedPane === 'split' && splitBytes ? splitBytes : primaryBytes;
    setOverflowOpen(false);
    if (!bytes) {
      window.print();
      return;
    }
    const blob = new Blob([bytes.slice()], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = url;
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      }
      window.setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(url);
      }, 60000);
    };
    document.body.appendChild(iframe);
  };

  // Linked Batchify lectures & revision pins
  const linkedLectures = useMemo<PdfLinkedLecture[]>(() => {
    if (!focusedMaterial) return [];
    const results: PdfLinkedLecture[] = [];
    for (const [bId, vids] of Object.entries(videosByBatch)) {
      const batchTitle = batches[bId]?.title ?? 'Study Batch';
      for (const v of vids) {
        if (
          v.linked_material_id === focusedMaterial.id ||
          (focusedMaterial.linked_batch_id && bId === focusedMaterial.linked_batch_id)
        ) {
          const vNotes = notesByVideo[v.id] ?? [];
          results.push({
            batchId: bId,
            batchTitle,
            videoId: v.id,
            videoTitle: v.title,
            timestampSec: vNotes[0]?.timestamp_sec ?? v.last_watched_sec ?? 0,
            notePreview: vNotes[0]?.content_md,
          });
        }
      }
    }
    return results.slice(0, 6);
  }, [batches, focusedMaterial, notesByVideo, videosByBatch]);

  const materialRevisionPins = useMemo(() => {
    if (!focusedMaterial) return [];
    const prefix = `/library?materialId=${encodeURIComponent(focusedMaterial.id)}`;
    return revisionQueue.filter(
      (item) => item.deep_link && item.deep_link.startsWith(prefix),
    );
  }, [focusedMaterial, revisionQueue]);

  // Split-View vertical divider drag
  const handleStartSplitDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const container = stageSplitContainerRef.current;
    if (!container) return;

    const onMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      setSplitRatio(clampSplitRatio((ev.clientX - rect.left) / rect.width));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // In-page desktop width drag handle
  const handleStartWidthDrag = (
    side: 'left' | 'right',
    e: ReactPointerEvent<HTMLDivElement>,
  ) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = resolvedMaxPageWidth;
    const onMove = (ev: PointerEvent) => {
      const delta = (ev.clientX - startX) * (side === 'right' ? 2 : -2);
      setCustomMaxWidth(Math.max(480, Math.min(1280, Math.round(startWidth + delta))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Right pane width resize drag
  const handleStartRightPaneResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightPaneWidth;
    const onMove = (ev: PointerEvent) => {
      setRightPaneWidth(Math.max(290, Math.min(560, startW + (startX - ev.clientX))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!primaryMaterial) {
    return (
      <GlassCard className="mx-auto max-w-md text-center">
        <p className="font-display text-base font-semibold text-[var(--text-primary)]">
          PDF not found
        </p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Select a PDF from your Library to open it.
        </p>
      </GlassCard>
    );
  }

  // COMPACT MODE (Preserved for BatchPlayer.tsx Split-Peek drawer — upgraded with full Zoom, Markup, Page Jump, Rotate & Search)
  if (compact) {
    const stepCompactZoom = (delta: number) => {
      setCompactZoom((z) =>
        Math.max(0.5, Math.min(3, Number((z + delta).toFixed(2)))),
      );
    };
    const commitCompactPageJump = (target: number) => {
      const clamped = Math.max(1, Math.min(compactNumPages, Math.floor(target)));
      setCompactPage(clamped);
      setCompactPageInput(String(clamped));
      setPrimaryJump((prev) => ({ page: clamped, nonce: prev.nonce + 1 }));
    };

    return (
      <div
        data-testid="pdf-studio-compact"
        className="flex flex-col overflow-hidden"
      >
        {/* Always-Visible Compact Toolbar (Scrollable on narrow split widths) */}
        <div className="flex flex-col gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <BookOpen
                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {primaryMaterial.title.replace(/\.pdf$/i, '')}
              </span>
            </div>

            {isEmbeddedInStudyPanel ? (
              <button
                type="button"
                onClick={() =>
                  openLibraryInPanel({
                    materialId: primaryMaterial.id,
                    page: compactPage,
                  })
                }
                title="Open in full PDF Studio"
                aria-label="Open in full PDF Studio"
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span>Full Studio</span>
              </button>
            ) : (
              <Link
                to="/library"
                search={{ materialId: primaryMaterial.id, page: compactPage }}
                title="Open in full PDF Studio"
                aria-label="Open in full PDF Studio"
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span>Full Studio</span>
              </Link>
            )}
          </div>

          <div className="locus-no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {/* Zoom - / % / Fit Width / + */}
            <div
              data-testid="pdf-compact-zoom-controls"
              className="inline-flex shrink-0 items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5"
            >
              <button
                type="button"
                data-testid="pdf-compact-zoom-out"
                onClick={() => stepCompactZoom(-0.15)}
                aria-label="Zoom out PDF"
                title="Zoom out"
                className="inline-flex h-6 w-6 items-center justify-center rounded-locus-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="pdf-compact-zoom-reset"
                onClick={() => setCompactZoom(1)}
                title="Reset zoom to Fit Width (100%)"
                className="min-w-[42px] px-1 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
              >
                {Math.round(compactZoom * 100)}%
              </button>
              <button
                type="button"
                data-testid="pdf-compact-zoom-in"
                onClick={() => stepCompactZoom(0.15)}
                aria-label="Zoom in PDF"
                title="Zoom in"
                className="inline-flex h-6 w-6 items-center justify-center rounded-locus-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>

            {/* Page Prev / Direct Numeric Jump / Next */}
            <div className="inline-flex shrink-0 items-center gap-0.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
              <button
                type="button"
                disabled={compactPage <= 1}
                onClick={() => commitCompactPageJump(compactPage - 1)}
                aria-label="Previous PDF page"
                className="inline-flex h-6 w-6 items-center justify-center rounded-locus-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(compactPageInput);
                  if (Number.isFinite(parsed)) commitCompactPageJump(parsed);
                }}
                className="inline-flex items-center"
              >
                <input
                  type="number"
                  min={1}
                  max={compactNumPages}
                  value={compactPageInput}
                  aria-label="Jump to page number"
                  data-testid="pdf-page-indicator"
                  onChange={(e) => setCompactPageInput(e.target.value)}
                  onBlur={() => {
                    const parsed = Number(compactPageInput);
                    if (Number.isFinite(parsed)) commitCompactPageJump(parsed);
                    else setCompactPageInput(String(compactPage));
                  }}
                  className="w-8 bg-transparent text-center font-mono text-[10.5px] font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <span className="pr-1 font-mono text-[10px] text-[var(--text-muted)]">
                  /{compactNumPages}
                </span>
              </form>
              <button
                type="button"
                disabled={compactPage >= compactNumPages}
                onClick={() => commitCompactPageJump(compactPage + 1)}
                aria-label="Next PDF page"
                className="inline-flex h-6 w-6 items-center justify-center rounded-locus-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Markup Drawer Toggle */}
            <button
              type="button"
              data-testid="pdf-compact-markup-toggle"
              onClick={() => {
                setCompactMarkupOpen((prev) => {
                  const next = !prev;
                  if (next && tool === 'select') setTool('highlight');
                  if (!next) setTool('select');
                  return next;
                });
              }}
              title="Toggle PDF Markup tools"
              aria-label="Toggle PDF Markup tools"
              className={cn(
                'inline-flex h-7 shrink-0 items-center gap-1 rounded-locus-sm border px-2 text-[11px] font-medium transition',
                compactMarkupOpen || tool !== 'select'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <PenTool className="h-3 w-3" aria-hidden="true" />
              <span>Markup</span>
            </button>

            {/* Reading Filter (Default / Sepia / OLED) */}
            <button
              type="button"
              onClick={() =>
                setCompactReadingMode(readingMode==='original'?'sepia':readingMode==='sepia'?'oled':'original')
              }
              title={`Reading filter: ${compactReadingMode}`}
              aria-label={`Cycle reading mode (${compactReadingMode})`}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {compactReadingMode === 'oled' ? (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              ) : compactReadingMode === 'sepia' ? (
                <SunMedium className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              ) : (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {/* Rotate 90° */}
            <button
              type="button"
              onClick={() => setCompactRotation((r) => nextRotationCw(r))}
              title="Rotate 90° clockwise"
              aria-label="Rotate page 90 degrees"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {/* Text Search Toggle */}
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              title="Search inside PDF"
              aria-label="Search inside PDF"
              className={cn(
                'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm border transition',
                searchOpen
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {/* Send to Exam Revision Queue */}
            <button
              type="button"
              onClick={() => void handleSendToRevision()}
              title="Send current page to Exam Revision Queue"
              aria-label="Send page to Exam Revision Queue"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-amber-600 hover:bg-amber-500/15 [[data-mode=extra-dark]_&]:text-amber-400"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Inline Compact Markup Tool Strip (Pen, Highlighter, Text Note, Eraser) */}
          {compactMarkupOpen ? (
            <div
              data-testid="pdf-compact-markup-bar"
              className="flex flex-wrap items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5"
            >
              {(
                [
                  { id: 'pen' as const, label: 'Pen', icon: PenTool },
                  { id: 'highlight' as const, label: 'Highlight', icon: Highlighter },
                  { id: 'text' as const, label: 'Text', icon: Type },
                  { id: 'eraser' as const, label: 'Eraser', icon: Eraser },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTool(active ? 'select' : item.id)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1 rounded-locus-sm px-2 text-[11px] font-medium transition',
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setTool('select');
                  setCompactMarkupOpen(false);
                }}
                aria-label="Close compact markup tools"
                className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded-locus-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {/* Compact Search Bar */}
          {searchOpen ? (
            <PdfSearchBar
              query={searchQuery}
              onQueryChange={setSearchQuery}
              totalMatches={searchMatches.length}
              activeIndex={activeSearchIndex}
              searching={searchingDoc}
              onPrev={() => {
                if (searchMatches.length === 0) return;
                const nextIdx =
                  (activeSearchIndex - 1 + searchMatches.length) %
                  searchMatches.length;
                setActiveSearchIndex(nextIdx);
                jumpTo(searchMatches[nextIdx]!.pageNumber);
              }}
              onNext={() => {
                if (searchMatches.length === 0) return;
                const nextIdx = (activeSearchIndex + 1) % searchMatches.length;
                setActiveSearchIndex(nextIdx);
                jumpTo(searchMatches[nextIdx]!.pageNumber);
              }}
              onClose={() => {
                setSearchOpen(false);
                setSearchQuery('');
              }}
            />
          ) : null}
        </div>

        {statusToast ? (
          <div className="border-b border-emerald-500/30 bg-emerald-500/12 px-3 py-1.5 text-[11px] font-medium text-emerald-800 [[data-mode=extra-dark]_&]:text-emerald-200">
            {statusToast}
          </div>
        ) : null}

        <div
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              stepCompactZoom(e.deltaY < 0 ? 0.15 : -0.15);
            }
          }}
        >
          <VirtualPdfCanvas
            bytes={primaryBytes}
            readingMode={compactReadingMode}
            zoom={compactZoom}
            rotation={compactRotation}
            tool={tool}
            penColor={penColor}
            penThickness={penThickness}
            highlightColor={highlightColor}
            jumpToPage={primaryJump.page}
            jumpNonce={primaryJump.nonce}
            searchMatches={searchMatches}
            activeSearchGlobalIndex={activeSearchIndex}
            compact
            getPageAnnotation={(p) => getPageAnnotation(primaryMaterial.id, p)}
            onCommitPageAnnotation={(p, next) =>
              commitPageAnnotation(primaryMaterial.id, p, next)
            }
            onAddCommentPin={(p, x, y) => handleAddCommentPin('primary', p, x, y)}
            onZoomChange={(nextZoom) =>
              setCompactZoom(Math.max(0.5, Math.min(3, Number(nextZoom.toFixed(2)))))
            }
            onDocumentReady={({ numPages: count, pdfDoc }) => {
              setCompactNumPages(count);
              setPrimaryDoc(pdfDoc);
            }}
            onActivePageChange={(p) => setCompactPage(p)}
          />
        </div>
      </div>
    );
  }

  const focusedBookmarks = focusedMaterial
    ? bookmarksByMaterial[focusedMaterial.id] ?? []
    : [];
  const isCurrentBookmarked = focusedBookmarks.includes(currentPage);
  const readingProgressPct =
    numPages > 0 ? Math.min(100, Math.max(2, (currentPage / numPages) * 100)) : 0;

  const isPopoutSameDoc = popout?.materialId === effectivePrimaryId;

  const handleStageTap = () => {
    hideMarkup(false)
    if (markupOpen || searchOpen || overflowOpen || tabPickerMode || textSelection) {
      return;
    }
    toggleImmersiveHidden();
  };

  // Clamped Floating Selection Popover Position
  const selectionPopoverPos = textSelection
    ? {
        left: Math.max(
          16,
          Math.min(
            (typeof window !== 'undefined' ? window.innerWidth : 1200) - 450,
            (textSelection.anchorRect.left + textSelection.anchorRect.right) / 2 - 140,
          ),
        ),
        top:
          Math.max(6,Math.min(window.innerHeight*.54,textSelection.anchorRect.top>170?textSelection.anchorRect.top-156:textSelection.anchorRect.bottom+8)),
      }
    : null;

  const readActivePageContext = useCallback(async () => {
    const doc = activePdfDoc;
    const pageNum = Math.max(1, Math.min(numPages || 1, currentPage || 1));
    let pageText = '';
    const nearbyParts: string[] = [];

    if (doc) {
      const extractSinglePage = async (p: number): Promise<string> => {
        try {
          const page = await doc.getPage(p);
          const content = await page.getTextContent();
          return content.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
        } catch {
          return '';
        }
      };

      pageText = (await extractSinglePage(pageNum)).slice(0, 6000);
      if (pageNum > 1) {
        const prev = (await extractSinglePage(pageNum - 1)).slice(0, 1200);
        if (prev) nearbyParts.push(`[Page ${pageNum - 1} excerpt]\n${prev}`);
      }
      if (pageNum < doc.numPages) {
        const next = (await extractSinglePage(pageNum + 1)).slice(0, 1200);
        if (next) nearbyParts.push(`[Page ${pageNum + 1} excerpt]\n${next}`);
      }
    }

    const snap = capturePdfPageSnip(pageNum, { x: 0, y: 0, w: 1, h: 1 });
    return {
      pageNumber: pageNum,
      pageText,
      nearbyText: nearbyParts.join('\n\n'),
      pageImageDataUrl: snap?.dataUrl,
    };
  }, [activePdfDoc, currentPage, numPages]);

  const renderRightPaneNode = (onClosePanel: () => void) =>
    focusedMaterial ? (
      <PdfRightPane onDigest={()=>{setMobileRightSheetOpen(false);showDigest(true)}}
        material={focusedMaterial}
        currentPage={currentPage}
        numPages={numPages}
        activeTab={rightPaneTab}
        onTabChange={setRightPaneTab}
        onClose={onClosePanel}
        onJumpToPage={(p) => jumpTo(p)}
        noteTitle={expectedNoteTitle}
        noteContent={noteDraftContent}
        onChangeNoteContent={handleCompanionNoteChange}
        noteSaveState={noteSaveState}
        currentPageAnnotation={getPageAnnotation(focusedMaterial.id, currentPage)}
        commentDraft={commentDraft}
        onChangeCommentDraft={setCommentDraft}
        pendingPinCoords={pendingPinCoords}
        selectedCommentId={selectedCommentId}
        onSaveComment={handleSaveComment}
        onDeleteComment={handleDeleteComment}
        linkedLectures={linkedLectures}
        onNavigateLecture={(batchId, videoId, timestampSec) => {
          if (isEmbeddedInStudyPanel) {
            openBatchInPanel({ batchId, videoId, timestampSec });
            return;
          }
          void navigate({
            to: '/batches/$batchId',
            params: { batchId },
            search: { v: videoId, t: timestampSec },
          });
        }}
        revisionPins={materialRevisionPins}
        onSendToRevision={() => void handleSendToRevision()}
        incomingSnippet={incomingAiSnippet}
        onConsumeIncomingSnippet={() => setIncomingAiSnippet(null)}
        onReadActivePageContext={readActivePageContext}
        onSaveAiReplyToNote={async (md, titleHint) => {
          const section = titleHint ? `### ${titleHint}\n${md}` : md;
          await ensureAndAppendNote(section);
          showToast('Saved AI explanation to Notes.');
        }}
      />
    ) : null;

  return (
    <div
      data-testid="pdf-studio"
      data-immersive={immersiveHidden ? 'true' : 'false'}
      className={cn(
        'relative flex flex-col overflow-hidden bg-[var(--bg-surface)] transition-all duration-200',
        immersiveHidden
          ? 'fixed inset-0 z-30 rounded-none border-0'
          : 'rounded-locus-md border border-[var(--border-subtle)] md:rounded-locus-lg',
      )}
    >
      {/* 1. Multi-PDF Tab Strip (Desktop & Tablet >= 768px ONLY — Hidden on mobile or immersive) */}
      {!immersiveHidden ? (
        <div
          data-testid="pdf-tab-strip"
          className="hidden items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 md:flex"
        >
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {tabs.map((tab) => {
              const isPrimary = tab.materialId === effectivePrimaryId;
              const isSplit = tab.materialId === splitMaterialId;
              return (
                <div
                  key={tab.materialId}
                  className={cn(
                    'group flex h-7 max-w-[200px] shrink-0 items-center gap-1 rounded-locus-sm border px-2 text-xs transition',
                    isPrimary
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                      : isSplit
                        ? 'border-[var(--border-strong)] bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
                        : 'border-transparent bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <button
                    type="button"
                    data-testid={`pdf-tab-${tab.materialId}`}
                    onClick={() => {
                      setActiveTab(tab.materialId);
                      setFocusedPane('primary');
                      if (isEmbeddedInStudyPanel) {
                        openLibraryInPanel({
                          materialId: tab.materialId,
                          page: tab.currentPage,
                        });
                        return;
                      }
                      void navigate({
                        to: '/library',
                        search: { materialId: tab.materialId, page: tab.currentPage },
                      });
                    }}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <span className="truncate">{tab.title.replace(/\.pdf$/i, '')}</span>
                    {isSplit ? (
                      <span className="rounded bg-[var(--accent-primary)] px-1 text-[9px] font-semibold text-white">
                        Split
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    aria-label={`Close ${tab.title}`}
                    onClick={() => {
                      const remaining = tabs.filter((t) => t.materialId !== tab.materialId);
                      closeTab(tab.materialId);
                      if (remaining.length === 0) {
                        onBack?.();
                      } else if (isPrimary && remaining[0]) {
                        if (isEmbeddedInStudyPanel) {
                          openLibraryInPanel({
                            materialId: remaining[0].materialId,
                            page: remaining[0].currentPage,
                          });
                          return;
                        }
                        void navigate({
                          to: '/library',
                          search: {
                            materialId: remaining[0].materialId,
                            page: remaining[0].currentPage,
                          },
                        });
                      }
                    }}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-muted)] opacity-70 hover:bg-black/10 hover:text-[var(--text-primary)] group-hover:opacity-100"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}

            {/* + Open Tab Picker */}
            <div className="relative">
              <button
                type="button"
                data-testid="pdf-tab-add-btn"
                onClick={() => setTabPickerMode((m) => (m === 'new' ? null : 'new'))}
                aria-expanded={tabPickerMode === 'new'}
                aria-label="Open another PDF tab"
                title="Open another PDF"
                className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Split View Controls */}
          <div className="relative flex shrink-0 items-center gap-1.5">
            {splitMaterialId ? (
              <>
                <button
                  type="button"
                  data-testid="pdf-split-swap-btn"
                  onClick={swapSplitPanes}
                  title="Swap left and right PDFs"
                  className="inline-flex h-7 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                  <span>Swap</span>
                </button>
                <button
                  type="button"
                  data-testid="pdf-split-close-btn"
                  onClick={closeSplit}
                  className="inline-flex h-7 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  <span>Close Split</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid="pdf-split-open-btn"
                onClick={() => {
                  const otherOpen = tabs.find(
                    (t) => t.materialId !== effectivePrimaryId,
                  );
                  if (otherOpen) {
                    openSplitWith(otherOpen.materialId, otherOpen.title);
                  } else {
                    setTabPickerMode((m) => (m === 'split' ? null : 'split'));
                  }
                }}
                className="inline-flex h-7 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
              >
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Split</span>
              </button>
            )}

            {/* Tab / Split PDF Selector Dropdown */}
            {tabPickerMode ? (
              <div
                data-testid="pdf-picker-popover"
                className="absolute top-9 right-0 z-40 w-64 rounded-locus-sm border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl backdrop-blur-xl"
              >
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    {tabPickerMode === 'split' ? 'Split View With' : 'Open PDF Tab'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTabPickerMode(null)}
                    aria-label="Close PDF picker"
                    className="grid size-7 place-items-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
                <div className="max-h-56 space-y-1 overflow-y-auto">
                  {tabPickerMode === 'split' && !allPdfMaterials.some((m) => m.id !== effectivePrimaryId) && (
                    <p className="px-2.5 py-2 text-xs text-[var(--text-muted)]">Add another PDF to your library to compare documents.</p>
                  )}
                  {allPdfMaterials.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={tabPickerMode === 'split' && m.id === effectivePrimaryId}
                      onClick={() => {
                        if (tabPickerMode === 'split') {
                          openSplitWith(m.id, m.title);
                        } else {
                          openTab({ materialId: m.id, title: m.title });
                          if (isEmbeddedInStudyPanel) {
                            openLibraryInPanel({ materialId: m.id, page: 1 });
                          } else {
                            void navigate({
                              to: '/library',
                              search: { materialId: m.id, page: 1 },
                            });
                          }
                        }
                        setTabPickerMode(null);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-1.5 text-left disabled:opacity-55 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
                    >
                      <span className="truncate">{m.title.replace(/\.pdf$/i, '')}</span>
                      {m.id === effectivePrimaryId ? (
                        <span className="font-mono text-[9px] text-[var(--accent-primary)]">
                          Open
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {progress!==null&&!overflowOpen&&<span className="text-xs" role="status">OCR {progress}%…</span>}
      {/* 2. Ultra-Slim Apple Books / Readwise Header (Tap-to-Hide hides this smoothly) */}
      {!immersiveHidden ? (
        <header
          data-testid="pdf-studio-header"
          className="locus-cq-pdf-bar flex flex-wrap items-center justify-between gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-2 sm:gap-1.5 sm:px-3.5 max-sm:[&_button]:min-h-[44px] max-sm:[&_button]:min-w-[36px]"
        >
          {/* Left: Back, Sidebar, Title + Bookmark */}
          <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to Library"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] sm:h-9 sm:w-9"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) {
                  setMobileLeftSheetOpen(true);
                } else {
                  setLeftSidebarOpen((v) => !v);
                }
              }}
              aria-label="Toggle pages and outline sidebar"
              data-testid="pdf-left-rail-toggle"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm border transition sm:h-9 sm:w-9',
                leftSidebarOpen
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <PanelLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h1 title={cleanFocusedTitle} className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                  {cleanFocusedTitle}
                </h1>
                <button
                  type="button"
                  data-testid="pdf-header-bookmark-btn"
                  onClick={() => {
                    if (!focusedMaterial) return;
                    const added = toggleBookmark(focusedMaterial.id, currentPage);
                    showToast(
                      added
                        ? `Bookmarked page ${currentPage}`
                        : `Removed bookmark on page ${currentPage}`,
                    );
                  }}
                  aria-label="Bookmark current page"
                  title="Bookmark page"
                  className={cn(
                    'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-locus-xs transition',
                    isCurrentBookmarked
                      ? 'text-amber-600 [[data-mode=extra-dark]_&]:text-amber-400'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <Star
                    className={cn('h-3.5 w-3.5', isCurrentBookmarked && 'fill-current')}
                    aria-hidden="true"
                  />
                </button>
              </div>
              <p
                data-testid="pdf-page-indicator"
                className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]"
              >
                {currentPage} / {numPages}
                {rotation !== 0 ? ` · ${rotation}°` : ''}
                {zoom !== 1 ? ` · ${Math.round(zoom * 100)}%` : ''}
              </p>
            </div>
          </div>

          {/* Right: Always-Visible Zoom, Search, Notes/AI, Pop Out, Markup, Overflow Menu */}
          <div className="relative flex shrink-0 items-center gap-1">
            <div className="cq-pdf-filters rounded-locus-sm bg-[var(--bg-pill-track)] p-1">
              {(['original','sepia','smart-oled'] as const).map((f,i)=><button key={f} title={['Original colors','Warm paper','Smart OLED'][i]} aria-pressed={readingFilter===f} onClick={()=>setReadingFilter(f)} className="rounded-locus-sm px-2 py-1 text-xs aria-pressed:bg-[var(--bg-elevated)] aria-pressed:text-[var(--accent-primary)]">{['Original','Warm','OLED'][i]}</button>)}
            </div>
            <button className="rounded-locus-sm bg-[var(--bg-pill-track)] px-2 py-2 text-xs" title="Toggle single page or continuous scroll" onClick={()=>{jumpTo(currentPage);toggleViewMode()}}>{viewMode==='continuous'?'Single':'Scroll'}</button>
            <div className="cq-pdf-secondary items-center gap-1">
            {/* Always-Visible Zoom Cluster (works cleanly even at 360px-780px side panels & mobile) */}
            <div
              data-testid="pdf-header-zoom-controls"
              className="inline-flex h-8 shrink-0 items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-0.5 sm:h-9"
            >
              <button
                type="button"
                data-testid="pdf-zoom-out-btn"
                onClick={() =>
                  updateFocusedTab({
                    zoom: Math.max(0.5, Number((zoom - 0.15).toFixed(2))),
                  })
                }
                aria-label="Zoom out"
                title="Zoom out"
                className="inline-flex h-7 w-6 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="pdf-zoom-reset-btn"
                onClick={() => updateFocusedTab({ zoom: 1 })}
                title="Reset zoom to Fit Width"
                className="min-w-[40px] px-1 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                data-testid="pdf-zoom-in-btn"
                onClick={() =>
                  updateFocusedTab({
                    zoom: Math.min(3, Number((zoom + 0.15).toFixed(2))),
                  })
                }
                aria-label="Zoom in"
                title="Zoom in"
                className="inline-flex h-7 w-6 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              data-testid="pdf-search-toggle-btn"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search in PDF"
              title="Find in PDF (Ctrl+F)"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm border transition sm:h-9 sm:w-9',
                searchOpen
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="pdf-right-drawer-toggle"
              onClick={() => {
                if (window.innerWidth < 768) {
                  setMobileRightSheetOpen(true);
                } else {
                  setRightPaneOpen((v) => !v);
                }
              }}
              aria-label="Toggle Notes and AI Tutor"
              title="Notes & AI Tutor"
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-locus-sm border px-2 text-xs font-medium transition sm:h-9 sm:px-2.5',
                rightPaneOpen
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <PanelRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="cq-pdf-label">Notes / AI</span>
            </button>

            <button
              type="button"
              data-testid="pdf-popout-btn"
              onClick={() => {
                if (!focusedMaterial) return;
                popOutPdf({
                  materialId: focusedMaterial.id,
                  title: focusedMaterial.title,
                  currentPage,
                  numPages,
                  zoom,
                  readingMode,
                  rotation,
                });
                playThemeSfx(effectiveTheme, 'tap', sfxOn);
                showToast('Opened floating window — stays active across routes.');
              }}
              aria-label="Pop out floating PDF window"
              title="Pop Out floating mini-window"
              className={cn(
                'cq-pdf-popout-cluster h-8 items-center gap-1 rounded-locus-sm border px-2 text-xs font-medium transition sm:h-9 sm:px-2.5',
                isPopoutSameDoc
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <PictureInPicture2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="cq-pdf-label">Pop Out</span>
            </button>

            </div>
            <button
              type="button"
              data-testid="pdf-markup-toggle-btn"
              onClick={() => {
                setMarkupOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    setTool((t) => (t === 'select' ? 'pen' : t));
                  } else {
                    setTool('select');
                  }
                  return next;
                });
                playThemeSfx(effectiveTheme, 'tap', sfxOn);
              }}
              aria-label="Toggle Markup tools"
              title="Markup (Pen, Highlight, Shapes, Text, Snip)"
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded-locus-sm border px-2 text-xs font-medium transition sm:h-9 sm:px-2.5',
                markupOpen
                  ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <PenTool className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="cq-pdf-label">Markup</span>
            </button>

            {/* More Menu (...) */}
            <div ref={overflowMenuRef} className="relative">
              <button
                type="button"
                data-testid="pdf-more-menu-btn"
                onClick={() => setOverflowOpen((v) => !v)}
                aria-label="More PDF options"
                title="View, Rotate, Export & Print"
                className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] sm:h-9 sm:w-9"
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </button>

              {overflowOpen ? (
                <div
                  data-testid="pdf-more-menu"
                  className="liquid-glass absolute top-11 right-0 z-40 max-h-[min(70dvh,500px)] overflow-y-auto w-[min(286px,85vw)] space-y-3 rounded-locus-md p-3"
                >
                  <div className="cq-pdf-compact-grid grid-cols-2 gap-2 text-xs [&_button]:rounded-locus-sm [&_button]:bg-[var(--bg-pill-track)] [&_button]:py-1.5">
                    <button onClick={()=>updateFocusedTab({zoom:Math.max(.5,zoom-.15)})}>Zoom −</button><button onClick={()=>updateFocusedTab({zoom:Math.min(4,zoom+.15)})}>Zoom +</button>
                    <button onClick={()=>{setOverflowOpen(false);setSearchOpen(true)}}>Search</button>
                    <button onClick={()=>{setOverflowOpen(false);setMobileRightSheetOpen(true)}}>Notes / AI</button>
                  </div>
                  <div className="grid gap-1 text-xs [&_button]:rounded-locus-sm [&_button]:bg-[var(--bg-pill-track)] [&_button]:py-2">
                    <button disabled={progress!==null} onClick={()=>void recognize()}>{progress===null?'OCR Page':'OCR '+progress+'%…'}</button>
                    <button onClick={()=>{setOverflowOpen(false);showDigest(true)}}>Export Highlights to Note</button>
                  </div>
                  {/* Eye-safe Reading Filter */}
                  <div>
                    <p className="mb-1.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Reading Mode
                    </p>
                    <div className="grid grid-cols-3 gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
                      {(
                        [
                          { id: 'original' as const, label: 'Original', icon: Sun },
                          { id: 'sepia' as const, label: 'Warm', icon: SunMedium },
                          { id: 'oled' as const, label: 'OLED', icon: Moon },
                        ]
                      ).map((m) => {
                        const Icon = m.icon;
                        const active = readingMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            data-testid={`pdf-reading-mode-${m.id}`}
                            title={m.label+' reading filter'} onClick={() => setCompactReadingMode(m.id)}
                            className={cn(
                              'inline-flex h-7 items-center justify-center gap-1 rounded-locus-sm text-[11px] font-medium transition',
                              active
                                ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)] shadow-xs'
                                : 'text-[var(--text-muted)]',
                            )}
                          >
                            <Icon className="h-3 w-3" aria-hidden="true" />
                            <span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Page Rotation & Two-Page Spread */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="pdf-rotate-ccw-btn"
                      onClick={() =>
                        updateFocusedTab({ rotation: nextRotationCcw(rotation) })
                      }
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Rotate L</span>
                    </button>
                    <button
                      type="button"
                      data-testid="pdf-rotate-cw-btn"
                      onClick={() =>
                        updateFocusedTab({ rotation: nextRotationCw(rotation) })
                      }
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Rotate R</span>
                    </button>
                  </div>

                  {/* Two-Page Spread (>= 900px) & Width Presets */}
                  <div className="hidden space-y-2 md:block">
                    <div className="grid grid-cols-2 gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
                      <button
                        type="button"
                        data-testid="pdf-layout-single"
                        onClick={() => updateFocusedTab({ viewLayout: 'single' })}
                        className={cn(
                          'h-7 rounded-locus-sm text-[11px] font-medium',
                          viewLayout === 'single'
                            ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)]',
                        )}
                      >
                        Single Page
                      </button>
                      <button
                        type="button"
                        data-testid="pdf-layout-spread"
                        onClick={() => updateFocusedTab({ viewLayout: 'spread' })}
                        className={cn(
                          'h-7 rounded-locus-sm text-[11px] font-medium',
                          viewLayout === 'spread'
                            ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)]',
                        )}
                      >
                        Book Spread
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
                      {(['compact', 'standard', 'full'] as const).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          data-testid={`pdf-width-${preset}`}
                          onClick={() => {
                            setCustomMaxWidth(null);
                            updateFocusedTab({ widthPreset: preset });
                          }}
                          className={cn(
                            'h-7 rounded-locus-sm text-[11px] font-medium capitalize',
                            widthPreset === preset && !customMaxWidth
                              ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)]',
                          )}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Zoom Control (Always visible across all widths) */}
                  <div className="flex items-center justify-between rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateFocusedTab({
                          zoom: Math.max(0.5, Number((zoom - 0.15).toFixed(2))),
                        })
                      }
                      aria-label="Zoom out"
                      className="rounded px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)]"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => updateFocusedTab({ zoom: 1 })}
                      className="font-mono text-xs tabular-nums text-[var(--text-primary)]"
                    >
                      {Math.round(zoom * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateFocusedTab({
                          zoom: Math.min(3, Number((zoom + 0.15).toFixed(2))),
                        })
                      }
                      aria-label="Zoom in"
                      className="rounded px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)]"
                    >
                      +
                    </button>
                  </div>

                  {/* Actions */}
                  <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2">
                    <button
                      type="button"
                      data-testid="pdf-offline-pin-btn"
                      disabled={offlineBusy}
                      onClick={() => void handleToggleOfflinePin()}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                    >
                      {focusedMaterial?.is_offline_pinned ? (
                        <CloudDownload className="h-3.5 w-3.5 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400" />
                      ) : (
                        <CloudOff className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      )}
                      <span>
                        {focusedMaterial?.is_offline_pinned
                          ? 'Saved Offline (Remove)'
                          : 'Save Offline'}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="pdf-send-revision-btn"
                      onClick={() => {
                        setOverflowOpen(false);
                        void handleSendToRevision();
                      }}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                    >
                      <Flag className="h-3.5 w-3.5 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-400" />
                      <span>Send Page {currentPage} to Revision</span>
                    </button>

                    <button
                      type="button"
                      data-testid="pdf-export-annotated-btn"
                      disabled={exportingPdf}
                      onClick={() => void handleExportAnnotatedPdf()}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                    >
                      <FileDown className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      <span>
                        {exportingPdf ? 'Exporting PDF...' : 'Export Annotated PDF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="pdf-print-btn"
                      onClick={handlePrintPdf}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]"
                    >
                      <Printer className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <span>Print Document</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>
      ) : null}

      {/* Non-blocking status toast */}
      {statusToast ? (
        <div
          role="status"
          data-testid="pdf-studio-toast"
          className="border-b border-emerald-500/30 bg-emerald-500/12 px-4 py-1.5 text-xs font-medium text-emerald-800 [[data-mode=extra-dark]_&]:text-emerald-200"
        >
          {statusToast}
        </div>
      ) : null}

      {/* Main Reading Workbench */}
      <div
        className={cn(
          'relative flex w-full overflow-hidden',
          immersiveHidden
            ? 'h-dvh'
            : 'h-[calc(100dvh-210px)] min-h-[380px] md:h-[75dvh]',
        )}
      >
        {/* 2px --accent-primary Reading Progress Hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 left-0 z-20 h-[2px] bg-transparent"
        >
          <div
            className="h-full bg-[var(--accent-primary)] transition-all duration-200"
            style={{ width: `${readingProgressPct}%` }}
          />
        </div>

        {/* Left 3-Tab Collapsible Sidebar (Desktop) */}
        {leftSidebarOpen && !immersiveHidden ? (
          <aside
            aria-label="PDF pages, outline, and bookmarks"
            data-testid="pdf-left-rail"
            className="hidden w-64 shrink-0 border-r border-[var(--border-subtle)] md:flex"
          >
            <PdfSidebar
              pdfDoc={activePdfDoc}
              numPages={numPages}
              currentPage={currentPage}
              outline={activeOutline}
              bookmarks={focusedBookmarks}
              getPageAnnotation={(p) =>
                focusedMaterial
                  ? getPageAnnotation(focusedMaterial.id, p)
                  : { strokes: [], highlights: [], comments: [] }
              }
              onJumpToPage={(p) => jumpTo(p)}
              onToggleBookmark={(p) => {
                if (focusedMaterial) toggleBookmark(focusedMaterial.id, p);
              }}
              onClose={() => setLeftSidebarOpen(false)}
            />
          </aside>
        ) : null}

        {/* Center Stage (Single or Side-by-Side Split View) */}
        <div
          ref={stageSplitContainerRef}
          className="relative flex min-w-0 flex-1 overflow-hidden"
        >
          {/* Floating In-PDF Search Bar (Ctrl/Cmd+F) */}
          {searchOpen ? (
            <div className="absolute top-3 right-3 z-30">
              <PdfSearchBar
                query={searchQuery}
                onQueryChange={setSearchQuery}
                totalMatches={searchMatches.length}
                activeIndex={activeSearchIndex}
                searching={searchingDoc}
                onPrev={() => {
                  if (searchMatches.length === 0) return;
                  const nextIdx =
                    (activeSearchIndex - 1 + searchMatches.length) %
                    searchMatches.length;
                  setActiveSearchIndex(nextIdx);
                  jumpTo(searchMatches[nextIdx]!.pageNumber);
                }}
                onNext={() => {
                  if (searchMatches.length === 0) return;
                  const nextIdx = (activeSearchIndex + 1) % searchMatches.length;
                  setActiveSearchIndex(nextIdx);
                  jumpTo(searchMatches[nextIdx]!.pageNumber);
                }}
                onClose={() => {
                  setSearchOpen(false);
                  setSearchMatches([]);
                }}
              />
            </div>
          ) : null}

          {/* Subtle Desktop In-Page Width Drag Handles (Single mode only) */}
          {!splitMaterialId && !immersiveHidden ? (
            <>
              <div
                aria-hidden="true"
                title="Drag to resize reading width"
                onPointerDown={(e) => handleStartWidthDrag('left', e)}
                className="absolute inset-y-12 left-0 z-10 hidden w-2 cursor-ew-resize opacity-0 transition hover:bg-[var(--accent-primary)]/40 hover:opacity-100 md:block"
              />
              <div
                aria-hidden="true"
                title="Drag to resize reading width"
                onPointerDown={(e) => handleStartWidthDrag('right', e)}
                className="absolute inset-y-12 right-0 z-10 hidden w-2 cursor-ew-resize opacity-0 transition hover:bg-[var(--accent-primary)]/40 hover:opacity-100 md:block"
              />
            </>
          ) : null}

          {/* Primary PDF Pane */}
          <div
            ref={primaryStageRef}
            onPointerDown={() => setFocusedPane('primary')}
            style={
              splitMaterialId
                ? { width: `${splitRatio * 100}%` }
                : { width: '100%' }
            }
            className={cn(
              'relative h-full min-w-0 overflow-hidden',
              splitMaterialId && focusedPane === 'primary' && 'ring-1 ring-inset ring-[var(--accent-border)]',
            )}
          >
            <VirtualPdfCanvas
              bytes={primaryBytes}
              readingMode={readingMode}
              singlePage={viewMode==='single'?primaryTabMeta?.currentPage??1:undefined}
              onScrollDirection={down=>hideMarkup(window.innerWidth<768&&down)}
              zoom={primaryTabMeta?.zoom ?? 1}
              rotation={primaryTabMeta?.rotation ?? 0}
              viewLayout={splitMaterialId ? 'single' : primaryTabMeta?.viewLayout ?? 'single'}
              maxPageWidth={resolvedMaxPageWidth}
              tool={tool}
              shapeType={shapeType}
              penColor={penColor}
              penThickness={penThickness}
              highlightColor={highlightColor}
              jumpToPage={primaryJump.page}
              jumpNonce={primaryJump.nonce}
              searchMatches={focusedPane === 'primary' ? searchMatches : []}
              activeSearchGlobalIndex={
                focusedPane === 'primary' && searchMatches[activeSearchIndex]
                  ? searchMatches[activeSearchIndex]!.globalIndex
                  : -1
              }
              getPageAnnotation={(p) => getPageAnnotation(effectivePrimaryId, p)}
              onCommitPageAnnotation={(p, next) =>
                commitPageAnnotation(effectivePrimaryId, p, next)
              }
              onAddCommentPin={(p, x, y) => handleAddCommentPin('primary', p, x, y)}
              onSelectCommentPin={(p, pin) =>
                handleSelectCommentPin('primary', p, pin)
              }
              onSnipRegion={(p, rect) => handleSnipRegion('primary', p, rect)}
              onTextSelection={setTextSelection}
              onZoomChange={(nextZoom) =>
                updateTabMeta(effectivePrimaryId, { zoom: nextZoom })
              }
              onDocumentReady={({ numPages: count, outline: toc, pdfDoc }) => {
                setPrimaryDoc(pdfDoc);
                setPrimaryOutline(toc);
                updateTabMeta(effectivePrimaryId, { numPages: count });
              }}
              onActivePageChange={(p) =>
                updateTabMeta(effectivePrimaryId, { currentPage: p })
              }
              onStageTap={handleStageTap}
            />
          </div>

          {/* Draggable Vertical Split Divider + Secondary PDF Pane (Desktop >= 768px) */}
          {splitMaterialId ? (
            <>
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize split PDF panes"
                data-testid="pdf-split-divider"
                onPointerDown={handleStartSplitDrag}
                style={{ touchAction: 'none' }}
                className="hidden w-2 shrink-0 cursor-col-resize items-center justify-center border-x border-[var(--border-subtle)] bg-[var(--bg-elevated)] transition hover:bg-[var(--accent-soft)] md:flex"
              >
                <span className="h-8 w-0.5 rounded-full bg-[var(--border-strong)]" />
              </div>

              <div
                ref={splitStageRef}
                data-testid="pdf-split-secondary-pane"
                onPointerDown={() => setFocusedPane('split')}
                style={{ width: `${(1 - splitRatio) * 100}%` }}
                className={cn(
                  'relative hidden h-full min-w-0 overflow-hidden md:block',
                  focusedPane === 'split' && 'ring-1 ring-inset ring-[var(--accent-border)]',
                )}
              >
                <VirtualPdfCanvas
                  bytes={splitBytes}
                  readingMode={readingMode}
                  singlePage={viewMode==='single'?splitTabMeta?.currentPage??1:undefined}
                  onScrollDirection={down=>hideMarkup(window.innerWidth<768&&down)}
                  zoom={splitTabMeta?.zoom ?? 1}
                  rotation={splitTabMeta?.rotation ?? 0}
                  viewLayout="single"
                  maxPageWidth={resolvedMaxPageWidth}
                  tool={tool}
                  shapeType={shapeType}
                  penColor={penColor}
                  penThickness={penThickness}
                  highlightColor={highlightColor}
                  jumpToPage={splitJump.page}
                  jumpNonce={splitJump.nonce}
                  searchMatches={focusedPane === 'split' ? searchMatches : []}
                  activeSearchGlobalIndex={
                    focusedPane === 'split' && searchMatches[activeSearchIndex]
                      ? searchMatches[activeSearchIndex]!.globalIndex
                      : -1
                  }
                  getPageAnnotation={(p) => getPageAnnotation(splitMaterialId, p)}
                  onCommitPageAnnotation={(p, next) =>
                    commitPageAnnotation(splitMaterialId, p, next)
                  }
                  onAddCommentPin={(p, x, y) => handleAddCommentPin('split', p, x, y)}
                  onSelectCommentPin={(p, pin) =>
                    handleSelectCommentPin('split', p, pin)
                  }
                  onSnipRegion={(p, rect) => handleSnipRegion('split', p, rect)}
                  onTextSelection={setTextSelection}
                  onZoomChange={(nextZoom) =>
                    updateTabMeta(splitMaterialId, { zoom: nextZoom })
                  }
                  onDocumentReady={({ numPages: count, outline: toc, pdfDoc }) => {
                    setSplitDoc(pdfDoc);
                    setSplitOutline(toc);
                    updateTabMeta(splitMaterialId, { numPages: count });
                  }}
                  onActivePageChange={(p) =>
                    updateTabMeta(splitMaterialId, { currentPage: p })
                  }
                  onStageTap={handleStageTap}
                />
              </div>
            </>
          ) : null}

          {/* Collapsible Floating Markup Pill (ONLY when Markup mode is active) */}
          {viewMode==='single'&&<div className="pointer-events-none absolute inset-x-2 bottom-20 z-20 flex justify-between text-sm [&_button]:pointer-events-auto [&_button]:min-h-11 [&_button]:rounded-full [&_button]:bg-[var(--bg-elevated)] [&_button]:px-4 [&_button]:shadow-lg [&_button]:disabled:opacity-40">
            <button disabled={currentPage<=1} onClick={()=>jumpTo(currentPage-1)}>‹ Prev</button><button disabled={currentPage>=numPages} onClick={()=>jumpTo(currentPage+1)}>Next ›</button>
          </div>}
          {markupOpen&&!markupHidden ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3">
              <PdfMarkupPill
                tool={tool}
                shapeType={shapeType}
                penColor={penColor}
                penThickness={penThickness}
                highlightColor={highlightColor}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
                onSelectTool={(t) => {
                  setTool(t);
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                }}
                onSelectShapeType={setShapeType}
                onChangePenColor={setPenColor}
                onChangePenThickness={setPenThickness}
                onChangeHighlightColor={setHighlightColor}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onClearPage={() => {
                  const targetMatId = focusedPane === 'split' && splitMaterialId ? splitMaterialId : activeTabId;
                  if (!targetMatId) return;
                  commitPageAnnotation(targetMatId, currentPage, {
                    strokes: [],
                    highlights: [],
                    comments: [],
                    shapes: [],
                    textNotes: [],
                    textHighlights: [],
                  });
                }}
                onClose={() => {
                  setMarkupOpen(false);
                  setTool('select');
                }}
              />
            </div>
          ) : null}

          {/* Compact Expandable Bottom Page Scrubber Pill (hidden in immersive or markup mode) */}
          {!immersiveHidden && !markupOpen ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-4">
              {scrubberOpen ? (
                <div
                  data-testid="pdf-scrubber-expanded"
                  className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-3 py-1.5 shadow-xl backdrop-blur-xl"
                >
                  <button
                    type="button"
                    onClick={() => jumpTo(Math.max(1, currentPage - 1))}
                    disabled={currentPage <= 1}
                    aria-label="Previous page"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <input
                    type="range"
                    min={1}
                    max={Math.max(1, numPages)}
                    value={currentPage}
                    onChange={(e) => jumpTo(Number(e.target.value))}
                    aria-label="Scrub pages"
                    className="h-1.5 flex-1 cursor-pointer accent-[var(--accent-primary)]"
                  />
                  <span className="min-w-[46px] text-center font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                    {currentPage}/{numPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => jumpTo(Math.min(numPages, currentPage + 1))}
                    disabled={currentPage >= numPages}
                    aria-label="Next page"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] disabled:opacity-35"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setScrubberOpen(false)}
                    aria-label="Collapse scrubber"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="pdf-scrubber-pill"
                  onClick={() => setScrubberOpen(true)}
                  className="pointer-events-auto inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/92 px-3 font-mono text-[11px] tabular-nums text-[var(--text-secondary)] shadow-lg backdrop-blur-xl transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
                >
                  <span>
                    {currentPage} / {numPages}
                  </span>
                </button>
              )}
            </div>
          ) : null}
        </div>

        {/* Toggleable Resizable Right Split-Pane (Notes | AI Tutor — Desktop >= 768px) */}
        {rightPaneOpen && !immersiveHidden ? (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize study companion pane"
              onPointerDown={handleStartRightPaneResize}
              style={{ touchAction: 'none' }}
              className="hidden w-1.5 shrink-0 cursor-col-resize border-l border-[var(--border-subtle)] bg-transparent transition hover:bg-[var(--accent-primary)]/40 md:block"
            />
            <aside
              aria-label="Notes and AI Tutor"
              data-testid="pdf-right-drawer"
              style={{ width: rightPaneWidth }}
              className="hidden shrink-0 flex-col overflow-hidden md:flex"
            >
              {renderRightPaneNode(() => setRightPaneOpen(false))}
            </aside>
          </>
        ) : null}
      </div>

      {/* Floating Text Selection Study Popover */}
      {textSelection && selectionPopoverPos ? (
        <div
          data-testid="pdf-selection-popover" onMouseDown={e=>e.preventDefault()}
          style={{
            left: selectionPopoverPos.left,
            top: selectionPopoverPos.top,
          }}
          className="fixed z-50 flex w-[min(430px,calc(100vw-32px))] max-h-[45dvh] overflow-auto max-sm:[&_button]:min-h-11 flex-wrap items-center gap-1 rounded-locus-md border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-2.5 py-1.5 text-[var(--text-primary)] shadow-2xl backdrop-blur-xl"
        >
          <button className="px-2 py-1 text-xs" onClick={()=>void sendSnippetToNote({text:textSelection.text,sourceTitle:focusedMaterial.title,pageNumber:textSelection.pageNumber})}>Send to Side Note</button>
          <button className="px-2 py-1 text-xs" onClick={()=>askLumiWithContext({prompt:'Explain this passage',sourceLabel:focusedMaterial.title+' · p.'+textSelection.pageNumber,code:textSelection.text})}>Ask LUMI</button>
          <button className="px-2 text-xs" onClick={()=>void studyAction('formulas')}>Formula</button>
          <button className="px-2 text-xs" onClick={()=>void studyAction('revision')}>Revise</button>
          {/* Highlight Color Dots */}
          <div className="flex items-center gap-1.5 pr-2 border-r border-[var(--border-subtle)]">
            {SELECTION_HIGHLIGHT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Highlight ${hex}`}
                onClick={() => handleHighlightSelection(hex)}
                style={{ backgroundColor: hex }}
                className="h-5 w-5 rounded-full border border-[var(--border-strong)] transition hover:scale-110"
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleCopySelection()}
            className="inline-flex h-8 items-center gap-1 rounded-locus-sm px-2 text-xs font-medium hover:bg-[var(--bg-surface-hover)]"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Copy</span>
          </button>

          <button
            type="button"
            data-testid="pdf-sel-ask-ai"
            onClick={handleAskAiSelection}
            className="locus-accent-btn inline-flex h-8 items-center gap-1 rounded-locus-sm px-2.5 text-xs font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            data-testid="pdf-sel-flashcard"
            onClick={() => void studyAction('flashcards')}
            className="inline-flex h-8 items-center gap-1 rounded-locus-sm px-2 text-xs font-medium hover:bg-[var(--bg-surface-hover)]"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Flashcard</span>
          </button>

          <button
            type="button"
            data-testid="pdf-sel-sticky"
            onClick={() => void studyAction('sticky')}
            className="inline-flex h-8 items-center gap-1 rounded-locus-sm px-2 text-xs font-medium hover:bg-[var(--bg-surface-hover)]"
          >
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sticky Wall</span>
          </button>

          <button
            type="button"
            data-testid="pdf-sel-notes"
            onClick={() => void handleSendSelectionToNotes()}
            className="inline-flex h-8 items-center gap-1 rounded-locus-sm px-2 text-xs font-medium hover:bg-[var(--bg-surface-hover)]"
          >
            <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Notes</span>
          </button>
        </div>
      ) : null}

      {(digest||ocr?.id===focusedMaterial.id)&&<div className="fixed inset-0 z-[100] flex justify-end bg-black/40" onClick={()=>{showDigest(false);showOcr(null)}}>
        <section role="dialog" aria-label={digest?'Study digest':'OCR Page'} className="flex h-full w-full max-w-md flex-col gap-4 bg-[var(--bg-surface)] p-5 text-sm text-[var(--text-primary)] shadow-2xl [&_button]:min-h-11 [&_button]:rounded-locus-sm [&_button]:bg-[var(--accent-soft)] [&_button]:px-3" onClick={e=>e.stopPropagation()}>
          <div className="flex items-center justify-between"><strong>{digest?'Export Highlights to Note':'Recognized text · p. '+ocr?.page}</strong><button onClick={()=>{showDigest(false);showOcr(null)}}>Close</button></div>
          {digest?<><p>{cleanFocusedTitle} · Highlights, notes and bookmarks in page order</p><button onClick={()=>void exportDigest(true)}>Save to Library</button><button onClick={()=>void exportDigest(false)}>Download .md</button></>:ocr&&<>
            <textarea className="min-h-0 flex-1 resize-none bg-transparent leading-6 focus:outline-none" aria-label="OCR text" value={ocr.text} onChange={e=>showOcr({...ocr,text:e.target.value})}/>
            <button onClick={()=>void navigator.clipboard.writeText(ocr.text).then(()=>pushSmartToast('Copied text')).catch(()=>pushSmartToast('Clipboard unavailable','info'))}>Copy All</button>
            <button onClick={async()=>{await ensureAndAppendNote(ocr.text+' [p. '+ocr.page+']');showOcr(null);openRightStudyPanel('notes')}}>Append to Split Note</button>
            <button onClick={()=>askAi(ocr.text,ocr.page)}>Ask AI</button></>}
        </section></div>}

      {/* Area Snip Action Card Modal / Popover */}
      {snipPreview ? (
        <div
          role="dialog"
          aria-label="Snip actions"
          data-testid="pdf-snip-popover"
          className="fixed right-4 bottom-20 z-50 w-72 max-w-[calc(100vw-24px)] overflow-hidden rounded-locus-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Page {snipPreview.pageNumber} Snip
            </span>
            <button
              type="button"
              onClick={() => setSnipPreview(null)}
              aria-label="Discard snip"
              className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <img
            src={snipPreview.dataUrl}
            alt={`Snip from page ${snipPreview.pageNumber}`}
            className="mb-2.5 max-h-36 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-white object-contain"
          />
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              data-testid="pdf-snip-ask-ai"
              onClick={() => {
                setIncomingAiSnippet({
                  id: `snip-${Date.now().toString(36)}`,
                  pageNumber: snipPreview.pageNumber,
                  imageDataUrl: snipPreview.dataUrl,
                  label: `Page ${snipPreview.pageNumber} Snip`,
                });
                setSnipPreview(null);
                openRightStudyPanel('ai');
              }}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-locus-sm bg-[var(--accent-primary)] px-3 text-xs font-semibold text-white hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ask AI to Explain</span>
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="pdf-snip-save-notes"
                onClick={() => {
                  void ensureAndAppendNote(
                    `- Captured diagram/equation snip on [p. ${snipPreview.pageNumber}] (${snipPreview.width}×${snipPreview.height})`,
                  );
                  setSnipPreview(null);
                  showToast('Saved snip reference to Notes.');
                  openRightStudyPanel('notes');
                }}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)]"
              >
                <Check className="h-3.5 w-3.5 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400" aria-hidden="true" />
                <span>Save to Notes</span>
              </button>

              <button
                type="button"
                data-testid="pdf-snip-download"
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = snipPreview.dataUrl;
                  a.download = `${cleanFocusedTitle}-p${snipPreview.pageNumber}-snip.png`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  setSnipPreview(null);
                }}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Mobile BottomSheet for Left Sidebar (Pages / Outline / Bookmarks) */}
      <BottomSheet
        open={mobileLeftSheetOpen}
        onClose={() => setMobileLeftSheetOpen(false)}
        title="Pages & Outline"
        description="Browse thumbnails, table of contents, highlights, and bookmarks."
      >
        <div className="h-[62dvh]">
          <PdfSidebar
            pdfDoc={activePdfDoc}
            numPages={numPages}
            currentPage={currentPage}
            outline={activeOutline}
            bookmarks={focusedBookmarks}
            getPageAnnotation={(p) =>
              focusedMaterial
                ? getPageAnnotation(focusedMaterial.id, p)
                : { strokes: [], highlights: [], comments: [] }
            }
            onJumpToPage={(p) => {
              jumpTo(p);
              setMobileLeftSheetOpen(false);
            }}
            onToggleBookmark={(p) => {
              if (focusedMaterial) toggleBookmark(focusedMaterial.id, p);
            }}
          />
        </div>
      </BottomSheet>

      {/* Mobile Swipe-Up BottomSheet for Notes & AI Tutor */}
      <BottomSheet
        open={mobileRightSheetOpen}
        onClose={() => setMobileRightSheetOpen(false)}
        title={`Page ${currentPage} Study Companion`}
        description="Notes, sticky comments, and AI Tutor."
      >
        <div className="h-[68dvh]">
          {renderRightPaneNode(() => setMobileRightSheetOpen(false))}
        </div>
      </BottomSheet>
    </div>
  );
}
