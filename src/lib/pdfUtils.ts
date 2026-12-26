import type { Material, MaterialFileType, Workspace } from '@/types/database';

export type PdfReadingMode = 'original' | 'sepia' | 'oled';

export type PdfToolMode =
  | 'select'
  | 'highlight'
  | 'pen'
  | 'shape'
  | 'text'
  | 'comment'
  | 'eraser'
  | 'snip';

export type PdfShapeType = 'rect' | 'arrow' | 'ellipse';
export type PdfRotation = 0 | 90 | 180 | 270;
export type PdfViewLayout = 'single' | 'spread';
export type PdfWidthPreset = 'compact' | 'standard' | 'full';

export interface NormalizedPoint {
  x: number; // 0..1 relative to page width
  y: number; // 0..1 relative to page height
}

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfStroke {
  id: string;
  tool: 'pen' | 'highlight';
  color: string;
  width: number; // Normalized thickness factor (e.g. 0.004 for pen, 0.022 for highlight)
  opacity: number;
  points: NormalizedPoint[];
}

export interface PdfShapeAnnotation {
  id: string;
  kind: 'shape';
  shape: PdfShapeType;
  color: string;
  width: number;
  opacity: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PdfTextNoteAnnotation {
  id: string;
  kind: 'text_note';
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number; // normalized relative to 612px page width
}

export interface PdfTextHighlightRect {
  id: string;
  kind: 'text_highlight';
  color: string;
  rects: NormalizedRect[];
  text?: string;
  createdAt: string;
}

export interface PdfCommentPin {
  id: string;
  x: number; // 0..1
  y: number; // 0..1
  text: string;
  createdAt: string;
  revisionFlagged?: boolean;
}

export interface PageAnnotationPayload {
  strokes: PdfStroke[];
  highlights: PdfStroke[];
  comments: PdfCommentPin[];
  shapes?: PdfShapeAnnotation[];
  textNotes?: PdfTextNoteAnnotation[];
  textHighlights?: PdfTextHighlightRect[];
}

export interface PdfSearchMatch {
  pageNumber: number;
  matchIndexInPage: number;
  globalIndex: number;
  itemIndex: number;
  charOffset: number;
  charLength: number;
  snippet: string;
}

export const MAX_STORAGE_FILE_BYTES = 50 * 1024 * 1024; // 50 MB Supabase Free limit

export function buildPdfRevisionDeepLink(
  materialId: string,
  pageNumber: number,
): string {
  const safePage = Math.max(1, Math.floor(Number.isFinite(pageNumber) ? pageNumber : 1));
  return `/library?materialId=${encodeURIComponent(materialId)}&page=${safePage}`;
}

export function getPdfFilterStyle(mode: PdfReadingMode, smart=false): string {
  if(smart&&mode==='sepia')return 'sepia(0.24) brightness(0.96) contrast(0.96)'
  if(smart&&mode==='oled')return 'invert(0.92) hue-rotate(180deg) contrast(0.94) brightness(0.96)'
  switch (mode) {
    case 'sepia':
      return 'sepia(0.32) contrast(0.96) brightness(0.95)';
    case 'oled':
      return 'invert(0.92) hue-rotate(180deg)';
    case 'original':
    default:
      return 'none';
  }
}

export function getPdfStageBackground(mode: PdfReadingMode): string {
  switch (mode) {
    case 'sepia':
      return '#1d1914';
    case 'oled':
      return '#000000';
    case 'original':
    default:
      return 'transparent';
  }
}

/**
 * Computes the exact O(1) window of page numbers (1-indexed) to mount around activePage.
 * For overscan=1, mounts at most 3 canvases even on a 600-page textbook.
 */
export function computeVirtualPageWindow(
  activePage: number,
  totalPages: number,
  overscan = 1,
): number[] {
  if (totalPages <= 0) return [];
  const safeOverscan = Math.max(0, Math.min(2, Math.floor(overscan)));
  const clampedActive = Math.max(1, Math.min(totalPages, Math.floor(activePage)));
  const start = Math.max(1, clampedActive - safeOverscan);
  const end = Math.min(totalPages, clampedActive + safeOverscan);
  const pages: number[] = [];
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  return pages;
}

/**
 * Computes the fit-width canvas scale so rendered PDF pages never overflow
 * horizontally on 390px mobile or narrow desktop split panes.
 */
export function computeFitWidthScale(
  containerWidth: number,
  pageBaseWidth: number,
  zoomMultiplier = 1,
  horizontalPadding = 16,
): number {
  if (containerWidth <= 0 || pageBaseWidth <= 0) return 1;
  const usableWidth = Math.max(180, containerWidth - horizontalPadding);
  const baseFitScale = usableWidth / pageBaseWidth;
  const safeZoom = Math.max(0.5, Math.min(3.2, zoomMultiplier));
  return Number((baseFitScale * safeZoom).toFixed(4));
}

export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0.5;
  return Math.max(0.3, Math.min(0.7, Number(ratio.toFixed(4))));
}

