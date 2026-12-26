import { createElement, Fragment, lazy, Suspense, useMemo, type CSSProperties, type ReactNode } from 'react';
const LazyMermaidBlock = lazy(() =>
  import('./MermaidBlock').then((m) => ({ default: m.MermaidBlock })),
);
import { useNavigate } from '@tanstack/react-router';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { BookOpen, PlayCircle } from 'lucide-react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  tokenizeRichInlineText,
  type NoteHighlightColor,
} from '@/lib/noteStudioUtils';
import { cn } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import type { Material } from '@/types/database';

const ALLOWED_KATEX_TAGS = new Set([
  'span',
  'math',
  'semantics',
  'mrow',
  'mi',
  'mo',
  'mn',
  'msup',
  'msub',
  'msubsup',
  'mfrac',
  'msqrt',
  'mroot',
  'mtext',
  'mspace',
  'mtable',
  'mtr',
  'mtd',
  'mover',
  'munder',
  'munderover',
  'annotation',
  'svg',
  'path',
  'line',
  'rect',
  'g',
]);

const ALLOWED_KATEX_ATTRS = new Set([
  'class',
  'aria-hidden',
  'xmlns',
  'display',
  'encoding',
  'viewBox',
  'width',
  'height',
  'preserveAspectRatio',
  'd',
  'x1',
  'y1',
  'x2',
  'y2',
  'x',
  'y',
]);

