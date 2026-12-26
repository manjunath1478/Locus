import { pushSmartToast } from '@/components/ui/SmartToast';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { removeBranch } from '@/lib/qaRules';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { motion } from 'framer-motion';
import {
  FolderPlus,
  GitBranch,
  Maximize2,
  MoreHorizontal,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ToolCollectionBar } from '@/components/tools/ToolCollectionBar';
import { AIToolsTriggerButton } from '@/components/ai-drawer';
import {
  UniverseScopePill,
  UniverseScopeSelector,
} from '@/components/tools/UniverseScopeControl';
import {
  ImportExportActions,
  SmartModuleEmptyState,
} from '@/components/ui/ImportExportActions';
import type { SmartImportCommitPayload } from '@/components/ui/SmartAiImportModal';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { isItemVisibleInUniverse, type UniverseScope } from '@/features/universe/universeUtils';
import { useToolCollections } from '@/hooks/useToolCollections';
import {
  resolveToolWorkspaceId,
  TOOL_COLLECTION_META,
  updateTargetWorkspaceCollectionPayload,
} from '@/lib/toolCollections';
import { cn } from '@/lib/utils';
import { subscribeLumiBridge } from '@/lib/lumi/lumiDomBridge';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { exportJsonBackup } from '@/utils/smartImportParser';

type NodeMasteryState = 'unseen' | 'learning' | 'mastered';

interface MindNode {
  id: string;
  label: string;
  parentId: string | null;
  x: number;
  y: number;
  mastery?: NodeMasteryState;
  universeScope?: UniverseScope;
}

interface MindMapPayload {
  nodes: MindNode[];
}

const STARTER_MAP: MindMapPayload = {
  nodes: [
    { id: 'n-root', label: 'Linear Algebra Core', parentId: null, x: 380, y: 185 },
    { id: 'n-1', label: 'Vector Spaces & Basis', parentId: 'n-root', x: 140, y: 80 },
    { id: 'n-2', label: 'Eigenvalues & SVD', parentId: 'n-root', x: 640, y: 95 },
    { id: 'n-3', label: 'Rank-Nullity & Det', parentId: 'n-root', x: 380, y: 330 },
  ],
};

const EMPTY_MINDMAP: MindMapPayload = { nodes: [] };

