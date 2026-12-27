import { upstream, needsRefresher } from '@/lib/batchStudy';
import { offlineDb } from '@/lib/dexie';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { recordResult } from '@/lib/local-ai/studyKitGenerator';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { useMemo, useState, useEffect, useRef } from 'react';
import {
  ReactFlow,
  MarkerType,
  Background,
  Handle,
  type NodeProps,
  Controls,
  Position,
  type Node,
  type Edge,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Play, Check } from 'lucide-react';
import { type CanvasProps } from './CourseRoadmapBoard';
import {
  branches,
  groupMatches,
  initialBranches,
  matches,
  type TreeVideo,
} from '@/lib/roadmapViews';
import { formatMinutes } from '@/lib/batchifyEngine';
import { subscribeLumiBridge } from '@/lib/lumi/lumiDomBridge';

function Refresher({ video, close }: { video: TreeVideo; close: () => void }) {
  const [seconds, setSeconds] = useState(120);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const end = Date.now() + 120000;
    const timer = setInterval(
      () => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000))),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <BottomSheet open title="2-Min Refresher" description={video.title} onClose={close}>
      <p className="font-mono text-2xl text-[var(--accent-primary)]">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </p>
      <p className="my-3">
        {seconds > 60
          ? 'Recall the core idea from memory. Why does it work?'
          : seconds > 0
            ? 'Walk through one example and one edge case.'
            : 'Check your example and restate the key idea.'}
      </p>
      <textarea
        rows={4}
        className="mb-3 w-full rounded-locus-sm bg-[var(--bg-input)] p-3"
        aria-label="Recall exercise"
        placeholder="Practice here or answer aloud…"
      />
      <button
        className="study-chip"
        onClick={() =>
          void recordResult(video, {
            lastReviewedAt: Date.now(),
            nextReviewAt: Date.now() + 14 * 86400000,
          })
            .then(close)
            .catch(() => setFailed(true))
        }
      >
        Mark reviewed
      </button>
      {failed && <span>Could not save your review.</span>}
    </BottomSheet>
  );
}
const nodeTypes = {
  course: ({ data }: NodeProps) => (
    <>
      <Handle position={Position.Left} type="source" id="left" />
      {data.label as React.ReactNode}
      <Handle position={Position.Right} type="source" id="right" />
    </>
  ),
};
export default function CourseMindMapView({
  batch,
  groups,
  activeVideoId,
  onPlay,
  query,
}: CanvasProps) {
  const [expandedModuleIds, expand] = useState(initialBranches),
    [balanced, balance] = useState(true);
  const flow = useRef<ReactFlowInstance | null>(null),
    branch = useRef<string>(
      groups.find((g) => g.videoIds.includes(activeVideoId ?? ''))?.id ?? groups[0]?.id ?? '',
    ),
    didInitialFitRef = useRef(false);
  const [selected, select] = useState('');
  const [review, setReview] = useState<TreeVideo>();
  const records = useOfflineQuery(
    () => offlineDb.topicMastery.where('batchId').equals(batch.id).toArray(),
    [batch.id],
  );
  const root = 'course-root';
  const { baseNodes, baseEdges, parents, green, visible } = useMemo(() => {
    const mastery = new Map(records?.map((r) => [r.videoId, r]));
    const touch = (v: TreeVideo) =>
      Math.max(Date.parse(v.updated_at) || 0, mastery.get(v.id)?.lastReviewedAt ?? 0);
    const byGroup = new Map(groups.map((g) => [g.id, g]));
    const parents = new Map<string, string[]>();
    const green = new Set<string>();
    const nodes: Node[] = [],
      edges: Edge[] = [];
  const visible = groups.filter((g) => groupMatches(g, query));
  const minutes = groups.reduce((n, g) => n + g.seconds, 0) / 60,
    done = groups.reduce((n, g) => n + g.done, 0),
    total = groups.reduce((n, g) => n + g.total, 0);
  const pct = Math.round((100 * done) / (total || 1));
  parents.set(root, []);
  if (total && done === total) green.add(root);
  const moduleNames = new Map(groups.map((g) => [g.title, g.id]));
  const prereqs = (ids: string[] = []) => ids.map((id) => moduleNames.get(id) ?? id);
  for (const g of groups) {
    parents.set(g.id, [root, ...prereqs(g.prerequisites)]);
    for (const v of g.items) parents.set(v.id, [g.id, ...(v.requires ?? [])]);
  }
  nodes.push({
    id: root,
    type: 'course',
    position: { x: 0, y: 0 },
    sourcePosition: Position.Right,
    className: 'map-card root',
    data: {
      label: (
        <div className="study-stack">
          <strong className="text-base">{batch.title}</strong>
          <span>
            {pct}% · {formatMinutes(minutes)}
          </span>
          <div className="h-1 bg-[var(--border-subtle)]">
            <div className="h-full bg-[var(--accent-primary)]" style={{ width: pct + '%' }} />
          </div>
        </div>
      ),
    },
  });
  const sections = branches(visible, expandedModuleIds).map(({ group, leaves }, i) => {
    const items = leaves.filter(
      (v) => !query || group.title.toLowerCase().includes(query.toLowerCase()) || matches(v, query),
    );
    return {
      group,
      items,
      side: balanced && i % 2 ? -1 : 1,
      height: Math.max(120, items.length * 124),
    };
  });
  for (const side of [1, -1]) {
    const list = sections.filter((s) => s.side === side);
    let cursor = 60 - list.reduce((n, s) => n + s.height, 0) / 2;
    function add(
      id: string,
      parent: string,
      x: number,
      y: number,
      label: React.ReactNode,
      kind: string,
      moduleId: string,
      complete: boolean,
      video?: TreeVideo,
    ) {
      if (id !== moduleId) parents.set(id, [parent, ...(video?.requires ?? [])]);
      const group = byGroup.get(moduleId);
      const lessons = video
        ? [video]
        : (group?.items.filter((v) => !v.skipped && (kind !== 'topic' || v.subtopic === label)) ??
          []);
      const mastered =
        complete ||
        (lessons.length > 0 &&
          lessons.every((v) => v.is_completed || mastery.get(v.id)?.status === 'mastered'));
      const decay = needsRefresher(
        mastered,
        lessons.reduce((t, v) => Math.max(t, touch(v)), 0),
      );
      const oldest = decay
        ? lessons.reduce((old, v) => (touch(old) < touch(v) ? old : v))
        : undefined;
      if (mastered && !decay) green.add(id);
      if (oldest)
        label = (
          <>
            {label}
            <button
              className="nodrag text-xs font-semibold text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300"
              onClick={(e) => {
                e.stopPropagation();
                setReview(oldest);
              }}
            >
              2-Min Refresher
            </button>
          </>
        );
      nodes.push({
        id,
        position: { x: x * side, y: y - 42 },
        sourcePosition: side === 1 ? Position.Right : Position.Left,
        targetPosition: side === 1 ? Position.Left : Position.Right,
        className: 'map-card ' + kind + (decay ? ' faded-memory' : mastered ? ' mastered' : ''),
        data: { label, moduleId, video },
      });
      edges.push({
        id: parent + ':' + id,
        source: parent,
        sourceHandle: parent === root ? (side === 1 ? 'right' : 'left') : undefined,
        target: id,
        type: 'default',
        style: {
          stroke: decay ? '#d97706' : mastered ? '#10b981' : 'var(--border-strong)',
          strokeWidth: 2,
        },
      });
    }
    for (const { group: g, items, height } of list) {
      const expanded = expandedModuleIds.has(g.id);
      add(
        g.id,
        root,
        370,
        cursor + height / 2,
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <strong className="line-clamp-2">{g.title}</strong>
            {(!!g.mastered || (g.done === g.total && !!g.total)) && (
              <span className="shrink-0 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300">
                ★ Crown
              </span>
            )}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)]">
            {g.done}/{g.total} · {expanded ? 'Hide' : 'Show'} · {g.items.length}{' '}
            {g.items.length === 1 ? 'lesson' : 'lessons'}
          </span>
        </div>,
        g.done ? 'in-progress' : 'branch',
        g.id,
        !!g.mastered || (g.done === g.total && !!g.total),
      );
      let parent = g.id;
      items.forEach((v, j) => {
        const y = cursor + 62 + j * 124;
        if (!v.subtopic) parent = g.id;
        else if (items[j - 1]?.subtopic !== v.subtopic) {
          let count = 1;
          while (items[j + count]?.subtopic === v.subtopic) count++;
          parent = 'topic-' + v.id;
          add(parent, g.id, 700, y + (count - 1) * 62, v.subtopic, 'topic', g.id, false);
        }
        add(
          v.id,
          parent,
          parent === g.id ? 700 : 1020,
          y,
          <div className="flex items-center gap-2">
            <button
              aria-label={'Play ' + v.title}
              className="nodrag p-1"
              onClick={(e) => {
                e.stopPropagation();
                onPlay(v);
              }}
            >
              {v.is_completed ? <Check size={14} /> : <Play size={13} />}
            </button>
            <span className="min-w-0 flex-1">
              <strong className="line-clamp-2">{v.title}</strong>
              <span className="study-caption">
                <span
                  className={
                    v.tag === 'exam-high-yield'
                      ? 'text-amber-500'
                      : v.tag === 'code-lab'
                        ? 'text-sky-500'
                        : ''
                  }
                >
                  ●
                </span>{' '}
                {v.tag ?? 'core'} · {formatMinutes(v.duration_sec / 60)}
              </span>
            </span>
          </div>,
          'leaf',
          g.id,
          v.is_completed,
          v,
        );
      });
      cursor += height;
    }
  }
  const visibleIds = new Set(visible.map((g) => g.id));
  for (const module of groups) {
    if (!visibleIds.has(module.id)) continue;
    for (const source of new Set(prereqs(module.prerequisites))) {
      if (source === module.id || !visibleIds.has(source)) continue;
      edges.push({
        id: 'prereq:' + source + ':' + module.id,
        source,
        target: module.id,
        style: { stroke: 'var(--accent-primary)', strokeDasharray: '5 5', strokeWidth: 1.6 },
        markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--accent-primary)' },
        ariaLabel: 'Prerequisite for ' + module.title,
      });
    }
  }
  const visibleNodes = new Set(nodes.map((n) => n.id));
  for (const n of nodes) {
    const video = n.data.video as TreeVideo | undefined;
    for (const source of new Set(video?.requires ?? [])) {
      if (source === n.id || !visibleNodes.has(source)) continue;
      edges.push({
        id: 'lesson-prereq:' + source + ':' + n.id,
        source,
        target: n.id,
        style: { stroke: 'var(--accent-primary)', strokeDasharray: '4 5' },
        markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--accent-primary)' },
      });
    }
  }
    return { baseNodes: nodes, baseEdges: edges, parents, green, visible };
  }, [batch.title, groups, expandedModuleIds, balanced, query, records, onPlay]);

  const { nodes, edges } = useMemo(() => {
    if (!selected || !baseNodes.some((n) => n.id === selected)) {
      return { nodes: baseNodes, edges: baseEdges };
    }
    const path = upstream(selected, parents);
    const color = (id: string) => (green.has(id) ? '#10b981' : '#d97706');
    return {
      nodes: baseNodes.map((n) => ({
        ...n,
        style: path.has(n.id)
          ? { borderColor: color(n.id), boxShadow: '0 0 18px ' + color(n.id) + '42' }
          : { opacity: 0.35 },
      })),
      edges: baseEdges.map((e) => {
        if (path.has(e.source) && path.has(e.target)) {
          return {
            ...e,
            style: { ...e.style, stroke: color(e.source), strokeWidth: 3 },
            ...(e.markerEnd ? { markerEnd: { type: MarkerType.ArrowClosed, color: color(e.source) } } : {}),
          };
        }
        return { ...e, style: { ...e.style, opacity: 0.2 } };
      }),
    };
  }, [baseNodes, baseEdges, selected, parents, green]);

  useEffect(() => {
    if (!didInitialFitRef.current) return;
    const timer = setTimeout(() => {
      const instance = flow.current;
      if (!instance) return;
      const subset = instance
        .getNodes()
        .filter((n) =>
          expandedModuleIds.size ? n.data.moduleId === branch.current : !n.data.video,
        );
      void instance.fitView({
        nodes: subset.length ? subset : undefined,
        duration: 280,
        padding: 0.18,
        minZoom: 0.2,
        maxZoom: 1.05,
      });
    }, 90);
    return () => clearTimeout(timer);
  }, [expandedModuleIds, balanced]);
  useEffect(() => {
    const unsubs = [
      subscribeLumiBridge('mindmap:fitView', () => {
        void flow.current?.fitView({ duration: 320, padding: 0.16, minZoom: 0.65, maxZoom: 1.05 });
        return true;
      }),
      subscribeLumiBridge('mindmap:focusNode', ({ query }) => {
        const q = query.toLowerCase();
        const hit = flow.current
          ?.getNodes()
          .find((n) => String(n.data?.labelText || n.id).toLowerCase().includes(q));
        if (!hit) return false;
        select(hit.id);
        void flow.current?.fitView({ nodes: [hit], duration: 320, padding: 0.3 });
        return true;
      }),
    ];
    return () => unsubs.forEach((fn) => fn());
  }, []);

  function toggle(id: string, force = false) {
    const next = new Set(expandedModuleIds);
    if (force || !next.has(id)) {
      next.add(id);
      branch.current = id;
    } else {
      next.delete(id);
      branch.current = '';
    }
    expand(next);
  }
  const active = visible.find((g) => g.videoIds.includes(activeVideoId ?? '')) ?? visible[0];
  return (
    <div className="study-flow" style={{ containerType: 'inline-size' }}>
      <div className="study-panel study-row canvas-tools">
        <button
          disabled={!active}
          onClick={() => {
            if (!active) return;
            toggle(active.id, true);
          }}
        >
          Focus Active
        </button>
        <button
          onClick={() => {
            branch.current = '';
            expand(new Set());
          }}
        >
          Collapse All
        </button>
        <button
          className="hidden sm:inline-flex"
          onClick={() => {
            branch.current = '';
            balance(!balanced);
          }}
        >
          Balance Layout · {balanced ? 'Left-Right' : 'Right-Only'}
        </button>
        <button
          onClick={() =>
            void flow.current?.fitView({
              duration: 320,
              padding: 0.16,
              minZoom: 0.25,
              maxZoom: 1.05,
            })
          }
        >
          Fit All
        </button>
      </div>
      {review && <Refresher video={review} close={() => setReview(undefined)} />}
      {!visible.length ? (
        <div className="flex h-full flex-col items-center justify-center p-8 text-center">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No matching modules or lessons in this roadmap
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Clear your search filter or add lectures to populate the Mind Map.
          </p>
        </div>
      ) : (
        <ReactFlow
          nodeTypes={nodeTypes}
          nodes={nodes}
          edges={edges}
          fitView
          minZoom={0.2}
          maxZoom={2.5}
          zoomOnPinch
          panOnDrag
          preventScrolling
          proOptions={{ hideAttribution: true }}
          fitViewOptions={{ padding: 0.18, minZoom: 0.25, maxZoom: 1.0 }}
          nodesDraggable={false}
          nodesConnectable={false}
          onInit={(v) => {
            flow.current = v;
            didInitialFitRef.current = true;
          }}
          onPaneClick={() => select('')}
          onNodeClick={(_, node) => {
            select(node.id);
            if (node.data.video) {
              onPlay(node.data.video as TreeVideo);
              return;
            }
            if (node.id !== root) toggle(String(node.data.moduleId));
          }}
        >
          <Background color="transparent" gap={24} />
          <Controls showInteractive={false} />
        </ReactFlow>
      )}
    </div>
  );
}
