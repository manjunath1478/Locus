import type { Material } from '@/types/database';

export type NoteColorKey =
  | 'default'
  | 'amber'
  | 'sage'
  | 'sky'
  | 'lavender'
  | 'rose'
  | 'slate'
  | 'graphite';

export type NotePaperTemplate =
  | 'plain'
  | 'ruled'
  | 'dot-grid'
  | 'cornell'
  | 'warm-cream';

export type NoteFontFamily = 'sans' | 'serif' | 'handwritten' | 'mono';
export type NoteFontSize = 'sm' | 'md' | 'lg';
export type NoteHighlightColor = 'yellow' | 'mint' | 'sky' | 'pink';

export type NoteSourceBacklink =
  | {
      sourceType: 'lecture';
      batchId: string;
      lectureId: string;
      timestampSec: number;
      title?: string;
    }
  | {
      sourceType: 'pdf';
      docId: string;
      pageNum: number;
      title?: string;
    };

export interface NoteMetadata {
  v: 1;
  isPinned: boolean;
  isArchived: boolean;
  trashedAt: string | null;
  cardColor: NoteColorKey;
  paperTemplate: NotePaperTemplate;
  fontFamily: NoteFontFamily;
  fontSize: NoteFontSize;
  tags: string[];
  isLocked: boolean;
  pinHash: string | null;
  mediaIds: string[];
  cornellCue: string;
  cornellSummary: string;
  sourceBacklink?: NoteSourceBacklink;
}

export interface NoteChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export type NoteBlock =
  | { id: string; type: 'heading'; level: 1 | 2 | 3; text: string }
  | { id: string; type: 'paragraph'; text: string }
  | { id: string; type: 'divider' }
  | { id: string; type: 'table'; headers: string[]; rows: string[][] }
  | { id: string; type: 'checklist'; items: NoteChecklistItem[] }
  | { id: string; type: 'bullet_list'; items: string[] }
  | { id: string; type: 'numbered_list'; items: string[] }
  | { id: string; type: 'callout'; text: string }
  | { id: string; type: 'code'; language: string; code: string }
  | { id: string; type: 'math'; latex: string }
  | { id: string; type: 'image'; mediaId: string; caption: string }
  | { id: string; type: 'sketch'; mediaId: string; caption: string }
  | { id: string; type: 'audio'; mediaId: string; durationSec: number; title: string };

export interface ParsedNoteDocument {
  meta: NoteMetadata;
  blocks: NoteBlock[];
  bodyMarkdown: string;
}

export interface NoteColorToken {
  key: NoteColorKey;
  label: string;
  swatchHex: string;
  lightCardBg: string;
  lightCardBorder: string;
  darkCardBg: string;
  darkCardBorder: string;
}

export const NOTE_COLOR_TOKENS: Record<NoteColorKey, NoteColorToken> = {
  default: {
    key: 'default',
    label: 'Default',
    swatchHex: '#94A3B8',
    lightCardBg: 'rgba(255, 255, 255, 0.94)',
    lightCardBorder: 'rgba(15, 23, 42, 0.1)',
    darkCardBg: 'rgba(18, 18, 22, 0.88)',
    darkCardBorder: 'rgba(255, 255, 255, 0.12)',
  },
  amber: {
    key: 'amber',
    label: 'Amber Sand',
    swatchHex: '#F59E0B',
    lightCardBg: '#FEF7E6',
    lightCardBorder: 'rgba(217, 119, 6, 0.24)',
    darkCardBg: 'rgba(54, 38, 12, 0.56)',
    darkCardBorder: 'rgba(245, 158, 11, 0.28)',
  },
  sage: {
    key: 'sage',
    label: 'Sage',
    swatchHex: '#10B981',
    lightCardBg: '#ECFDF5',
    lightCardBorder: 'rgba(5, 150, 105, 0.22)',
    darkCardBg: 'rgba(10, 44, 34, 0.56)',
    darkCardBorder: 'rgba(16, 185, 129, 0.28)',
  },
  sky: {
    key: 'sky',
    label: 'Sky',
    swatchHex: '#0EA5E9',
    lightCardBg: '#EFF8FF',
    lightCardBorder: 'rgba(2, 132, 199, 0.22)',
    darkCardBg: 'rgba(10, 38, 56, 0.56)',
    darkCardBorder: 'rgba(56, 189, 248, 0.28)',
  },
  lavender: {
    key: 'lavender',
    label: 'Lavender',
    swatchHex: '#8B5CF6',
    lightCardBg: '#F4F1FF',
    lightCardBorder: 'rgba(124, 58, 237, 0.22)',
    darkCardBg: 'rgba(34, 22, 58, 0.58)',
    darkCardBorder: 'rgba(167, 139, 250, 0.28)',
  },
  rose: {
    key: 'rose',
    label: 'Rose',
    swatchHex: '#F43F5E',
    lightCardBg: '#FFF1F4',
    lightCardBorder: 'rgba(225, 29, 72, 0.22)',
    darkCardBg: 'rgba(56, 16, 30, 0.56)',
    darkCardBorder: 'rgba(251, 113, 133, 0.28)',
  },
  slate: {
    key: 'slate',
    label: 'Slate',
    swatchHex: '#64748B',
    lightCardBg: '#F1F5F9',
    lightCardBorder: 'rgba(71, 85, 105, 0.22)',
    darkCardBg: 'rgba(24, 32, 46, 0.64)',
    darkCardBorder: 'rgba(148, 163, 184, 0.24)',
  },
  graphite: {
    key: 'graphite',
    label: 'Graphite',
    swatchHex: '#3F3F46',
    lightCardBg: '#F4F4F5',
    lightCardBorder: 'rgba(63, 63, 70, 0.22)',
    darkCardBg: 'rgba(26, 26, 30, 0.92)',
    darkCardBorder: 'rgba(255, 255, 255, 0.2)',
  },
};

