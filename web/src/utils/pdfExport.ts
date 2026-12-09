import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { getFontEmbedCSS, toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';
import type { CarnaticScore } from '../types/score';
import { slugifyFilename } from './scoreMath';
import type { SahityaScript } from './transliteration';
import { PrintableScoreSheet } from '../components/PrintableScoreSheet';

export interface AvoidBreakRange {
  top: number;
  bottom: number;
}

export interface PageSlice {
  start: number;
  end: number;
}

/** Fixed desktop publication sheet width (px) used for deterministic PDF exports across all devices */
export const PDF_STAGE_WIDTH_PX = 840;

/**
 * Safe canvas pixel-area ceiling (~14M px²) staying below iOS/iPadOS WebKit's
 * 16,777,216 px² hard canvas limit so multi-page exports never clip or corrupt on iPad.
 */
const MAX_CANVAS_AREA_PX2 = 14_000_000;
const MAX_CANVAS_SIDE_PX = 16_000;

/**
 * Computes a crisp `pixelRatio` (default `2.5`) that stays safely within
 * mobile/iPadOS WebKit canvas memory and dimension limits.
 */
export function computeSafePixelRatio(
  width: number,
  height: number,
  preferred = 2.5,
): number {
  if (width <= 0 || height <= 0) return preferred;
  const maxByArea = Math.sqrt(MAX_CANVAS_AREA_PX2 / (width * height));
  const maxBySide = MAX_CANVAS_SIDE_PX / Math.max(width, height);
  const clamped = Math.min(preferred, maxByArea, maxBySide);
  return Math.max(1, Math.floor(clamped * 100) / 100);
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

function isWebKitBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR/i.test(ua);
  const isIOS = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return isSafari || isIOS;
}

/**
 * Scales down any ultra-wide individual notation row (matching LaTeX's
 * `\begin{adjustbox}{max width=\linewidth}`) so dense passages never wrap
 * mid-cycle or overflow the fixed PDF stage width.
 */
function fitWideRowsToStage(stage: HTMLElement): void {
  const slots = stage.querySelectorAll<HTMLElement>('.pdf-row-slot');
  slots.forEach((slot) => {
    const availWidth = slot.clientWidth;
    if (availWidth <= 0) return;
    const rows = slot.querySelectorAll<HTMLElement>('.pdf-fit-row');
    rows.forEach((row) => {
      const naturalWidth = row.scrollWidth;
      if (naturalWidth > availWidth + 1) {
        const scale = availWidth / naturalWidth;
        const naturalHeight = row.offsetHeight;
        row.style.transform = `scale(${scale})`;
        row.style.transformOrigin = 'left top';
        if (naturalHeight > 0) {
          row.style.marginBottom = `-${Math.max(0, naturalHeight * (1 - scale))}px`;
        }
      }
    });
  });
}

function paginateCanvasToPdfBlob(
  canvas: HTMLCanvasElement,
  avoidRanges: AvoidBreakRange[],
): Blob {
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

async function waitForFontsAndFrames(): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue even if font readiness rejects
    }
  }
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

/**
 * Renders a `CarnaticScore` into an isolated, fixed-desktop-width (`840px`)
 * off-screen publication sheet and rasterizes it into a multi-page US Letter
 * PDF Blob. Produces identical spacing, subscripts, and typography across
 * iPadOS Safari, mobile browsers, and desktop Chrome/Firefox/Safari.
 */
export async function renderScoreToPdfBlob(
  score: CarnaticScore,
  sahityaScript: SahityaScript,
): Promise<Blob> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = `${PDF_STAGE_WIDTH_PX}px`;
  host.style.minWidth = `${PDF_STAGE_WIDTH_PX}px`;
  host.style.maxWidth = `${PDF_STAGE_WIDTH_PX}px`;
  host.style.background = '#ffffff';
  host.style.color = '#000000';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';
  host.style.setProperty('-webkit-text-size-adjust', '100%');
  host.style.setProperty('text-size-adjust', '100%');

  document.body.appendChild(host);
  const root = createRoot(host);

  try {
    flushSync(() => {
      root.render(createElement(PrintableScoreSheet, { score, sahityaScript }));
    });

    await waitForFontsAndFrames();

    const article = host.firstElementChild as HTMLElement | null;
    if (!article) {
      throw new Error('Could not mount printable score sheet for PDF export.');
    }

    // Scale down any ultra-wide individual notation rows before measuring height & breaks
    fitWideRowsToStage(article);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const width = PDF_STAGE_WIDTH_PX;
    const height = Math.max(1, Math.ceil(article.scrollHeight));
    const pixelRatio = computeSafePixelRatio(width, height, 2.5);

    const sheetRect = article.getBoundingClientRect();
    const breakEls = article.querySelectorAll<HTMLElement>(
      'header, footer, .print-avoid-break',
    );
    const avoidRanges: AvoidBreakRange[] = Array.from(breakEls).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        top: Math.max(0, (r.top - sheetRect.top) * pixelRatio),
        bottom: Math.max(0, (r.bottom - sheetRect.top) * pixelRatio),
      };
    });

    let fontEmbedCSS: string | undefined;
    try {
      fontEmbedCSS = await getFontEmbedCSS(article, { cacheBust: false });
    } catch {
      fontEmbedCSS = undefined;
    }

    const baseOpts = {
      width,
      height,
      canvasWidth: width,
      canvasHeight: height,
      backgroundColor: '#ffffff',
      cacheBust: false,
      skipAutoScale: true,
      ...(fontEmbedCSS ? { fontEmbedCSS } : {}),
    };

    // Safari/iPadOS WebKit needs a warm-up SVG decode so embedded web fonts
    // paint reliably on the first export instead of falling back to system fonts.
    if (isWebKitBrowser()) {
      try {
        await toCanvas(article, { ...baseOpts, pixelRatio: 1 });
      } catch {
        // Proceed to final capture even if warm-up fails
      }
    }

    const canvas = await toCanvas(article, {
      ...baseOpts,
      pixelRatio,
    });

    return paginateCanvasToPdfBlob(canvas, avoidRanges);
  } finally {
    root.unmount();
    host.remove();
  }
}

/**
 * Legacy element-based capture helper kept for backwards compatibility.
 */
export async function renderSheetElementToPdfBlob(sheetElement: HTMLElement): Promise<Blob> {
  await waitForFontsAndFrames();

  let canvas: HTMLCanvasElement;
  let avoidRanges: AvoidBreakRange[] = [];

  sheetElement.classList.add('pdf-capture');
  try {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const width = PDF_STAGE_WIDTH_PX;
    const height = Math.max(1, Math.ceil(sheetElement.scrollHeight));
    const pixelRatio = computeSafePixelRatio(width, height, 2.5);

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
      width,
      height,
      canvasWidth: width,
      canvasHeight: height,
      pixelRatio,
      backgroundColor: '#ffffff',
      cacheBust: false,
      skipAutoScale: true,
      filter: (node) => !(node instanceof HTMLElement && node.classList.contains('no-print')),
    });
  } finally {
    sheetElement.classList.remove('pdf-capture');
  }

  return paginateCanvasToPdfBlob(canvas, avoidRanges);
}