export function computePinchScale(
  startZoom: number,
  startDistance: number,
  currentDistance: number,
  minZoom = 0.65,
  maxZoom = 3.0,
): number {
  if (startDistance <= 0 || currentDistance <= 0 || !Number.isFinite(startZoom)) {
    return Math.max(minZoom, Math.min(maxZoom, startZoom || 1));
  }
  const raw = startZoom * (currentDistance / startDistance);
  return Number(Math.max(minZoom, Math.min(maxZoom, raw)).toFixed(3));
}

export interface FloatingWindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function clampFloatingWindowRect(
  rect: FloatingWindowRect,
  viewportWidth: number,
  viewportHeight: number,
  options?: { minWidth?: number; minHeight?: number; margin?: number; snapCorner?: boolean },
): FloatingWindowRect {
  const margin = options?.margin ?? 12;
  const minW = Math.min(options?.minWidth ?? 260, Math.max(220, viewportWidth - margin * 2));
  const minH = Math.min(options?.minHeight ?? 240, Math.max(200, viewportHeight - margin * 2));
  const maxW = Math.max(minW, viewportWidth - margin * 2);
  const maxH = Math.max(minH, viewportHeight - margin * 2);

  const width = Math.round(Math.max(minW, Math.min(maxW, rect.width)));
  const height = Math.round(Math.max(minH, Math.min(maxH, rect.height)));

  let x = Math.round(Math.max(margin, Math.min(viewportWidth - width - margin, rect.x)));
  let y = Math.round(Math.max(margin, Math.min(viewportHeight - height - margin, rect.y)));

  if (options?.snapCorner && viewportWidth < 768) {
    const centerX = x + width / 2;
    const centerY = y + height / 2;
    x = centerX < viewportWidth / 2 ? margin : viewportWidth - width - margin;
    y = centerY < viewportHeight / 2 ? margin + 48 : viewportHeight - height - margin - 72;
    x = Math.max(margin, Math.min(viewportWidth - width - margin, x));
    y = Math.max(margin, Math.min(viewportHeight - height - margin, y));
  }

  return { x, y, width, height };
}

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export interface FloatingWindowResizeOptions {
  minWidth?: number;
  minHeight?: number;
  maxWidth?: number;
  maxHeight?: number;
  margin?: number;
}

/**
 * Pure 8-direction resize calculation for floating windows (PDF Viewer, Mini-Player).
 * Handles all 4 edges ('n', 's', 'e', 'w') and 4 corners ('ne', 'nw', 'se', 'sw'),
 * pinning the opposite anchor cleanly when hitting min/max size or viewport bounds.
 */
