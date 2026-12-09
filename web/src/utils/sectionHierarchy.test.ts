import { describe, expect, it } from 'vitest';
import type { ScoreBlock } from '../types/score';
import {
  getHeadingChildCounts,
  getHeadingSubtreeRange,
  getVisibleBlockIndices,
  migrateLegacySectionHeaders,
} from './sectionHierarchy';

function h(level: 1 | 2, text: string): ScoreBlock {
  return { kind: 'heading', level, text };
}

function s(num: string): ScoreBlock {
  return { number: num, cells: [[{ n: 'S', u: 0, oct: '', syl: '' }]] };
}

describe('sectionHierarchy — H1/H2 document hierarchy & collapsing', () => {
  const doc: ScoreBlock[] = [
    h(1, 'Pallavi'), // 0
    s('1'), // 1
    s('2'), // 2
    h(1, 'Caraṇa'), // 3
    h(2, '1st Kāla'), // 4
    s('1'), // 5
    s('2'), // 6
    h(2, '2nd Kāla'), // 7
    s('3'), // 8
    h(1, 'Ciṭṭasvara'), // 9
    s('1'), // 10
  ];

  it('computes subtree ranges respecting H1 > H2 document hierarchy', () => {
    expect(getHeadingSubtreeRange(doc, 0)).toEqual({ start: 0, end: 3 });
    expect(getHeadingSubtreeRange(doc, 3)).toEqual({ start: 3, end: 9 });
    expect(getHeadingSubtreeRange(doc, 4)).toEqual({ start: 4, end: 7 });
    expect(getHeadingSubtreeRange(doc, 7)).toEqual({ start: 7, end: 9 });
    expect(getHeadingSubtreeRange(doc, 9)).toEqual({ start: 9, end: 11 });
  });

  it('counts nested subsections and sangatis accurately', () => {
    expect(getHeadingChildCounts(doc, 3)).toEqual({ subsectionCount: 2, sangatiCount: 3 });
    expect(getHeadingChildCounts(doc, 4)).toEqual({ subsectionCount: 0, sangatiCount: 2 });
    expect(getHeadingChildCounts(doc, 0)).toEqual({ subsectionCount: 0, sangatiCount: 2 });
  });

  it('collapses entire H1 sections (including nested H2s) and individual H2 subsections independently', () => {
    // Collapse H1 Caraṇa (index 3) -> hides 4, 5, 6, 7, 8, keeps 0, 1, 2, 3, 9, 10
    const collapsedH1 = getVisibleBlockIndices(doc, new Set([3]));
    expect([...collapsedH1]).toEqual([0, 1, 2, 3, 9, 10]);

    // Collapse only H2 1st Kāla (index 4) -> hides 5, 6, keeps 4 and 7, 8 visible!
    const collapsedH2 = getVisibleBlockIndices(doc, new Set([4]));
    expect([...collapsedH2]).toEqual([0, 1, 2, 3, 4, 7, 8, 9, 10]);

    // Collapse both H1 Pallavi (0) and H2 2nd Kāla (7)
    const collapsedMixed = getVisibleBlockIndices(doc, new Set([0, 7]));
    expect([...collapsedMixed]).toEqual([0, 3, 4, 5, 6, 7, 9, 10]);
  });

  it('silently migrates legacy inline sangati.section into standalone H1 heading blocks', () => {
    const legacy: ScoreBlock[] = [
      { section: 'Pallavi', number: '1', cells: [[{ n: 'S', u: 0, oct: '', syl: '' }]] },
      { number: '2', cells: [[{ n: 'R', u: 0, oct: '', syl: '' }]] },
      { section: 'Anupallavi', number: '1', cells: [[{ n: 'G', u: 0, oct: '', syl: '' }]] },
    ];
    const { blocks, migrated } = migrateLegacySectionHeaders(legacy);
    expect(migrated).toBe(true);
    expect(blocks.length).toBe(5);
    expect(blocks[0]).toEqual({ kind: 'heading', level: 1, text: 'Pallavi' });
    expect((blocks[1] as { section?: string }).section).toBeUndefined();
    expect(blocks[3]).toEqual({ kind: 'heading', level: 1, text: 'Anupallavi' });

    // Running again on already-migrated blocks is a no-op
    const second = migrateLegacySectionHeaders(blocks);
    expect(second.migrated).toBe(false);
    expect(second.blocks).toEqual(blocks);
  });

  it('collapses lyric-only TextBlocks nested under H1 and H2 headings', () => {
    const doc: ScoreBlock[] = [
      h(1, 'Caraṇa'),
      h(2, 'as Anupallavi'),
      { kind: 'text', text: 'line one of recycled verse' },
      { kind: 'text', text: 'line two of recycled verse' },
      h(1, 'Muktāyi'),
      s('1'),
    ];
    expect(getHeadingSubtreeRange(doc, 1)).toEqual({ start: 1, end: 4 });
    expect(getHeadingSubtreeRange(doc, 0)).toEqual({ start: 0, end: 4 });
    expect([...getVisibleBlockIndices(doc, new Set([1]))]).toEqual([0, 1, 4, 5]);
    expect([...getVisibleBlockIndices(doc, new Set([0]))]).toEqual([0, 4, 5]);
  });
});
