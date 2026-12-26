import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  GitBranch,
  Maximize2,
  Network,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { MermaidBlock } from '@/components/library/MermaidBlock';
import { prepareRoute } from '@/lib/lumi/navigation';
import { cn } from '@/lib/utils';

export type VisualEngineKind =
  | 'locus-graph'
  | 'locus-chart'
  | 'locus-interactive'
  | 'mermaid';

export interface LocusGraphNodeInput {
  id: string;
  label: string;
  sublabel?: string;
  kind?: 'core' | 'process' | 'example' | 'pitfall' | 'decision';
  color?: string;
}

export interface LocusGraphEdgeInput {
  from: string;
  to: string;
  label?: string;
  style?: 'solid' | 'dashed';
}

export interface LocusGraphPayload {
  type?: 'concept' | 'flow' | 'timeline' | 'tree';
  title?: string;
  direction?: 'TB' | 'LR';
  nodes: LocusGraphNodeInput[];
  edges: LocusGraphEdgeInput[];
}

export interface LocusChartPayload {
  title?: string;
  chartType?: 'line' | 'bar' | 'area' | 'radar';
  xKey?: string;
  yKeys?: string[];
  data: Array<Record<string, string | number>>;
  caption?: string;
}

export interface VisualArtifactRendererProps {
  kind: VisualEngineKind;
  code: string;
  onSendToLocus?: (target: 'Task' | 'Notes' | 'Flashcards', content: string) => void;
  onExplainNode?: (prompt: string) => void;
  className?: string;
}

const CHART_PALETTE = ['#C25A3C', '#2563EB', '#059669', '#D97706', '#7C3AED'];

const NODE_KIND_STYLES: Record<
  NonNullable<LocusGraphNodeInput['kind']>,
  { border: string; bg: string; badge: string }
> = {
  core: {
    border: 'border-amber-500/50',
    bg: 'bg-amber-500/10',
    badge: 'text-amber-600 dark:text-amber-300',
  },
  process: {
    border: 'border-sky-500/45',
    bg: 'bg-sky-500/10',
    badge: 'text-sky-600 dark:text-sky-300',
  },
  example: {
    border: 'border-emerald-500/45',
    bg: 'bg-emerald-500/10',
    badge: 'text-emerald-600 dark:text-emerald-300',
  },
  pitfall: {
    border: 'border-rose-500/50',
    bg: 'bg-rose-500/10',
    badge: 'text-rose-600 dark:text-rose-300',
  },
  decision: {
    border: 'border-violet-500/50',
    bg: 'bg-violet-500/10',
    badge: 'text-violet-600 dark:text-violet-300',
  },
};

function repairAndParseJson<T>(raw: string): T | null {
  const cleaned = raw
    .trim()
    .replace(/^```[\w-]*\n?/, '')
    .replace(/```$/, '')
    .replace(/,\s*([}\]])/g, '$1')
    .trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Attempt light bracket closure for truncated streams
    let candidate = cleaned;
    const openBraces = (candidate.match(/\{/g) ?? []).length;
    const closeBraces = (candidate.match(/\}/g) ?? []).length;
    const openBrackets = (candidate.match(/\[/g) ?? []).length;
    const closeBrackets = (candidate.match(/\]/g) ?? []).length;
    if (openBrackets > closeBrackets) candidate += ']'.repeat(openBrackets - closeBrackets);
    if (openBraces > closeBraces) candidate += '}'.repeat(openBraces - closeBraces);
    try {
      return JSON.parse(candidate) as T;
    } catch {
      return null;
    }
  }
}

