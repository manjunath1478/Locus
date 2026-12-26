import type { AttachmentMeta, EphemeralAttachment } from './types';

export const MAX_EPHEMERAL_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per-file browser guard
export const LARGE_PDF_PAGE_THRESHOLD = 8;
export const MAX_CONTEXT_CHARS_PER_FILE = 18_000;

const CODE_EXTENSIONS = new Set([
  'c',
  'cpp',
  'cc',
  'cxx',
  'h',
  'hpp',
  'py',
  'js',
  'jsx',
  'ts',
  'tsx',
  'json',
  'csv',
  'sql',
  'html',
  'css',
  'java',
  'go',
  'rs',
  'sh',
  'yaml',
  'yml',
]);

const TEXT_EXTENSIONS = new Set(['txt', 'md', 'markdown', 'log']);
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

export function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx === -1) return '';
  return name.slice(idx + 1).toLowerCase();
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Lightweight local keyword chunker for large PDFs so prompts stay well inside
 * model context limits without needing server-side vector DBs.
 */
export function selectRelevantPdfText(
  pages: string[],
  pageStart: number,
  pageEnd: number,
  userQuery: string,
  maxChars = MAX_CONTEXT_CHARS_PER_FILE,
): string {
  const safeStart = Math.max(1, Math.min(pageStart, pages.length));
  const safeEnd = Math.max(safeStart, Math.min(pageEnd, pages.length));
  const selected = pages.slice(safeStart - 1, safeEnd).map((text, idx) => ({
    pageNum: safeStart + idx,
    text: text.trim(),
  }));

  const fullJoined = selected
    .map((p) => `[Page ${p.pageNum}]\n${p.text}`)
    .join('\n\n');

  if (fullJoined.length <= maxChars) {
    return fullJoined;
  }

  // Extract keywords from user query and rank pages by relevance
  const keywords = userQuery
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored = selected.map((entry) => {
    const lower = entry.text.toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) score += 3;
    }
    return { ...entry, score };
  });

  // Sort by relevance (falling back to original page order when scores tie)
  scored.sort((a, b) => b.score - a.score || a.pageNum - b.pageNum);

  const picked: typeof scored = [];
  let acc = 0;
  for (const item of scored) {
    const chunk = `[Page ${item.pageNum}]\n${item.text}\n\n`;
    if (acc + chunk.length > maxChars && picked.length > 0) {
      continue;
    }
    picked.push(item);
    acc += chunk.length;
    if (acc >= maxChars) break;
  }

  picked.sort((a, b) => a.pageNum - b.pageNum);
  return picked
    .map((p) => `[Page ${p.pageNum}]\n${p.text}`)
    .join('\n\n')
    .slice(0, maxChars);
}

/**
 * Convert an EphemeralAttachment into its strictly metadata-only chip for DB persistence.
 */
export function toAttachmentMeta(att: EphemeralAttachment): AttachmentMeta {
  const meta: AttachmentMeta = {
    name: att.name,
    type: att.type,
    sizeBytes: att.sizeBytes,
    ephemeral: true,
  };
  if (att.type === 'pdf' && att.totalPages) {
    const start = att.pageStart ?? 1;
    const end = att.pageEnd ?? att.totalPages;
    meta.pages = `${start}-${end}`;
  }
  return meta;
}

async function compressImageToDataUrl(
  file: File,
  maxDimension = 1600,
  quality = 0.82,
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width > maxDimension || height > maxDimension) {
      const scale = Math.min(maxDimension / width, maxDimension / height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function extractPdfPagesInMemory(file: File): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  // Configure worker safely without external CDN dependencies
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).toString();
  }
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    pages.push(pageText);
  }
  return pages;
}

async function extractDocxTextInMemory(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return (result.value || '').trim();
}

export async function parseEphemeralFile(file: File): Promise<EphemeralAttachment> {
  if (file.size > MAX_EPHEMERAL_FILE_BYTES) {
    throw new Error(
      `"${file.name}" exceeds the 10 MB browser memory guard (${formatBytesCompact(file.size)}).`,
    );
  }

  const ext = getFileExtension(file.name);
  const id = `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  // 1. PDF
  if (ext === 'pdf' || file.type === 'application/pdf') {
    const pdfPages = await extractPdfPagesInMemory(file);
    const totalPages = pdfPages.length;
    const defaultEnd = Math.min(totalPages, 12);
    return {
      id,
      name: file.name,
      type: 'pdf',
      sizeBytes: file.size,
      pdfPages,
      totalPages,
      pageStart: 1,
      pageEnd: defaultEnd,
      extractedText: selectRelevantPdfText(pdfPages, 1, defaultEnd, ''),
      ephemeral: true,
    };
  }

  // 2. Word .docx
  if (
    ext === 'docx' ||
    file.type ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const text = await extractDocxTextInMemory(file);
    return {
      id,
      name: file.name,
      type: 'docx',
      sizeBytes: file.size,
      extractedText: text.slice(0, MAX_CONTEXT_CHARS_PER_FILE),
      ephemeral: true,
    };
  }

  // 3. Images (resized/compressed on canvas in RAM)
  if (IMAGE_EXTENSIONS.has(ext) || file.type.startsWith('image/')) {
    const imageDataUrl = await compressImageToDataUrl(file, 1600, 0.82);
    return {
      id,
      name: file.name,
      type: 'image',
      sizeBytes: file.size,
      imageDataUrl,
      ephemeral: true,
    };
  }

  // 4. Code & plain text
  if (CODE_EXTENSIONS.has(ext) || TEXT_EXTENSIONS.has(ext) || file.type.startsWith('text/')) {
    const text = await file.text();
    return {
      id,
      name: file.name,
      type: CODE_EXTENSIONS.has(ext) ? 'code' : 'text',
      sizeBytes: file.size,
      extractedText: text.slice(0, MAX_CONTEXT_CHARS_PER_FILE),
      ephemeral: true,
    };
  }

  throw new Error(
    `Unsupported file type ".${ext || 'unknown'}". Supported: PDF, DOCX, PNG/JPG/WEBP, and text/code files.`,
  );
}

/**
 * Builds the ephemeral context string from RAM attachments for the active turn.
 */
export function buildEphemeralContextPrompt(
  attachments: EphemeralAttachment[],
  userQuery: string,
): { textContext: string; imageUrls: string[] } {
  const blocks: string[] = [];
  const imageUrls: string[] = [];

  for (const att of attachments) {
    if (att.type === 'image' && att.imageDataUrl) {
      imageUrls.push(att.imageDataUrl);
      continue;
    }
    if (att.type === 'pdf' && att.pdfPages && att.pdfPages.length > 0) {
      const start = att.pageStart ?? 1;
      const end = att.pageEnd ?? att.pdfPages.length;
      const chunk = selectRelevantPdfText(att.pdfPages, start, end, userQuery);
      if (chunk) {
        blocks.push(`### Ephemeral PDF: ${att.name} (Pages ${start}-${end})\n${chunk}`);
      }
      continue;
    }
    if (att.extractedText?.trim()) {
      const label = att.type === 'locus_context' ? 'LOCUS Study Context' : `Ephemeral File (${att.type})`;
      blocks.push(`### ${label}: ${att.name}\n${att.extractedText.trim().slice(0, MAX_CONTEXT_CHARS_PER_FILE)}`);
    }
  }

  return {
    textContext: blocks.join('\n\n'),
    imageUrls,
  };
}