export const NOTE_PAPER_TEMPLATES: ReadonlyArray<{
  id: NotePaperTemplate;
  label: string;
  description: string;
}> = [
  { id: 'plain', label: 'Plain', description: 'Clean distraction-free sheet' },
  { id: 'ruled', label: 'Ruled Lines', description: 'Classic horizontal stationery' },
  { id: 'dot-grid', label: 'Dot Grid', description: 'Subtle structured dots' },
  { id: 'cornell', label: 'Cornell Sheet', description: 'Cue column + Notes + Summary' },
  { id: 'warm-cream', label: 'Warm Cream', description: 'Eye-safe reading paper' },
];

export const NOTE_FONT_FAMILIES: ReadonlyArray<{
  id: NoteFontFamily;
  label: string;
  className: string;
}> = [
  { id: 'sans', label: 'Clean Sans', className: 'font-sans' },
  { id: 'serif', label: 'Editorial Serif', className: 'font-sticky-lora' },
  { id: 'handwritten', label: 'Handwritten', className: 'font-sticky-kalam' },
  { id: 'mono', label: 'JetBrains Mono', className: 'font-mono' },
];

export const NOTE_FONT_SIZES: ReadonlyArray<{
  id: NoteFontSize;
  label: string;
}> = [
  { id: 'sm', label: 'Small' },
  { id: 'md', label: 'Normal' },
  { id: 'lg', label: 'Large' },
];

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

const META_PREFIX = '<!-- locus-note-meta:';
const META_REGEX = /^<!--\s*locus-note-meta:([\s\S]*?)-->\s*\n*/;
const MEDIA_LINE_REGEX =
  /^<!--\s*locus-media:(image|sketch|audio):([^|>\s]+)(?:\|([\s\S]*?))?\s*-->$/;

export function makeNoteBlockId(prefix = 'blk'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultNoteMeta(
  overrides: Partial<NoteMetadata> = {},
): NoteMetadata {
  return {
    v: 1,
    isPinned: false,
    isArchived: false,
    trashedAt: null,
    cardColor: 'default',
    paperTemplate: 'plain',
    fontFamily: 'sans',
    fontSize: 'md',
    tags: [],
    isLocked: false,
    pinHash: null,
    mediaIds: [],
    cornellCue: '',
    cornellSummary: '',
    ...overrides,
  };
}

function normalizeTag(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^#+/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned ? `#${cleaned}` : '';
}

export function normalizeTagsList(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of tags) {
    const norm = normalizeTag(tag);
    if (!norm) continue;
    const key = norm.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(norm);
    }
  }
  return out;
}

export function extractInlineHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/(?:^|\s)(#[A-Za-z][A-Za-z0-9_-]{1,28})\b/g) ?? [];
  return normalizeTagsList(matches.map((m) => m.trim()));
}

export function stripNoteMetaHeader(contentMd: string | null | undefined): string {
  if (!contentMd) return '';
  return contentMd.replace(META_REGEX, '').trimStart();
}

const NOTE_META_CACHE = new Map<string, NoteMetadata>();
const NOTE_META_CACHE_MAX = 400;

export function parseNoteMeta(contentMd: string | null | undefined): NoteMetadata {
  if (!contentMd) return createDefaultNoteMeta();
  if (contentMd.length <= 20_000) {
    const cached = NOTE_META_CACHE.get(contentMd);
    if (cached) return cached;
  }
  const match = contentMd.match(META_REGEX);
  if (!match?.[1]) {
    const res = createDefaultNoteMeta({
      tags: extractInlineHashtags(contentMd),
    });
    if (contentMd.length <= 20_000) {
      if (NOTE_META_CACHE.size >= NOTE_META_CACHE_MAX) NOTE_META_CACHE.clear();
      NOTE_META_CACHE.set(contentMd, res);
    }
    return res;
  }
  try {
    const parsed = JSON.parse(match[1]) as Partial<NoteMetadata>;
    const validColor: NoteColorKey =
      parsed.cardColor && parsed.cardColor in NOTE_COLOR_TOKENS
        ? parsed.cardColor
        : 'default';
    const validPaper: NotePaperTemplate =
      parsed.paperTemplate === 'plain' ||
      parsed.paperTemplate === 'ruled' ||
      parsed.paperTemplate === 'dot-grid' ||
      parsed.paperTemplate === 'cornell' ||
      parsed.paperTemplate === 'warm-cream'
        ? parsed.paperTemplate
        : 'plain';
    const validFont: NoteFontFamily =
      parsed.fontFamily === 'sans' ||
      parsed.fontFamily === 'serif' ||
      parsed.fontFamily === 'handwritten' ||
      parsed.fontFamily === 'mono'
        ? parsed.fontFamily
        : 'sans';
    const validSize: NoteFontSize =
      parsed.fontSize === 'sm' || parsed.fontSize === 'md' || parsed.fontSize === 'lg'
        ? parsed.fontSize
        : 'md';

    const metaTags = Array.isArray(parsed.tags)
      ? normalizeTagsList(parsed.tags.map(String))
      : [];
    const inlineTags = extractInlineHashtags(stripNoteMetaHeader(contentMd));

    const res: NoteMetadata = {
      v: 1,
      isPinned: Boolean(parsed.isPinned),
      isArchived: Boolean(parsed.isArchived),
      trashedAt: typeof parsed.trashedAt === 'string' && parsed.trashedAt ? parsed.trashedAt : null,
      cardColor: validColor,
      paperTemplate: validPaper,
      fontFamily: validFont,
      fontSize: validSize,
      tags: normalizeTagsList([...metaTags, ...inlineTags]),
      isLocked: Boolean(parsed.isLocked && parsed.pinHash),
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : null,
      mediaIds: Array.isArray(parsed.mediaIds)
        ? Array.from(new Set(parsed.mediaIds.map(String).filter(Boolean)))
        : [],
      cornellCue: typeof parsed.cornellCue === 'string' ? parsed.cornellCue : '',
      cornellSummary: typeof parsed.cornellSummary === 'string' ? parsed.cornellSummary : '',
      ...(parsed.sourceBacklink &&
      typeof parsed.sourceBacklink === 'object' &&
      'sourceType' in parsed.sourceBacklink
        ? { sourceBacklink: parsed.sourceBacklink as NoteSourceBacklink }
        : {}),
    };
    if (contentMd.length <= 20_000) {
      if (NOTE_META_CACHE.size >= NOTE_META_CACHE_MAX) NOTE_META_CACHE.clear();
      NOTE_META_CACHE.set(contentMd, res);
    }
    return res;
  } catch {
    return createDefaultNoteMeta({
      tags: extractInlineHashtags(stripNoteMetaHeader(contentMd)),
    });
  }
}

