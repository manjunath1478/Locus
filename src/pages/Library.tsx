import {FolderBranch} from '@/components/library/FolderBranch';
import { isLiveMaterial } from '@/lib/noteStudioUtils';
import { useOrganizer } from '@/hooks/useOrganizer';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { SectionErrorBoundary } from '@/components/ui/SectionErrorBoundary';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  Archive,
  ArrowLeft,
  Camera,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CloudDownload,
  CloudOff,
  Columns2,
  Download,
  FileAudio,
  FileImage,
  FilePlus2,
  FileText,
  FileVideo,
  Folder as FolderIcon,
  FolderInput,
  FolderPlus,
  ImagePlus,
  Layers,
  LayoutGrid,
  List as ListIcon,
  Mic,
  Palette,
  Pencil,
  PenTool,
  PictureInPicture2,
  Pin,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { NoteCard } from '@/components/library/NoteCard';
import { saveCompressedNoteImage } from '@/components/library/NoteLocalMedia';
import { AudioLectureTranscriberModal } from '@/components/audio/AudioLectureTranscriberModal';
import { VideoFolderGallery } from '@/components/library/VideoFolderGallery';
import { AudioPlayer } from '@/components/notes/AudioPlayer';
import { CardGridSkeleton, ListRowsSkeleton } from '@/components/ui/Skeleton';

const LazyNoteEditor = lazy(() =>
  import('@/components/library/NoteEditor').then((m) => ({
    default: m.NoteEditor,
  })),
);
const LazyPdfStudio = lazy(() =>
  import('@/components/pdf/PdfStudio').then((m) => ({
    default: m.PdfStudio,
  })),
);

function WorkspaceSkeleton() {
  return (
    <div className="space-y-4 p-2">
      <ListRowsSkeleton count={2} />
      <CardGridSkeleton count={3} aspect="aspect-[4/3]" />
    </div>
  );
}
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FlowButton } from '@/components/ui/FlowButton';
import { AppleDisclosure, AppleDropdown, AppleSegmentedControl } from '@/components/ui/apple';
import { AIToolsTriggerButton } from '@/components/ai-drawer';
import { GlassCard } from '@/components/ui/GlassCard';
import { HeaderOverflowMenu } from '@/components/ui/HeaderOverflowMenu';
import { SmartModuleEmptyState } from '@/components/ui/ImportExportActions';
import { NewActionDropdown } from '@/components/ui/NewActionDropdown';
import {
  SmartAiImportModal,
  type SmartImportCommitPayload,
} from '@/components/ui/SmartAiImportModal';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import { groupScreenshotsByFolder } from '@/features/video-screenshots/screenshotUtils';
import {
  extractAllNoteTags,
  injectNoteMetaHeader,
  matchesNoteQuery,
  parseNoteMeta,
  createDefaultNoteMeta,
} from '@/lib/noteStudioUtils';
import { formatBytes, groupCrossWorkspaceMaterials, validateUploadFile } from '@/lib/pdfUtils';
import { cn } from '@/lib/utils';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePdfWorkbenchStore } from '@/stores/usePdfWorkbenchStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useVideoScreenshotsStore } from '@/stores/useVideoScreenshotsStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { EASE_SCREENPLAY, SPRING_PILL } from '@/theme/motion';
import { playThemeSfx } from '@/theme/sfx';
import type { Folder, Material } from '@/types/database';
import { exportMarkdownBundle } from '@/utils/smartImportParser';

type LibraryCategoryTab = 'all' | 'notes' | 'pdfs' | 'video-snaps' | 'folders';

const FOLDER_COLOR_SWATCHES = [
  '#8B5CF6',
  '#38BDF8',
  '#34D399',
  '#FBBF24',
  '#FB7185',
  '#F97316',
  '#94A3B8',
] as const;

const KNOWN_SAMPLE_PAGE_COUNTS: Record<string, number> = {
  'mat-linear-algebra-notes': 5,
  'mat-nn-slides': 3,
  'mat-dsa-cheatsheet': 3,
};

function MaterialTypeIcon({
  type,
  className = 'h-4 w-4',
}: {
  type: Material['file_type'];
  className?: string;
}) {
  switch (type) {
    case 'pdf':
      return <FileText className={cn(className, 'text-rose-400')} aria-hidden="true" />;
    case 'image':
      return <FileImage className={cn(className, 'text-sky-400')} aria-hidden="true" />;
    case 'audio':
      return <FileAudio className={cn(className, 'text-emerald-400')} aria-hidden="true" />;
    case 'video':
      return <FileVideo className={cn(className, 'text-violet-400')} aria-hidden="true" />;
    case 'note':
    default:
      return <Sparkles className={cn(className, 'text-amber-400')} aria-hidden="true" />;
  }
}

function MediaPreviewPanel({ material, onBack }: { material: Material; onBack: () => void }) {
  const resolveMaterialMediaUrl = useLibraryStore((s) => s.resolveMaterialMediaUrl);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void resolveMaterialMediaUrl(material).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [material, resolveMaterialMediaUrl]);

  return (
    <GlassCard className="mx-auto max-w-4xl">
      <div className="mb-4 flex items-center gap-3 border-b border-[var(--border-subtle)] pb-3">
        <FlowButton
          variant="ghost"
          size="sm"
          onClick={onBack}
          aria-label="Back to Library"
          className="h-10 w-10 min-w-[44px]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </FlowButton>
        <div className="min-w-0">
          <h1 className="truncate font-display text-lg font-semibold text-[var(--text-primary)]">
            {material.title}
          </h1>
          <p className="font-mono text-[11px] text-[var(--text-muted)]">
            {material.file_type.toUpperCase()} · {formatBytes(material.file_size_bytes)}
          </p>
        </div>
      </div>

      {!url ? (
        <p className="py-12 text-center text-sm text-[var(--text-muted)]">
          Preview is available once this file finishes syncing.
        </p>
      ) : material.file_type === 'image' ? (
        <img
          src={url}
          alt={material.title}
          className="mx-auto max-h-[68dvh] rounded-locus-md object-contain"
        />
      ) : material.file_type === 'audio' ? (
        <div className="py-6">
          <AudioPlayer
            url={url}
            title={material.title}
            subtitle={`Audio Note · ${formatBytes(material.file_size_bytes)}`}
          />
        </div>
      ) : (
        <video
          controls
          src={url}
          className="mx-auto max-h-[68dvh] w-full rounded-locus-md bg-black"
        />
      )}
    </GlassCard>
  );
}

/**
 * Craft-style visual folder card displaying a thumbnail preview of the latest captured lecture slide.
 */
function LectureFolderPreviewCard({
  videoId,
  folderName,
  batchName,
  slideCount,
  pinnedCount,
  previewBlob,
  onOpen,
}: {
  videoId: string;
  folderName: string;
  batchName: string;
  slideCount: number;
  pinnedCount: number;
  previewBlob: Blob | undefined;
  onOpen: () => void;
}) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!previewBlob) {
      setThumbUrl(null);
      return;
    }
    const url = URL.createObjectURL(previewBlob);
    setThumbUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [previewBlob]);

  return (
    <GlassCard
      padding="none"
      data-testid={`lecture-folder-card-${videoId}`}
      className="group overflow-hidden transition hover:border-[var(--border-strong)]"
    >
      <FlowButton
        variant="ghost"
        onClick={onOpen}
        className="flex w-full flex-col text-left px-3 py-2"
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-pill-track)]">
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={folderName}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
              <Camera className="h-6 w-6 opacity-50" aria-hidden="true" />
            </div>
          )}
          <span className="absolute right-2 bottom-2 rounded-full bg-black/75 px-2 py-0.5 font-mono text-[10px] font-medium text-white backdrop-blur-md">
            {slideCount} {slideCount === 1 ? 'frame' : 'frames'}
          </span>
        </div>
        <div className="p-3">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {folderName}
          </p>
          <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
            {batchName}
            {pinnedCount > 0 ? ` · ${pinnedCount} pinned` : ''}
          </p>
        </div>
      </FlowButton>
    </GlassCard>
  );
}

export interface LibraryPageProps {
  embeddedMaterialId?: string;
  embeddedPage?: number;
}

