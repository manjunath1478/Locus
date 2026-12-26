import {undoWindow} from '@/lib/undoWindow'
import '@excalidraw/excalidraw/index.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Excalidraw, exportToBlob, exportToSvg } from '@excalidraw/excalidraw';
import { Download, FileCode2, FolderPlus, Sparkles, Trash2 } from 'lucide-react';
import { ToolCollectionBar } from '@/components/tools/ToolCollectionBar';
import { HeaderOverflowMenu } from '@/components/ui/HeaderOverflowMenu';
import type { SmartImportCommitPayload } from '@/components/ui/SmartAiImportModal';
import { SmartAiImportModal } from '@/components/ui/SmartAiImportModal';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { useToolCollections } from '@/hooks/useToolCollections';
import {
  resolveToolWorkspaceId,
  TOOL_COLLECTION_META,
  updateTargetWorkspaceCollectionPayload,
} from '@/lib/toolCollections';
import {
  convertLegacyWhiteboardToExcalidrawElements,
  type ExcalidrawLikeElement,
} from '@/lib/whiteboardExcalidraw';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import {
  buildExportFilename,
  triggerDataUrlDownload,
  type WhiteboardArrow,
  type WhiteboardBox,
} from '@/utils/smartImportParser';

interface LegacyStroke {
  id: string;
  color: string;
  width: number;
  mode: 'pen' | 'eraser';
  points: Array<{ x: number; y: number }>;
}

interface WhiteboardPayload {
  excalidrawElements?: ExcalidrawLikeElement[];
  excalidrawAppState?: {
    viewBackgroundColor?: string;
    gridSize?: number | null;
  };
  strokes?: LegacyStroke[];
  backgroundImage?: string | null;
  boxes?: WhiteboardBox[];
  arrows?: WhiteboardArrow[];
}