export function resizeFloatingWindowRect(
  orig: FloatingWindowRect,
  edge: ResizeEdge,
  dx: number,
  dy: number,
  viewportWidth: number,
  viewportHeight: number,
  options?: FloatingWindowResizeOptions,
): FloatingWindowRect {
  const margin = options?.margin ?? 12;
  const maxAllowedW = Math.max(
    220,
    Math.min(options?.maxWidth ?? viewportWidth - margin * 2, viewportWidth - margin * 2),
  );
  const maxAllowedH = Math.max(
    180,
    Math.min(options?.maxHeight ?? viewportHeight - margin * 2, viewportHeight - margin * 2),
  );
  const minW = Math.min(options?.minWidth ?? 260, maxAllowedW);
  const minH = Math.min(options?.minHeight ?? 200, maxAllowedH);

  let left = orig.x;
  let right = orig.x + orig.width;
  let top = orig.y;
  let bottom = orig.y + orig.height;

  const affectsWest = edge === 'w' || edge === 'nw' || edge === 'sw';
  const affectsEast = edge === 'e' || edge === 'ne' || edge === 'se';
  const affectsNorth = edge === 'n' || edge === 'nw' || edge === 'ne';
  const affectsSouth = edge === 's' || edge === 'sw' || edge === 'se';

  if (affectsWest) {
    const minLeft = Math.max(margin, right - maxAllowedW);
    const maxLeft = right - minW;
    left = Math.max(minLeft, Math.min(maxLeft, orig.x + dx));
  } else if (affectsEast) {
    const minRight = left + minW;
    const maxRight = Math.min(viewportWidth - margin, left + maxAllowedW);
    right = Math.max(minRight, Math.min(maxRight, orig.x + orig.width + dx));
  }

  if (affectsNorth) {
    const minTop = Math.max(margin, bottom - maxAllowedH);
    const maxTop = bottom - minH;
    top = Math.max(minTop, Math.min(maxTop, orig.y + dy));
  } else if (affectsSouth) {
    const minBottom = top + minH;
    const maxBottom = Math.min(viewportHeight - margin, top + maxAllowedH);
    bottom = Math.max(minBottom, Math.min(maxBottom, orig.y + orig.height + dy));
  }

  return {
    x: Math.round(left),
    y: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
}

export function getPresetMaxPageWidth(preset: PdfWidthPreset): number {
  switch (preset) {
    case 'compact':
      return 640;
    case 'full':
      return 1240;
    case 'standard':
    default:
      return 840;
  }
}

export type PageJumpToken =
  | { kind: 'text'; value: string }
  | { kind: 'page'; page: number; label: string };

/**
 * Splits note text into plain text and clickable `[p. 14]` / `[Page 14]` page jump tokens.
 */
export function parsePageJumpTokens(text: string): PageJumpToken[] {
  const regex = /\[(?:p\.?|page)\s*(\d+)\]/gi;
  const tokens: PageJumpToken[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null = regex.exec(text);
  while (match) {
    if (match.index > lastIdx) {
      tokens.push({ kind: 'text', value: text.slice(lastIdx, match.index) });
    }
    const pageNum = Math.max(1, parseInt(match[1] ?? '1', 10));
    tokens.push({ kind: 'page', page: pageNum, label: match[0] });
    lastIdx = match.index + match[0].length;
    match = regex.exec(text);
  }
  if (lastIdx < text.length) {
    tokens.push({ kind: 'text', value: text.slice(lastIdx) });
  }
  return tokens;
}

export function nextRotationCw(current: PdfRotation): PdfRotation {
  return (((current + 90) % 360) as PdfRotation);
}

export function nextRotationCcw(current: PdfRotation): PdfRotation {
  return (((current + 270) % 360) as PdfRotation);
}

export function validateUploadFile(file: {
  name: string;
  size: number;
  type: string;
}): { ok: true; fileType: MaterialFileType; ext: string } | { ok: false; error: string } {
  if (file.size <= 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_STORAGE_FILE_BYTES) {
    return {
      ok: false,
      error: 'File exceeds the 50 MB Supabase Free per-file upload limit.',
    };
  }

  const lowerName = file.name.toLowerCase();
  const extMatch = lowerName.match(/\.([a-z0-9]{1,8})$/);
  const ext = extMatch ? extMatch[1] : 'bin';
  const mime = (file.type || '').toLowerCase();

  if (mime === 'application/pdf' || ext === 'pdf') {
    return { ok: true, fileType: 'pdf', ext: 'pdf' };
  }
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
    return { ok: true, fileType: 'image', ext };
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg'].includes(ext)) {
    return { ok: true, fileType: 'audio', ext };
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext)) {
    return { ok: true, fileType: 'video', ext };
  }
  if (['md', 'txt', 'markdown'].includes(ext) || mime.startsWith('text/')) {
    return { ok: true, fileType: 'note', ext: 'md' };
  }

  return {
    ok: false,
    error: 'Supported formats: PDF, Markdown/Text, Image (PNG/JPG/WebP), Audio (MP3/WAV), or Video (MP4/WebM).',
  };
}

