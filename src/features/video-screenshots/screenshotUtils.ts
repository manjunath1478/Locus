export interface VideoScreenshotMeta {
  id: string;
  userId: string;
  workspaceId: string;
  batchId: string;
  batchName: string;
  videoId: string;
  videoTitle: string;
  folderName: string;
  timestampSeconds: number;
  timestampLabel: string;
  caption: string;
  tags: string[];
  pinned: boolean;
  createdAt: number;
}

export interface CroppedCaptureRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dw: number;
  dh: number;
}

export interface GroupedVideoFolder<T extends VideoScreenshotMeta> {
  folderName: string;
  videoId: string;
  videoTitle: string;
  batchId: string;
  batchName: string;
  workspaceId: string;
  screenshots: T[];
  pinnedCount: number;
  latestCapturedAt: number;
}

export interface RevisionSheetNoteItem {
  title: string;
  contentMd: string;
  createdAt?: string;
}

export interface RevisionSheetSlideItem {
  timestampLabel: string;
  caption: string;
  pinned?: boolean;
  dataUrl: string;
}

/**
 * Normalizes a video title into a clean Library folder name (`[Video Name]`).
 */
export function sanitizeVideoFolderName(videoTitle: string): string {
  const cleaned = (videoTitle || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Untitled Lecture';
  return cleaned.length > 100 ? `${cleaned.slice(0, 97).trimEnd()}...` : cleaned;
}

/**
 * Formats seconds as MM:SS or H:MM:SS for screenshot timestamp badges.
 */
export function formatCaptureTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes exact source crop rectangle from a browser-tab screen capture frame
 * targeting the DOM player element's `getBoundingClientRect()` coordinates,
 * scaling proportionally into `videoW x videoH` and clamping output to `maxWidth`.
 */
export function computeCroppedCaptureRect(params: {
  playerRect: { left: number; top: number; width: number; height: number };
  viewportWidth: number;
  viewportHeight: number;
  captureVideoWidth: number;
  captureVideoHeight: number;
  maxOutputWidth?: number;
}): CroppedCaptureRect {
  const {
    playerRect,
    viewportWidth,
    viewportHeight,
    captureVideoWidth,
    captureVideoHeight,
    maxOutputWidth = 1600,
  } = params;

  const safeVpW = Math.max(1, viewportWidth);
  const safeVpH = Math.max(1, viewportHeight);
  const safeCapW = Math.max(1, captureVideoWidth);
  const safeCapH = Math.max(1, captureVideoHeight);

  const scaleX = safeCapW / safeVpW;
  const scaleY = safeCapH / safeVpH;

  const clampedLeft = Math.max(0, Math.min(safeVpW - 1, playerRect.left));
  const clampedTop = Math.max(0, Math.min(safeVpH - 1, playerRect.top));
  const clampedRight = Math.max(
    clampedLeft + 1,
    Math.min(safeVpW, playerRect.left + playerRect.width),
  );
  const clampedBottom = Math.max(
    clampedTop + 1,
    Math.min(safeVpH, playerRect.top + playerRect.height),
  );

  const sx = Math.max(0, Math.round(clampedLeft * scaleX));
  const sy = Math.max(0, Math.round(clampedTop * scaleY));
  const sw = Math.max(
    1,
    Math.min(safeCapW - sx, Math.round((clampedRight - clampedLeft) * scaleX)),
  );
  const sh = Math.max(
    1,
    Math.min(safeCapH - sy, Math.round((clampedBottom - clampedTop) * scaleY)),
  );

  let dw = sw;
  let dh = sh;
  if (dw > maxOutputWidth) {
    const ratio = maxOutputWidth / dw;
    dw = maxOutputWidth;
    dh = Math.max(1, Math.round(sh * ratio));
  }

  return { sx, sy, sw, sh, dw, dh };
}

/**
 * Groups screenshot records by `[Video Name]` folder (keyed by videoId),
 * sorting folders by most recently captured and slides chronologically by timestamp.
 */
export function groupScreenshotsByFolder<T extends VideoScreenshotMeta>(
  records: readonly T[],
): GroupedVideoFolder<T>[] {
  const map = new Map<string, GroupedVideoFolder<T>>();
  for (const item of records) {
    const key = item.videoId || item.folderName;
    let group = map.get(key);
    if (!group) {
      group = {
        folderName: sanitizeVideoFolderName(item.folderName || item.videoTitle),
        videoId: item.videoId,
        videoTitle: item.videoTitle,
        batchId: item.batchId,
        batchName: item.batchName || 'Batchify Course',
        workspaceId: item.workspaceId,
        screenshots: [],
        pinnedCount: 0,
        latestCapturedAt: item.createdAt,
      };
      map.set(key, group);
    }
    group.screenshots.push(item);
    if (item.pinned) group.pinnedCount += 1;
    if (item.createdAt > group.latestCapturedAt) {
      group.latestCapturedAt = item.createdAt;
    }
  }

  const folders = Array.from(map.values());
  for (const folder of folders) {
    folder.screenshots.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (a.timestampSeconds !== b.timestampSeconds) {
        return a.timestampSeconds - b.timestampSeconds;
      }
      return a.createdAt - b.createdAt;
    });
  }

  return folders.sort((a, b) => b.latestCapturedAt - a.latestCapturedAt);
}