function hasNonDefaultMeta(meta: NoteMetadata): boolean {
  return (
    meta.isPinned ||
    meta.isArchived ||
    Boolean(meta.trashedAt) ||
    meta.cardColor !== 'default' ||
    meta.paperTemplate !== 'plain' ||
    meta.fontFamily !== 'sans' ||
    meta.fontSize !== 'md' ||
    meta.tags.length > 0 ||
    meta.isLocked ||
    Boolean(meta.pinHash) ||
    meta.mediaIds.length > 0 ||
    meta.cornellCue.trim().length > 0 ||
    meta.cornellSummary.trim().length > 0 ||
    Boolean(meta.sourceBacklink)
  );
}

export function injectNoteMetaHeader(
  meta: NoteMetadata,
  bodyMarkdown: string,
): string {
  const cleanBody = stripNoteMetaHeader(bodyMarkdown);
  const mediaIdsFromBody = extractMediaIdsFromMarkdown(cleanBody);
  const mergedMeta: NoteMetadata = {
    ...meta,
    v: 1,
    tags: normalizeTagsList(meta.tags),
    mediaIds: Array.from(new Set([...meta.mediaIds, ...mediaIdsFromBody])),
  };
  if (!hasNonDefaultMeta(mergedMeta)) {
    return cleanBody;
  }
  return `${META_PREFIX}${JSON.stringify(mergedMeta)} -->\n\n${cleanBody}`;
}

export function extractMediaIdsFromMarkdown(bodyMarkdown: string): string[] {
  const ids: string[] = [];
  const lines = bodyMarkdown.replace(/\r\n/g, '\n').split('\n');
  for (const line of lines) {
    const match = line.trim().match(MEDIA_LINE_REGEX);
    if (match?.[2]) {
      ids.push(match[2].trim());
    }
  }
  return Array.from(new Set(ids));
}

/**
 * Forgiving parser converting Markdown or AI replies into OriginOS 6 NoteBlocks.
 */