function cssPropertyNameToCamelCase(prop: string): string {
  return prop
    .trim()
    .toLowerCase()
    .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

function parseSafeInlineStyle(styleStr: string | null): CSSProperties | undefined {
  if (!styleStr) return undefined;
  const result: Record<string, string> = {};
  for (const decl of styleStr.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) continue;
    const rawProp = decl.slice(0, colonIdx).trim();
    const rawVal = decl.slice(colonIdx + 1).trim();
    if (!rawProp || !rawVal) continue;
    if (/url\s*\(|expression\s*\(|javascript:/i.test(rawVal)) continue;
    result[cssPropertyNameToCamelCase(rawProp)] = rawVal;
  }
  return Object.keys(result).length > 0 ? (result as CSSProperties) : undefined;
}

function domNodeToReactNode(node: Node, key: string): ReactNode {
  if (node.nodeType === 3 /* TEXT_NODE */) {
    return node.textContent ?? '';
  }
  if (node.nodeType !== 1 /* ELEMENT_NODE */) {
    return null;
  }
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (!ALLOWED_KATEX_TAGS.has(tag)) {
    return Array.from(el.childNodes).map((child, idx) =>
      domNodeToReactNode(child, `${key}-${idx}`),
    );
  }

  const props: Record<string, unknown> = { key };
  for (const attr of Array.from(el.attributes)) {
    if (attr.name === 'style') {
      const parsedStyle = parseSafeInlineStyle(attr.value);
      if (parsedStyle) props.style = parsedStyle;
      continue;
    }
    if (!ALLOWED_KATEX_ATTRS.has(attr.name)) continue;
    if (attr.name === 'class') {
      props.className = attr.value;
    } else if (attr.name === 'aria-hidden') {
      props['aria-hidden'] = attr.value;
    } else {
      props[attr.name] = attr.value;
    }
  }

  const children = Array.from(el.childNodes).map((child, idx) =>
    domNodeToReactNode(child, `${key}-${idx}`),
  );
  return createElement(tag, props, ...children);
}

/**
 * Renders KaTeX math strictly without dangerouslySetInnerHTML by parsing
 * KaTeX's serialized output into allowlisted React elements.
 */
export function NoteMath({
  latex,
  displayMode = false,
  className,
}: {
  latex: string;
  displayMode?: boolean;
  className?: string;
}) {
  const renderedNodes = useMemo<ReactNode>(() => {
    const clean = latex.trim();
    if (!clean) return null;
    try {
      const html = katex.renderToString(clean, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
      if (typeof DOMParser === 'undefined') {
        return clean;
      }
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return Array.from(doc.body.childNodes).map((child, idx) =>
        domNodeToReactNode(child, `k-${idx}`),
      );
    } catch {
      return clean;
    }
  }, [latex, displayMode]);

  if (!latex.trim()) return null;

  return (
    <span
      className={cn(
        displayMode
          ? 'block overflow-x-auto py-1 text-center'
          : 'inline-block align-baseline',
        className,
      )}
    >
      {renderedNodes}
    </span>
  );
}

const HIGHLIGHT_CLASSES: Record<NoteHighlightColor, string> = {
  yellow:
    'rounded px-1 py-0.5 bg-amber-300/45 text-amber-950 [[data-mode=extra-dark]_&]:bg-amber-400/28 [[data-mode=extra-dark]_&]:text-amber-100',
  mint:
    'rounded px-1 py-0.5 bg-emerald-300/42 text-emerald-950 [[data-mode=extra-dark]_&]:bg-emerald-400/26 [[data-mode=extra-dark]_&]:text-emerald-100',
  sky:
    'rounded px-1 py-0.5 bg-sky-300/42 text-sky-950 [[data-mode=extra-dark]_&]:bg-sky-400/28 [[data-mode=extra-dark]_&]:text-sky-100',
  pink:
    'rounded px-1 py-0.5 bg-rose-300/42 text-rose-950 [[data-mode=extra-dark]_&]:bg-rose-400/28 [[data-mode=extra-dark]_&]:text-rose-100',
};

export interface RichInlineTextProps {
  text: string;
  material?: Material;
  onAfterJump?: () => void;
}

export function RichInlineText({
  text,
  material,
  onAfterJump,
}: RichInlineTextProps) {
  const navigate = useNavigate();
  const materialsById = useLibraryStore((s) => s.materialsById);
  const materialOrder = useLibraryStore((s) => s.materialOrder);
  const batchesById = useBatchStore((s) => s.batches);
  const batchOrder = useBatchStore((s) => s.batchOrder);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);

  const tokens = useMemo(() => tokenizeRichInlineText(text), [text]);

  const handlePageJump = (page: number) => {
    const wsIds = material?.workspace_ids ?? [];
    const targetPdf =
      materialOrder
        .map((id) => materialsById[id])
        .find(
          (m) =>
            m?.file_type === 'pdf' &&
            (wsIds.length === 0 || m.workspace_ids.some((w) => wsIds.includes(w))),
        ) ??
      materialOrder.map((id) => materialsById[id]).find((m) => m?.file_type === 'pdf');

    if (!targetPdf) {
      pushSmartToast(`Page ${page} reference noted (no PDF in workspace yet).`, 'info');
      return;
    }
    onAfterJump?.();
    void navigate({
      to: '/library',
      search: { materialId: targetPdf.id, page },
    });
  };

  const handleTimestampJump = (seconds: number) => {
    const linkedBatchId = material?.linked_batch_id;
    const wsIds = material?.workspace_ids ?? [];
    const targetBatch =
      (linkedBatchId ? batchesById[linkedBatchId] : undefined) ??
      batchOrder
        .map((id) => batchesById[id])
        .find(
          (b) =>
            b && (wsIds.length === 0 || b.workspace_ids.some((w) => wsIds.includes(w))),
        ) ??
      (batchOrder[0] ? batchesById[batchOrder[0]] : undefined);

    if (!targetBatch) {
      pushSmartToast('No linked Batchify video found for this timestamp.', 'info');
      return;
    }
    const firstVideo = (videosByBatch[targetBatch.id] ?? [])[0];
    onAfterJump?.();
    void navigate({
      to: '/batches/$batchId',
      params: { batchId: targetBatch.id },
      search: { v: firstVideo?.id, t: seconds },
    });
  };

  if(/^\s*\x60{3}mermaid\s*$/m.test(text)){
    return <Suspense fallback={null}>{text.split(/^\s*\x60{3}mermaid[ \t]*\r?\n([\s\S]*?)^\x60{3}[ \t]*$/gm).map((part,i,all)=>i%2?<LazyMermaidBlock key={i} code={part}/>:all.length===1?part:<RichInlineText key={i} text={part} material={material} onAfterJump={onAfterJump}/>)}</Suspense>
  }
  if (tokens.length === 0) return null;

  return (
    <>
      {tokens.map((token, idx) => {
        switch (token.kind) {
          case 'bold':
            return (
              <strong key={idx} className="font-semibold text-current">
                {token.value}
              </strong>
            );
          case 'italic':
            return (
              <em key={idx} className="italic">
                {token.value}
              </em>
            );
          case 'underline':
            return (
              <span key={idx} className="underline decoration-2 underline-offset-2">
                {token.value}
              </span>
            );
          case 'strike':
            return (
              <span key={idx} className="line-through opacity-75">
                {token.value}
              </span>
            );
          case 'code':
            return (
              <code
                key={idx}
                className="rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-1.5 py-0.5 font-mono text-[0.86em] text-[var(--accent-primary)]"
              >
                {token.value}
              </code>
            );
          case 'highlight':
            return (
              <mark key={idx} className={HIGHLIGHT_CLASSES[token.color]}>
                {token.value}
              </mark>
            );
          case 'math':
            return (
              <NoteMath
                key={idx}
                latex={token.latex}
                className="mx-0.5 align-baseline"
              />
            );
          case 'page_jump':
            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePageJump(token.page);
                }}
                title={`Jump to PDF page ${token.page}`}
                className="mx-0.5 inline-flex items-center gap-1 rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[0.82em] font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
              >
                <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{token.label.replace(/^\[|\]$/g, '')}</span>
              </button>
            );
          case 'timestamp_jump':
            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTimestampJump(token.seconds);
                }}
                title={`Jump to Batchify lecture at ${token.label}`}
                className="mx-0.5 inline-flex items-center gap-1 rounded-locus-xs border border-sky-500/35 bg-sky-500/14 px-1.5 py-0.5 font-mono text-[0.82em] font-semibold text-sky-700 [[data-mode=extra-dark]_&]:text-sky-300 transition hover:brightness-110"
              >
                <PlayCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{token.label.replace(/^\[|\]$/g, '')}</span>
              </button>
            );
          case 'text':
          default:
            return <Fragment key={idx}>{token.value}</Fragment>;
        }
      })}
    </>
  );
}