export function parseSimpleMermaidToGraph(code: string): LocusGraphPayload | null {
  const lines = code
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%'));
  if (!lines.length) return null;

  const header = lines[0];
  if (!/^(?:graph|flowchart)\s+(TB|TD|LR|RL|BT)/i.test(header)) {
    return null;
  }
  const dirMatch = /^(?:graph|flowchart)\s+(TB|TD|LR|RL|BT)/i.exec(header);
  const direction: 'TB' | 'LR' =
    dirMatch && /LR|RL/i.test(dirMatch[1]) ? 'LR' : 'TB';

  const nodeMap = new Map<string, LocusGraphNodeInput>();
  const edges: LocusGraphEdgeInput[] = [];

  const registerNode = (token: string): string | null => {
    const m = /^([A-Za-z0-9_]+)(?:\s*[\[\(\{]+([^\]\)\}]+)[\]\)\}]+)?$/.exec(
      token.trim(),
    );
    if (!m) return null;
    const id = m[1];
    const label = (m[2] ?? id).replace(/^["']|["']$/g, '').trim();
    if (!nodeMap.has(id)) {
      nodeMap.set(id, { id, label, kind: 'process' });
    } else if (m[2]) {
      nodeMap.set(id, { ...nodeMap.get(id)!, label });
    }
    return id;
  };

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i].replace(/;$/, '');
    if (/^(?:subgraph|end|style|classDef|class|linkStyle|click)\b/i.test(line)) {
      continue;
    }
    const edgeMatch =
      /^(.+?)\s*(?:-->|-.->|==>|--\s*"?([^"-]+)"?\s*-->)\s*(?:\|([^|]+)\|)?\s*(.+)$/.exec(
        line,
      );
    if (edgeMatch) {
      const fromId = registerNode(edgeMatch[1]);
      const toId = registerNode(edgeMatch[4]);
      if (fromId && toId) {
        edges.push({
          from: fromId,
          to: toId,
          label: (edgeMatch[2] ?? edgeMatch[3])?.trim(),
          style: line.includes('-.->') ? 'dashed' : 'solid',
        });
      }
      continue;
    }
    registerNode(line);
  }

  if (nodeMap.size < 2) return null;
  const nodes = Array.from(nodeMap.values());
  if (nodes[0]) nodes[0].kind = 'core';
  return {
    type: 'flow',
    title: 'Concept Flow',
    direction,
    nodes,
    edges,
  };
}

function layoutGraph(payload: LocusGraphPayload): {
  nodes: Node[];
  edges: Edge[];
} {
  const direction = payload.direction === 'LR' ? 'LR' : 'TB';
  const nodeIds = new Set(payload.nodes.map((n) => n.id));
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const n of payload.nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of payload.edges ?? []) {
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) continue;
    adj.get(e.from)!.push(e.to);
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
  }

  const level = new Map<string, number>();
  const queue: string[] = [];
  for (const n of payload.nodes) {
    if ((inDegree.get(n.id) ?? 0) === 0) {
      queue.push(n.id);
      level.set(n.id, 0);
    }
  }
  while (queue.length) {
    const cur = queue.shift()!;
    const curLevel = level.get(cur) ?? 0;
    for (const nxt of adj.get(cur) ?? []) {
      const nextLevel = Math.max(level.get(nxt) ?? 0, curLevel + 1);
      level.set(nxt, nextLevel);
      inDegree.set(nxt, (inDegree.get(nxt) ?? 1) - 1);
      if ((inDegree.get(nxt) ?? 0) <= 0) {
        queue.push(nxt);
      }
    }
  }

  // Fallback for cyclic graphs
  payload.nodes.forEach((n, idx) => {
    if (!level.has(n.id)) level.set(n.id, Math.floor(idx / 2));
  });

  const byLevel = new Map<number, LocusGraphNodeInput[]>();
  for (const n of payload.nodes) {
    const lv = level.get(n.id) ?? 0;
    const arr = byLevel.get(lv) ?? [];
    arr.push(n);
    byLevel.set(lv, arr);
  }

  const gapMain = direction === 'LR' ? 240 : 120;
  const gapCross = direction === 'LR' ? 110 : 210;

  const rfNodes: Node[] = [];
  for (const [lv, group] of Array.from(byLevel.entries()).sort((a, b) => a[0] - b[0])) {
    const offset = -((group.length - 1) * gapCross) / 2;
    group.forEach((n, i) => {
      const x = direction === 'LR' ? lv * gapMain : offset + i * gapCross;
      const y = direction === 'LR' ? offset + i * gapCross : lv * gapMain;
      rfNodes.push({
        id: n.id,
        type: 'locusNode',
        position: { x, y },
        data: {
          label: n.label,
          sublabel: n.sublabel,
          kind: n.kind ?? 'process',
          direction,
        },
      });
    });
  }

  const rfEdges: Edge[] = (payload.edges ?? [])
    .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to))
    .map((e, i) => ({
      id: `e-${e.from}-${e.to}-${i}`,
      source: e.from,
      target: e.to,
      label: e.label,
      animated: e.style === 'dashed',
      style: {
        stroke: 'var(--accent-primary)',
        strokeWidth: 1.75,
        strokeDasharray: e.style === 'dashed' ? '5 4' : undefined,
      },
      labelStyle: {
        fill: 'var(--text-secondary)',
        fontSize: 10,
        fontWeight: 600,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: 'var(--accent-primary)',
      },
    }));

  return { nodes: rfNodes, edges: rfEdges };
}