export function parseMarkdownOrAiToBlocks(markdown: string): NoteBlock[] {
  const clean = stripNoteMetaHeader(markdown).replace(/\r\n/g, '\n');
  if (!clean.trim()) return [];

  const lines = clean.split('\n');
  const blocks: NoteBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i] ?? '';
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Inline local media block marker
    const mediaMatch = trimmed.match(MEDIA_LINE_REGEX);
    if (mediaMatch) {
      const kind = mediaMatch[1] as 'image' | 'sketch' | 'audio';
      const mediaId = mediaMatch[2]!.trim();
      const rest = (mediaMatch[3] ?? '').split('|');
      if (kind === 'audio') {
        const durationSec = Math.max(0, Number(rest[0]) || 0);
        const title = decodeURIComponent(rest[1] ?? 'Voice Memo');
        blocks.push({
          id: makeNoteBlockId('aud'),
          type: 'audio',
          mediaId,
          durationSec,
          title,
        });
      } else {
        const caption = decodeURIComponent(rest[0] ?? '');
        blocks.push({
          id: makeNoteBlockId(kind === 'sketch' ? 'skt' : 'img'),
          type: kind,
          mediaId,
          caption,
        });
      }
      i += 1;
      continue;
    }

    // Block math $$...$$
    if (trimmed.startsWith('$$')) {
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        blocks.push({
          id: makeNoteBlockId('math'),
          type: 'math',
          latex: trimmed.slice(2, -2).trim(),
        });
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const afterOpen = trimmed.slice(2).trim();
      if (afterOpen) mathLines.push(afterOpen);
      i += 1;
      while (i < lines.length && !lines[i]!.trim().endsWith('$$')) {
        mathLines.push(lines[i]!);
        i += 1;
      }
      if (i < lines.length) {
        const closing = lines[i]!.trim().slice(0, -2).trim();
        if (closing) mathLines.push(closing);
        i += 1;
      }
      blocks.push({
        id: makeNoteBlockId('math'),
        type: 'math',
        latex: mathLines.join('\n').trim(),
      });
      continue;
    }

    // Code block ```lang
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i]!.trim().startsWith('```')) {
        codeLines.push(lines[i]!);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({
        id: makeNoteBlockId('code'),
        type: 'code',
        language,
        code: codeLines.join('\n'),
      });
      continue;
    }

    // Horizontal divider (---, ***, ___)
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({
        id: makeNoteBlockId('hr'),
        type: 'divider',
      });
      i += 1;
      continue;
    }

    // Markdown table (| col1 | col2 | followed by | --- | --- |)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?$/.test(lines[i + 1]!.trim())
    ) {
      const splitCells = (line: string) => {
        const cells = [''];
        const value = line.trim().replace(/^\|/, '');
        for (let j = 0; j < value.length; j++) {
          const char = value[j];
          if (char === '\\' && /[\\|]/.test(value[j + 1] ?? '')) cells[cells.length - 1] += value[++j];
          else if (char === '|') {
            if (j !== value.length - 1) cells.push('');
          } else cells[cells.length - 1] += char;
        }
        return cells.map(c => c.trim().replaceAll('&#10;', '\n').replaceAll('&#32;', ' ').replaceAll('&amp;', '&'));
      };
      const headers = splitCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowTrim = lines[i]!.trim();
        if (!rowTrim || !rowTrim.includes('|')) break;
        const cells = splitCells(rowTrim);
        while (cells.length < headers.length) cells.push('');
        while (headers.length < cells.length) headers.push('');
        rows.push(cells);
        i += 1;
      }
      blocks.push({
        id: makeNoteBlockId('tbl'),
        type: 'table',
        headers,
        rows: rows.map(row => headers.map((_, col) => row[col] ?? '')),
      });
      continue;
    }

    // Heading (# through ######, normalized to levels 1-3)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        id: makeNoteBlockId('h'),
        type: 'heading',
        level: Math.min(3, headingMatch[1]!.length) as 1 | 2 | 3,
        text: headingMatch[2]!.trim(),
      });
      i += 1;
      continue;
    }

    // Callout / blockquote (`> ...`)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('>')) {
        quoteLines.push(lines[i]!.trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({
        id: makeNoteBlockId('call'),
        type: 'callout',
        text: quoteLines.join('\n').trim(),
      });
      continue;
    }

    // Checklist (`- [ ] ...` or `- [x] ...`)
    if (/^[-*]\s+\[[ xX]\]\s*/.test(trimmed)) {
      const items: NoteChecklistItem[] = [];
      while (i < lines.length && /^[-*]\s+\[[ xX]\]\s*/.test(lines[i]!.trim())) {
        const lineTrim = lines[i]!.trim();
        const checked = /^[-*]\s+\[[xX]\]/.test(lineTrim);
        const text = lineTrim.replace(/^[-*]\s+\[[ xX]\]\s*/, '').trim();
        items.push({
          id: makeNoteBlockId('chk'),
          text,
          checked,
        });
        i += 1;
      }
      blocks.push({
        id: makeNoteBlockId('list'),
        type: 'checklist',
        items,
      });
      continue;
    }

    // Bullet list (`- ...`, `* ...`, `• ...`)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (
        i < lines.length &&
        /^[-*•]\s+/.test(lines[i]!.trim()) &&
        !/^[-*]\s+\[[ xX]\]/.test(lines[i]!.trim())
      ) {
        items.push(lines[i]!.trim().replace(/^[-*•]\s+/, '').trim());
        i += 1;
      }
      blocks.push({
        id: makeNoteBlockId('ul'),
        type: 'bullet_list',
        items,
      });
      continue;
    }

    // Numbered list (`1. ...`)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^\d+[.)]\s+/, '').trim());
        i += 1;
      }
      blocks.push({
        id: makeNoteBlockId('ol'),
        type: 'numbered_list',
        items,
      });
      continue;
    }

    // Paragraph (collapse adjacent normal lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i]!.trim();
      const nextTrim = lines[i + 1]?.trim() ?? '';
      const startsTable =
        cur.includes('|') &&
        /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?$/.test(nextTrim);
      if (
        !cur ||
        /^(?:-{3,}|\*{3,}|_{3,})$/.test(cur) ||
        startsTable ||
        /^(#{1,6})\s+(.+)$/.test(cur) ||
        cur.startsWith('>') ||
        cur.startsWith('```') ||
        cur.startsWith('$$') ||
        MEDIA_LINE_REGEX.test(cur) ||
        /^[-*•]\s+/.test(cur) ||
        /^\d+[.)]\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({
        id: makeNoteBlockId('p'),
        type: 'paragraph',
        text: paraLines.join('\n'),
      });
    } else {
      // Defensive termination guarantee: consume any unrecognized line so the outer loop can never stall
      blocks.push({
        id: makeNoteBlockId('p'),
        type: 'paragraph',
        text: trimmed,
      });
      i += 1;
    }
  }

  return blocks;
}

export function serializeBlocksToMarkdown(blocks: NoteBlock[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case 'heading': {
        const hashes = '#'.repeat(block.level);
        parts.push(`${hashes} ${block.text}`);
        break;
      }
      case 'paragraph': {
        parts.push(block.text);
        break;
      }
      case 'divider': {
        parts.push('---');
        break;
      }
      case 'table': {
        const escapeCell = (cell: string) => cell.replaceAll('&', '&amp;')
          .replace(/[\\|]/g, '\\$&').replace(/\r?\n/g, '&#10;')
          .replace(/^ +| +$/g, spaces => '&#32;'.repeat(spaces.length));
        const headerRow = `| ${block.headers.map(escapeCell).join(' | ')} |`;
        const sepRow = `| ${block.headers.map(() => '---').join(' | ')} |`;
        const bodyRows = block.rows.map((r) => `| ${r.map(escapeCell).join(' | ')} |`);
        parts.push([headerRow, sepRow, ...bodyRows].join('\n'));
        break;
      }
      case 'checklist': {
        parts.push(
          block.items
            .map((it) => `- [${it.checked ? 'x' : ' '}] ${it.text}`)
            .join('\n'),
        );
        break;
      }
      case 'bullet_list': {
        parts.push(block.items.map((it) => `- ${it}`).join('\n'));
        break;
      }
      case 'numbered_list': {
        parts.push(block.items.map((it, idx) => `${idx + 1}. ${it}`).join('\n'));
        break;
      }
      case 'callout': {
        parts.push(
          block.text
            .split('\n')
            .map((line) => `> ${line}`)
            .join('\n'),
        );
        break;
      }
      case 'code': {
        parts.push(`\`\`\`${block.language || ''}\n${block.code}\n\`\`\``);
        break;
      }
      case 'math': {
        parts.push(`$$\n${block.latex}\n$$`);
        break;
      }
      case 'image':
      case 'sketch': {
        const cap = encodeURIComponent(block.caption || '');
        parts.push(`<!-- locus-media:${block.type}:${block.mediaId}|${cap} -->`);
        break;
      }
      case 'audio': {
        const title = encodeURIComponent(block.title || 'Voice Memo');
        parts.push(
          `<!-- locus-media:audio:${block.mediaId}|${Math.round(block.durationSec)}|${title} -->`,
        );
        break;
      }
    }
  }
  return parts.join('\n\n').trim();
}

