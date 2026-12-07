import { toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { slugifyFilename } from './scoreMath';
import type { SahityaScript } from './transliteration';

export interface AvoidBreakRange {
  top: number;
  bottom: number;
}

export interface PageSlice {
  start: number;
  end: number;
}

/**
 * Computes vertical page slices over `[0, totalHeight]` with maximum slice height
 * `pageHeight`, shifting page breaks upward to avoid splitting any block in
 * `avoidRanges` (unless that single block is taller than an entire page).
 */
export function computePageBreaks(
  totalHeight: number,
  pageHeight: number,
  avoidRanges: AvoidBreakRange[] = [],
): PageSlice[] {
  if (totalHeight <= 0 || pageHeight <= 0) return [];

  const sorted = [...avoidRanges]
    .filter((r) => r.bottom > r.top)
    .sort((a, b) => a.top - b.top);

  const slices: PageSlice[] = [];
  let cursor = 0;
  const minAdvance = Math.max(1, pageHeight * 0.15);

  while (cursor < totalHeight - 0.5) {
    let targetEnd = Math.min(totalHeight, cursor + pageHeight);

    if (targetEnd < totalHeight) {
      // Find the earliest avoid-break block straddled by `targetEnd`
      for (const range of sorted) {
        if (range.top > cursor + minAdvance && range.top < targetEnd && range.bottom > targetEnd) {
          const blockHeight = range.bottom - range.top;
          if (blockHeight <= pageHeight) {
            targetEnd = range.top;
          }
          break;
        }
      }
    }

    // Guarantee forward progress even in degenerate layouts
    if (targetEnd <= cursor) {
      targetEnd = Math.min(totalHeight, cursor + pageHeight);
    }

    slices.push({ start: cursor, end: targetEnd });
    cursor = targetEnd;
  }

  return slices;
}

/**
 * Builds a clean PDF filename for the score and active notation script.
 * Keeps ISO 15919 / HK as `<slug>.pdf`, and tags Kannada (`-kn.pdf`) /
 * Devanagari (`-deva.pdf`) so users can keep multiple script editions side-by-side in Drive.
 */
export function buildPdfFilename(baseName: string, script: SahityaScript): string {
  const baseSlug = slugifyFilename(baseName, 'pdf').replace(/\.pdf$/i, '');
  if (script === 'kn') return `${baseSlug}-kn.pdf`;
  if (script === 'deva') return `${baseSlug}-deva.pdf`;
  return `${baseSlug}.pdf`;
}

/**
 * Captures the rendered Score View `<article>` in crisp light-paper styling,
 * paginates cleanly at `.print-avoid-break` sangati boundaries onto US Letter pages,
 * and returns a binary `application/pdf` Blob ready for Google Drive upload or download.
 */
export async function renderSheetElementToPdfBlob(sheetElement: HTMLElement): Promise<Blob> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue even if font readiness rejects
    }
  }

  const pixelRatio = 2.5;
  let canvas: HTMLCanvasElement;
  let avoidRanges: AvoidBreakRange[] = [];

  // Apply transient crisp light-paper styles while measuring & capturing
  sheetElement.classList.add('pdf-capture');
  try {
    // Allow browser layout to settle with `.pdf-capture` dimensions
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const sheetRect = sheetElement.getBoundingClientRect();
    const breakEls = sheetElement.querySelectorAll<HTMLElement>(
      'header, footer, .print-avoid-break',
    );
    avoidRanges = Array.from(breakEls).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        top: Math.max(0, (r.top - sheetRect.top) * pixelRatio),
        bottom: Math.max(0, (r.bottom - sheetRect.top) * pixelRatio),
      };
    });

    canvas = await toCanvas(sheetElement, {
      pixelRatio,
      backgroundColor: '#ffffff',
      cacheBust: false,
      filter: (node) => !(node instanceof HTMLElement && node.classList.contains('no-print')),
    });
  } finally {
    sheetElement.classList.remove('pdf-capture');
  }

  // US Letter in points (612 × 792 pt) with crisp 40 pt (~0.55 in) margins
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
    compress: true,
  });

  const pageWidthPt = pdf.internal.pageSize.getWidth();
  const pageHeightPt = pdf.internal.pageSize.getHeight();
  const marginPt = 40;
  const contentWidthPt = pageWidthPt - marginPt * 2;
  const contentHeightPt = pageHeightPt - marginPt * 2;

  const scalePtPerPx = contentWidthPt / canvas.width;
  const maxSliceHeightPx = Math.floor(contentHeightPt / scalePtPerPx);

  const pageSlices = computePageBreaks(canvas.height, maxSliceHeightPx, avoidRanges);

  const pageCanvas = document.createElement('canvas');
  const ctx = pageCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context for PDF generation.');
  }

  pageSlices.forEach((slice, idx) => {
    if (idx > 0) {
      pdf.addPage();
    }
    const sy = Math.floor(slice.start);
    const sh = Math.max(1, Math.min(canvas.height - sy, Math.ceil(slice.end - slice.start)));

    pageCanvas.width = canvas.width;
    pageCanvas.height = sh;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    ctx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);

    const imgData = pageCanvas.toDataURL('image/png');
    const sliceHeightPt = sh * scalePtPerPx;
    pdf.addImage(imgData, 'PNG', marginPt, marginPt, contentWidthPt, sliceHeightPt, undefined, 'FAST');
  });

  return pdf.output('blob');
}
