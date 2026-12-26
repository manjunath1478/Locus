import type {
  PageAnnotationPayload,
  PdfRotation,
} from '@/lib/pdfUtils';

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16) / 255;
    const g = parseInt(clean[1]! + clean[1]!, 16) / 255;
    const b = parseInt(clean[2]! + clean[2]!, 16) / 255;
    return [r, g, b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [r, g, b];
    }
  }
  return [0.22, 0.74, 0.97];
}

/**
 * Maps normalized top-left viewport coordinates (0..1) onto PDF page coordinates
 * (origin bottom-left), accounting for optional page rotation.
 */
function toPdfCoords(
  nx: number,
  ny: number,
  pageWidth: number,
  pageHeight: number,
  rotation: PdfRotation,
): { x: number; y: number } {
  let vx = nx;
  let vy = ny;
  if (rotation === 90) {
    vx = ny;
    vy = 1 - nx;
  } else if (rotation === 180) {
    vx = 1 - nx;
    vy = 1 - ny;
  } else if (rotation === 270) {
    vx = 1 - ny;
    vy = nx;
  }
  return {
    x: vx * pageWidth,
    y: (1 - vy) * pageHeight,
  };
}

/**
 * Flattens all user highlights, strokes, shapes, text notes, and comment callouts
 * onto the original PDF bytes using lazy-loaded `pdf-lib`.
 */