export function parseNoteDocument(
  contentMd: string | null | undefined,
): ParsedNoteDocument {
  const meta = parseNoteMeta(contentMd);
  const bodyMarkdown = stripNoteMetaHeader(contentMd);
  const blocks = parseMarkdownOrAiToBlocks(bodyMarkdown);
  return { meta, blocks, bodyMarkdown };
}

export function serializeNoteDocument(
  meta: NoteMetadata,
  blocks: NoteBlock[],
): string {
  const bodyMarkdown = serializeBlocksToMarkdown(blocks);
  const mediaIds = blocks
    .filter(
      (b): b is Extract<NoteBlock, { type: 'image' | 'sketch' | 'audio' }> =>
        b.type === 'image' || b.type === 'sketch' || b.type === 'audio',
    )
    .map((b) => b.mediaId);

  const inlineTags = extractInlineHashtags(bodyMarkdown);
  const mergedMeta: NoteMetadata = {
    ...meta,
    mediaIds: Array.from(new Set([...meta.mediaIds.filter((id) => mediaIds.includes(id)), ...mediaIds])),
    tags: normalizeTagsList([...meta.tags, ...inlineTags]),
  };
  return injectNoteMetaHeader(mergedMeta, bodyMarkdown);
}

/* =============================================================================
   INLINE RICH TEXT TOKENIZER (XSS-Safe, Zero dangerouslySetInnerHTML)
   ============================================================================= */

export type RichInlineToken =
  | { kind: 'text'; value: string }
  | { kind: 'bold'; value: string }
  | { kind: 'italic'; value: string }
  | { kind: 'underline'; value: string }
  | { kind: 'strike'; value: string }
  | { kind: 'code'; value: string }
  | { kind: 'highlight'; color: NoteHighlightColor; value: string }
  | { kind: 'math'; latex: string }
  | { kind: 'page_jump'; page: number; label: string }
  | { kind: 'timestamp_jump'; seconds: number; label: string };