/**
 * Escapes untrusted strings before embedding in a print/PDF HTML revision sheet.
 */
export function escapeHtmlForPrint(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds a clean, print-ready Visual Revision Sheet HTML document combining
 * lecture frame screenshots, timestamps, captions, and saved AI Tutor notes.
 */
export function buildVisualRevisionPrintHtml(params: {
  folderName: string;
  batchName: string;
  slides: readonly RevisionSheetSlideItem[];
  notes: readonly RevisionSheetNoteItem[];
}): string {
  const { folderName, batchName, slides, notes } = params;
  const safeTitle = escapeHtmlForPrint(folderName);
  const safeBatch = escapeHtmlForPrint(batchName || 'Batchify Lecture');

  const slidesMarkup = slides
    .map((slide, idx) => {
      const safeTs = escapeHtmlForPrint(slide.timestampLabel);
      const safeCaption = escapeHtmlForPrint(
        slide.caption.trim() || `Captured lecture frame #${idx + 1}`,
      );
      const safeImg = escapeHtmlForPrint(slide.dataUrl);
      const pinTag = slide.pinned ? '<span class="pin">KEY SLIDE</span>' : '';
      return `
        <article class="slide-card">
          <div class="slide-meta">
            <span class="ts">${safeTs}</span>
            ${pinTag}
          </div>
          <img src="${safeImg}" alt="Slide at ${safeTs}" />
          <p class="caption">${safeCaption}</p>
        </article>
      `;
    })
    .join('\n');

  const notesMarkup =
    notes.length > 0
      ? `
      <section class="notes-section">
        <h2>Saved AI Tutor &amp; Lecture Notes (${notes.length})</h2>
        ${notes
          .map(
            (n) => `
          <article class="note-card">
            <h3>${escapeHtmlForPrint(n.title)}</h3>
            <pre class="note-body">${escapeHtmlForPrint(n.contentMd)}</pre>
          </article>
        `,
          )
          .join('\n')}
      </section>
    `
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle} — Visual Revision Sheet</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #0f172a;
      background: #ffffff;
    }
    header {
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 14px;
      margin-bottom: 22px;
    }
    .eyebrow {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: #64748b;
    }
    h1 {
      margin: 4px 0 0;
      font-size: 22px;
      line-height: 1.25;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }
    .slide-card {
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 12px;
      break-inside: avoid;
      background: #f8fafc;
    }
    .slide-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .ts {
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 11px;
      font-weight: 700;
      background: #0f172a;
      color: #ffffff;
      padding: 2px 8px;
      border-radius: 6px;
    }
    .pin {
      font-size: 10px;
      font-weight: 700;
      color: #b45309;
      background: #fef3c7;
      padding: 2px 6px;
      border-radius: 6px;
    }
    .slide-card img {
      width: 100%;
      height: auto;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      display: block;
    }
    .caption {
      margin: 8px 0 0;
      font-size: 12px;
      line-height: 1.45;
      color: #1e293b;
    }
    .notes-section {
      margin-top: 28px;
      border-top: 2px solid #e2e8f0;
      padding-top: 18px;
    }
    .notes-section h2 {
      font-size: 16px;
      margin: 0 0 12px;
    }
    .note-card {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px;
      margin-bottom: 12px;
      break-inside: avoid;
    }
    .note-card h3 {
      margin: 0 0 6px;
      font-size: 13px;
    }
    .note-body {
      margin: 0;
      font-family: inherit;
      font-size: 12px;
      line-height: 1.5;
      white-space: pre-wrap;
      color: #334155;
    }
    @media print {
      body { padding: 12px; }
      .grid { gap: 12px; }
    }
  </style>
</head>
<body>
  <header>
    <div class="eyebrow">${safeBatch} · LOCUS Visual Revision Sheet</div>
    <h1>${safeTitle}</h1>
  </header>
  <section class="grid">
    ${slidesMarkup}
  </section>
  ${notesMarkup}
</body>
</html>`;
}
