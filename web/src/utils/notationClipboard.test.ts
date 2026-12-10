import { beforeEach, describe, expect, it } from 'vitest';
import type { ScoreBlock, ScoreUnit } from '../types/score';
import {
  clearCopiedBlocks,
  clearCopiedUnits,
  copyRichBlocks,
  copyRichUnits,
  formatUnitsAsPlainText,
  getCopiedBlocks,
  getCopiedUnits,
  resolveRichUnitsFromPaste,
  UNITS_CLIPBOARD_MIME,
} from './notationClipboard';

describe('notationClipboard — lossless rich copy/paste for swaras and blocks', () => {
  beforeEach(() => {
    clearCopiedBlocks();
    clearCopiedUnits();
  });

  it('preserves underlines, subgroup breaks, octave dots, subscripts, and syllables on unit copy/paste', () => {
    const richUnits: ScoreUnit[] = [
      { n: 'S', u: 1, oct: "'", syl: 'sa' },
      { n: 'N', u: 1, oct: '', syl: 'ni', sub: '3' },
      { n: 'D', u: 1, oct: '', syl: 'da', sub: '1', brk: true },
      { n: 'P', u: 1, oct: '.', syl: 'pa' },
    ];

    const payload = copyRichUnits(richUnits);
    expect(payload).not.toBeNull();
    expect(payload!.plainText).toBe("[S' N₃] [D₁ P.]");

    // Simulate Safari/iPadOS paste where custom MIME is stripped and only plain text remains
    const fakeSafariClipboard = {
      getData: (type: string) => (type === 'text/plain' ? payload!.plainText : ''),
    } as unknown as DataTransfer;

    const resolved = resolveRichUnitsFromPaste(fakeSafariClipboard);
    expect(resolved).toEqual(richUnits);

    // Pasting unrelated external text returns null so the editor parses the external text instead
    const externalClipboard = {
      getData: (type: string) => (type === 'text/plain' ? 'S R G M' : ''),
    } as unknown as DataTransfer;
    expect(resolveRichUnitsFromPaste(externalClipboard)).toBeNull();

    // Native custom MIME takes precedence even if in-app clipboard was cleared
    clearCopiedUnits();
    const nativeClipboard = {
      getData: (type: string) =>
        type === UNITS_CLIPBOARD_MIME ? JSON.stringify(payload) : 'different text',
    } as unknown as DataTransfer;
    expect(resolveRichUnitsFromPaste(nativeClipboard)).toEqual(richUnits);
  });

  it('stores and retrieves full score blocks and section subtrees with all annotations', () => {
    const sectionBlocks: ScoreBlock[] = [
      { kind: 'heading', level: 1, text: 'Pallavi' },
      {
        number: '1',
        label: 'opening line',
        trailing_note: 'return to Pallavi',
        close_bar: false,
        cells: [
          [
            { n: 'G', u: 1, oct: '', syl: 'ga', sub: '2' },
            { n: 'R', u: 1, oct: '', syl: 'ri', sub: '2', brk: true },
          ],
        ],
      },
      { kind: 'text', text: 'recycled lyric line' },
    ];

    const copied = copyRichBlocks(sectionBlocks, 'Pallavi\n...');
    expect(copied).not.toBeNull();
    expect(copied!.summary).toBe('“Pallavi” (3)');

    const retrieved = getCopiedBlocks();
    expect(retrieved?.blocks).toEqual(sectionBlocks);
    // Mutations to retrieved clone should not corrupt future pastes when cloned by caller
    expect(getCopiedUnits()).toBeNull();
  });

  it('formats plain text with underline brackets, subscripts, and octave dots cleanly', () => {
    const units: ScoreUnit[] = [
      { n: 'M', u: 0, oct: '', syl: 'ma', sub: '2' },
      { n: ',', u: 0, oct: '', syl: '' },
      { n: 'P', u: 2, oct: "'", syl: '' },
      { n: 'D', u: 2, oct: '', syl: '', sub: '1' },
    ];
    expect(formatUnitsAsPlainText(units)).toBe("M₂ , [[P' D₁]]");
  });
});