const INLINE_PATTERN =
  /(\*\*[^*\n]+\*\*|~~[^~\n]+~~|__[^_\n]+__|<u>[^<]+<\/u>|`[^`\n]+`|==(?:(yellow|mint|sky|pink):)?([^=\n]+)==|\$(?!\s)([^$\n]+?)(?<!\s)\$|\[(?:p\.?|page)\s*(\d+)\]|\[(\d{1,2}:\d{2}(?::\d{2})?)\]|\*(?!\s)([^*\n]+?)(?<!\s)\*)/gi;

export function parseTimestampLabelToSec(label: string): number {
  const parts = label.split(':').map((n) => Number.parseInt(n, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  if (parts.length === 2) return parts[0]! * 60 + parts[1]!;
  return 0;
}

export function tokenizeRichInlineText(input: string): RichInlineToken[] {
  if (!input) return [];
  const tokens: RichInlineToken[] = [];
  let lastIndex = 0;
  INLINE_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = INLINE_PATTERN.exec(input);

  while (match) {
    if (match.index > lastIndex) {
      tokens.push({ kind: 'text', value: input.slice(lastIndex, match.index) });
    }
    const raw = match[0]!;
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ kind: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('~~') && raw.endsWith('~~')) {
      tokens.push({ kind: 'strike', value: raw.slice(2, -2) });
    } else if (raw.startsWith('__') && raw.endsWith('__')) {
      tokens.push({ kind: 'underline', value: raw.slice(2, -2) });
    } else if (raw.toLowerCase().startsWith('<u>') && raw.toLowerCase().endsWith('</u>')) {
      tokens.push({ kind: 'underline', value: raw.slice(3, -4) });
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ kind: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('==') && raw.endsWith('==')) {
      const color = ((match[2] as NoteHighlightColor | undefined) ?? 'yellow');
      const value = match[3] ?? raw.slice(2, -2);
      tokens.push({ kind: 'highlight', color, value });
    } else if (raw.startsWith('$') && raw.endsWith('$')) {
      tokens.push({ kind: 'math', latex: match[4] ?? raw.slice(1, -1) });
    } else if (match[5]) {
      tokens.push({
        kind: 'page_jump',
        page: Math.max(1, Number.parseInt(match[5], 10) || 1),
        label: raw,
      });
    } else if (match[6]) {
      tokens.push({
        kind: 'timestamp_jump',
        seconds: parseTimestampLabelToSec(match[6]),
        label: raw,
      });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ kind: 'italic', value: match[7] ?? raw.slice(1, -1) });
    } else {
      tokens.push({ kind: 'text', value: raw });
    }

    lastIndex = match.index + raw.length;
    match = INLINE_PATTERN.exec(input);
  }

  if (lastIndex < input.length) {
    tokens.push({ kind: 'text', value: input.slice(lastIndex) });
  }
  return tokens;
}

/* =============================================================================
   TRASH RETENTION, SEARCH & CRYPTO PIN HELPERS
   ============================================================================= */

export function isTrashExpired(
  trashedAt: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!trashedAt) return false;
  const ts = Date.parse(trashedAt);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts >= TRASH_RETENTION_MS;
}

export function getTrashDaysRemaining(
  trashedAt: string | null | undefined,
  nowMs = Date.now(),
): number {
  if (!trashedAt) return TRASH_RETENTION_DAYS;
  const ts = Date.parse(trashedAt);
  if (!Number.isFinite(ts)) return TRASH_RETENTION_DAYS;
  const remainingMs = Math.max(0, TRASH_RETENTION_MS - (nowMs - ts));
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export async function hashNotePin(pin: string): Promise<string> {
  const clean = pin.trim();
  const payload = `locus-note-pin-v1:${clean}`;
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic non-crypto fallback strictly for non-WebCrypto test envs
  let h = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export interface NoteCardSummary {
  meta: NoteMetadata;
  blocks: NoteBlock[];
  snippet: string;
  checklistBlockId: string | null;
  checklistItems: NoteChecklistItem[];
  uncheckedCount: number;
  checkedCount: number;
  mediaPreviewId: string | null;
  audioCount: number;
  tags: string[];
}

function cleanPreviewText(raw: string): string {
  return raw
    .replace(/==(?:yellow:|mint:|sky:|pink:)?([^=]+)==/g, '$1')
    .replace(/\$\\det\b/g, '$det')
    .replace(/\$\\lambda\b/g, '$λ')
    .replace(/\$([^$]+)\$/g, (_, expr: string) =>
      expr
        .replace(/\\det\b/g, 'det')
        .replace(/\\lambda\b/g, 'λ')
        .replace(/\\Sigma\b/g, 'Σ')
        .replace(/\\Pi\b/g, 'Π')
        .replace(/\\quad/g, ' ')
        .replace(/\\Longrightarrow/g, '⇒')
        .trim(),
    )
    .replace(/\*\*|__|~~|<u>|<\/u>|`/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractNoteCardSummary(material: Material): NoteCardSummary {
  const doc = parseNoteDocument(material.content_md);
  const firstChecklist = doc.blocks.find(
    (b): b is Extract<NoteBlock, { type: 'checklist' }> => b.type === 'checklist',
  );
  const firstMedia = doc.blocks.find(
    (b): b is Extract<NoteBlock, { type: 'image' | 'sketch' }> =>
      b.type === 'image' || b.type === 'sketch',
  );
  const audioCount = doc.blocks.filter((b) => b.type === 'audio').length;

  const snippetParts: string[] = [];
  for (const b of doc.blocks) {
    if (snippetParts.join(' ').length > 180) break;
    if (b.type === 'heading' || b.type === 'paragraph' || b.type === 'callout') {
      const cleaned = cleanPreviewText(b.text);
      if (cleaned) snippetParts.push(cleaned);
    } else if (b.type === 'bullet_list' || b.type === 'numbered_list') {
      snippetParts.push(b.items.slice(0, 3).map(cleanPreviewText).join(' · '));
    } else if (b.type === 'math') {
      snippetParts.push(cleanPreviewText(`$${b.latex}$`));
    }
  }

  const checklistItems = (firstChecklist?.items ?? []).map((item) => ({
    ...item,
    text: cleanPreviewText(item.text),
  }));
  const checkedCount = checklistItems.filter((i) => i.checked).length;
  const uncheckedCount = checklistItems.length - checkedCount;

  return {
    meta: doc.meta,
    blocks: doc.blocks,
    snippet: snippetParts.join(' · ').slice(0, 200),
    checklistBlockId: firstChecklist?.id ?? null,
    checklistItems,
    uncheckedCount,
    checkedCount,
    mediaPreviewId: firstMedia?.mediaId ?? null,
    audioCount,
    tags: doc.meta.tags,
  };
}

export function extractAllNoteTags(materials: Material[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const mat of materials) {
    if (mat.file_type !== 'note') continue;
    const meta = parseNoteMeta(mat.content_md);
    if (meta.trashedAt) continue;
    for (const tag of meta.tags) {
      const key = tag.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(tag);
      }
    }
  }
  return out;
}

export function matchesNoteQuery(material: Material, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (material.title.toLowerCase().includes(q)) return true;
  if (material.file_type !== 'note') return false;
  const meta = parseNoteMeta(material.content_md);
  if (meta.isLocked) {
    // Locked note only matches title/tags when locked
    return meta.tags.some((t) => t.toLowerCase().includes(q));
  }
  if (meta.tags.some((t) => t.toLowerCase().includes(q))) return true;
  return stripNoteMetaHeader(material.content_md).toLowerCase().includes(q);
}

/* =============================================================================
   INLINE TOGGLE & BLOCK CONVERSION HELPERS (Pure, Unit-Testable)
   ============================================================================= */

export interface ToggleInlineFormatResult {
  nextText: string;
  nextStart: number;
  nextEnd: number;
  isActive: boolean;
}