function LocusGraphNode({ data }: NodeProps) {
  const nodeData = data as {
    label: string;
    sublabel?: string;
    kind?: NonNullable<LocusGraphNodeInput['kind']>;
    direction?: 'TB' | 'LR';
  };
  const palette = NODE_KIND_STYLES[nodeData.kind ?? 'process'] ?? NODE_KIND_STYLES.process;
  const isLR = nodeData.direction === 'LR';

  return (
    <div
      className={cn(
        'min-w-[140px] max-w-[200px] rounded-locus-sm border px-3 py-2 text-center shadow-sm backdrop-blur-md transition hover:scale-[1.02]',
        palette.border,
        palette.bg,
      )}
    >
      <Handle
        type="target"
        position={isLR ? Position.Left : Position.Top}
        className="!h-2 !w-2 !border-0 !bg-[var(--accent-primary)]"
      />
      <div className="text-[12px] font-semibold leading-snug text-[var(--text-primary)]">
        {nodeData.label}
      </div>
      {nodeData.sublabel ? (
        <div className={cn('mt-0.5 text-[10px] leading-tight', palette.badge)}>
          {nodeData.sublabel}
        </div>
      ) : null}
      <Handle
        type="source"
        position={isLR ? Position.Right : Position.Bottom}
        className="!h-2 !w-2 !border-0 !bg-[var(--accent-primary)]"
      />
    </div>
  );
}

const NODE_TYPES = { locusNode: LocusGraphNode };

