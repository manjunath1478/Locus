import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  isItemVisibleInUniverse,
  type UniverseScope,
} from '@/features/universe/universeUtils';
import type { ToolCollectionRecord } from '@/lib/dexie';
import {
  buildDuplicateCollectionName,
  loadActiveCollectionSelection,
  makeCollectionId,
  migrateAndLoadToolCollections,
  parseCollectionPayload,
  removeToolCollectionRecord,
  resolveToolWorkspaceId,
  saveActiveCollectionSelection,
  saveToolCollectionRecord,
  syncCollectionPayloadToToolsStore,
  TOOL_COLLECTIONS_CHANGED_EVENT,
  type ToolCollectionsChangedDetail,
} from '@/lib/toolCollections';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import type { ToolType } from '@/types/database';

export interface UseToolCollectionsOptions<T> {
  toolType: ToolType;
  starterPayload: T;
  emptyPayload: T;
}

export function useToolCollections<T>({
  toolType,
  starterPayload,
  emptyPayload,
}: UseToolCollectionsOptions<T>) {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);

  const starterRef = useRef(starterPayload);
  const emptyRef = useRef(emptyPayload);
  starterRef.current = starterPayload;
  emptyRef.current = emptyPayload;

  const [allCollections, setAllCollections] = useState<ToolCollectionRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showOtherUniverse, setShowOtherUniverse] = useState(false);

  const reload = useCallback(async () => {
    setIsLoading(true);
    try {
      const loaded = await migrateAndLoadToolCollections<T>(
        toolType,
        activeWorkspaceId,
        starterRef.current,
      );
      setAllCollections(loaded);
      const savedSelection = loadActiveCollectionSelection(toolType, activeWorkspaceId);
      setSelectedId((prev) => {
        const candidate = prev ?? savedSelection;
        if (candidate && loaded.some((c) => c.id === candidate)) {
          return candidate;
        }
        return loaded[0]?.id ?? null;
      });
    } finally {
      setIsLoading(false);
    }
  }, [toolType, activeWorkspaceId]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    void migrateAndLoadToolCollections<T>(
      toolType,
      activeWorkspaceId,
      starterRef.current,
    ).then((loaded) => {
      if (cancelled) return;
      setAllCollections(loaded);
      const savedSelection = loadActiveCollectionSelection(toolType, activeWorkspaceId);
      const nextId =
        savedSelection && loaded.some((c) => c.id === savedSelection)
          ? savedSelection
          : (loaded[0]?.id ?? null);
      setSelectedId(nextId);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [toolType, activeWorkspaceId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleChanged = (event: Event) => {
      const custom = event as CustomEvent<ToolCollectionsChangedDetail>;
      const detail = custom.detail;
      if (!detail || detail.toolType !== toolType) return;
      if (
        activeWorkspaceId !== 'all' &&
        resolveToolWorkspaceId(activeWorkspaceId) !== detail.workspaceId
      ) {
        return;
      }
      if (detail.collectionId) {
        setSelectedId(detail.collectionId);
      }
      void reload();
    };
    window.addEventListener(TOOL_COLLECTIONS_CHANGED_EVENT, handleChanged);
    return () => {
      window.removeEventListener(TOOL_COLLECTIONS_CHANGED_EVENT, handleChanged);
    };
  }, [toolType, activeWorkspaceId, reload]);

  const visibleInActiveUniverse = useMemo(
    () =>
      allCollections.filter((c) =>
        isItemVisibleInUniverse(c.universeScope, activeUniverse),
      ),
    [allCollections, activeUniverse],
  );

  const hiddenCount = Math.max(
    0,
    allCollections.length - visibleInActiveUniverse.length,
  );

  const displayedCollections = showOtherUniverse
    ? allCollections
    : visibleInActiveUniverse;

  const activeCollection = useMemo(
    () =>
      displayedCollections.find((c) => c.id === selectedId) ??
      displayedCollections[0] ??
      null,
    [displayedCollections, selectedId],
  );

  const activePayload = useMemo(
    () =>
      activeCollection
        ? parseCollectionPayload<T>(activeCollection, emptyRef.current)
        : emptyRef.current,
    [activeCollection],
  );

  const selectCollection = useCallback(
    (id: string) => {
      setSelectedId(id);
      saveActiveCollectionSelection(toolType, activeWorkspaceId, id);
    },
    [toolType, activeWorkspaceId],
  );

  const saveActivePayload = useCallback(
    async (nextPayload: T, targetCollectionId?: string) => {
      const target = targetCollectionId
        ? allCollections.find((c) => c.id === targetCollectionId) ?? activeCollection
        : activeCollection;

      if (!target) {
        const now = Date.now();
        const ws = resolveToolWorkspaceId(activeWorkspaceId);
        const created: ToolCollectionRecord = {
          id: makeCollectionId(toolType),
          toolType,
          workspaceId: ws,
          name: 'Default',
          universeScope: activeUniverse,
          payloadJson: JSON.stringify(nextPayload),
          createdAt: now,
          updatedAt: now,
        };
        await saveToolCollectionRecord(created);
        setAllCollections((prev) => [...prev, created]);
        setSelectedId(created.id);
        saveActiveCollectionSelection(toolType, activeWorkspaceId, created.id);
        syncCollectionPayloadToToolsStore(toolType, ws, nextPayload);
        return;
      }

      const updated: ToolCollectionRecord = {
        ...target,
        payloadJson: JSON.stringify(nextPayload),
        updatedAt: Date.now(),
      };
      setAllCollections((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
      await saveToolCollectionRecord(updated);
      syncCollectionPayloadToToolsStore(toolType, updated.workspaceId, nextPayload);
    },
    [allCollections, activeCollection, activeWorkspaceId, activeUniverse, toolType],
  );

  const createCollection = useCallback(
    async (
      name: string,
      initialPayload?: T,
      scope: UniverseScope = activeUniverse,
      targetWorkspaceId?: string,
    ): Promise<ToolCollectionRecord> => {
      const cleanName = name.trim() || 'Untitled';
      const resolvedWs = resolveToolWorkspaceId(
        targetWorkspaceId ?? activeWorkspaceId,
      );
      const now = Date.now();
      const payloadToSave = initialPayload ?? emptyRef.current;
      const created: ToolCollectionRecord = {
        id: makeCollectionId(toolType),
        toolType,
        workspaceId: resolvedWs,
        name: cleanName,
        universeScope: scope,
        payloadJson: JSON.stringify(payloadToSave),
        createdAt: now,
        updatedAt: now,
      };
      await saveToolCollectionRecord(created);
      syncCollectionPayloadToToolsStore(toolType, resolvedWs, payloadToSave);

      const belongsInView =
        activeWorkspaceId === 'all' ||
        resolvedWs === resolveToolWorkspaceId(activeWorkspaceId);
      if (belongsInView) {
        setAllCollections((prev) => [...prev, created]);
        setSelectedId(created.id);
        saveActiveCollectionSelection(toolType, activeWorkspaceId, created.id);
      }
      return created;
    },
    [toolType, activeUniverse, activeWorkspaceId],
  );

  const renameCollection = useCallback(
    async (id: string, nextName: string) => {
      const clean = nextName.trim();
      if (!clean) return;
      const target = allCollections.find((c) => c.id === id);
      if (!target) return;
      const updated: ToolCollectionRecord = {
        ...target,
        name: clean,
        updatedAt: Date.now(),
      };
      setAllCollections((prev) =>
        prev.map((c) => (c.id === id ? updated : c)),
      );
      await saveToolCollectionRecord(updated);
    },
    [allCollections],
  );

  const duplicateCollection = useCallback(
    async (id: string): Promise<ToolCollectionRecord | null> => {
      const source = allCollections.find((c) => c.id === id);
      if (!source) return null;
      const copyName = buildDuplicateCollectionName(
        source.name,
        allCollections.map((c) => c.name),
      );
      const now = Date.now();
      const created: ToolCollectionRecord = {
        ...source,
        id: makeCollectionId(toolType),
        name: copyName,
        createdAt: now,
        updatedAt: now,
      };
      setAllCollections((prev) => [...prev, created]);
      setSelectedId(created.id);
      saveActiveCollectionSelection(toolType, activeWorkspaceId, created.id);
      await saveToolCollectionRecord(created);
      return created;
    },
    [allCollections, toolType, activeWorkspaceId],
  );

  const deleteCollection = useCallback(
    async (id: string) => {
      const remaining = allCollections.filter((c) => c.id !== id);
      setAllCollections(remaining);
      if (selectedId === id) {
        const nextVisible = remaining.filter((c) =>
          isItemVisibleInUniverse(c.universeScope, activeUniverse),
        );
        const nextId = nextVisible[0]?.id ?? null;
        setSelectedId(nextId);
        if (nextId) {
          saveActiveCollectionSelection(toolType, activeWorkspaceId, nextId);
        }
      }
      await removeToolCollectionRecord(id);
    },
    [allCollections, selectedId, activeUniverse, toolType, activeWorkspaceId],
  );

  const updateCollectionScope = useCallback(
    async (id: string, scope: UniverseScope) => {
      const target = allCollections.find((c) => c.id === id);
      if (!target) return;
      const previousScope = target.universeScope;
      const updated: ToolCollectionRecord = {
        ...target,
        universeScope: scope,
        updatedAt: Date.now(),
      };
      setAllCollections((prev) =>
        prev.map((c) => (c.id === id ? updated : c)),
      );
      await saveToolCollectionRecord(updated);

      if (!isItemVisibleInUniverse(scope, activeUniverse)) {
        const destLabel = scope === 'batchify' ? 'Batchify' : 'StudyVibe';
        pushSmartToast(`Moved "${target.name}" to ${destLabel}`, 'info', {
          durationMs: 5000,
          actionLabel: 'Undo',
          onAction: () => {
            const reverted: ToolCollectionRecord = {
              ...updated,
              universeScope: previousScope,
              updatedAt: Date.now(),
            };
            setAllCollections((prev) =>
              prev.map((c) => (c.id === id ? reverted : c)),
            );
            setSelectedId(id);
            void saveToolCollectionRecord(reverted);
          },
        });
      }
    },
    [allCollections, activeUniverse],
  );

  return {
    collections: displayedCollections,
    allCollections,
    hiddenCount,
    showOtherUniverse,
    setShowOtherUniverse,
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
    reload,
  };
}