export function toggleInlineMarkerInText(
  text: string,
  rawStart: number,
  rawEnd: number,
  prefix: string,
  suffix: string,
): ToggleInlineFormatResult {
  const len = text.length;
  const start = Math.max(0, Math.min(len, rawStart));
  const end = Math.max(start, Math.min(len, rawEnd));

  // Special handling for Highlighter markers (==color:text==) so switching color or toggling off works cleanly
  if (prefix.startsWith('==') && suffix === '==') {
    const selected = text.slice(start, end);
    const hlRegex = /^==(?:(yellow|mint|sky|pink):)?([\s\S]*)==$/;
    const selectedMatch = hlRegex.exec(selected);
    if (start < end && selectedMatch) {
      const inner = selectedMatch[2] ?? '';
      const existingPrefix = selectedMatch[1] ? `==${selectedMatch[1]}:` : '==';
      if (existingPrefix === prefix) {
        const nextText = text.slice(0, start) + inner + text.slice(end);
        return {
          nextText,
          nextStart: start,
          nextEnd: start + inner.length,
          isActive: false,
        };
      }
      const swapped = prefix + inner + suffix;
      const nextText = text.slice(0, start) + swapped + text.slice(end);
      return {
        nextText,
        nextStart: start + prefix.length,
        nextEnd: start + prefix.length + inner.length,
        isActive: true,
      };
    }

    // Check if selection sits immediately inside an existing ==color:...== wrapper
    const before = text.slice(0, start);
    const after = text.slice(end);
    const wrapBeforeMatch = /==(yellow:|mint:|sky:|pink:)?$/.exec(before);
    if (wrapBeforeMatch && after.startsWith('==')) {
      const existingPrefix = wrapBeforeMatch[0];
      const prefixStart = start - existingPrefix.length;
      if (existingPrefix === prefix) {
        const nextText =
          text.slice(0, prefixStart) + selected + text.slice(end + 2);
        return {
          nextText,
          nextStart: prefixStart,
          nextEnd: prefixStart + selected.length,
          isActive: false,
        };
      }
      const nextText =
        text.slice(0, prefixStart) + prefix + selected + suffix + text.slice(end + 2);
      return {
        nextText,
        nextStart: prefixStart + prefix.length,
        nextEnd: prefixStart + prefix.length + selected.length,
        isActive: true,
      };
    }
  }

  // Case 1: User selected text WITH the markers included (e.g. "**bold**")
  if (start < end) {
    const selected = text.slice(start, end);
    if (
      selected.length >= prefix.length + suffix.length &&
      selected.startsWith(prefix) &&
      selected.endsWith(suffix) &&
      !(prefix === '*' && selected.startsWith('**'))
    ) {
      const inner = selected.slice(prefix.length, selected.length - suffix.length);
      const nextText = text.slice(0, start) + inner + text.slice(end);
      return {
        nextText,
        nextStart: start,
        nextEnd: start + inner.length,
        isActive: false,
      };
    }

    // Case 2: Selection sits immediately inside markers (e.g. **|bold|**)
    const hasPrefixBefore =
      start >= prefix.length &&
      text.slice(start - prefix.length, start) === prefix &&
      !(prefix === '*' && text.slice(Math.max(0, start - 2), start) === '**');
    const hasSuffixAfter =
      text.slice(end, end + suffix.length) === suffix &&
      !(suffix === '*' && text.slice(end, end + 2) === '**');

    if (hasPrefixBefore && hasSuffixAfter) {
      const nextText =
        text.slice(0, start - prefix.length) +
        selected +
        text.slice(end + suffix.length);
      const nextStart = start - prefix.length;
      return {
        nextText,
        nextStart,
        nextEnd: nextStart + selected.length,
        isActive: false,
      };
    }

    // Case 3: Wrap selected text
    const nextText =
      text.slice(0, start) + prefix + selected + suffix + text.slice(end);
    const nextStart = start + prefix.length;
    return {
      nextText,
      nextStart,
      nextEnd: nextStart + selected.length,
      isActive: true,
    };
  }

  // Case 4: Collapsed cursor directly inside an empty marker pair -> remove empty pair
  const emptyBefore =
    start >= prefix.length &&
    text.slice(start - prefix.length, start) === prefix &&
    !(prefix === '*' && text.slice(Math.max(0, start - 2), start) === '**');
  const emptyAfter =
    text.slice(start, start + suffix.length) === suffix &&
    !(suffix === '*' && text.slice(start, start + 2) === '**');

  if (emptyBefore && emptyAfter) {
    const nextText =
      text.slice(0, start - prefix.length) + text.slice(start + suffix.length);
    const nextCaret = start - prefix.length;
    return {
      nextText,
      nextStart: nextCaret,
      nextEnd: nextCaret,
      isActive: false,
    };
  }

  // Case 5: Collapsed cursor -> insert empty marker pair with caret cleanly between markers
  const nextText = text.slice(0, start) + prefix + suffix + text.slice(start);
  const nextCaret = start + prefix.length;
  return {
    nextText,
    nextStart: nextCaret,
    nextEnd: nextCaret,
    isActive: true,
  };
}

export interface ActiveInlineFormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  code: boolean;
  highlight: NoteHighlightColor | null;
}

