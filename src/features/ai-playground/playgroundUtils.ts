import {
  addReplyToTasks,
  pushReplyToFlashcards,
  saveReplyToNotesStudio,
} from './locusBridge';
import type { PlaygroundMessage } from './types';

export interface StoppedMessageInput {
  id: string;
  threadId: string;
  userId: string;
  parentMessageId: string;
  partial: string;
  createdAt: string;
}

export function createStoppedMessage(input: StoppedMessageInput): PlaygroundMessage {
  return {
    id: input.id,
    threadId: input.threadId,
    userId: input.userId,
    parentMessageId: input.parentMessageId,
    role: 'assistant',
    content: input.partial,
    stopped: true,
    attachmentMeta: [],
    createdAt: input.createdAt,
  };
}

export function classifyVisualBlock(language: string | undefined, content: string) {
  const kind = (language ?? '').toLowerCase();
  if (kind === 'locus-graph') return 'locus-graph' as const;
  if (kind === 'locus-chart') return 'locus-chart' as const;
  if (kind === 'locus-interactive') return 'locus-interactive' as const;
  if (kind === 'mermaid') return 'mermaid' as const;
  if (kind === 'svg' || (kind === 'html' && /<svg\b/i.test(content))) return 'svg' as const;
  return null;
}

export function splitInlineSvg(content: string) {
  const chunks: Array<{ kind: 'markdown' | 'svg'; text: string }> = [];
  const pattern = /<svg\b[\s\S]*?<\/svg>/gi;
  let cursor = 0;
  for (const match of content.matchAll(pattern)) {
    const index = match.index ?? 0;
    if(content.slice(0,index).split('\x60\x60\x60').length%2===0)continue;
    if (index > cursor) chunks.push({ kind: 'markdown', text: content.slice(cursor, index) });
    chunks.push({ kind: 'svg', text: match[0] });
    cursor = index + match[0].length;
  }
  if (cursor < content.length || chunks.length === 0) chunks.push({ kind: 'markdown', text: content.slice(cursor) });
  return chunks;
}

export interface LocusReplyWriters {
  task(workspaceId: string, content: string, title: string): Promise<number>;
  notes(workspaceId: string, title: string, content: string): Promise<string>;
  flashcards(workspaceId: string, content: string, deck: string): Promise<number>;
}

const defaultWriters: LocusReplyWriters = {
  async task(workspaceId, content, title) {
    return (await addReplyToTasks(workspaceId, content, title)).count;
  },
  async notes(workspaceId, title, content) {
    return (await saveReplyToNotesStudio(workspaceId, title, content)).title;
  },
  async flashcards(workspaceId, content, deck) {
    return (await pushReplyToFlashcards(workspaceId, content, deck)).count;
  },
};