export interface CrossWorkspaceGroup {
  workspaceId: string;
  workspaceName: string;
  badgeColor: string;
  materials: Material[];
}

export function groupCrossWorkspaceMaterials(
  materials: Material[],
  workspacesById: Record<string, Workspace>,
  activeWorkspaceId: string,
): CrossWorkspaceGroup[] {
  if (activeWorkspaceId === 'all') return [];

  const groups = new Map<string, CrossWorkspaceGroup>();

  for (const material of materials) {
    if (material.workspace_ids.includes(activeWorkspaceId)) {
      continue;
    }
    const primaryWsId = material.workspace_ids[0] ?? 'unassigned';
    const ws = workspacesById[primaryWsId];
    const key = ws ? ws.id : 'unassigned';
    let group = groups.get(key);
    if (!group) {
      group = {
        workspaceId: key,
        workspaceName: ws ? ws.name : 'Unassigned Workspace',
        badgeColor: ws ? ws.badge_color : '#64748B',
        materials: [],
      };
      groups.set(key, group);
    }
    group.materials.push(material);
  }

  return Array.from(groups.values());
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'quote'; text: string }
  | { type: 'code'; code: string };

/**
 * Pure, XSS-safe Markdown block parser rendered via React elements (never dangerouslySetInnerHTML).
 */
export function parseSafeMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', code: codeLines.join('\n') });
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'quote', text: quoteLines.join(' ') });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('```') &&
      !/^[-*]\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    }
  }

  return blocks;
}