export function detectActiveInlineFormats(
  text: string,
  rawStart: number,
  rawEnd: number,
): ActiveInlineFormatState {
  const state: ActiveInlineFormatState = {
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    code: false,
    highlight: null,
  };
  if (!text) return state;

  const start = Math.max(0, Math.min(text.length, rawStart));
  const end = Math.max(start, Math.min(text.length, rawEnd));

  // Direct check for empty cursor pair immediately surrounding caret (e.g. **|**)
  const checkEmptyOrEnclosed = (prefix: string, suffix: string): boolean => {
    const selected = text.slice(start, end);
    if (
      start < end &&
      selected.startsWith(prefix) &&
      selected.endsWith(suffix) &&
      !(prefix === '*' && selected.startsWith('**'))
    ) {
      return true;
    }
    const pre =
      start >= prefix.length &&
      text.slice(start - prefix.length, start) === prefix &&
      !(prefix === '*' && text.slice(Math.max(0, start - 2), start) === '**');
    const suf =
      text.slice(end, end + suffix.length) === suffix &&
      !(suffix === '*' && text.slice(end, end + 2) === '**');
    return pre && suf;
  };

  if (checkEmptyOrEnclosed('**', '**')) state.bold = true;
  if (checkEmptyOrEnclosed('*', '*')) state.italic = true;
  if (checkEmptyOrEnclosed('__', '__') || checkEmptyOrEnclosed('<u>', '</u>')) {
    state.underline = true;
  }
  if (checkEmptyOrEnclosed('~~', '~~')) state.strike = true;
  if (checkEmptyOrEnclosed('`', '`')) state.code = true;

  for (const hl of ['yellow', 'mint', 'sky', 'pink'] as const) {
    if (checkEmptyOrEnclosed(`==${hl}:`, '==')) {
      state.highlight = hl;
    }
  }

  // Also check if caret/selection falls inside an existing rich token span
  INLINE_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = INLINE_PATTERN.exec(text);
  while (match) {
    const mStart = match.index;
    const mEnd = mStart + match[0]!.length;
    if (start >= mStart && end <= mEnd) {
      const raw = match[0]!;
      if (raw.startsWith('**')) state.bold = true;
      else if (raw.startsWith('~~')) state.strike = true;
      else if (raw.startsWith('__') || raw.toLowerCase().startsWith('<u>')) {
        state.underline = true;
      } else if (raw.startsWith('`')) state.code = true;
      else if (raw.startsWith('==')) {
        state.highlight = (match[2] as NoteHighlightColor | undefined) ?? 'yellow';
      } else if (raw.startsWith('*')) state.italic = true;
    }
    match = INLINE_PATTERN.exec(text);
  }

  return state;
}

export type ConvertibleNoteBlockTarget =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'checklist'
  | 'bullet_list'
  | 'numbered_list'
  | 'callout'
  | 'code'
  | 'math';

function extractLinesFromBlock(block: NoteBlock): string[] {
  switch (block.type) {
    case 'heading':
    case 'paragraph':
    case 'callout':
      return block.text.split('\n');
    case 'checklist':
      return block.items.map((i) => i.text);
    case 'bullet_list':
    case 'numbered_list':
      return block.items;
    case 'code':
      return block.code.split('\n');
    case 'math':
      return block.latex.split('\n');
    default:
      return [''];
  }
}

export function convertBlockToType(
  block: NoteBlock,
  target: ConvertibleNoteBlockTarget,
): NoteBlock {
  const isAlreadyTarget =
    (target === 'paragraph' && block.type === 'paragraph') ||
    (target === 'h1' && block.type === 'heading' && block.level === 1) ||
    (target === 'h2' && block.type === 'heading' && block.level === 2) ||
    (target === 'h3' && block.type === 'heading' && block.level === 3) ||
    (target === 'checklist' && block.type === 'checklist') ||
    (target === 'bullet_list' && block.type === 'bullet_list') ||
    (target === 'numbered_list' && block.type === 'numbered_list') ||
    (target === 'callout' && block.type === 'callout') ||
    (target === 'code' && block.type === 'code') ||
    (target === 'math' && block.type === 'math');

  const lines = extractLinesFromBlock(block);
  const joined = lines.join('\n');

  if (isAlreadyTarget && target !== 'paragraph') {
    return { id: block.id, type: 'paragraph', text: joined };
  }

  switch (target) {
    case 'paragraph':
      return { id: block.id, type: 'paragraph', text: joined };
    case 'h1':
      return { id: block.id, type: 'heading', level: 1, text: lines.join(' ').trim() };
    case 'h2':
      return { id: block.id, type: 'heading', level: 2, text: lines.join(' ').trim() };
    case 'h3':
      return { id: block.id, type: 'heading', level: 3, text: lines.join(' ').trim() };
    case 'checklist': {
      const items = (lines.length > 0 ? lines : ['']).map((line) => ({
        id: makeNoteBlockId('chk'),
        text: line,
        checked: false,
      }));
      return { id: block.id, type: 'checklist', items };
    }
    case 'bullet_list':
      return {
        id: block.id,
        type: 'bullet_list',
        items: lines.length > 0 ? lines : [''],
      };
    case 'numbered_list':
      return {
        id: block.id,
        type: 'numbered_list',
        items: lines.length > 0 ? lines : [''],
      };
    case 'callout':
      return { id: block.id, type: 'callout', text: joined };
    case 'code':
      return {
        id: block.id,
        type: 'code',
        language: block.type === 'code' ? block.language : 'ts',
        code: joined,
      };
    case 'math':
      return { id: block.id, type: 'math', latex: joined };
  }
}


type LinkNote={id:string;title:string;content_md:string|null;file_type?:string}
export function findBacklinksForNote(currentNote:LinkNote,allNotes:LinkNote[]){
 const keys=new Set([currentNote.id,currentNote.title].map(s=>s.trim().toLowerCase()))
 return allNotes.flatMap(note=>{
 if(note.id===currentNote.id||(note.file_type&&note.file_type!=='note'))return []
 const meta=parseNoteMeta(note.content_md)
 if(meta.trashedAt||meta.isLocked)return []
 const line=stripNoteMetaHeader(note.content_md).split('\n').find(l=>[...l.matchAll(/\[\[([^\]]+)\]\]/g)].some(m=>keys.has(m[1].trim().toLowerCase())))
 return line?[{id:note.id,title:note.title,snippet:line.trim().slice(0,160)}]:[]
 })
}

export function isLiveMaterial(m:{file_type:string,content_md?:string|null}){
 return m.file_type!=='note'||!parseNoteMeta(m.content_md??'').trashedAt
}