export default function MindMapsTool() {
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
  } = useToolCollections<MindMapPayload>({
    toolType: 'mindmaps',
    starterPayload: STARTER_MAP,
    emptyPayload: EMPTY_MINDMAP,
  });

  const nodes = Array.isArray(activePayload?.nodes) ? activePayload.nodes : [];
  const visibleNodes = nodes.filter((n) =>
    isItemVisibleInUniverse(n.universeScope, activeUniverse),
  );

  const [selectedId, setSelectedId] = useState<string>(visibleNodes[0]?.id ?? 'n-root');
  const [newLabel, setNewLabel] = useState('');
  const [newScope, setNewScope] = useState<UniverseScope>(activeUniverse);
  const [zoom, setZoom] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [highlightUnseenOnly, setHighlightUnseenOnly] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const mapViewport = useRef<HTMLDivElement>(null);
  const mobileLabelInputRef = useRef<HTMLInputElement | null>(null);

  const cycleNodeMastery = (nodeId: string) => {
    const order: readonly NodeMasteryState[] = ['unseen', 'learning', 'mastered'];
    const nextNodes = nodes.map((n) => {
      if (n.id !== nodeId) return n;
      const cur: NodeMasteryState = n.mastery ?? 'unseen';
      const nextState = order[(order.indexOf(cur) + 1) % order.length] ?? 'unseen';
      return { ...n, mastery: nextState };
    });
    void saveActivePayload({ nodes: nextNodes });
  };

  const masteredNodesCount = visibleNodes.filter((n) => n.mastery === 'mastered').length;
  const skillTreePct =
    visibleNodes.length > 0 ? Math.round((masteredNodesCount / visibleNodes.length) * 100) : 0;
  const labelInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNewScope(activeUniverse);
  }, [activeUniverse]);

  useEffect(() => {
    setSelectedId(visibleNodes[0]?.id ?? 'n-root');
  }, [activeCollection?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const workspaceLabel =
    activeWorkspaceId === 'all'
      ? 'all-workspaces'
      : (workspaces[activeWorkspaceId]?.name ?? activeWorkspaceId);

  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const persist = (nextNodes: MindNode[]) => {
    void saveActivePayload({ nodes: nextNodes });
  };

  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const mergeMindMapNodes = (base: MindNode[], imported: MindNode[]): MindNode[] => {
    const scoped = imported.map((n) => ({ ...n, universeScope: activeUniverse }));
    if (base.length === 0) return scoped;
    const prefix = `imp-${Date.now().toString(36)}-`;
    const existingRoot = base.find((n) => n.parentId === null) ?? base[0]!;
    const mergedImported: MindNode[] = scoped.map((n) => ({
      ...n,
      id: `${prefix}${n.id}`,
      parentId: n.parentId ? `${prefix}${n.parentId}` : existingRoot.id,
    }));
    return [...base, ...mergedImported];
  };

  const handleCommitImport = async ({
    data: parsed,
    targetWorkspaceId,
    mode,
    collectionTarget,
    newCollectionName,
  }: SmartImportCommitPayload) => {
    if (parsed.moduleId !== 'mindmaps') return;
    if (parsed.items.length === 0) return;

    const scoped: MindNode[] = parsed.items.map((n) => ({
      ...n,
      universeScope: activeUniverse,
    }));

    if (collectionTarget === 'new') {
      const rootLabel = (scoped.find((n) => n.parentId === null) ?? scoped[0])?.label;
      const name = newCollectionName?.trim() || rootLabel || 'Imported Mind Map';
      await createCollection(name, { nodes: scoped }, activeUniverse, targetWorkspaceId);
      setSelectedId(scoped[0]?.id ?? 'n-root');
      return;
    }

    if (
      resolveToolWorkspaceId(targetWorkspaceId) ===
      (activeCollection?.workspaceId ?? resolveToolWorkspaceId(activeWorkspaceId))
    ) {
      const nextNodes = mode === 'replace' ? scoped : mergeMindMapNodes(nodes, scoped);
      await saveActivePayload({ nodes: nextNodes });
      setSelectedId(nextNodes[0]?.id ?? 'n-root');
      return;
    }

    await updateTargetWorkspaceCollectionPayload<MindMapPayload>(
      'mindmaps',
      targetWorkspaceId,
      STARTER_MAP,
      (existing) => ({
        nodes:
          mode === 'replace'
            ? scoped
            : mergeMindMapNodes(Array.isArray(existing?.nodes) ? existing.nodes : [], scoped),
      }),
    );
  };

  const handleExport = () =>
    exportJsonBackup('mindmaps', activeCollection?.name ?? workspaceLabel, {
      nodes: visibleNodes,
    });

  const handleAddChild = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) {
      setFormError('Enter a concept label for the new node.');
      return;
    }
    setFormError(null);
    if (visibleNodes.length === 0) {
      const rootNode: MindNode = {
        id: `n-${Date.now().toString(36)}`,
        label: trimmed,
        parentId: null,
        x: 380,
        y: 195,
        universeScope: newScope,
      };
      persist([...nodes, rootNode]);
      setSelectedId(rootNode.id);
      setNewLabel('');
      return;
    }
    const parent = visibleNodes.find((n) => n.id === selectedId) ?? visibleNodes[0]!;
    const angle = (visibleNodes.length * 1.15) % (Math.PI * 2);
    const created: MindNode = {
      id: `n-${Date.now().toString(36)}`,
      label: trimmed,
      parentId: parent.id,
      x: Math.max(70, Math.min(730, Math.round(parent.x + Math.cos(angle) * 165))),
      y: Math.max(50, Math.min(370, Math.round(parent.y + Math.sin(angle) * 115))),
      universeScope: newScope,
    };
    persist([...nodes, created]);
    setSelectedId(created.id);
    setNewLabel('');
  };

  const handleScopeChange = (id: string, nextScope: UniverseScope) => {
    persist(nodes.map((n) => (n.id === id ? { ...n, universeScope: nextScope } : n)));
  };

  const undoStack = useRef<MindNode[][]>([]);
  const mapId = useRef(activeCollection?.id);
  useEffect(() => {
    undoStack.current = [];
    mapId.current = activeCollection?.id;
  }, [activeCollection?.id]);
  function undo() {
    if (mapId.current !== activeCollection?.id) return;
    const snapshot = undoStack.current.pop();
    if (snapshot) persist(snapshot);
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'z' &&
        !e.shiftKey &&
        !(e.target as HTMLElement)?.closest('input,textarea,[contenteditable]') &&
        undoStack.current.length
      ) {
        e.preventDefault();
        undo();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });

  useEffect(() => {
    const unsubs = [
      subscribeLumiBridge('mindmap:addNode', ({ label, parentId }) => {
        const parent = (parentId && nodes.find((n) => n.id === parentId)) || nodes[0];
        const angle = (nodes.length * 1.15) % (Math.PI * 2);
        const created: MindNode = {
          id: `n-lumi-${Date.now().toString(36)}`,
          label,
          parentId: parent ? parent.id : null,
          x: parent ? Math.max(70, Math.min(730, Math.round(parent.x + Math.cos(angle) * 165))) : 380,
          y: parent ? Math.max(50, Math.min(370, Math.round(parent.y + Math.sin(angle) * 115))) : 185,
          universeScope: newScope,
        };
        persist([...nodes, created]);
        setSelectedId(created.id);
        return true;
      }),
      subscribeLumiBridge('mindmap:focusNode', ({ query }) => {
        const hit = nodes.find((n) => n.label.toLowerCase().includes(query.toLowerCase()));
        if (!hit) return false;
        setSelectedId(hit.id);
        return true;
      }),
      subscribeLumiBridge('mindmap:fitView', () => {
        setZoom(1);
        return true;
      }),
    ];
    return () => unsubs.forEach((fn) => fn());
  });
  const handleDeleteNode = () => {
    const target = nodes.find((n) => n.id === selectedId);
    if (!target || target.parentId === null) return;
    requestDelete({
      title: 'Delete mind-map branch?',
      description: `Remove "${target.label}" and any child nodes connected under it?`,
      confirmLabel: 'Delete Branch',
      onConfirm: () => {
        const { before, after: filtered } = removeBranch(nodes, selectedId);
        undoStack.current.push(before);
        pushSmartToast('Node deleted', 'info', {
          durationMs: 6000,
          actionLabel: 'Undo',
          onAction: () => {
            if (undoStack.current.at(-1) === before) undo();
          },
        });
        persist(filtered);
        setSelectedId(filtered[0]?.id ?? 'n-root');
      },
    });
  };

  const onNodePointerDown = (node: MindNode, event: ReactPointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedId(node.id);
    dragRef.current = {
      id: node.id,
      startX: event.clientX,
      startY: event.clientY,
      originX: node.x,
      originY: node.y,
    };
  };

  const onNodePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (event.clientX - drag.startX) / zoom;
    const dy = (event.clientY - drag.startY) / zoom;
    const nextX = Math.max(60, Math.min(760, Math.round(drag.originX + dx)));
    const nextY = Math.max(40, Math.min(390, Math.round(drag.originY + dy)));
    persist(nodes.map((n) => (n.id === drag.id ? { ...n, x: nextX, y: nextY } : n)));
  };

  const onNodePointerUp = () => {
    dragRef.current = null;
  };

  const nodeMap = new Map(visibleNodes.map((n) => [n.id, n]));
  const selectedNode = nodeMap.get(selectedId) ?? visibleNodes[0] ?? null;
  const center = selectedNode?.x;
  useEffect(()=>{
    const viewport=mapViewport.current;
    if(!viewport||center===undefined||dragRef.current)return;
    const align=()=>{viewport.scrollLeft=Math.max(0,center*zoom-viewport.clientWidth/2)};
    align();
    const observer=new ResizeObserver(align);
    observer.observe(viewport);
    return ()=>observer.disconnect();
  },[zoom,activeCollection?.id,selectedNode?.id,center]);

  return (
    <div className="space-y-4">
      <ToolCollectionBar
        toolType="mindmaps"
        collections={collections}
        activeCollection={activeCollection}
        activePayload={activePayload}
        onSelect={selectCollection}
        onCreate={(name) => createCollection(name, EMPTY_MINDMAP, activeUniverse)}
        onRename={renameCollection}
        onDuplicate={duplicateCollection}
        onDelete={deleteCollection}
        onScopeChange={updateCollectionScope}
        hiddenCount={hiddenCount}
        showOtherUniverse={showOtherUniverse}
        onToggleShowOtherUniverse={() => setShowOtherUniverse((v) => !v)}
      />

      {!isLoading && !activeCollection ? (
        <div className="glass-card flex flex-col items-center justify-center rounded-locus-lg p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            No mind maps in this view yet
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Create a new mind map file to organize concepts visually.
          </p>
          <FlowButton
            variant="accent"
            size="md"
            onClick={() => void createCollection('New Mind Map', EMPTY_MINDMAP, activeUniverse)}
            className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>Create Mind Map</span>
          </FlowButton>
        </div>
      ) : (
        <section className="glass-card rounded-locus-lg p-4 sm:p-6">
          {/* Desktop Controls Bar (collapsed into compact floating pill on mobile < md:) */}
          <div className="hidden flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4 md:flex">
            <form
              onSubmit={handleAddChild}
              noValidate
              className="flex flex-1 flex-wrap items-center gap-2"
            >
              <label htmlFor="mindmap-node-input" className="sr-only">
                New mind map node label
              </label>
              <input
                ref={labelInputRef}
                id="mindmap-node-input"
                type="text"
                value={newLabel}
                onChange={(e) => {
                  setNewLabel(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={
                  visibleNodes.length === 0
                    ? 'Enter root topic to start map...'
                    : 'Add child concept to selected node...'
                }
                className="min-h-[40px] min-w-[200px] flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <FlowButton
                variant="accent"
                size="md"
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Node</span>
              </FlowButton>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <AIToolsTriggerButton
                toolId="mind-map-expander"
                testId="mindmaps-ai-tools-btn"
              />
              <div className="inline-flex items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] overflow-hidden">
                <motion.button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.7, Math.round((z - 0.1) * 10) / 10))}
                  aria-label="Zoom out mind map"
                  whileTap={{ scale: 0.9 }}
                  className="h-9 w-9 shrink-0 items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--border-subtle)]/40"
                >
                  <ZoomOut className="h-4 w-4" aria-hidden="true" />
                </motion.button>
                <motion.button
                  type="button"
                  onClick={() => setZoom(1)}
                  aria-label="Reset mind map zoom to 100%"
                  title="Reset zoom (100%)"
                  whileTap={{ scale: 0.9 }}
                  className="h-9 min-w-[48px] shrink-0 px-2 text-center font-mono text-xs tabular-nums text-[var(--text-secondary)] hover:bg-[var(--border-subtle)]/40"
                >
                  {Math.round(zoom * 100)}%
                </motion.button>
                <motion.button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.4, Math.round((z + 0.1) * 10) / 10))}
                  aria-label="Zoom in mind map"
                  whileTap={{ scale: 0.9 }}
                  className="h-9 w-9 shrink-0 items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--border-subtle)]/40"
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                </motion.button>
              </div>
              <FlowButton
                variant="danger"
                size="sm"
                onClick={handleDeleteNode}
                disabled={
                  !nodeMap.get(selectedId) || nodeMap.get(selectedId)?.parentId === null
                }
                aria-label="Delete selected node"
                leadingIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                className="h-9 w-9 shrink-0 rounded-locus-sm px-0 text-xs font-medium"
              />
              <ImportExportActions
                moduleId="mindmaps"
                open={importOpen}
                onOpenChange={setImportOpen}
                onCommitImport={handleCommitImport}
                onExport={handleExport}
                activeCollectionName={activeCollection?.name}
                collectionUnitLabel={TOOL_COLLECTION_META.mindmaps.singular}
                className="ml-1"
              />
            </div>
          </div>

          {/* Scope Bar: New Node Scope + Selected Node Scope Pill */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
            <UniverseScopeSelector
              value={newScope}
              onChange={setNewScope}
              compact
              label="New node:"
            />
            {selectedNode ? (
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="truncate max-w-[180px]">
                  Selected:{' '}
                  <strong className="text-[var(--text-primary)]">{selectedNode.label}</strong>
                </span>
                <button
                  type="button"
                  data-testid="mindmap-cycle-mastery-btn"
                  onClick={() => cycleNodeMastery(selectedNode.id)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[10px] font-semibold capitalize transition',
                    selectedNode.mastery === 'mastered'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300'
                      : selectedNode.mastery === 'learning'
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                  )}
                >
                  {selectedNode.mastery ?? 'unseen'} (Click to cycle)
                </button>
                <UniverseScopePill
                  scope={selectedNode.universeScope}
                  onChange={(nextScope) => handleScopeChange(selectedNode.id, nextScope)}
                />
              </div>
            ) : null}
          </div>

          {/* RPG Skill-Tree Mastery Progress Bar */}
          {visibleNodes.length > 0 && (
            <div
              data-testid="mindmap-skill-tree-bar"
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 px-3.5 py-2 text-xs"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                  {masteredNodesCount} / {visibleNodes.length} Nodes Mastered · {skillTreePct}%
                </span>
                <div className="h-1.5 min-w-[80px] flex-1 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${skillTreePct}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHighlightUnseenOnly((v) => !v)}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition',
                  highlightUnseenOnly
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {highlightUnseenOnly ? 'Showing Unseen Focus' : 'Highlight Unseen'}
              </button>
            </div>
          )}

          {formError ? (
            <p
              role="alert"
              className="mt-2.5 text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400"
            >
              {formError}
            </p>
          ) : null}

          {/* Interactive SVG + Draggable Node Stage or Empty State */}
          {visibleNodes.length === 0 ? (
            <div className="mt-5">
              <SmartModuleEmptyState
                title="No nodes in this map yet"
                description="Start a concept tree manually or ask LOCUS AI for an auto-laid-out topic hierarchy."
                manualLabel="Create Manually"
                onCreateManual={() => labelInputRef.current?.focus()}
                onOpenAiImport={() => setImportOpen(true)}
              />
            </div>
          ) : (
            <div ref={mapViewport} className="mt-4 overflow-auto rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]">
              <div
                className="relative h-[430px] min-w-full origin-top-left transition-transform duration-150 md:min-w-[780px]"
                style={{ transform: `scale(${zoom})` }}
              >
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  {visibleNodes.map((node) => {
                    if (!node.parentId) return null;
                    const parent = nodeMap.get(node.parentId);
                    if (!parent) return null;
                    const midX = (parent.x + node.x) / 2;
                    const bothMastered =
                      parent.mastery === 'mastered' && node.mastery === 'mastered';
                    return (
                      <path
                        key={`edge-${node.id}`}
                        d={`M ${parent.x} ${parent.y} C ${midX} ${parent.y}, ${midX} ${node.y}, ${node.x} ${node.y}`}
                        fill="none"
                        stroke={bothMastered ? '#10B981' : 'var(--accent-primary)'}
                        strokeOpacity={bothMastered ? 0.92 : 0.45}
                        strokeWidth={bothMastered ? 3.2 : 2}
                        style={
                          bothMastered
                            ? { filter: 'drop-shadow(0 0 6px rgba(16,185,129,0.5))' }
                            : undefined
                        }
                      />
                    );
                  })}
                </svg>

                {visibleNodes.map((node) => {
                  const isSelected = node.id === selectedId;
                  const isRoot = node.parentId === null;
                  const mastery = node.mastery ?? 'unseen';
                  const dimmed = highlightUnseenOnly && mastery !== 'unseen';
                  return (
                    <motion.div
                      key={node.id}
                      style={{
                        position: 'absolute',
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        display: 'inline-flex',
                      }}
                      whileHover={{ y: -4 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      <button
                        type="button"
                        data-lumi-id={node.id}
                        data-mastery={mastery}
                        onClick={() => {
                          if (connectSourceId && connectSourceId !== node.id) {
                            persist(
                              nodes.map((n) =>
                                n.id === node.id ? { ...n, parentId: connectSourceId } : n,
                              ),
                            );
                            setConnectSourceId(null);
                            pushSmartToast('Nodes connected');
                          }
                        }}
                        onDoubleClick={() => cycleNodeMastery(node.id)}
                        onPointerDown={(e) => onNodePointerDown(node, e)}
                        onPointerMove={onNodePointerMove}
                        onPointerUp={onNodePointerUp}
                        className={cn(
                          'relative inline-flex items-center gap-1.5 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-locus-md border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shadow-md select-none active:cursor-grabbing transition',
                          dimmed && 'opacity-35',
                          mastery === 'mastered'
                            ? 'border-emerald-500 bg-emerald-500/15 text-[var(--text-primary)] shadow-[0_0_14px_rgba(16,185,129,0.3)]'
                            : isRoot
                              ? 'border-transparent bg-[var(--accent-primary)] text-[var(--text-primary)] shadow-[0_0_14px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)]'
                              : isSelected
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_0_1px_var(--accent-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/80',
                        )}
                      >
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full',
                            mastery === 'mastered'
                              ? 'bg-emerald-500'
                              : mastery === 'learning'
                                ? 'bg-amber-400'
                                : 'bg-[var(--border-strong)]',
                          )}
                          aria-hidden="true"
                        />
                        <span>{node.label}</span>
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          <p className="mt-3 text-xs text-[var(--text-muted)]">
            Drag any node to reposition · Click a node to select it as parent for new branches.
          </p>

          {/* Mobile Floating Bottom Pill (< md:) */}
          <div
            data-testid="mindmap-mobile-pill"
            className="fixed bottom-[82px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-1 shadow-xl backdrop-blur-xl md:hidden"
          >
            <button
              type="button"
              data-testid="mindmap-mobile-add-btn"
              onClick={() => {
                setMobileToolsOpen(true);
                window.setTimeout(() => mobileLabelInputRef.current?.focus(), 90);
              }}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-[var(--accent-primary)] px-3 text-[11px] font-semibold whitespace-nowrap text-[var(--accent-contrast)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Node</span>
            </button>
            <button
              type="button"
              data-testid="mindmap-mobile-connect-btn"
              onClick={() => {
                if (connectSourceId) {
                  setConnectSourceId(null);
                  return;
                }
                const source = visibleNodes.find((n) => n.id === selectedId) ?? visibleNodes[0];
                if (!source) return;
                setConnectSourceId(source.id);
                pushSmartToast(`Tap another node to link under "${source.label}"`);
              }}
              className={cn(
                'inline-flex min-h-[40px] items-center gap-1 rounded-full px-2.5 text-[11px] font-medium whitespace-nowrap transition',
                connectSourceId
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]',
              )}
            >
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{connectSourceId ? 'Tap Target' : 'Connect'}</span>
            </button>
            <button
              type="button"
              data-testid="mindmap-mobile-fit-btn"
              onClick={() => {
                setZoom(1);
                if (mapViewport.current) {
                  mapViewport.current.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
                }
              }}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full px-2.5 text-[11px] font-medium whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Fit View</span>
            </button>
            <button
              type="button"
              data-testid="mindmap-mobile-tools-btn"
              onClick={() => setMobileToolsOpen(true)}
              aria-label="Open Mind Map tools"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full px-2.5 text-[11px] font-medium whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tools</span>
            </button>
          </div>

          <BottomSheet
            open={mobileToolsOpen}
            onClose={() => setMobileToolsOpen(false)}
            title="Mind Map Tools"
          >
            <div className="space-y-4 pb-2">
              <form
                onSubmit={(e) => {
                  handleAddChild(e);
                  if (newLabel.trim()) setMobileToolsOpen(false);
                }}
                noValidate
                className="flex items-center gap-2"
              >
                <input
                  ref={mobileLabelInputRef}
                  type="text"
                  value={newLabel}
                  onChange={(e) => {
                    setNewLabel(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="New concept node label..."
                  className="min-h-[44px] min-w-0 flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)]"
                />
                <FlowButton
                  variant="accent"
                  size="md"
                  type="submit"
                  className="min-h-[44px] shrink-0 px-3.5 text-xs font-semibold"
                >
                  Add
                </FlowButton>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center overflow-hidden rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.7, Math.round((z - 0.1) * 10) / 10))}
                    aria-label="Zoom out mind map"
                    className="min-h-[40px] px-3 text-xs text-[var(--text-secondary)]"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="min-h-[40px] px-3 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.4, Math.round((z + 0.1) * 10) / 10))}
                    aria-label="Zoom in mind map"
                    className="min-h-[40px] px-3 text-xs text-[var(--text-secondary)]"
                  >
                    +
                  </button>
                </div>

                <FlowButton
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    handleDeleteNode();
                    setMobileToolsOpen(false);
                  }}
                  disabled={
                    !nodeMap.get(selectedId) || nodeMap.get(selectedId)?.parentId === null
                  }
                  className="min-h-[40px] px-3 text-xs"
                >
                  Delete Selected
                </FlowButton>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <AIToolsTriggerButton
                  toolId="mind-map-expander"
                  testId="mindmaps-mobile-ai-tools-btn"
                />
                <ImportExportActions
                  moduleId="mindmaps"
                  open={importOpen}
                  onOpenChange={setImportOpen}
                  onCommitImport={handleCommitImport}
                  onExport={handleExport}
                  activeCollectionName={activeCollection?.name}
                  collectionUnitLabel={TOOL_COLLECTION_META.mindmaps.singular}
                />
              </div>
            </div>
          </BottomSheet>
        </section>
      )}
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