function buildSandboxedHtml(rawHtml: string): string {
  const styles =
    typeof window !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const bg = styles?.getPropertyValue('--bg-canvas').trim() || '#0B0C10';
  const card = styles?.getPropertyValue('--bg-surface').trim() || '#141519';
  const text = styles?.getPropertyValue('--text-primary').trim() || '#F5F5F7';
  const accent = styles?.getPropertyValue('--accent-primary').trim() || '#C25A3C';

  const bridgeScript = `
<script>
(function(){
  function postHeight(){
    try {
      var h = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, 220);
      parent.postMessage({ type: 'locus-iframe-height', height: Math.min(h, 620) }, '*');
    } catch(e){}
  }
  window.addEventListener('load', postHeight);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(postHeight).observe(document.documentElement);
  }
  setTimeout(postHeight, 120);
})();
</script>`;

  const themeStyle = `
<style>
:root { --bg: ${bg}; --card: ${card}; --text: ${text}; --accent: ${accent}; }
html, body { margin: 0; padding: 12px; background: var(--bg); color: var(--text); font-family: system-ui, -apple-system, sans-serif; box-sizing: border-box; }
* { box-sizing: border-box; }
button, input, select { font-family: inherit; }
</style>`;

  if (/<html[\s>]/i.test(rawHtml)) {
    return rawHtml
      .replace(/<\/head>/i, `${themeStyle}</head>`)
      .replace(/<\/body>/i, `${bridgeScript}</body>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8" />${themeStyle}</head><body>${rawHtml}${bridgeScript}</body></html>`;
}

export function VisualArtifactRenderer({
  kind,
  code,
  onSendToLocus,
  onExplainNode,
  className,
}: VisualArtifactRendererProps) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'preview' | 'source'>('preview');
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [selectedNode, setSelectedNode] = useState<LocusGraphNodeInput | null>(null);
  const [iframeKey, setIframeKey] = useState(0);
  const [iframeHeight, setIframeHeight] = useState(280);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const parsedGraph = useMemo(() => {
    if (kind === 'locus-graph') {
      return repairAndParseJson<LocusGraphPayload>(code);
    }
    if (kind === 'mermaid') {
      return parseSimpleMermaidToGraph(code);
    }
    return null;
  }, [kind, code]);

  const parsedChart = useMemo(() => {
    if (kind !== 'locus-chart') return null;
    return repairAndParseJson<LocusChartPayload>(code);
  }, [kind, code]);

  const graphFlow = useMemo(
    () => (parsedGraph?.nodes?.length ? layoutGraph(parsedGraph) : null),
    [parsedGraph],
  );

  useEffect(() => {
    if (kind !== 'locus-interactive') return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { type?: string; height?: number } | null;
      if (data?.type === 'locus-iframe-height' && typeof data.height === 'number') {
        setIframeHeight(Math.max(220, Math.min(620, Math.round(data.height))));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [kind]);

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleOpenInMindMaps = useCallback(() => {
    if (!parsedGraph) return;
    try {
      localStorage.setItem(
        'locus_pending_mindmap',
        JSON.stringify({
          title: parsedGraph.title || 'AI Concept Map',
          nodes: parsedGraph.nodes,
          edges: parsedGraph.edges,
          createdAt: Date.now(),
        }),
      );
    } catch {
      // ignore storage quota
    }
    prepareRoute('/tools');
    void navigate({ to: '/tools', search: { tool: 'mindmaps' } });
  }, [navigate, parsedGraph]);

  const handleExportSvg = useCallback(() => {
    if (!parsedGraph) return;
    const title = parsedGraph.title || 'locus-diagram';
    const items = (graphFlow?.nodes ?? [])
      .map(
        (n, idx) =>
          `<g transform="translate(${Math.round(n.position.x + 260)},${Math.round(n.position.y + 80)})"><rect width="170" height="48" rx="10" fill="#141519" stroke="#C25A3C"/><text x="85" y="28" fill="#F5F5F7" font-family="sans-serif" font-size="12" text-anchor="middle">${String((n.data as { label?: string }).label ?? idx).replace(/[<>&]/g, '')}</text></g>`,
      )
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="540" viewBox="0 0 900 540"><rect width="100%" height="100%" fill="#0B0C10"/>${items}</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [graphFlow, parsedGraph]);

  const title =
    parsedGraph?.title ||
    parsedChart?.title ||
    (kind === 'locus-interactive'
      ? 'Interactive Lab'
      : kind === 'locus-chart'
        ? 'Interactive Chart'
        : kind === 'mermaid'
          ? 'Diagram'
          : 'Concept Graph');

  const renderChartBody = (heightClass: string) => {
    if (!parsedChart?.data?.length) {
      return (
        <pre className="overflow-x-auto p-3.5 font-mono text-xs text-[var(--text-secondary)]">
          {code}
        </pre>
      );
    }
    const xKey = parsedChart.xKey || Object.keys(parsedChart.data[0])[0] || 'name';
    const yKeys =
      parsedChart.yKeys?.length
        ? parsedChart.yKeys
        : Object.keys(parsedChart.data[0]).filter((k) => k !== xKey);
    const type = parsedChart.chartType || 'line';

    return (
      <div className={cn('w-full px-2 pt-2', heightClass)}>
        <ResponsiveContainer width="100%" height="100%">
          {type === 'bar' ? (
            <BarChart data={parsedChart.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <Tooltip
                contentStyle={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {yKeys.map((yk, idx) => (
                <Bar
                  key={yk}
                  dataKey={yk}
                  fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                  radius={[4, 4, 0, 0]}
                />
              ))}
            </BarChart>
          ) : type === 'area' ? (
            <AreaChart data={parsedChart.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <Tooltip
                contentStyle={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {yKeys.map((yk, idx) => (
                <Area
                  key={yk}
                  type="monotone"
                  dataKey={yk}
                  stroke={CHART_PALETTE[idx % CHART_PALETTE.length]}
                  fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                  fillOpacity={0.2}
                />
              ))}
            </AreaChart>
          ) : type === 'radar' ? (
            <RadarChart data={parsedChart.data}>
              <PolarGrid stroke="rgba(148,163,184,0.22)" />
              <PolarAngleAxis dataKey={xKey} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <PolarRadiusAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {yKeys.map((yk, idx) => (
                <Radar
                  key={yk}
                  dataKey={yk}
                  stroke={CHART_PALETTE[idx % CHART_PALETTE.length]}
                  fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                  fillOpacity={0.25}
                />
              ))}
            </RadarChart>
          ) : (
            <LineChart data={parsedChart.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <Tooltip
                contentStyle={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {yKeys.map((yk, idx) => (
                <Line
                  key={yk}
                  type="monotone"
                  dataKey={yk}
                  stroke={CHART_PALETTE[idx % CHART_PALETTE.length]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    );
  };

  const renderGraphBody = (heightClass: string) => {
    if (!graphFlow) {
      return kind === 'mermaid' ? (
        <MermaidBlock code={code} />
      ) : (
        <pre className="overflow-x-auto p-3.5 font-mono text-xs text-[var(--text-secondary)]">
          {code}
        </pre>
      );
    }

    return (
      <div className="relative">
        <div className={cn('w-full', heightClass)}>
          <ReactFlow
            nodes={graphFlow.nodes}
            edges={graphFlow.edges}
            nodeTypes={NODE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.25 }}
            proOptions={{ hideAttribution: true }}
            onNodeClick={(_evt, node) => {
              const found = parsedGraph?.nodes.find((n) => n.id === node.id);
              if (found) setSelectedNode(found);
            }}
          >
            <Background gap={18} size={1} color="rgba(148,163,184,0.18)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
        {selectedNode && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-[var(--text-primary)]">
                {selectedNode.label}
              </span>
              {selectedNode.sublabel ? (
                <span className="ml-1.5 text-[var(--text-muted)]">
                  · {selectedNode.sublabel}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              {onExplainNode && (
                <button
                  type="button"
                  onClick={() => {
                    onExplainNode(`Explain "${selectedNode.label}" deeper with an example.`);
                    setSelectedNode(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]"
                >
                  <Sparkles size={11} />
                  Explain deeper
                </button>
              )}
              {onSendToLocus && (
                <button
                  type="button"
                  onClick={() => {
                    onSendToLocus(
                      'Flashcards',
                      `${selectedNode.label}: ${selectedNode.sublabel || 'Explain this concept.'}`,
                    );
                    setSelectedNode(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Make Flashcard
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedNode(null)}
                aria-label="Close node actions"
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderInteractiveBody = (heightPx?: number) => (
    <iframe
      key={iframeKey}
      ref={iframeRef}
      title={title}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      srcDoc={buildSandboxedHtml(code)}
      style={{ height: heightPx ?? iframeHeight }}
      className="w-full border-0 bg-transparent"
    />
  );

  return (
    <>
      <div
        className={cn(
          'my-3 overflow-hidden rounded-locus-md border border-slate-200/80 bg-[#F5F5F7] dark:border-white/[0.08] dark:bg-[#0B0C10]',
          className,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-3 py-1.5 text-[11px] dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-locus-xs bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[var(--accent-primary)]">
              <Network size={11} />
              {title}
            </span>
            <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition',
                  tab === 'preview'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)]',
                )}
              >
                <Eye size={10} />
                Preview
              </button>
              <button
                type="button"
                onClick={() => setTab('source')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition',
                  tab === 'source'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)]',
                )}
              >
                <Code2 size={10} />
                Code
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {parsedGraph && (
              <>
                <button
                  type="button"
                  onClick={handleOpenInMindMaps}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)] hover:brightness-105"
                >
                  <GitBranch size={10} />
                  Open in Mind Maps
                </button>
                <button
                  type="button"
                  onClick={handleExportSvg}
                  title="Export SVG"
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Download size={10} />
                  SVG
                </button>
              </>
            )}
            {kind === 'locus-interactive' && (
              <button
                type="button"
                onClick={() => setIframeKey((k) => k + 1)}
                title="Reset simulation"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw size={10} />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {copied ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Fullscreen artifact"
              className="inline-flex items-center justify-center rounded-full border border-[var(--border-subtle)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Maximize2 size={11} />
            </button>
          </div>
        </div>

        {tab === 'source' ? (
          <pre className="max-h-72 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
            <code>{code}</code>
          </pre>
        ) : kind === 'locus-chart' ? (
          renderChartBody('h-64')
        ) : kind === 'locus-interactive' ? (
          renderInteractiveBody()
        ) : (
          renderGraphBody('h-72')
        )}
      </div>

      {fullscreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex flex-col bg-black/85 p-4 backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between text-white">
              <span className="text-sm font-semibold">{title}</span>
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 hover:bg-white/20"
                aria-label="Close fullscreen"
              >
                <X size={15} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto rounded-locus-md border border-white/15 bg-[var(--bg-canvas)]">
              {kind === 'locus-chart'
                ? renderChartBody('h-[75vh]')
                : kind === 'locus-interactive'
                  ? renderInteractiveBody(Math.round(window.innerHeight * 0.78))
                  : renderGraphBody('h-[78vh]')}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