export async function exportAnnotatedPdfBytes(params: {
  sourceBytes: Uint8Array;
  getPageAnnotation: (pageNumber: number) => PageAnnotationPayload;
  rotation?: PdfRotation;
}): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb, LineCapStyle, degrees } = await import('pdf-lib');

  const doc = await PDFDocument.load(params.sourceBytes.slice(), {
    ignoreEncryption: true,
  });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const rot = params.rotation ?? 0;

  pages.forEach((page, idx) => {
    const pageNumber = idx + 1;
    const payload = params.getPageAnnotation(pageNumber);
    const { width, height } = page.getSize();

    if (rot !== 0) {
      const currentAngle = page.getRotation().angle;
      page.setRotation(degrees((currentAngle + rot) % 360));
    }

    // 1. TextLayer selection highlights (rects)
    for (const th of payload.textHighlights ?? []) {
      const [r, g, b] = hexToRgbTuple(th.color);
      for (const rect of th.rects) {
        const tl = toPdfCoords(rect.x, rect.y, width, height, rot);
        const br = toPdfCoords(rect.x + rect.w, rect.y + rect.h, width, height, rot);
        const minX = Math.min(tl.x, br.x);
        const minY = Math.min(tl.y, br.y);
        const rw = Math.abs(br.x - tl.x);
        const rh = Math.abs(br.y - tl.y);
        page.drawRectangle({
          x: minX,
          y: minY,
          width: Math.max(2, rw),
          height: Math.max(4, rh),
          color: rgb(r, g, b),
          opacity: 0.34,
        });
      }
    }

    // 2. Brush highlights
    for (const hl of payload.highlights ?? []) {
      if (hl.points.length < 2) continue;
      const [r, g, b] = hexToRgbTuple(hl.color);
      const thickness = Math.max(6, hl.width * width);
      for (let i = 1; i < hl.points.length; i += 1) {
        const p1 = toPdfCoords(hl.points[i - 1]!.x, hl.points[i - 1]!.y, width, height, rot);
        const p2 = toPdfCoords(hl.points[i]!.x, hl.points[i]!.y, width, height, rot);
        page.drawLine({
          start: p1,
          end: p2,
          thickness,
          color: rgb(r, g, b),
          opacity: hl.opacity ?? 0.34,
          lineCap: LineCapStyle.Round,
        });
      }
    }

    // 3. Freehand pen strokes
    for (const st of payload.strokes ?? []) {
      if (st.points.length < 2) continue;
      const [r, g, b] = hexToRgbTuple(st.color);
      const thickness = Math.max(1.2, st.width * width);
      for (let i = 1; i < st.points.length; i += 1) {
        const p1 = toPdfCoords(st.points[i - 1]!.x, st.points[i - 1]!.y, width, height, rot);
        const p2 = toPdfCoords(st.points[i]!.x, st.points[i]!.y, width, height, rot);
        page.drawLine({
          start: p1,
          end: p2,
          thickness,
          color: rgb(r, g, b),
          opacity: st.opacity ?? 0.96,
          lineCap: LineCapStyle.Round,
        });
      }
    }

    // 4. Shapes (rect, ellipse, arrow)
    for (const sh of payload.shapes ?? []) {
      const [r, g, b] = hexToRgbTuple(sh.color);
      const p1 = toPdfCoords(sh.x1, sh.y1, width, height, rot);
      const p2 = toPdfCoords(sh.x2, sh.y2, width, height, rot);
      const thickness = Math.max(1.5, sh.width * width);
      const minX = Math.min(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y);
      const rw = Math.abs(p2.x - p1.x);
      const rh = Math.abs(p2.y - p1.y);

      if (sh.shape === 'rect') {
        page.drawRectangle({
          x: minX,
          y: minY,
          width: Math.max(2, rw),
          height: Math.max(2, rh),
          borderColor: rgb(r, g, b),
          borderWidth: thickness,
          borderOpacity: sh.opacity ?? 0.95,
        });
      } else if (sh.shape === 'ellipse') {
        page.drawEllipse({
          x: minX + rw / 2,
          y: minY + rh / 2,
          xScale: Math.max(2, rw / 2),
          yScale: Math.max(2, rh / 2),
          borderColor: rgb(r, g, b),
          borderWidth: thickness,
          borderOpacity: sh.opacity ?? 0.95,
        });
      } else if (sh.shape === 'arrow') {
        page.drawLine({
          start: p1,
          end: p2,
          thickness,
          color: rgb(r, g, b),
          opacity: sh.opacity ?? 0.95,
          lineCap: LineCapStyle.Round,
        });
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const headLen = Math.max(8, thickness * 4);
        const a1 = {
          x: p2.x - headLen * Math.cos(angle - Math.PI / 6),
          y: p2.y - headLen * Math.sin(angle - Math.PI / 6),
        };
        const a2 = {
          x: p2.x - headLen * Math.cos(angle + Math.PI / 6),
          y: p2.y - headLen * Math.sin(angle + Math.PI / 6),
        };
        page.drawLine({ start: p2, end: a1, thickness, color: rgb(r, g, b), lineCap: LineCapStyle.Round });
        page.drawLine({ start: p2, end: a2, thickness, color: rgb(r, g, b), lineCap: LineCapStyle.Round });
      }
    }

    // 5. Inline Text Notes
    for (const tn of payload.textNotes ?? []) {
      const [r, g, b] = hexToRgbTuple(tn.color);
      const pos = toPdfCoords(tn.x, tn.y, width, height, rot);
      const size = Math.max(10, Math.round((tn.fontSize || 0.022) * width));
      const cleanText = tn.text.replace(/[^\x20-\x7E\n]/g, ' ').trim();
      if (cleanText) {
        page.drawText(cleanText, {
          x: Math.max(12, Math.min(width - 40, pos.x)),
          y: Math.max(16, Math.min(height - 16, pos.y)),
          size,
          font,
          color: rgb(r, g, b),
        });
      }
    }

    // 6. Sticky Comment Pins
    for (const cmt of payload.comments ?? []) {
      const pos = toPdfCoords(cmt.x, cmt.y, width, height, rot);
      const label = cmt.text.replace(/[^\x20-\x7E]/g, ' ').trim().slice(0, 72);
      page.drawCircle({
        x: pos.x,
        y: pos.y,
        size: 6,
        color: rgb(0.96, 0.72, 0.12),
      });
      if (label) {
        page.drawText(`Note: ${label}`, {
          x: Math.min(width - 140, pos.x + 10),
          y: Math.max(14, pos.y - 3),
          size: 8.5,
          font,
          color: rgb(0.25, 0.2, 0.05),
        });
      }
    }
  });

  const saved = await doc.save();
  return new Uint8Array(saved);
}

export function triggerPdfDownload(filename: string, bytes: Uint8Array): void {
  const blob = new Blob([bytes.slice().buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