function escapePdfString(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export interface SamplePdfPageSpec {
  heading: string;
  bullets: string[];
  callout: string;
}

/**
 * Generates a valid, self-contained multi-page binary PDF 1.4 document in pure TypeScript
 * so starter study decks render inside pdfjs-dist's Web Worker and cache in Dexie offline
 * with zero external network failures.
 */
export function createMinimalSamplePdfBytes(
  docTitle: string,
  docSubtitle: string,
  pages: SamplePdfPageSpec[],
): Uint8Array {
  const safePages =
    pages.length > 0
      ? pages
      : [
          {
            heading: 'Overview',
            bullets: ['Core concepts and exam checkpoints.'],
            callout: 'LOCUS Study Reference',
          },
        ];

  const objects: string[] = [];
  // Object 1: Catalog
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Reserve Object 2 for Pages tree (filled after page object IDs are known)
  objects.push('');

  // Object 3: Helvetica Regular, Object 4: Helvetica Bold
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  );

  const pageObjectIds: number[] = [];
  let nextObjId = 5;

  safePages.forEach((pageSpec, idx) => {
    const pageObjId = nextObjId;
    const contentObjId = nextObjId + 1;
    nextObjId += 2;
    pageObjectIds.push(pageObjId);

    const streamLines: string[] = [];
    // Soft paper header band
    streamLines.push('0.95 0.96 0.98 rg 42 742 528 58 re f');
    streamLines.push('0.18 0.24 0.36 RG 1 w 42 742 m 570 742 l S');
    // Header text
    streamLines.push('0.12 0.16 0.24 rg');
    streamLines.push(
      `BT /F2 11 Tf 56 778 Td (${escapePdfString(docTitle)}) Tj ET`,
    );
    streamLines.push('0.38 0.44 0.54 rg');
    streamLines.push(
      `BT /F1 9 Tf 56 760 Td (${escapePdfString(docSubtitle)}  |  Page ${idx + 1} of ${safePages.length}) Tj ET`,
    );

    // Chapter heading
    streamLines.push('0.07 0.10 0.16 rg');
    streamLines.push(
      `BT /F2 20 Tf 56 694 Td (${escapePdfString(`${idx + 1}. ${pageSpec.heading}`)}) Tj ET`,
    );
    streamLines.push('0.55 0.36 0.96 RG 2 w 56 682 m 188 682 l S');

    // Bullet points
    let cursorY = 640;
    for (const bullet of pageSpec.bullets) {
      streamLines.push('0.35 0.25 0.85 rg 58 ' + (cursorY + 3) + ' 5 5 re f');
      streamLines.push('0.15 0.18 0.25 rg');
      // Wrap long lines cleanly around 74 chars
      const words = bullet.split(/\s+/);
      let line = '';
      for (const word of words) {
        if ((line + ' ' + word).trim().length > 74) {
          streamLines.push(
            `BT /F1 12 Tf 74 ${cursorY} Td (${escapePdfString(line.trim())}) Tj ET`,
          );
          cursorY -= 19;
          line = word;
        } else {
          line = `${line} ${word}`.trim();
        }
      }
      if (line.trim()) {
        streamLines.push(
          `BT /F1 12 Tf 74 ${cursorY} Td (${escapePdfString(line.trim())}) Tj ET`,
        );
        cursorY -= 28;
      }
    }

    // Callout box near bottom
    const boxY = Math.max(150, cursorY - 66);
    streamLines.push(`0.94 0.95 0.99 rg 56 ${boxY} 500 58 re f`);
    streamLines.push(`0.55 0.36 0.96 RG 1 w 56 ${boxY} 500 58 re S`);
    streamLines.push('0.22 0.18 0.45 rg');
    streamLines.push(
      `BT /F2 10 Tf 70 ${boxY + 36} Td (EXAM CHECKPOINT) Tj ET`,
    );
    streamLines.push('0.14 0.16 0.22 rg');
    streamLines.push(
      `BT /F1 11 Tf 70 ${boxY + 18} Td (${escapePdfString(pageSpec.callout)}) Tj ET`,
    );

    // Footer
    streamLines.push('0.45 0.50 0.58 rg');
    streamLines.push(
      `BT /F1 9 Tf 56 46 Td (LOCUS Study Deck — Virtualized PDF Studio) Tj ET`,
    );
    streamLines.push(
      `BT /F1 9 Tf 510 46 Td (Page ${idx + 1} / ${safePages.length}) Tj ET`,
    );

    const stream = streamLines.join('\n') + '\n';

    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`,
    );
  });

  // Fill Pages root object (id 2)
  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjectIds.length} >>\nendobj\n`;

  // Assemble PDF with accurate xref byte offsets
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export function buildAnnotationDigestMarkdown(title:string,materialId:string,annotations:Record<number,PageAnnotationPayload>,bookmarks:number[]=[]){
 const lines=['# '+title+' — Study Digest']
 const pages=[...new Set([...Object.keys(annotations).map(Number),...bookmarks])].sort((a,b)=>a-b)
 for(const p of pages){
 const page=annotations[p]
 const content:string[]=[]
 if(bookmarks.includes(p))content.push('★ Bookmarked page')
 for(const h of page?.textHighlights??[])content.push(h.text?'> "'+h.text.replace(/\n/g,'\n> ')+'"':'> Highlighted passage')
 if(page?.highlights.length)content.push('Freehand highlights ('+page.highlights.length+') — see the original page.')
 for(const note of [...page?.comments??[],...page?.textNotes??[]])content.push('**Note** '+note.text)
 if(content.length)lines.push('## Page '+p,...content,'[Open page '+p+'](/library?materialId='+encodeURIComponent(materialId)+'&page='+p+')')
 }
 return lines.join('\n\n')+'\n'
}
