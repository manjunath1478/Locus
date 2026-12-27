import { lessonNumbers } from '@/lib/studyControls';
import { useRef } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import { useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Position,
  type Node,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ProgressRing, type CanvasProps } from './CourseRoadmapBoard';
import { graphItems, groupMatches, matches, type Group } from '@/lib/roadmapViews';
import { formatMinutes } from '@/lib/batchifyEngine';
import { computeParetoCriticalPath, computeNodeMasteryState } from '@/lib/masteryEngine';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { offlineDb } from '@/lib/dexie';
import { useBatchStore } from '@/stores/useBatchStore';
import { pushSmartToast } from '@/components/ui/SmartToast';
type Props = CanvasProps & {
  focus: string;
  drill: (id: string) => void;
  inspect: (id: string) => void;
};
export default function MasteryRoadmapGraph({
  batch,
  groups,
  activeVideoId,
  query,
  onPlay,
  focus,
  drill,
  inspect,
}: Props) {
  const [vertical, layout] = useState(false),
    [mini, toggle] = useState(false),
    [filter, set] = useState('All');
  const mastery = useOfflineQuery(
    () => offlineDb.topicMastery.where({ batchId: batch.id }).toArray(),
    [batch.id],
  );
  const records = new Map(mastery?.map((m) => [m.videoId, m]));
  const path = computeParetoCriticalPath(
    groups.flatMap((g) =>
      g.items.map((v) => ({
        id: v.id,
        tag: v.tag ?? 'core',
        isHighYield: v.tag === 'exam-high-yield',
        skip: v.skipped,
        durationSec: v.duration_sec,
        requires: v.requires ?? [],
        watchPct: v.is_completed ? 100 : 0,
      })),
    ),
  );
  const nodes: Node[] = [],
    edges: Edge[] = [];
  const completed = (g: Group) => g.mastered || (g.total > 0 && g.done === g.total);
  const full = graphItems(groups, focus);
  const numbers = lessonNumbers(full);
  const flow = useRef<ReactFlowInstance | null>(null);
  const items = full.filter((item) => {
    const group = 'items' in item;
    const videos = group ? item.items : [item];
    if (!(group ? groupMatches(item, query) : matches(item, query))) return false;
    switch (filter) {
      case 'Active':
        return videos.some(
          (v) => v.id === activeVideoId || (!v.is_completed && v.last_watched_sec > 0),
        );
      case 'High-Yield':
        return videos.some((v) => v.tag === 'exam-high-yield');
      case 'Mastered':
        return group ? item.mastered : records.get(item.id)?.status === 'mastered';
      case '70/30 Exam Crunch':
        return videos.some((v) => path.criticalNodeIds.has(v.id));
      default:
        return true;
    }
  });
  const across = vertical
    ? Math.max(1, Math.ceil(items.length / 4))
    : Math.min(4, Math.ceil(Math.sqrt(items.length)));
  const present = new Set<string>();
  items.forEach((item, i) => {
    const band = Math.floor(i / across),
      step = band % 2 ? across - 1 - (i % across) : i % across;
    const turn = (i + 1) % across === 0,
      fromTurn = i % across === 0;
    const forward = vertical ? Position.Bottom : Position.Right,
      back = vertical ? Position.Top : Position.Left;
    const sourcePosition = turn
      ? vertical
        ? Position.Right
        : Position.Bottom
      : band % 2
        ? back
        : forward;
    const targetPosition = fromTurn
      ? vertical
        ? Position.Left
        : Position.Top
      : band % 2
        ? forward
        : back;
    const position = vertical
      ? { x: band * 355, y: step * 275 }
      : { x: step * 355, y: band * 275 };
    const group = 'items' in item;
    const deps = group ? item.prerequisites : item.requires;
    const parents = deps?.filter((id) => present.has(id)) ?? [];
    if (!parents.length && i && !deps?.length) parents.push(items[i - 1].id);
    for (const source of parents)
      edges.push({
        id: source + ':' + item.id,
        source,
        target: item.id,
        type: 'default',
        animated: true,
        style: { stroke: 'var(--accent-primary)', opacity: 0.55, strokeWidth: 2 },
      });
    present.add(item.id);
    const locked =
      group && deps?.some((id) => groups.some((g) => g.id === id && !completed(g)));
    const done = group ? item.done : Number(item.is_completed),
      total = group ? item.total : 1;
    const active = group
      ? item.items.some((v) => v.last_watched_sec > 0)
      : item.last_watched_sec > 0;
    const record = records.get(item.id);
    const state = group
      ? item.mastered
        ? 'Mastered'
        : done || active
          ? 'In Progress'
          : locked
            ? 'Locked · Prereq'
            : 'Ready'
      : record
        ? computeNodeMasteryState(record)
        : done
          ? 'Watched'
          : 'Ready';
    const pct = Math.round((done * 100) / (total || 1));
    const topics = group ? new Set(item.items.map((v) => v.subtopic).filter(Boolean)).size : 0;
    nodes.push({
      id: item.id,
      position,
      sourcePosition,
      targetPosition,
      className: 'module-card ' + state.toLowerCase(),
      data: {
        label: (
          <div className="study-stack text-left">
            <div className="study-row justify-between">
              <span className="study-chip">
                {group ? 'Module' : 'Lesson'}{' '}
                {group ? groups.indexOf(item) + 1 : numbers.get(item.id)}
              </span>
              <strong>{state}</strong>
            </div>
            <strong className="line-clamp-2 text-base">
              {group ? item.title.replace(/^\d+ · /, '') : item.title}
            </strong>
            {group && (
              <span className="study-caption line-clamp-2">
                {item.objective || item.summary || item.items[0]?.title}
              </span>
            )}
            <div className="flex gap-2 items-center">
              <ProgressRing pct={pct} />
              {done}/{total} · {formatMinutes((group ? item.seconds : item.duration_sec) / 60)}
              {group && ' · ' + topics + (topics === 1 ? ' topic' : ' topics')}
            </div>
            <div className="flex gap-2">
              {(group ? item.items : [item]).some((v) => v.tag === 'exam-high-yield') && (
                <span className="study-chip">High-Yield</span>
              )}
              {(group ? item.items : [item]).some((v) => v.tag === 'code-lab') && (
                <span className="study-chip">Code Lab</span>
              )}
            </div>
          </div>
        ),
      },
    });
  });
  const active =
    items.find((v) =>
      'items' in v ? v.videoIds.includes(activeVideoId ?? '') : v.id === activeVideoId,
    ) ?? items[0];
  const target = nodes.filter((n) => n.id === active?.id);
  const fit = { padding: 0.16, maxZoom: 1.05, minZoom: 0.25 };

  return (
    <div className="study-flow" style={{ containerType: 'inline-size' }}>
      <div className="study-panel study-row canvas-tools">
        <button
          disabled={!target.length}
          onClick={() => void flow.current?.fitView({ ...fit, nodes: target, minZoom: 0.65 })}
        >
          Focus Active
        </button>
        <button onClick={() => void flow.current?.fitView(fit)}>Fit All</button>
        {focus && <button onClick={() => drill('')}>← All Modules</button>}
        {['All', 'Active', 'High-Yield'].map((f) => (
          <button key={f} aria-pressed={f === filter} onClick={() => set(f)}>
            {f}
          </button>
        ))}
        {['Mastered', '70/30 Exam Crunch'].map((f) => (
          <button
            key={f}
            className="hidden sm:inline-flex"
            aria-pressed={f === filter}
            onClick={() => set(f)}
          >
            {f}
          </button>
        ))}
        {filter === '70/30 Exam Crunch' && (
          <button
            className="hidden sm:inline-flex"
            onClick={() => {
              useBatchStore.getState().syncBatchToPlanner(batch.id, batch.workspace_ids[0], {
                ids: path.criticalNodeIds,
                budget: 90,
              });
              pushSmartToast('Exam plan synced', 'info');
            }}
          >
            Plan {path.crunchHours.toFixed(1)}h
          </button>
        )}
        <button className="hidden sm:inline-flex" onClick={() => layout(!vertical)}>
          {vertical ? 'Vertical' : 'Horizontal'}
        </button>
        <button className="hidden sm:block" aria-pressed={mini} onClick={() => toggle(!mini)}>
          MiniMap
        </button>
      </div>
      {!nodes.length ? (
        <p className="pt-28 text-center">No matching lessons or modules</p>
      ) : (
        <ReactFlow
          key={[vertical, focus, filter, nodes.length].join('-')}
          nodes={nodes}
          edges={edges}
          nodesDraggable={false}
          nodesConnectable={false}
          zoomOnPinch
          panOnDrag
          preventScrolling
          proOptions={{ hideAttribution: true }}
          fitView
          onInit={(v) => {
            flow.current = v;
          }}
          fitViewOptions={{ ...fit, nodes: target, minZoom: 0.65 }}
          minZoom={0.2}
          maxZoom={2.5}
          onNodeClick={(_, node) => {
            const item = items.find((x) => x.id === node.id);
            if (item) {
              if ('items' in item) inspect(item.id);
              else onPlay(item);
            }
          }}
        >
          <Background color="transparent" gap={24} />
          <Controls showInteractive={false} />
          {mini && <MiniMap className="hidden sm:block" pannable zoomable />}
        </ReactFlow>
      )}
    </div>
  );
}