export default function LibraryPage({
  embeddedMaterialId,
  embeddedPage,
}: LibraryPageProps = {}) {
  const navigate = useNavigate();
  const { isEmbeddedInStudyPanel } = useStudySidePanelBridge();
  const search = useSearch({ strict: false }) as {
    materialId?: string;
    doc?: string;
    page?: number;
  };
  const requestedMaterialId = search.materialId ?? search.doc;
  const [embeddedPageState, setEmbeddedPageState] = useState<number | undefined>(embeddedPage);

  const foldersById = useLibraryStore((s) => s.foldersById);
  const folderOrder = useLibraryStore((s) => s.folderOrder);
  const materialsById = useLibraryStore((s) => s.materialsById);
  const materialOrder = useLibraryStore((s) => s.materialOrder);
  const activeMaterialId = useLibraryStore((s) => s.activeMaterialId);
  const activeFolderId = useLibraryStore((s) => s.activeFolderId);
  const showOtherWorkspaces = useLibraryStore((s) => s.showOtherWorkspaces);
  const syncStatus = useLibraryStore((s) => s.syncStatus);
  const syncError = useLibraryStore((s) => s.syncError);
  const retrySync = useLibraryStore((s) => s.retrySync);

  const setActiveMaterialId = useLibraryStore((s) => s.setActiveMaterialId);
  const setActiveFolderId = useLibraryStore((s) => s.setActiveFolderId);
  const toggleShowOtherWorkspaces = useLibraryStore((s) => s.toggleShowOtherWorkspaces);
  const createFolder = useLibraryStore((s) => s.createFolder);
  const renameFolder = useLibraryStore((s) => s.renameFolder);
  const updateFolderColor = useLibraryStore((s) => s.updateFolderColor);
  const deleteFolder = useLibraryStore((s) => s.deleteFolder);
  const moveMaterialToFolder = useLibraryStore((s) => s.moveMaterialToFolder);
  const createMarkdownNote = useLibraryStore((s) => s.createMarkdownNote);
  const updateMarkdownNote = useLibraryStore((s) => s.updateMarkdownNote);
  const importMarkdownNotes = useLibraryStore((s) => s.importMarkdownNotes);
  const uploadMaterialFile = useLibraryStore((s) => s.uploadMaterialFile);
  const deleteMaterial = useLibraryStore((s) => s.deleteMaterial);
  const pinMaterialToWorkspace = useLibraryStore((s) => s.pinMaterialToWorkspace);
  const toggleOfflinePin = useLibraryStore((s) => s.toggleOfflinePin);
  const togglePinNote = useLibraryStore((s) => s.togglePinNote);
  const toggleArchiveNote = useLibraryStore((s) => s.toggleArchiveNote);
  const trashNote = useLibraryStore((s) => s.trashNote);
  const restoreNote = useLibraryStore((s) => s.restoreNote);
  const permanentlyDeleteNote = useLibraryStore((s) => s.permanentlyDeleteNote);
  const toggleNoteCardChecklistItem = useLibraryStore((s) => s.toggleNoteCardChecklistItem);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const setActiveWorkspaceId = useWorkspaceStore((s) => s.setActiveWorkspace);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const allScreenshots = useVideoScreenshotsStore((s) => s.screenshots);
  const ensureVideoLibraryFolder = useVideoScreenshotsStore((s) => s.ensureVideoLibraryFolder);

  const [activeCategory, setActiveCategory] = useState<LibraryCategoryTab>('all');
  const [sortOrder, setSortOrder] = useState('recent');
  const [query, setQuery] = useState('');
  const [noteViewMode, setNoteViewMode] = useState<'grid' | 'list'>(() => {
    try {
      const saved = localStorage.getItem('locus_notes_view_mode');
      return saved === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [noteScope, setNoteScope] = useState<'active' | 'archive' | 'trash'>('active');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [quickDraft, setQuickDraft] = useState('');
  const organizer = useOrganizer(quickDraft);
  const [pendingEditorAction, setPendingEditorAction] = useState<
    'sketch' | 'image' | 'voice' | null
  >(null);
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [folderNameDraft, setFolderNameDraft] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [colorPickerFolderId, setColorPickerFolderId] = useState<string | null>(null);
  const [movingMaterial, setMovingMaterial] = useState<Material | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pinFlashId, setPinFlashId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [audioTranscriberOpen, setAudioTranscriberOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const quickImageInputRef = useRef<HTMLInputElement | null>(null);

  const pdfTabs = usePdfWorkbenchStore((s) => s.tabs);
  const openPdfTab = usePdfWorkbenchStore((s) => s.openTab);
  const openPdfSplitWith = usePdfWorkbenchStore((s) => s.openSplitWith);
  const popOutPdf = usePdfWorkbenchStore((s) => s.popOutPdf);
  const immersiveHidden = usePdfWorkbenchStore((s) => s.immersiveHidden);
  const setImmersiveHidden = usePdfWorkbenchStore((s) => s.setImmersiveHidden);

  const searchTargetExists = Boolean(requestedMaterialId && materialsById[requestedMaterialId]);

  // Sync embedded deep-link target when passed from Study Mode Side Panel
  useEffect(() => {
    if (!isEmbeddedInStudyPanel) return;
    if (embeddedMaterialId && materialsById[embeddedMaterialId]) {
      setActiveMaterialId(embeddedMaterialId);
      setEmbeddedPageState(embeddedPage);
    }
  }, [
    embeddedMaterialId,
    embeddedPage,
    isEmbeddedInStudyPanel,
    materialsById,
    setActiveMaterialId,
  ]);

  // Sync deep-link ?materialId=$id&page=$page into activeMaterialId
  useEffect(() => {
    if (isEmbeddedInStudyPanel) return;
    if (requestedMaterialId && searchTargetExists) {
      if (activeMaterialId !== requestedMaterialId) {
        setActiveMaterialId(requestedMaterialId);
      }
    } else if (!requestedMaterialId && activeMaterialId) {
      // Allow direct URL navigation back to /library to close viewer
      setImmersiveHidden(false);
      setActiveMaterialId(null);
    }
    // Intentionally sync on URL search or hydration readiness
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedMaterialId, searchTargetExists, isEmbeddedInStudyPanel]);

  const workspacesById = workspaces;
  const firstWorkspaceId = workspaceOrder[0] ?? null;

  const activeWorkspace = workspacesById[activeWorkspaceId] ?? null;

  const allFolders = useMemo(
    () => folderOrder.map((id) => foldersById[id]).filter((f): f is Folder => Boolean(f)),
    [folderOrder, foldersById],
  );

  const allMaterials = useMemo(
    () =>
      materialOrder
        .map((id) => materialsById[id])
        .filter((m): m is Material => Boolean(m))
        .sort((a, b) =>
          sortOrder === 'title'
            ? a.title.localeCompare(b.title)
            : b.updated_at.localeCompare(a.updated_at),
        ),
    [materialOrder, materialsById, sortOrder],
  );

  // Active Workspace First: ONLY folders & materials scoped to activeWorkspaceId
  const activeFolders = useMemo(() => {
    if (activeWorkspaceId === 'all') return allFolders;
    return allFolders.filter((f) => f.workspace_ids.includes(activeWorkspaceId));
  }, [allFolders, activeWorkspaceId]);

  const visibleChildFolders = useMemo(() => {
    const folders = activeFolders.filter(
      (f) =>
        f.parent_id === activeFolderId &&
        f.name.toLowerCase().includes(query.trim().toLowerCase()),
    );
    return sortOrder === 'title'
      ? folders.sort((a, b) => a.name.localeCompare(b.name))
      : folders;
  }, [activeFolders, activeFolderId, query, sortOrder]);

  // Breadcrumb path for nested folders
  const folderBreadcrumbs = useMemo(() => {
    const trail: Folder[] = [];
    let cursor = activeFolderId ? foldersById[activeFolderId] : undefined;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      trail.unshift(cursor);
      cursor = cursor.parent_id ? foldersById[cursor.parent_id] : undefined;
    }
    return trail;
  }, [activeFolderId, foldersById]);

  const activeMaterials = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allMaterials.filter((m) => {
      const inWs = activeWorkspaceId === 'all' || m.workspace_ids.includes(activeWorkspaceId);
      if (!inWs) return false;
      if (activeFolderId && m.folder_id !== activeFolderId) return false;
      if (m.file_type === 'note') {
        return isLiveMaterial(m) && (!q || matchesNoteQuery(m, q));
      }
      if (q && !m.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allMaterials, activeWorkspaceId, activeFolderId, query]);

  const workspaceNotesAll = useMemo(
    () =>
      allMaterials.filter((m) => {
        if (m.file_type !== 'note') return false;
        const inWs = activeWorkspaceId === 'all' || m.workspace_ids.includes(activeWorkspaceId);
        if (!inWs) return false;
        if (activeFolderId && m.folder_id !== activeFolderId) return false;
        return true;
      }),
    [allMaterials, activeWorkspaceId, activeFolderId],
  );

  const noteScopeCounts = useMemo(() => {
    let activeCount = 0;
    let archiveCount = 0;
    let trashCount = 0;
    for (const note of workspaceNotesAll) {
      const meta = parseNoteMeta(note.content_md);
      if (meta.trashedAt) trashCount += 1;
      else if (meta.isArchived) archiveCount += 1;
      else activeCount += 1;
    }
    return { activeCount, archiveCount, trashCount };
  }, [workspaceNotesAll]);

  const notesInCurrentScope = useMemo(() => {
    return workspaceNotesAll.filter((note) => {
      const meta = parseNoteMeta(note.content_md);
      if (noteScope === 'trash') return Boolean(meta.trashedAt);
      if (noteScope === 'archive') return !meta.trashedAt && meta.isArchived;
      return !meta.trashedAt && !meta.isArchived;
    });
  }, [workspaceNotesAll, noteScope]);

  const availableTags = useMemo(
    () => extractAllNoteTags(notesInCurrentScope),
    [notesInCurrentScope],
  );

  useEffect(() => {
    if (selectedTag && !availableTags.includes(selectedTag)) {
      setSelectedTag(null);
    }
  }, [selectedTag, availableTags]);

  const filteredNotes = useMemo(() => {
    const q = query.trim();
    return notesInCurrentScope.filter((note) => {
      if (selectedTag) {
        const meta = parseNoteMeta(note.content_md);
        if (!meta.tags.includes(selectedTag)) return false;
      }
      if (q && !matchesNoteQuery(note, q)) return false;
      return true;
    });
  }, [notesInCurrentScope, selectedTag, query]);

  const { pinnedNotes, otherNotes } = useMemo(() => {
    const pinned: Material[] = [];
    const others: Material[] = [];
    for (const note of filteredNotes) {
      const meta = parseNoteMeta(note.content_md);
      if (meta.isPinned) pinned.push(note);
      else others.push(note);
    }
    return { pinnedNotes: pinned, otherNotes: others };
  }, [filteredNotes]);

  const activeWorkspaceFiles = useMemo(
    () => activeMaterials.filter((m) => m.file_type !== 'note'),
    [activeMaterials],
  );

  const activeWorkspacePdfs = useMemo(
    () =>
      allMaterials.filter(
        (m) =>
          m.title.toLowerCase().includes(query.trim().toLowerCase()) &&
          m.file_type === 'pdf' &&
          (activeWorkspaceId === 'all' || m.workspace_ids.includes(activeWorkspaceId)),
      ),
    [allMaterials, activeWorkspaceId, query],
  );

  const folderItemStatsById = useMemo(() => {
    const childCounts = new Map<string, number>();
    for (const f of activeFolders) {
      if (f.parent_id) {
        childCounts.set(f.parent_id, (childCounts.get(f.parent_id) ?? 0) + 1);
      }
    }
    const matCounts = new Map<string, number>();
    for (const m of allMaterials) {
      if (!m.folder_id) continue;
      if (m.file_type === 'note' && parseNoteMeta(m.content_md).trashedAt) continue;
      matCounts.set(m.folder_id, (matCounts.get(m.folder_id) ?? 0) + 1);
    }
    const snapCounts = new Map<string, number>();
    for (const s of allScreenshots) {
      const key = s.folderName.trim().toLowerCase();
      snapCounts.set(key, (snapCounts.get(key) ?? 0) + 1);
    }

    const map: Record<
      string,
      { itemCount: number; workspaceName: string | null; workspaceColor: string | null }
    > = {};
    for (const folder of activeFolders) {
      const childCount = childCounts.get(folder.id) ?? 0;
      const matCount = matCounts.get(folder.id) ?? 0;
      const snapCount = snapCounts.get(folder.name.trim().toLowerCase()) ?? 0;
      const ws = folder.workspace_ids.map((id) => workspacesById[id]).find(Boolean) ?? null;
      map[folder.id] = {
        itemCount: childCount + matCount + snapCount,
        workspaceName: ws?.name ?? null,
        workspaceColor: ws?.badge_color ?? null,
      };
    }
    return map;
  }, [activeFolders, allMaterials, allScreenshots, workspacesById]);

  const activeFolder = activeFolderId ? (foldersById[activeFolderId] ?? null) : null;

  const groupedLectureFolders = useMemo(() => {
    const groups = groupScreenshotsByFolder(allScreenshots);
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) => g.folderName.toLowerCase().includes(q) || g.batchName.toLowerCase().includes(q),
    );
  }, [allScreenshots, query]);

  const activeFolderScreenshots = useMemo(() => {
    if (!activeFolder) return [];
    const targetName = activeFolder.name.trim().toLowerCase();
    return allScreenshots.filter((s) => s.folderName.trim().toLowerCase() === targetName);
  }, [activeFolder, allScreenshots]);

  const activeFolderRelatedNotes = useMemo(
    () =>
      activeMaterials
        .filter((m) => m.file_type === 'note')
        .map((m) => ({
          title: m.title,
          contentMd: m.content_md ?? '',
          createdAt: m.created_at,
        })),
    [activeMaterials],
  );

  const handleOpenLectureSnapshotFolder = async (folderName: string, workspaceId: string) => {
    const existing = allFolders.find(
      (f) => f.name.trim().toLowerCase() === folderName.trim().toLowerCase(),
    );
    if (existing) {
      setActiveFolderId(existing.id);
      return;
    }
    const created = await ensureVideoLibraryFolder({
      videoTitle: folderName,
      workspaceIds:
        activeWorkspaceId !== 'all'
          ? [activeWorkspaceId]
          : [workspaceId || firstWorkspaceId || 'ws-exam'],
    });
    if (created) {
      setActiveFolderId(created.id);
    }
  };

  // Other Workspaces' Notes & PDFs grouped by workspace badge
  const crossWorkspaceGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? allMaterials.filter((m) => m.title.toLowerCase().includes(q))
      : allMaterials;
    return groupCrossWorkspaceMaterials(filtered, workspacesById, activeWorkspaceId);
  }, [allMaterials, workspacesById, activeWorkspaceId, query]);

  const otherWorkspacesCount = useMemo(
    () => crossWorkspaceGroups.reduce((acc, g) => acc + g.materials.length, 0),
    [crossWorkspaceGroups],
  );

  const openMaterial = (material: Material, page?: number) => {
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    setActiveMaterialId(material.id);
    if (isEmbeddedInStudyPanel) {
      setEmbeddedPageState(page ?? (material.file_type === 'pdf' ? 1 : undefined));
      return;
    }
    void navigate({
      to: '/library',
      search: {
        materialId: material.id,
        page: page ?? (material.file_type === 'pdf' ? 1 : undefined),
      },
    });
  };

  const closeMaterial = () => {
    setActiveMaterialId(null);
    setEmbeddedPageState(undefined);
    if (isEmbeddedInStudyPanel) return;
    void navigate({ to: '/library', search: {} });
  };

  const resolveActiveWorkspaceIds = () =>
    activeWorkspaceId !== 'all'
      ? [activeWorkspaceId]
      : firstWorkspaceId
        ? [firstWorkspaceId]
        : [];

  const handleSetViewMode = (mode: 'grid' | 'list') => {
    setNoteViewMode(mode);
    try {
      localStorage.setItem('locus_notes_view_mode', mode);
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleCreateNote = async (preset?: {
    workspaceId?: string;
    title?: string;
    contentMd?: string;
    initialAction?: 'sketch' | 'image' | 'voice' | null;
    openImmediately?: boolean;
    meta?: Parameters<typeof createMarkdownNote>[0]['meta'];
  }) => {
    const note = await createMarkdownNote({
      title: preset?.title ?? `Study Note — ${new Date().toLocaleDateString()}`,
      folderId: activeFolderId,
      workspaceIds: preset?.workspaceId ? [preset.workspaceId] : resolveActiveWorkspaceIds(),
      contentMd:
        preset?.contentMd ??
        '# Study Note\n\n- Key definition or theorem\n- Worked example\n\n> Exam Checkpoint: Revisit before test day.',
      meta: preset?.meta,
      openImmediately: preset?.openImmediately ?? true,
    });
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    if (preset?.initialAction) {
      setPendingEditorAction(preset.initialAction);
    }
    if (preset?.openImmediately !== false) {
      openMaterial(note);
    }
    return note;
  };

  const handleQuickCaptureSubmit = async () => {
    const trimmed = quickDraft.trim();
    if (!trimmed) {
      await handleCreateNote();
      return;
    }
    const extractedTags = Array.from(
      new Set((trimmed.match(/#[A-Za-z][A-Za-z0-9_-]{0,23}/g) ?? []).map((t) => t)),
    );
    if (organizer.choice)
      extractedTags.push(organizer.choice.notes, '#' + organizer.choice.priority);
    const lines = trimmed.split('\n');
    const firstLine = lines[0]?.trim() || 'Quick Note';
    const noteTitle = firstLine.length > 68 ? `${firstLine.slice(0, 65)}...` : firstLine;
    setQuickDraft('');
    await handleCreateNote({
      title: noteTitle,
      contentMd: trimmed,
      workspaceId: organizer.choice?.workspaceId,
      meta: extractedTags.length > 0 ? { tags: extractedTags } : undefined,
      openImmediately: false,
    });
    pushSmartToast('Quick note saved to board', 'success');
  };

  const handleQuickChecklist = async () => {
    await handleCreateNote({
      title: `Checklist — ${new Date().toLocaleDateString()}`,
      contentMd: '- [ ] First study task\n- [ ] Review key formulas\n',
    });
  };

  const handleQuickSketch = async () => {
    await handleCreateNote({
      title: `Sketch Note — ${new Date().toLocaleDateString()}`,
      contentMd: '',
      initialAction: 'sketch',
    });
  };

  const handleQuickVoice = async () => {
    await handleCreateNote({
      title: `Voice Note — ${new Date().toLocaleDateString()}`,
      contentMd: '',
      initialAction: 'voice',
    });
  };

  const handleQuickImageCapture = async (file: File | undefined) => {
    if (!file) return;
    const baseName = file.name.replace(/\.[^/.]+$/, '').trim();
    const note = await handleCreateNote({
      title: baseName || `Image Note — ${new Date().toLocaleDateString()}`,
      contentMd: '',
      openImmediately: false,
    });
    try {
      const saved = await saveCompressedNoteImage(note.id, file, 'image', baseName);
      const nextMd = injectNoteMetaHeader(
        createDefaultNoteMeta({ mediaIds: [saved.id] }),
        `<!-- locus-media:image:${saved.id}|${encodeURIComponent(baseName)} -->\n`,
      );
      await updateMarkdownNote(note.id, { contentMd: nextMd });
      openMaterial({ ...note, content_md: nextMd });
      pushSmartToast('Image compressed and added to note', 'success');
    } catch {
      openMaterial(note);
      pushSmartToast('Note created; could not process image', 'info');
    }
  };

  const handleEmptyTrash = () => {
    const trashed = workspaceNotesAll.filter((n) =>
      Boolean(parseNoteMeta(n.content_md).trashedAt),
    );
    if (trashed.length === 0) return;
    requestDelete({
      title: 'Empty Trash?',
      description: `Permanently delete ${trashed.length} ${trashed.length === 1 ? 'note' : 'notes'} from Trash? This cannot be undone.`,
      confirmLabel: 'Empty Trash',
      onConfirm: async () => {
        for (const note of trashed) {
          await permanentlyDeleteNote(note.id);
        }
        pushSmartToast(`Permanently deleted ${trashed.length} notes`, 'info');
      },
    });
  };

  const handleCreateFolder = async () => {
    if (!folderNameDraft.trim()) return;
    const wsIds =
      activeWorkspaceId !== 'all'
        ? [activeWorkspaceId]
        : firstWorkspaceId
          ? [firstWorkspaceId]
          : [];
    await createFolder({
      name: folderNameDraft.trim(),
      parentId: activeFolderId,
      workspaceIds: wsIds,
      color: activeWorkspace?.badge_color ?? '#8B5CF6',
    });
    setFolderNameDraft('');
    setNewFolderOpen(false);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    const check = validateUploadFile(file);
    if (!check.ok) {
      setUploadError(check.error);
      return;
    }
    const wsIds =
      activeWorkspaceId !== 'all'
        ? [activeWorkspaceId]
        : firstWorkspaceId
          ? [firstWorkspaceId]
          : [];
    const res = await uploadMaterialFile({
      file,
      folderId: activeFolderId,
      workspaceIds: wsIds,
    });
    if (res.error) {
      setUploadError(res.error);
      return;
    }
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    if (res.material) {
      openMaterial(res.material);
    }
  };

  const handlePinToCurrent = async (materialId: string) => {
    if (activeWorkspaceId === 'all') return;
    setPinFlashId(materialId);
    await pinMaterialToWorkspace(materialId, activeWorkspaceId);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    window.setTimeout(() => setPinFlashId(null), 700);
  };

  const handleCommitImport = async ({
    data: parsed,
    selectedIndices,
    targetWorkspaceId,
    mode,
  }: SmartImportCommitPayload) => {
    if (parsed.moduleId !== 'notes') return;
    const picked = selectedIndices
      .map((i) => parsed.items[i])
      .filter((n): n is NonNullable<typeof n> => Boolean(n));
    if (picked.length === 0) return;
    await importMarkdownNotes(targetWorkspaceId, activeFolderId, picked, mode);
  };

  const handleExportNotes = () => {
    const mdNotes = activeMaterials
      .filter((m) => m.file_type === 'note')
      .map((m) => ({
        title: m.title,
        contentMd: m.content_md ?? `# ${m.title}\n`,
      }));
    return exportMarkdownBundle(activeWorkspace?.name ?? 'all-workspaces', mdNotes);
  };

  // Active Material View (PDF Studio, Markdown NoteEditor, or Media Preview)
  const effectiveMaterialId = isEmbeddedInStudyPanel
    ? activeMaterialId
    : (requestedMaterialId ?? activeMaterialId);
  const activeMaterial = effectiveMaterialId
    ? (materialsById[effectiveMaterialId] ?? null)
    : null;

  if (activeMaterial) {
    const isPdfImmersive = activeMaterial.file_type === 'pdf' && immersiveHidden;
    return (
      <div
        className={
          isPdfImmersive
            ? 'w-full'
            : isEmbeddedInStudyPanel
              ? 'mx-auto w-full px-2.5 pt-3 pb-8'
              : 'workspace-page'
        }
      >
        {activeMaterial.file_type === 'pdf' ? (
          <SectionErrorBoundary sectionName="PDF Studio" onReset={closeMaterial}>
            <Suspense fallback={<WorkspaceSkeleton />}>
              <LazyPdfStudio
                materialId={activeMaterial.id}
                initialPage={isEmbeddedInStudyPanel ? embeddedPageState : search.page}
                onBack={() => {
                  setImmersiveHidden(false);
                  closeMaterial();
                }}
              />
            </Suspense>
          </SectionErrorBoundary>
        ) : activeMaterial.file_type === 'note' ? (
          <SectionErrorBoundary sectionName="Note Editor" onReset={closeMaterial}>
            <Suspense fallback={<WorkspaceSkeleton />}>
              <LazyNoteEditor
                material={activeMaterial}
                onBack={closeMaterial}
                initialAction={pendingEditorAction}
                onConsumeInitialAction={() => setPendingEditorAction(null)}
                onOpenAiImport={() => setImportOpen(true)}
              />
            </Suspense>
          </SectionErrorBoundary>
        ) : (
          <MediaPreviewPanel material={activeMaterial} onBack={closeMaterial} />
        )}

        <SmartAiImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          moduleId="notes"
          onCommitImport={handleCommitImport}
        />
      </div>
    );
  }

  const handleOpenSplitPdf = (mat: Material) => {
    const otherPdf =
      activeWorkspacePdfs.find((p) => p.id !== mat.id) ??
      allMaterials.find((m) => m.file_type === 'pdf' && m.id !== mat.id);
    if (!otherPdf) {
      pushSmartToast('Add another PDF to compare side-by-side in Split View.', 'info');
      openMaterial(mat);
      return;
    }
    openPdfTab({ materialId: mat.id, title: mat.title });
    openPdfSplitWith(otherPdf.id, otherPdf.title);
    openMaterial(mat);
  };

  const handlePopOutPdf = (mat: Material, currentPage: number, totalPages: number) => {
    popOutPdf({
      materialId: mat.id,
      title: mat.title,
      currentPage,
      numPages: totalPages,
    });
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    pushSmartToast(`Popped out "${mat.title}"`, 'success');
  };

  const handleMoveMaterial = async (materialId: string, targetFolderId: string | null) => {
    await moveMaterialToFolder(materialId, targetFolderId);
    setMovingMaterial(null);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    const destName = targetFolderId
      ? (foldersById[targetFolderId]?.name ?? 'Folder')
      : 'Library Root';
    pushSmartToast(`Moved to ${destName}`, 'success');
  };

  // Reusable Render Helpers for Strict Section Separation
  const renderFolderCardsGrid = (folders: Folder[], showWorkspaceMeta = true) => (
    <div className={cn('grid grid-cols-1 gap-3', !isEmbeddedInStudyPanel && 'resource-grid')}>
      {folders.map((folder) => {
        const isRenaming = renamingFolderId === folder.id;
        const isColorOpen = colorPickerFolderId === folder.id;
        const stats = folderItemStatsById[folder.id] ?? {
          itemCount: 0,
          workspaceName: null,
          workspaceColor: null,
        };
        return (
          <GlassCard
            key={folder.id}
            padding="sm"
            variant="elevated"
            data-testid={`folder-card-${folder.id}`}
            className="group relative flex items-center justify-between gap-2 rounded-locus-md transition hover:border-[var(--border-strong)]"
          >
            {isRenaming ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void renameFolder(folder.id, renameDraft);
                  setRenamingFolderId(null);
                }}
                className="flex flex-1 items-center gap-1.5"
              >
                <input
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setRenamingFolderId(null);
                    }
                  }}
                  autoFocus
                  className="h-8 min-w-0 flex-1 rounded-locus-sm border border-[var(--accent-primary)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)] focus:outline-none"
                />
                <FlowButton
                  type="submit"
                  variant="accent"
                  size="sm"
                >
                  Save
                </FlowButton>
                <button
                  type="button"
                  onClick={() => setRenamingFolderId(null)}
                  aria-label="Cancel folder rename"
                  className="rounded-locus-sm border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <FlowButton
                  variant="ghost"
                  onClick={() => {
                    setColorPickerFolderId(null);
                    setActiveFolderId(folder.id);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left px-2"
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-white/10"
                    style={{ backgroundColor: `${folder.color}22` }}
                  >
                    <FolderIcon
                      className="h-4 w-4"
                      style={{ color: folder.color }}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {folder.name}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-[var(--text-muted)]">
                      <span>
                        {stats.itemCount} {stats.itemCount === 1 ? 'item' : 'items'}
                      </span>
                      {showWorkspaceMeta && stats.workspaceName ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 truncate">
                            {stats.workspaceColor ? (
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: stats.workspaceColor }}
                              />
                            ) : null}
                            <span className="truncate">{stats.workspaceName}</span>
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>
                </FlowButton>

                <div className="flex shrink-0 items-center gap-0.5 opacity-85 transition group-hover:opacity-100">
                  <button
                    type="button"
                    aria-label={`Change color for ${folder.name}`}
                    data-testid={`folder-color-btn-${folder.id}`}
                    onClick={() =>
                      setColorPickerFolderId((cur) => (cur === folder.id ? null : folder.id))
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7"
                  >
                    <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Rename ${folder.name}`}
                    data-testid={`folder-rename-btn-${folder.id}`}
                    onClick={() => {
                      setColorPickerFolderId(null);
                      setRenamingFolderId(folder.id);
                      setRenameDraft(folder.name);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${folder.name}`}
                    data-testid={`folder-delete-btn-${folder.id}`}
                    onClick={() =>
                      requestDelete({
                        title: 'Delete folder?',
                        description: `Delete "${folder.name}"? Items inside will stay accessible in Library.`,
                        confirmLabel: 'Delete Folder',
                        onConfirm: () => deleteFolder(folder.id),
                      })
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400 sm:h-7 sm:w-7"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}

            {isColorOpen ? (
              <div
                data-testid={`folder-color-popover-${folder.id}`}
                className="locus-overlay-safe absolute right-2 bottom-full z-30 mb-1.5 flex items-center gap-1.5 rounded-locus-md p-1.5"
              >
                {FOLDER_COLOR_SWATCHES.map((swatch) => {
                  const active = folder.color.toLowerCase() === swatch.toLowerCase();
                  return (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={`Set folder color ${swatch}`}
                      onClick={() => {
                        setColorPickerFolderId(null);
                        void updateFolderColor(folder.id, swatch);
                      }}
                      className={cn(
                        'flex h-5 w-5 items-center justify-center rounded-full border border-white/60 transition hover:scale-110',
                        active && 'ring-2 ring-[var(--text-primary)]',
                      )}
                      style={{ backgroundColor: swatch }}
                    >
                      {active ? (
                        <Check className="h-3 w-3 text-white drop-shadow" aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </GlassCard>
        );
      })}
    </div>
  );

  const renderPdfCardsGrid = (files: Material[]) => (
    <div className={cn('grid grid-cols-1 gap-3.5', !isEmbeddedInStudyPanel && 'resource-grid')}>
      {files.map((mat) => {
        const isPdf = mat.file_type === 'pdf';
        const tab = isPdf ? pdfTabs.find((t) => t.materialId === mat.id) : undefined;
        const totalPages = Math.max(tab?.numPages ?? 1, KNOWN_SAMPLE_PAGE_COUNTS[mat.id] ?? 1);
        const currentPage = Math.min(totalPages, Math.max(1, tab?.currentPage ?? 1));
        const progressPct = isPdf
          ? tab
            ? Math.round((currentPage / totalPages) * 100)
            : 0
          : 0;

        return (
          <GlassCard
            key={mat.id}
            padding="sm"
            variant="elevated"
            data-testid={`material-card-${mat.id}`}
            className="flex flex-col justify-between gap-3 rounded-locus-md transition hover:border-[var(--border-strong)]"
          >
            <button
              type="button"
              onClick={() => openMaterial(mat)}
              className="flex items-start gap-3 text-left"
            >
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm bg-[var(--bg-pill-track)]">
                <MaterialTypeIcon type={mat.file_type} className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                  {mat.title}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  <span className="uppercase">{mat.file_type}</span>
                  {isPdf ? (
                    <>
                      <span>·</span>
                      <span>
                        {totalPages} {totalPages === 1 ? 'page' : 'pages'}
                      </span>
                    </>
                  ) : null}
                  <span>·</span>
                  <span>{formatBytes(mat.file_size_bytes)}</span>
                  {mat.is_offline_pinned ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400">
                      · Offline
                    </span>
                  ) : null}
                </div>

                {isPdf ? (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      <span>
                        {tab ? `Page ${currentPage} of ${totalPages}` : 'Not opened yet'}
                      </span>
                      <span>{progressPct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid={`open-material-${mat.id}`}
                  onClick={() => openMaterial(mat)}
                  className="inline-flex min-h-[34px] items-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
                >
                  {isPdf ? 'Open' : 'Preview'}
                </button>

                {isPdf && !isEmbeddedInStudyPanel ? (
                  <>
                    <button
                      type="button"
                      data-testid={`split-material-${mat.id}`}
                      onClick={() => handleOpenSplitPdf(mat)}
                      title="Open in Split View"
                      className="hidden min-h-[34px] items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] md:inline-flex"
                    >
                      <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Split View</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`popout-material-${mat.id}`}
                      onClick={() => handlePopOutPdf(mat, currentPage, totalPages)}
                      title="Pop Out Mini Window"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      <PictureInPicture2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Pop Out</span>
                    </button>
                  </>
                ) : null}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid={`move-material-${mat.id}`}
                  onClick={() => setMovingMaterial(mat)}
                  title="Move to folder"
                  aria-label={`Move ${mat.title} to folder`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                >
                  <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {isPdf ? (
                  <button
                    type="button"
                    onClick={() => void toggleOfflinePin(mat.id)}
                    title={
                      mat.is_offline_pinned ? 'Available offline' : 'Save for offline reading'
                    }
                    aria-label={
                      mat.is_offline_pinned
                        ? `Unpin ${mat.title} offline`
                        : `Pin ${mat.title} offline`
                    }
                    className={cn(
                      'inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border transition',
                      mat.is_offline_pinned
                        ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {mat.is_offline_pinned ? (
                      <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() =>
                    requestDelete({
                      title: 'Delete file?',
                      description: `Remove "${mat.title}" permanently from your Library?`,
                      confirmLabel: 'Delete File',
                      onConfirm: () => deleteMaterial(mat.id),
                    })
                  }
                  aria-label={`Delete ${mat.title}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-transparent text-[var(--text-muted)] transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400 sm:h-8 sm:w-8"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </GlassCard>
        );
      })}
    </div>
  );

  const renderNotesStudioSection = (showEmptyStateIfNone = false) => (
    <section aria-label="Notes studio" data-testid="notes-studio-section" className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            {activeFolder
              ? `${activeFolder.name} · Notes (${filteredNotes.length})`
              : `Notes Studio (${filteredNotes.length})`}
          </h2>
        </div>

        <AppleSegmentedControl<'grid' | 'list'>
          layoutId="library-notes-view-mode"
          ariaLabel="Notes layout view"
          size="sm"
          value={noteViewMode}
          onChange={(id) => handleSetViewMode(id)}
          items={[
            {
              id: 'grid',
              label: 'Grid',
              icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />,
              testId: 'notes-view-grid',
            },
            {
              id: 'list',
              label: 'List',
              icon: <ListIcon className="h-3.5 w-3.5" aria-hidden="true" />,
              testId: 'notes-view-list',
            },
          ]}
        />
      </div>

      {/* Horizontal #Tags Filter Bar (Collapsible AppleDisclosure) */}
      {availableTags.length > 0 ? (
        <div className="mb-4">
          <AppleDisclosure
            variant="pill"
            title="Tags & Labels"
            badge={selectedTag ?? availableTags.length}
            defaultOpen={Boolean(selectedTag)}
          >
            <div
              role="tablist"
              aria-label="Filter notes by label"
              className="flex max-w-full flex-wrap items-center gap-1.5 pb-1"
            >
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                data-testid="note-tag-filter-all"
                className={cn(
                  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-locus-sm border px-3 text-xs font-medium transition',
                  selectedTag === null
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Tag className="h-3 w-3" aria-hidden="true" />
                <span>All</span>
              </button>
              {availableTags.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(active ? null : tag)}
                    data-testid={`note-tag-filter-${tag}`}
                    className={cn(
                      'inline-flex h-8 shrink-0 items-center rounded-locus-sm border px-3 font-mono text-[11.5px] font-medium transition',
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </AppleDisclosure>
        </div>
      ) : null}

      {pinnedNotes.length > 0 ? (
        <div className="mb-6">
          <h3 className="mb-2.5 flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            <Pin className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Pinned ({pinnedNotes.length})</span>
          </h3>
          <div
            data-testid="notes-pinned-board"
            className={cn(
              noteViewMode === 'grid'
                ? isEmbeddedInStudyPanel
                  ? 'columns-1 gap-3'
                  : 'columns-1 gap-3 sm:columns-2 md:columns-3'
                : 'flex flex-col gap-2.5',
            )}
          >
            {pinnedNotes.map((note) => (
              <NoteCard
                key={note.id}
                material={note}
                viewMode={noteViewMode}
                onOpen={(m) => openMaterial(m)}
                onTogglePin={(id) => void togglePinNote(id)}
                onToggleArchive={(id) => void toggleArchiveNote(id)}
                onTrash={(id) =>
                  requestDelete({
                    title: 'Move note to Trash?',
                    description: `Move "${note.title || 'Untitled Note'}" to Trash? You can restore it for 30 days.`,
                    confirmLabel: 'Move to Trash',
                    onConfirm: () => trashNote(id),
                  })
                }
                onRestore={(id) => void restoreNote(id)}
                onDeletePermanent={(id) =>
                  requestDelete({
                    title: 'Delete note permanently?',
                    description: `Permanently delete "${note.title || 'Untitled Note'}"? This cannot be undone.`,
                    confirmLabel: 'Delete Forever',
                    onConfirm: () => permanentlyDeleteNote(id),
                  })
                }
                onMoveToFolder={(m) => setMovingMaterial(m)}
                onToggleChecklistItem={(mId, bId, iId) =>
                  void toggleNoteCardChecklistItem(mId, bId, iId)
                }
              />
            ))}
          </div>
        </div>
      ) : null}

      {otherNotes.length > 0 ? (
        <div>
          {pinnedNotes.length > 0 ? (
            <h3 className="mb-2.5 font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Others ({otherNotes.length})
            </h3>
          ) : null}
          <div
            data-testid="notes-others-board"
            className={cn(
              noteViewMode === 'grid'
                ? isEmbeddedInStudyPanel
                  ? 'columns-1 gap-3'
                  : 'columns-1 gap-3 sm:columns-2 md:columns-3'
                : 'flex flex-col gap-2.5',
            )}
          >
            {otherNotes.map((note) => (
              <NoteCard
                key={note.id}
                material={note}
                viewMode={noteViewMode}
                onOpen={(m) => openMaterial(m)}
                onTogglePin={(id) => void togglePinNote(id)}
                onToggleArchive={(id) => void toggleArchiveNote(id)}
                onTrash={(id) =>
                  requestDelete({
                    title: 'Move note to Trash?',
                    description: `Move "${note.title || 'Untitled Note'}" to Trash? You can restore it for 30 days.`,
                    confirmLabel: 'Move to Trash',
                    onConfirm: () => trashNote(id),
                  })
                }
                onRestore={(id) => void restoreNote(id)}
                onDeletePermanent={(id) =>
                  requestDelete({
                    title: 'Delete note permanently?',
                    description: `Permanently delete "${note.title || 'Untitled Note'}"? This cannot be undone.`,
                    confirmLabel: 'Delete Forever',
                    onConfirm: () => permanentlyDeleteNote(id),
                  })
                }
                onMoveToFolder={(m) => setMovingMaterial(m)}
                onToggleChecklistItem={(mId, bId, iId) =>
                  void toggleNoteCardChecklistItem(mId, bId, iId)
                }
              />
            ))}
          </div>
        </div>
      ) : null}

      {showEmptyStateIfNone && filteredNotes.length === 0 ? (
        query.trim() ? (
          <div className="my-6 text-center text-sm" role="status">
            No notes or materials match "{query.trim()}"{' '}
            <button
              className="ml-3 rounded-full px-4 py-2 locus-accent-btn"
              onClick={() => setQuery('')}
            >
              Clear search
            </button>
          </div>
        ) : (
          <SmartModuleEmptyState
            title="No notes match this filter yet"
            description="Take a quick note above, create a structured study note, or import notes from any external AI."
            manualLabel="Create Note"
            onCreateManual={() => void handleCreateNote()}
            onOpenAiImport={() => setImportOpen(true)}
          />
        )
      ) : null}
    </section>
  );

  return (
    <div
      className={
        isEmbeddedInStudyPanel ? 'mx-auto w-full px-3.5 pt-3.5 pb-16' : 'workspace-page'
      }
    >
      {/* Minimal Header Band + Workspace Switcher */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Library
            </h1>
            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
              {activeMaterials.length} {activeMaterials.length === 1 ? 'item' : 'items'}
            </span>
            {syncStatus === 'error' && (
              <button
                type="button"
                onClick={() => void retrySync()}
                className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-600 transition hover:bg-amber-500/20 dark:text-amber-300"
              >
                {syncError || 'Sync failed · Retry'}
              </button>
            )}
          </div>

          {!isEmbeddedInStudyPanel && workspaceOrder.length > 0 ? (
            <div
              role="group"
              aria-label="Workspace filter"
              className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5"
            >
              {workspaceOrder.slice(0, 3).map((wsId) => {
                const ws = workspaces[wsId];
                if (!ws) return null;
                const active = activeWorkspaceId === ws.id;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setActiveWorkspaceId(ws.id);
                      playThemeSfx(effectiveTheme, 'tap', sfxOn);
                    }}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition',
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {ws.name}
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={activeWorkspaceId === 'all'}
                onClick={() => {
                  setActiveWorkspaceId('all');
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                }}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition',
                  activeWorkspaceId === 'all'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                All
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={cn('relative w-full', !isEmbeddedInStudyPanel && 'sm:w-52')}>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes & PDFs..."
              aria-label="Search library materials"
              className="h-10 sm:h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <AIToolsTriggerButton
            toolId="smart-notes-cheatsheet"
            testId="library-ai-tools-btn"
          />

          <AppleDropdown
            size="sm"
            ariaLabel="Sort resources"
            value={sortOrder}
            onChange={(val) => setSortOrder(val)}
            options={[
              { value: 'recent', label: 'Recently updated' },
              { value: 'title', label: 'Title A–Z' },
            ]}
          />
          <HeaderOverflowMenu
            label="Library actions"
            testId="library-overflow-menu"
            items={[
              {
                id: 'ai-import',
                label: 'AI Import Notes',
                icon: <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />,
                testId: 'ai-import-trigger-notes',
                onSelect: () => setImportOpen(true),
              },
              {
                id: 'export-md',
                label: 'Export Notes (.md)',
                icon: <Download className="h-3.5 w-3.5" />,
                testId: 'export-backup-trigger-notes',
                onSelect: () => {
                  const filename = handleExportNotes();
                  if (typeof filename === 'string' && filename) {
                    pushSmartToast(`Exported ${filename}`, 'info');
                  }
                },
              },
              {
                id: 'archive',
                label: noteScope === 'archive' ? 'Exit Archive' : 'View Archive',
                icon: <Archive className="h-3.5 w-3.5" />,
                badge: noteScopeCounts.archiveCount,
                active: noteScope === 'archive',
                dividerBefore: true,
                testId: 'notes-scope-archive',
                onSelect: () => {
                  setNoteScope((cur) => (cur === 'archive' ? 'active' : 'archive'));
                },
              },
              {
                id: 'trash',
                label: noteScope === 'trash' ? 'Exit Trash' : 'View Trash',
                icon: <Trash2 className="h-3.5 w-3.5" />,
                badge: noteScopeCounts.trashCount,
                active: noteScope === 'trash',
                danger: noteScopeCounts.trashCount > 0,
                testId: 'notes-scope-trash',
                onSelect: () => {
                  setNoteScope((cur) => (cur === 'trash' ? 'active' : 'trash'));
                },
              },
            ]}
          />

          <NewActionDropdown
            label="New"
            testId="library-new-menu-btn"
            options={[
              {
                id: 'new-note',
                label: 'Blank Study Note',
                hint: 'Rich markdown, math & media',
                icon: <FilePlus2 className="h-3.5 w-3.5" />,
                testId: 'library-new-note-btn',
                onSelect: () => void handleCreateNote(),
              },
              {
                id: 'new-cornell',
                label: 'Cornell Lecture Notes',
                hint: 'Cues, detailed notes & summary',
                icon: <FilePlus2 className="h-3.5 w-3.5" />,
                onSelect: () =>
                  void handleCreateNote({
                    title: `Cornell Notes — ${new Date().toLocaleDateString()}`,
                    contentMd:
                      '# Lecture Topic\n\n## Key Cues & Questions\n- \n\n## Detailed Lecture Notes\n- \n\n## 3-Line Summary\n> \n',
                  }),
              },
              {
                id: 'new-cheatsheet',
                label: 'Exam Cheat Sheet',
                hint: 'High-yield formulas & pitfalls',
                icon: <FilePlus2 className="h-3.5 w-3.5" />,
                onSelect: () =>
                  void handleCreateNote({
                    title: `Exam Cheat Sheet — ${new Date().toLocaleDateString()}`,
                    contentMd:
                      '# Exam Cheat Sheet\n\n## Core Formulas\n$$\n\n$$\n\n## Edge Cases & Common Traps\n- \n\n## Last-Minute Drill\n1. \n',
                  }),
              },
              {
                id: 'new-checklist',
                label: 'Checklist Note',
                hint: 'Interactive task list card',
                icon: <CheckSquare className="h-3.5 w-3.5" />,
                onSelect: () => void handleQuickChecklist(),
              },
              {
                id: 'transcribe-audio-lecture',
                label: 'Transcribe Audio Lecture',
                hint: 'Offline TinyASR → timestamped note',
                icon: <FileAudio className="h-3.5 w-3.5" />,
                testId: 'library-transcribe-audio-btn',
                onSelect: () => setAudioTranscriberOpen(true),
              },
              {
                id: 'new-folder',
                label: 'Folder',
                hint: 'Organize notes, PDFs & snaps',
                icon: <FolderPlus className="h-3.5 w-3.5" />,
                testId: 'library-new-folder-btn',
                onSelect: () => setNewFolderOpen(true),
              },
              {
                id: 'upload-pdf',
                label: 'Upload PDF / File',
                hint: 'PDFs, slides, audio or video',
                icon: <Upload className="h-3.5 w-3.5" />,
                testId: 'library-upload-btn',
                onSelect: () => fileInputRef.current?.click(),
              },
            ]}
          />

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.md,.txt,image/*,audio/*,video/*"
            onChange={(e) => {
              void handleFileChange(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>
      </header>

      {/* Top Category Switcher (All | Notes | PDFs | Video Snaps | Folders) */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="locus-no-scrollbar max-w-full overflow-x-auto">
          <AppleSegmentedControl<LibraryCategoryTab>
            layoutId="library-category-tabs"
            ariaLabel="Library category views"
            size="sm"
            value={activeCategory}
            onChange={(id) => {
              setActiveCategory(id);
              setNoteScope('active');
            }}
            items={[
              {
                id: 'all',
                label: 'All',
                testId: 'library-tab-all',
              },
              {
                id: 'notes',
                label: 'Notes',
                badge: noteScopeCounts.activeCount,
                testId: 'library-tab-notes',
              },
              {
                id: 'pdfs',
                label: 'PDFs',
                badge: activeWorkspaceFiles.length,
                testId: 'library-tab-pdfs',
              },
              {
                id: 'video-snaps',
                label: 'Video Snaps',
                badge:
                  groupedLectureFolders.length > 0 ? groupedLectureFolders.length : undefined,
                testId: 'library-tab-video-snaps',
              },
              {
                id: 'folders',
                label: 'Folders',
                badge: visibleChildFolders.length > 0 ? visibleChildFolders.length : undefined,
                testId: 'library-tab-folders',
              },
            ]}
          />
        </div>
      </div>

      {uploadError ? (
        <div
          role="alert"
          className="mt-3 rounded-locus-sm border border-rose-500/40 bg-rose-500/12 px-4 py-2.5 text-xs font-medium text-rose-700 [[data-mode=extra-dark]_&]:text-rose-200"
        >
          {uploadError}
        </div>
      ) : null}

      {/* Google Keep × OriginOS 6 Quick Capture Bar (ONLY inside All and Notes, never Archive/Trash/PDFs/Snaps/Folders) */}
      {noteScope === 'active' && (activeCategory === 'all' || activeCategory === 'notes') ? (
        <section
          aria-label="Quick capture note"
          data-testid="notes-quick-capture"
          className="mt-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleQuickCaptureSubmit();
            }}
            className="flex flex-wrap items-center gap-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-3.5 py-2 transition focus-within:border-[var(--accent-border)] focus-within:ring-1 focus-within:ring-[var(--accent-soft)] sm:flex-nowrap"
          >
            <input
              type="text"
              value={quickDraft}
              onChange={(e) => setQuickDraft(e.target.value)}
              placeholder="Take a note..."
              aria-label="Take a quick note"
              data-testid="quick-capture-input"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />

            <div className="flex w-full items-center justify-end gap-1 border-t border-[var(--border-subtle)] pt-1.5 sm:w-auto sm:border-t-0 sm:pt-0">
              {quickDraft.trim() ? (
                <button
                  type="submit"
                  data-testid="quick-capture-save-btn"
                  className="locus-accent-btn mr-1 inline-flex h-9 items-center rounded-locus-sm px-3.5 text-xs font-semibold transition hover:brightness-110"
                >
                  Save
                </button>
              ) : null}

              <button
                type="button"
                data-testid="quick-capture-checklist-btn"
                onClick={() => void handleQuickChecklist()}
                title="New Checklist"
                aria-label="New Checklist"
                className="inline-flex h-10 w-10 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <CheckSquare className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="quick-capture-sketch-btn"
                onClick={() => void handleQuickSketch()}
                title="Inline Sketch"
                aria-label="Inline Sketch"
                className="inline-flex h-10 w-10 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <PenTool className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="quick-capture-image-btn"
                onClick={() => quickImageInputRef.current?.click()}
                title="Add Image"
                aria-label="Add Image"
                className="inline-flex h-10 w-10 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                ref={quickImageInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  void handleQuickImageCapture(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />

              <button
                type="button"
                data-testid="quick-capture-voice-btn"
                onClick={() => void handleQuickVoice()}
                title="Voice Memo"
                aria-label="Voice Memo"
                className="inline-flex h-10 w-10 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
          {organizer.chip}
        </section>
      ) : null}

      {/* Archive or Trash Isolated View */}
      {noteScope !== 'active' ? (
        <section
          aria-label={noteScope === 'archive' ? 'Archived notes' : 'Notes trash'}
          className="mt-5"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setNoteScope('active')}
                className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 font-semibold text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
              <span>
                {noteScope === 'trash'
                  ? 'Notes in Trash are automatically deleted after 30 days. Binary attachments remain local until purged.'
                  : 'Archived notes stay searchable here without cluttering your main Library.'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {noteScope === 'trash' && filteredNotes.length > 0 ? (
                <button
                  type="button"
                  data-testid="empty-trash-btn"
                  onClick={() => handleEmptyTrash()}
                  className="inline-flex h-8 items-center rounded-locus-sm border border-rose-500/35 bg-rose-500/10 px-3 font-semibold text-rose-500 transition hover:bg-rose-500/15"
                >
                  Empty Trash
                </button>
              ) : null}
            </div>
          </div>

          {filteredNotes.length > 0 ? (
            <div
              data-testid={`notes-${noteScope}-board`}
              className={cn(
                noteViewMode === 'grid'
                  ? isEmbeddedInStudyPanel
                    ? 'columns-1 gap-3'
                    : 'columns-2 gap-3.5 md:columns-3'
                  : 'flex flex-col gap-2.5',
              )}
            >
              {filteredNotes.map((note) => (
                <NoteCard
                  key={note.id}
                  material={note}
                  viewMode={noteViewMode}
                  inTrash={noteScope === 'trash'}
                  onOpen={(m) => openMaterial(m)}
                  onTogglePin={(id) => void togglePinNote(id)}
                  onToggleArchive={(id) => void toggleArchiveNote(id)}
                  onTrash={(id) => void trashNote(id)}
                  onRestore={(id) => void restoreNote(id)}
                  onDeletePermanent={(id) => void permanentlyDeleteNote(id)}
                  onToggleChecklistItem={(mId, bId, iId) =>
                    void toggleNoteCardChecklistItem(mId, bId, iId)
                  }
                />
              ))}
            </div>
          ) : (
            <div className="rounded-locus-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-4 py-10 text-center text-xs text-[var(--text-muted)]">
              {noteScope === 'archive'
                ? 'No archived notes in this workspace.'
                : 'Trash is empty.'}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Nested Folder Breadcrumbs (shown when inside a folder or root on All/Folders) */}
          {(activeFolderId !== null || activeCategory === 'folders') && (
            <nav
              aria-label="Folder breadcrumbs"
              data-testid="library-breadcrumbs"
              className="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]"
            >
              {activeFolder ? (
                <button
                  type="button"
                  data-testid="folder-breadcrumb-back"
                  onClick={() => setActiveFolderId(activeFolder.parent_id)}
                  className="mr-1 inline-flex h-7 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                >
                  <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                  <span>Back</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => setActiveFolderId(null)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-locus-sm px-2 py-1 font-medium transition',
                  activeFolderId === null
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                )}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{activeWorkspace?.name ?? 'Library'}</span>
              </button>

              {folderBreadcrumbs.map((crumb) => (
                <span key={crumb.id} className="inline-flex items-center gap-1.5">
                  <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setActiveFolderId(crumb.id)}
                    className={cn(
                      'rounded-locus-sm px-2 py-1 font-medium transition',
                      activeFolderId === crumb.id
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
            </nav>
          )}

          {/* TAB 1: ALL — Strict 3-Section Separation */}
          {activeCategory === 'all' ? (
            <>
              {/* Section 1: Folders & Video Snap Folders Row */}
              {visibleChildFolders.length > 0 ||
              (activeFolderId === null && groupedLectureFolders.length > 0) ||
              (activeFolder && activeFolderScreenshots.length > 0) ? (
                <section
                  aria-label="Folders and video snap folders"
                  data-testid="all-folders-section"
                  className="mt-5 space-y-4"
                >
                  {visibleChildFolders.length > 0 ? (
                    <div>
                      <h2 className="mb-2.5 font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                        Folders ({visibleChildFolders.length})
                      </h2>
                      {renderFolderCardsGrid(visibleChildFolders)}
                    </div>
                  ) : null}

                  {activeFolderId === null && groupedLectureFolders.length > 0 ? (
                    <div data-testid="library-lecture-folders-section">
                      <h2 className="mb-2.5 font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                        Video Snap Folders ({groupedLectureFolders.length})
                      </h2>
                      <div
                        className={cn(
                          'grid grid-cols-1 gap-3.5',
                          !isEmbeddedInStudyPanel && 'resource-grid',
                        )}
                      >
                        {groupedLectureFolders.map((group) => (
                          <LectureFolderPreviewCard
                            key={group.videoId}
                            videoId={group.videoId}
                            folderName={group.folderName}
                            batchName={group.batchName}
                            slideCount={group.screenshots.length}
                            pinnedCount={group.pinnedCount}
                            previewBlob={group.screenshots[0]?.imageBlob}
                            onOpen={() =>
                              void handleOpenLectureSnapshotFolder(
                                group.folderName,
                                group.workspaceId,
                              )
                            }
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {activeFolder && activeFolderScreenshots.length > 0 ? (
                    <VideoFolderGallery
                      folderName={activeFolder.name}
                      batchName={activeFolderScreenshots[0]?.batchName || 'Batchify Course'}
                      screenshots={activeFolderScreenshots}
                      relatedNotes={activeFolderRelatedNotes}
                    />
                  ) : null}
                </section>
              ) : null}

              {/* Section 2: PDFs & Textbooks Grid */}
              {activeWorkspaceFiles.length > 0 ? (
                <section
                  aria-label="PDFs and textbooks"
                  data-testid="all-pdfs-section"
                  className="mt-7"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      {activeFolder
                        ? `${activeFolder.name} · PDFs & Textbooks`
                        : 'PDFs & Textbooks'}
                    </h2>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {activeWorkspaceFiles.length}{' '}
                      {activeWorkspaceFiles.length === 1 ? 'document' : 'documents'}
                    </span>
                  </div>
                  {renderPdfCardsGrid(activeWorkspaceFiles)}
                </section>
              ) : null}

              {/* Section 3: Notes Studio Section */}
              {filteredNotes.length > 0 ? (
                renderNotesStudioSection(false)
              ) : activeWorkspaceFiles.length === 0 &&
                visibleChildFolders.length === 0 &&
                groupedLectureFolders.length === 0 &&
                activeFolderScreenshots.length === 0 ? (
                <div className="mt-6">
                  {query.trim() ? (
                    <div className="my-6 text-center text-sm" role="status">
                      No notes or materials match "{query.trim()}"{' '}
                      <button
                        className="ml-3 rounded-full px-4 py-2 locus-accent-btn"
                        onClick={() => setQuery('')}
                      >
                        Clear search
                      </button>
                    </div>
                  ) : (
                    <SmartModuleEmptyState
                      title="No notes or materials in this view yet"
                      description="Create a structured study note manually, upload a PDF, or bring revision notes from any external AI."
                      manualLabel="Create Manually"
                      onCreateManual={() => void handleCreateNote()}
                      onOpenAiImport={() => setImportOpen(true)}
                    />
                  )}
                </div>
              ) : activeFolder &&
                activeFolderScreenshots.length > 0 &&
                activeWorkspaceFiles.length === 0 &&
                filteredNotes.length === 0 ? (
                <div className="mt-5 rounded-locus-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                  No saved notes or PDFs in this video folder yet. Take a quick note above or
                  click <strong className="text-[var(--text-primary)]">Note</strong>.
                </div>
              ) : null}
            </>
          ) : null}

          {/* TAB 2: NOTES — Pure Notes Studio View */}
          {activeCategory === 'notes' ? renderNotesStudioSection(true) : null}

          {/* TAB 3: PDFs — Pure PDF Studio Shelf */}
          {activeCategory === 'pdfs' ? (
            <section
              aria-label="PDF Studio Shelf"
              data-testid="pdfs-tab-section"
              className="mt-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    {activeFolder
                      ? `${activeFolder.name} · PDFs & Textbooks`
                      : 'PDFs & Textbooks'}
                  </h2>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {activeWorkspaceFiles.length}{' '}
                  {activeWorkspaceFiles.length === 1 ? 'file' : 'files'}
                </span>
              </div>

              {activeWorkspaceFiles.length > 0 ? (
                renderPdfCardsGrid(activeWorkspaceFiles)
              ) : (
                <div className="rounded-locus-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-4 py-10 text-center">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    No PDFs in this view yet
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Upload textbooks, lecture slides, or problem sets to annotate and read in
                    Split View.
                  </p>
                  <FlowButton
                    variant="accent"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    leadingIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                    className="mt-4"
                  >
                    Upload PDF
                  </FlowButton>
                </div>
              )}
            </section>
          ) : null}

          {/* TAB 4: VIDEO SNAPS — Auto-Created [Video Name] Batchify Screenshot Folders */}
          {activeCategory === 'video-snaps' ? (
            <section
              aria-label="Video Snap Folders"
              data-testid="video-snaps-tab-section"
              className="mt-5 space-y-4"
            >
              {activeFolder && activeFolderScreenshots.length > 0 ? (
                <VideoFolderGallery
                  folderName={activeFolder.name}
                  batchName={activeFolderScreenshots[0]?.batchName || 'Batchify Course'}
                  screenshots={activeFolderScreenshots}
                  relatedNotes={activeFolderRelatedNotes}
                />
              ) : groupedLectureFolders.length > 0 ? (
                <>
                  <div className="flex items-center justify-between">
                    <h2 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Lecture Video Snap Folders ({groupedLectureFolders.length})
                    </h2>
                  </div>
                  <div
                    className={cn(
                      'grid grid-cols-1 gap-3.5',
                      !isEmbeddedInStudyPanel && 'resource-grid',
                    )}
                  >
                    {groupedLectureFolders.map((group) => (
                      <LectureFolderPreviewCard
                        key={group.videoId}
                        videoId={group.videoId}
                        folderName={group.folderName}
                        batchName={group.batchName}
                        slideCount={group.screenshots.length}
                        pinnedCount={group.pinnedCount}
                        previewBlob={group.screenshots[0]?.imageBlob}
                        onOpen={() =>
                          void handleOpenLectureSnapshotFolder(
                            group.folderName,
                            group.workspaceId,
                          )
                        }
                      />
                    ))}
                  </div>
                </>
              ) : (
                <div className="rounded-locus-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-4 py-10 text-center">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    No Video Snaps captured yet
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Take a screenshot while watching any Batchify lecture — LOCUS automatically
                    files it here with its exact timestamp jump-back.
                  </p>
                </div>
              )}
            </section>
          ) : null}

          {/* TAB 5: FOLDERS — Folder Tree, Color Picker & Move-to-Folder Organizer */}
          {activeCategory === 'folders' ? (
            <section
              aria-label="Folders Organizer"
              data-testid="folders-tab-section"
              className="mt-5 space-y-6"
            >
              {activeFolders.length > 0 && (
                <FolderBranch
                  folders={activeFolders}
                  active={activeFolderId}
                  select={(id) => setActiveFolderId(id)}
                  materials={allMaterials.filter(
                    (m) =>
                      isLiveMaterial(m) &&
                      (activeWorkspaceId === 'all' || m.workspace_ids.includes(activeWorkspaceId)),
                  )}
                  onOpenMaterial={openMaterial}
                />
              )}
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    {activeFolder
                      ? `Subfolders in ${activeFolder.name} (${visibleChildFolders.length})`
                      : `Workspace Folders (${visibleChildFolders.length})`}
                  </h2>
                  <FlowButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setNewFolderOpen(true)}
                    leadingIcon={<FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    New Folder
                  </FlowButton>
                </div>

                {visibleChildFolders.length > 0 ? (
                  renderFolderCardsGrid(visibleChildFolders)
                ) : (
                  <div className="rounded-locus-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                    {activeFolder
                      ? `No subfolders inside "${activeFolder.name}" yet.`
                      : 'No folders in this workspace yet. Create one to organize notes and textbooks.'}
                  </div>
                )}
              </div>

              {/* Clean Folder Contents / Move-to-Folder Organizer List */}
              {activeMaterials.length > 0 ? (
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      {activeFolder
                        ? `Items inside ${activeFolder.name} (${activeMaterials.length})`
                        : `Workspace Materials (${activeMaterials.length})`}
                    </h3>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {activeMaterials.map((mat) => {
                      const currentFolderName = mat.folder_id
                        ? (foldersById[mat.folder_id]?.name ?? 'Folder')
                        : 'Library Root';
                      return (
                        <div
                          key={mat.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => openMaterial(mat)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <MaterialTypeIcon
                              type={mat.file_type}
                              className="h-4 w-4 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                                {mat.title}
                              </p>
                              <p className="font-mono text-[10.5px] text-[var(--text-muted)]">
                                {mat.file_type.toUpperCase()} · {currentFolderName}
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            data-testid={`folder-move-item-${mat.id}`}
                            onClick={() => setMovingMaterial(mat)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
                          >
                            <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Move</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      )}

      {/* Expandable Cross-Workspace Curtain ("Show Other Workspaces' Notes & PDFs (+N)") */}
      {noteScope === 'active' &&
      activeCategory === 'all' &&
      activeWorkspaceId !== 'all' &&
      otherWorkspacesCount > 0 ? (
        <section aria-label="Cross-workspace materials" className="mt-8">
          <button
            type="button"
            data-testid="toggle-other-workspaces-btn"
            aria-expanded={showOtherWorkspaces}
            onClick={() => {
              toggleShowOtherWorkspaces();
              playThemeSfx(effectiveTheme, 'tap', sfxOn);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--bg-elevated)]"
          >
            <div className="flex items-center gap-2.5">
              <Layers className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Show Other Workspaces&apos; Notes &amp; PDFs (+
                {otherWorkspacesCount})
              </span>
            </div>
            <ChevronDown
              className={cn(
                'h-4 w-4 text-[var(--text-muted)] transition-transform duration-200',
                showOtherWorkspaces && 'rotate-180 text-[var(--accent-primary)]',
              )}
              aria-hidden="true"
            />
          </button>

          <AnimatePresence initial={false}>
            {showOtherWorkspaces ? (
              <motion.div
                key="other-workspaces-curtain"
                data-testid="other-workspaces-curtain"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.28, ease: EASE_SCREENPLAY }}
                className="overflow-hidden"
              >
                <div className="mt-4 space-y-5 border-t border-[var(--border-subtle)] pt-4">
                  {crossWorkspaceGroups.map((group) => (
                    <div key={group.workspaceId}>
                      <div className="mb-2.5 flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: group.badgeColor }}
                        />
                        <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                          {group.workspaceName} ({group.materials.length})
                        </h3>
                      </div>

                      <div
                        className={cn(
                          'grid grid-cols-1 gap-3',
                          !isEmbeddedInStudyPanel && 'md:grid-cols-2',
                        )}
                      >
                        {group.materials.map((mat, idx) => {
                          const isFlashing = pinFlashId === mat.id;
                          return (
                            <motion.div
                              key={mat.id}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{
                                opacity: 1,
                                y: 0,
                                scale: isFlashing ? 0.97 : 1,
                              }}
                              transition={{
                                ...SPRING_PILL,
                                delay: idx * 0.03,
                              }}
                            >
                              <GlassCard
                                padding="sm"
                                data-testid={`cross-ws-material-${mat.id}`}
                                className="flex flex-col justify-between gap-3"
                              >
                                <div className="flex items-start gap-3">
                                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]">
                                    <MaterialTypeIcon type={mat.file_type} />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="line-clamp-2 text-sm font-semibold text-[var(--text-primary)]">
                                      {mat.title}
                                    </p>
                                    <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                                      {group.workspaceName} · {mat.file_type.toUpperCase()} ·{' '}
                                      {formatBytes(mat.file_size_bytes)}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                                  <button
                                    type="button"
                                    data-testid={`open-inplace-${mat.id}`}
                                    onClick={() => openMaterial(mat)}
                                    className="inline-flex min-h-[34px] items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                                  >
                                    Open In-Place
                                  </button>

                                  <button
                                    type="button"
                                    data-testid={`pin-to-workspace-${mat.id}`}
                                    onClick={() => void handlePinToCurrent(mat.id)}
                                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
                                  >
                                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Pin to {activeWorkspace?.name ?? 'Current'}</span>
                                  </button>
                                </div>
                              </GlassCard>
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </section>
      ) : null}

      {/* New Folder Modal Sheet */}
      <BottomSheet
        open={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        title="Create Folder"
        description={
          activeFolderId && foldersById[activeFolderId]
            ? `Inside "${foldersById[activeFolderId].name}"`
            : `In ${activeWorkspace?.name ?? 'Library Root'}`
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreateFolder();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="new-folder-name"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Folder Name
            </label>
            <input
              id="new-folder-name"
              type="text"
              value={folderNameDraft}
              onChange={(e) => setFolderNameDraft(e.target.value)}
              placeholder="e.g., Unit 4 — Eigenvalues & Proofs"
              autoFocus
              className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <FlowButton
              type="button"
              variant="secondary"
              onClick={() => setNewFolderOpen(false)}
            >
              Cancel
            </FlowButton>
            <FlowButton type="submit" variant="accent" disabled={!folderNameDraft.trim()}>
              Create Folder
            </FlowButton>
          </div>
        </form>
      </BottomSheet>

      {/* Move to Folder Sheet */}
      <BottomSheet
        open={Boolean(movingMaterial)}
        onClose={() => setMovingMaterial(null)}
        title="Move to Folder"
        description={
          movingMaterial ? `Choose destination folder for "${movingMaterial.title}"` : undefined
        }
      >
        {movingMaterial ? (
          <div className="space-y-2">
            <button
              type="button"
              data-testid="move-target-root"
              onClick={() => void handleMoveMaterial(movingMaterial.id, null)}
              className={cn(
                'flex w-full items-center justify-between rounded-locus-sm border px-3.5 py-2.5 text-left text-sm transition',
                movingMaterial.folder_id === null
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]',
              )}
            >
              <span className="inline-flex items-center gap-2.5 font-medium">
                <Layers className="h-4 w-4" aria-hidden="true" />
                <span>Library Root</span>
              </span>
              {movingMaterial.folder_id === null ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : null}
            </button>

            {activeFolders.map((folder) => {
              const selected = movingMaterial.folder_id === folder.id;
              return (
                <button
                  key={folder.id}
                  type="button"
                  data-testid={`move-target-${folder.id}`}
                  onClick={() => void handleMoveMaterial(movingMaterial.id, folder.id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-locus-sm border px-3.5 py-2.5 text-left text-sm transition',
                    selected
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <span className="inline-flex items-center gap-2.5 font-medium">
                    <FolderIcon
                      className="h-4 w-4"
                      style={{ color: folder.color }}
                      aria-hidden="true"
                    />
                    <span>{folder.name}</span>
                  </span>
                  {selected ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </BottomSheet>

      <SmartAiImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        moduleId="notes"
        onCommitImport={handleCommitImport}
      />
      <AudioLectureTranscriberModal
        open={audioTranscriberOpen}
        onClose={() => setAudioTranscriberOpen(false)}
        onSaveToNotes={async ({ title, content }) => {
          await handleCreateNote({
            title,
            contentMd: content,
            openImmediately: true,
          });
          setAudioTranscriberOpen(false);
        }}
      />
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