export async function persistAssistantReply(
  workspaceId: string,
  target: 'Task' | 'Notes' | 'Flashcards',
  content: string,
  deck: string,
  writers: LocusReplyWriters = defaultWriters,
) {
  if (target === 'Task') {
    const title = content.split('\n').find(Boolean)?.replace(/^#+\s*/, '').slice(0, 120) || 'Review this study answer';
    return { target, count: await writers.task(workspaceId, content, title) };
  }
  if (target === 'Notes') {
    const title = content.split('\n').find(Boolean)?.replace(/^#+\s*/, '').slice(0, 90) || 'AI Study Note';
    return { target, title: await writers.notes(workspaceId, title, content) };
  }
  return { target, count: await writers.flashcards(workspaceId, content, deck) };
}

export interface MessageBranchSiblingInfo {
  index: number;
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
  prevId: string | null;
  nextId: string | null;
}

export interface ResolvedThreadBranch {
  visibleMessages: PlaygroundMessage[];
  siblingInfoById: Record<string, MessageBranchSiblingInfo>;
}

/**
 * Resolves a linear visible conversation path from a branching message tree
 * using parentMessageId links and selected sibling overrides.
 */
export function resolveVisibleThreadBranch(
  allMessages: readonly PlaygroundMessage[],
  branchSelection: Record<string, string> = {},
): ResolvedThreadBranch {
  if (allMessages.length === 0) {
    return { visibleMessages: [], siblingInfoById: {} };
  }

  const sorted = [...allMessages].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  const childrenByParent = new Map<string, PlaygroundMessage[]>();
  const byId = new Set(sorted.map((m) => m.id));

  for (const msg of sorted) {
    const parentKey =
      msg.parentMessageId && byId.has(msg.parentMessageId)
        ? msg.parentMessageId
        : '__root__';
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(msg);
    childrenByParent.set(parentKey, list);
  }

  const visibleMessages: PlaygroundMessage[] = [];
  const siblingInfoById: Record<string, MessageBranchSiblingInfo> = {};
  const visited = new Set<string>();
  let currentParentKey = '__root__';

  while (true) {
    const siblings = childrenByParent.get(currentParentKey);
    if (!siblings || siblings.length === 0) break;

    const chosenId = branchSelection[currentParentKey];
    let idx = chosenId ? siblings.findIndex((m) => m.id === chosenId) : -1;
    if (idx < 0) idx = siblings.length - 1;

    const chosen = siblings[idx];
    if (!chosen || visited.has(chosen.id)) break;
    visited.add(chosen.id);
    visibleMessages.push(chosen);

    if (siblings.length > 1) {
      siblingInfoById[chosen.id] = {
        index: idx,
        total: siblings.length,
        hasPrev: idx > 0,
        hasNext: idx < siblings.length - 1,
        prevId: idx > 0 ? siblings[idx - 1].id : null,
        nextId: idx < siblings.length - 1 ? siblings[idx + 1].id : null,
      };
    }

    currentParentKey = chosen.id;
  }

  return { visibleMessages, siblingInfoById };
}

export interface DetectedMessageArtifact {
  kind: 'cheatsheet' | 'table' | 'mermaid' | 'code' | 'guide';
  title: string;
  subtitle: string;
  language?: string;
  content: string;
}

/**
 * Detects substantial structured artifacts (Cheat Sheet, Table, Mermaid, >=12-line Code, Study Guide)
 * so AI Studio can show a clickable Claude-style Artifact Card that opens the Workbench.
 */
export function extractMessageArtifact(content: string): DetectedMessageArtifact | null {
  const clean = content.trim();
  if (!clean || clean.length < 180) return null;

  const firstHeading = /^#{1,3}\s+(.+)$/m.exec(clean)?.[1]?.replace(/[*_`]/g, '').trim();

  const mermaidMatch = /```mermaid\n([\s\S]*?)```/i.exec(clean);
  if (mermaidMatch && mermaidMatch[1].trim().length > 20) {
    return {
      kind: 'mermaid',
      title: firstHeading || 'Concept Diagram',
      subtitle: 'Mermaid diagram · Click to open in Canvas',
      language: 'mermaid',
      content: clean,
    };
  }

  const codeMatch = /```([\w+-]*)\n([\s\S]*?)```/.exec(clean);
  if (codeMatch) {
    const codeContent = codeMatch[2];
    const lines = codeContent.split('\n').length;
    // Count non-empty lines to be more lenient
    const nonEmptyLines = codeContent.split('\n').filter((l) => l.trim().length > 0).length;
    if (lines >= 12 || nonEmptyLines >= 8) {
      const lang = codeMatch[1] || 'code';
      return {
        kind: 'code',
        title: firstHeading || `${lang.toUpperCase()} Implementation`,
        subtitle: `${lines} lines of ${lang} · Click to open in Canvas`,
        language: lang,
        content: clean,
      };
    }
  }

  const tableLines = clean.split('\n').filter((l) => /^\s*\|.+\|\s*$/.test(l));
  if (tableLines.length >= 4) {
    return {
      kind: 'table',
      title: firstHeading || 'Structured Comparison Table',
      subtitle: 'Structured table · Click to open in Canvas',
      content: clean,
    };
  }

  if (
    /cheat\s*sheet|formula\s*sheet|quick\s*reference/i.test(firstHeading ?? '') ||
    /cheat\s*sheet/i.test(clean.slice(0, 220))
  ) {
    return {
      kind: 'cheatsheet',
      title: firstHeading || 'Exam Cheat Sheet',
      subtitle: 'Cheat sheet · Click to open in Canvas',
      content: clean,
    };
  }

  const headings = clean.match(/^#{1,3}\s+.+$/gm) ?? [];
  if (headings.length >= 3 && clean.length >= 700) {
    return {
      kind: 'guide',
      title: firstHeading || 'Structured Study Guide',
      subtitle: `${headings.length} sections · Click to open in Canvas`,
      content: clean,
    };
  }

  return null;
}
