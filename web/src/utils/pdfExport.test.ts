import { describe, expect, it } from 'vitest';
import {
  buildPdfFilename,
  computePageBreaks,
  computeSafePixelRatio,
  PDF_STAGE_WIDTH_PX,
} from './pdfExport';

describe('pdfExport — smart pagination & filenames', () => {
  it('returns a single slice when content fits on one page', () => {
    expect(computePageBreaks(800, 1000)).toEqual([{ start: 0, end: 800 }]);
  });

  it('pulls page breaks upward to avoid slicing a sangati block in half', () => {
    // Page height 1000, total 1800, with a sangati block spanning [920, 1120]
    const slices = computePageBreaks(1800, 1000, [
      { top: 0, bottom: 250 },
      { top: 260, bottom: 900 },
      { top: 920, bottom: 1120 },
      { top: 1140, bottom: 1800 },
    ]);
    expect(slices).toEqual([
      { start: 0, end: 920 },
      { start: 920, end: 1800 },
    ]);
  });

  it('handles blocks taller than one full page without stalling', () => {
    const slices = computePageBreaks(2500, 1000, [{ top: 200, bottom: 1500 }]);
    expect(slices).toEqual([
      { start: 0, end: 1000 },
      { start: 1000, end: 2000 },
      { start: 2000, end: 2500 },
    ]);
  });

  it('builds script-aware PDF filenames cleanly', () => {
    expect(buildPdfFilename('Vātāpi Gaṇapatim', 'iso')).toBe('vatapi-ganapatim.pdf');
    expect(buildPdfFilename('Vātāpi Gaṇapatim', 'hk')).toBe('vatapi-ganapatim.pdf');
    expect(buildPdfFilename('Vātāpi Gaṇapatim', 'kn')).toBe('vatapi-ganapatim-kn.pdf');
    expect(buildPdfFilename('Vātāpi Gaṇapatim', 'deva')).toBe('vatapi-ganapatim-deva.pdf');
  });

  it('clamps pixelRatio safely for tall multi-page sheets so iPadOS WebKit never hits canvas limits', () => {
    // Normal 1-2 page sheet keeps full crisp 2.5x ratio
    expect(computeSafePixelRatio(PDF_STAGE_WIDTH_PX, 1800, 2.5)).toBe(2.5);

    // Very tall 8-page sheet scales pixelRatio down so total area stays <= 14M px²
    const tallHeight = 8500;
    const ratio = computeSafePixelRatio(PDF_STAGE_WIDTH_PX, tallHeight, 2.5);
    expect(ratio).toBeGreaterThanOrEqual(1);
    expect(ratio).toBeLessThan(2.5);
    expect(PDF_STAGE_WIDTH_PX * ratio * (tallHeight * ratio)).toBeLessThanOrEqual(14_000_000);
  });
});