const EMPTY_BOARD_PAYLOAD: WhiteboardPayload = {
  excalidrawElements: [],
  excalidrawAppState: {},
};

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export default function WhiteboardTool() {
  const colorMode = useThemeStore((s) => s.colorMode);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);

  const {
    collections,
    activeCollection,
    activePayload,
    isLoading,
    selectCollection,
    createCollection,
    renameCollection,
    duplicateCollection,
    deleteCollection,
    updateCollectionScope,
    saveActivePayload,
    hiddenCount,
    showOtherUniverse,
    setShowOtherUniverse,
  } = useToolCollections<WhiteboardPayload>({
    toolType: 'whiteboard',
    starterPayload: EMPTY_BOARD_PAYLOAD,
    emptyPayload: EMPTY_BOARD_PAYLOAD,
  });

  const [importOpen, setImportOpen] = useState(false);
  const { requestDelete, dialogProps } = useDeleteConfirmation();
  const [excalidrawApi, setExcalidrawApi] = useState<{
    getSceneElements: () => readonly unknown[];
    getAppState: () => Record<string, unknown>;
    getFiles: () => Record<string, unknown>;
    updateScene: (scene: Record<string, unknown>) => void;
  } | null>(null);
  const boardHost = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host=boardHost.current;
    if(!host)return;
    const labelMenu=()=>host.querySelector('button.main-menu-trigger:not([aria-label])')?.setAttribute('aria-label','Whiteboard menu');
    labelMenu();
    const observer=new MutationObserver(labelMenu);
    observer.observe(host,{childList:true,subtree:true});
    return ()=>observer.disconnect();
  },[activeCollection?.id]);
  const saveTimerRef = useRef<number | null>(null);
  const saveActivePayloadRef = useRef(saveActivePayload);
  saveActivePayloadRef.current = saveActivePayload;

  const workspaceLabel =
    activeWorkspaceId === 'all'
      ? 'all-workspaces'
      : (workspaces[activeWorkspaceId]?.name ?? activeWorkspaceId);

  // Migrate legacy canvas payload cleanly to Excalidraw elements when loading older boards
  const initialElements = useMemo<ExcalidrawLikeElement[]>(() => {
    const existing = activePayload?.excalidrawElements;
    if (Array.isArray(existing) && existing.length > 0) {
      return existing;
    }
    const boxes = Array.isArray(activePayload?.boxes) ? activePayload.boxes : [];
    const arrows = Array.isArray(activePayload?.arrows) ? activePayload.arrows : [];
    const strokes = Array.isArray(activePayload?.strokes) ? activePayload.strokes : [];
    if (boxes.length === 0 && arrows.length === 0 && strokes.length === 0) {
      return [];
    }
    return convertLegacyWhiteboardToExcalidrawElements({ boxes, arrows, strokes });
  }, [
    activeCollection?.id,
    activePayload?.excalidrawElements,
    activePayload?.boxes,
    activePayload?.arrows,
    activePayload?.strokes,
  ]);

  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        pending.current?.();
        pending.current = null;
        saveTimerRef.current = null;
      }
    };
  }, [activeCollection?.id]);

  const handleSceneChange = useCallback(
    (elements: readonly unknown[], appState: Record<string, unknown>) => {
      if (!activeCollection?.id) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      const save = saveActivePayloadRef.current;
      pending.current = () => {
        pending.current = null;
        const cleanElements = (elements as ExcalidrawLikeElement[]).filter(
          (el) => !el.isDeleted,
        );
        void save({
          excalidrawElements: cleanElements,
          excalidrawAppState: {
            viewBackgroundColor:
              typeof appState.viewBackgroundColor === 'string'
                ? appState.viewBackgroundColor
                : undefined,
            gridSize:
              typeof appState.gridSize === 'number' || appState.gridSize === null
                ? appState.gridSize
                : undefined,
          },
        });
      };
      saveTimerRef.current = window.setTimeout(pending.current, 320);
    },
    [activeCollection?.id],
  );

  const handleExportPng = async () => {
    if (!excalidrawApi) return;
    try {
      const blob = await exportToBlob({
        elements: excalidrawApi.getSceneElements() as never,
        appState: {
          ...excalidrawApi.getAppState(),
          exportWithDarkMode: colorMode === 'extra-dark',
        } as never,
        files: excalidrawApi.getFiles() as never,
        mimeType: 'image/png',
      });
      const filename = buildExportFilename(
        'whiteboard',
        activeCollection?.name ?? workspaceLabel,
        'png',
      );
      triggerBlobDownload(blob, filename);
      pushSmartToast(`Exported ${filename}`, 'success');
    } catch {
      pushSmartToast('Add shapes or strokes before exporting PNG', 'info');
    }
  };

  const handleExportSvg = async () => {
    if (!excalidrawApi) return;
    try {
      const svgEl = await exportToSvg({
        elements: excalidrawApi.getSceneElements() as never,
        appState: {
          ...excalidrawApi.getAppState(),
          exportWithDarkMode: colorMode === 'extra-dark',
        } as never,
        files: excalidrawApi.getFiles() as never,
      });
      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(svgEl);
      const filename = buildExportFilename(
        'whiteboard',
        activeCollection?.name ?? workspaceLabel,
        'svg',
      );
      triggerBlobDownload(
        new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }),
        filename,
      );
      pushSmartToast(`Exported ${filename}`, 'success');
    } catch {
      pushSmartToast('Add shapes or strokes before exporting SVG', 'info');
    }
  };

  const handleExportExcalidrawJson = () => {
    if (!excalidrawApi) return;
    const payload = {
      type: 'excalidraw',
      version: 2,
      source: 'LOCUS',
      elements: excalidrawApi.getSceneElements(),
      appState: {
        viewBackgroundColor: excalidrawApi.getAppState().viewBackgroundColor,
      },
      files: excalidrawApi.getFiles(),
    };
    const filename = buildExportFilename(
      'whiteboard',
      activeCollection?.name ?? workspaceLabel,
      'excalidraw.json',
    );
    const dataUrl = `data:application/json;charset=utf-8,${encodeURIComponent(
      JSON.stringify(payload, null, 2),
    )}`;
    triggerDataUrlDownload(dataUrl, filename);
    pushSmartToast(`Exported ${filename}`, 'success');
  };

  const handleClearBoard = () => {
    if (!excalidrawApi) return;
    requestDelete({
      title: 'Clear whiteboard?',
      description: 'Remove all drawings and shapes from the current board?',
      confirmLabel: 'Clear Board',
      onConfirm: () => {
        const previous = excalidrawApi.getSceneElements();
        excalidrawApi.updateScene({ elements: [] as never });
        pushSmartToast('Board cleared', 'info', {
          ...undoWindow(() =>
            excalidrawApi.updateScene({
              elements: [...previous, ...excalidrawApi.getSceneElements()] as never,
            }),
          ),
        });
      },
    });
  };

  const handleCommitImport = async ({
    data: parsed,
    targetWorkspaceId,
    mode,
    collectionTarget,
    newCollectionName,
  }: SmartImportCommitPayload) => {
    if (parsed.moduleId !== 'whiteboard') return;
    const { diagram } = parsed;
    const converted = convertLegacyWhiteboardToExcalidrawElements({
      boxes: diagram.boxes,
      arrows: diagram.arrows,
      strokes: diagram.strokes,
    });

    const freshPayload: WhiteboardPayload = {
      excalidrawElements: converted,
      excalidrawAppState: {},
    };

    if (collectionTarget === 'new') {
      const name = newCollectionName?.trim() || diagram.title || 'Imported Board';
      await createCollection(name, freshPayload, activeUniverse, targetWorkspaceId);
      pushSmartToast(`Created Excalidraw board "${name}"`, 'success');
      return;
    }

    const mergeWith = (current: WhiteboardPayload): WhiteboardPayload => {
      const existingEls = Array.isArray(current.excalidrawElements)
        ? current.excalidrawElements
        : [];
      return mode === 'replace'
        ? freshPayload
        : {
            ...current,
            excalidrawElements: [...existingEls, ...converted],
          };
    };

    if (
      resolveToolWorkspaceId(targetWorkspaceId) ===
      (activeCollection?.workspaceId ?? resolveToolWorkspaceId(activeWorkspaceId))
    ) {
      const merged = mergeWith(activePayload ?? EMPTY_BOARD_PAYLOAD);
      await saveActivePayload(merged);
      excalidrawApi?.updateScene({
        elements: (merged.excalidrawElements ?? []) as never,
      });
    } else {
      await updateTargetWorkspaceCollectionPayload<WhiteboardPayload>(
        'whiteboard',
        targetWorkspaceId,
        EMPTY_BOARD_PAYLOAD,
        mergeWith,
      );
    }
    pushSmartToast('Diagram imported onto Excalidraw canvas', 'success');
  };

  return (
    <div className="space-y-3" data-testid="whiteboard-tool-root">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-[1_1_440px]">
          <ToolCollectionBar
            toolType="whiteboard"
            collections={collections}
            activeCollection={activeCollection}
            activePayload={activePayload}
            onSelect={(id) => selectCollection(id)}
            onCreate={(name) => createCollection(name, EMPTY_BOARD_PAYLOAD, activeUniverse)}
            onRename={renameCollection}
            onDuplicate={duplicateCollection}
            onDelete={deleteCollection}
            onScopeChange={updateCollectionScope}
            hiddenCount={hiddenCount}
            showOtherUniverse={showOtherUniverse}
            onToggleShowOtherUniverse={() => setShowOtherUniverse((v) => !v)}
          />
        </div>

        <div className="flex items-center gap-2">
          <FlowButton
            variant="accent"
            size="sm"
            data-testid="ai-import-trigger-whiteboard"
            onClick={() => setImportOpen(true)}
            leadingIcon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
            className="rounded-locus-sm px-3 text-xs font-semibold"
          >
            AI Diagram
          </FlowButton>

          <FlowButton
            variant="danger"
            size="sm"
            onClick={handleClearBoard}
            disabled={!excalidrawApi}
            leadingIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
            className="rounded-locus-sm px-2.5 text-xs font-medium"
          >
            Clear Board
          </FlowButton>

          <HeaderOverflowMenu
            label="Export & board actions"
            testId="whiteboard-overflow-menu"
            items={[
              {
                id: 'export-png',
                label: 'Export PNG Image',
                icon: <Download className="h-3.5 w-3.5" />,
                onSelect: () => void handleExportPng(),
              },
              {
                id: 'export-svg',
                label: 'Export Vector SVG',
                icon: <Download className="h-3.5 w-3.5" />,
                onSelect: () => void handleExportSvg(),
              },
              {
                id: 'export-json',
                label: 'Export .excalidraw JSON',
                icon: <FileCode2 className="h-3.5 w-3.5" />,
                onSelect: handleExportExcalidrawJson,
              },
            ]}
          />
        </div>
      </div>

      {!isLoading && !activeCollection ? (
        <div className="glass-card flex flex-col items-center justify-center rounded-locus-lg p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            No whiteboards in this view yet
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Create an Excalidraw canvas to sketch diagrams, wireframes, or flowcharts.
          </p>
          <button
            type="button"
            onClick={() =>
              void createCollection('Main Canvas', EMPTY_BOARD_PAYLOAD, activeUniverse)
            }
            className="locus-accent-btn mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>Create Board</span>
          </button>
        </div>
      ) : (
        <motion.div
          ref={boardHost} data-testid="whiteboard-excalidraw-container"
          whileHover={{ y: -4 }}
          whileTap={{ scale: 0.995 }}
          className="glass-card relative h-[max(18rem,calc(var(--workspace-height,100dvh)-12rem))] w-full overflow-hidden"
        >
          <Excalidraw
            key={activeCollection?.id ?? 'default-board'}
            excalidrawAPI={(api) => setExcalidrawApi(api as never)}
            theme={colorMode === 'extra-dark' ? 'dark' : 'light'}
            initialData={{
              elements: initialElements as never,
              appState: {
                ...(activePayload?.excalidrawAppState ?? {}),
                theme: colorMode === 'extra-dark' ? 'dark' : 'light',
              } as never,
            }}
            onChange={(elements, appState) =>
              handleSceneChange(
                elements as readonly unknown[],
                appState as unknown as Record<string, unknown>,
              )
            }
            UIOptions={{
              canvasActions: {
                saveToActiveFile: false,
                loadScene: true,
                export: { saveFileToDisk: true },
                toggleTheme: false,
              },
            }}
          />
        </motion.div>
      )}

      <SmartAiImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        moduleId="whiteboard"
        onCommitImport={handleCommitImport}
        activeCollectionName={activeCollection?.name}
        collectionUnitLabel={TOOL_COLLECTION_META.whiteboard.singular}
      />
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
