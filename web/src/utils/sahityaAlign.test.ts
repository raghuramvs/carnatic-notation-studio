import { describe, expect, it } from 'vitest';
import type { ScoreUnit } from '../types/score';
import {
  autoDistributeSyllables,
  moveSyllable,
  nudgeSyllable,
  rippleShiftSyllables,
  syllabifySahitya,
} from './sahityaAlign';

function unitsWithSyls(pairs: Array<[string, string]>): ScoreUnit[] {
  return pairs.map(([n, syl]) => ({ n, u: 0, oct: '', syl }));
}

describe('sahityaAlign — Carnatic IAST syllabifier', () => {
  it('splits classic Carnatic sahitya lines into natural musical syllables', () => {
    expect(syllabifySahitya('sadāśiva ninnē nammukoṇṭinē')).toEqual([
      'sa',
      'dā',
      'śi',
      'va',
      'ni',
      'nnē',
      'na',
      'mmu',
      'koṇ',
      'ṭi',
      'nē',
    ]);

    expect(syllabifySahitya('nīkepuḍu daya vaccunō')).toEqual([
      'nī',
      'ke',
      'pu',
      'ḍu',
      'da',
      'ya',
      'va',
      'ccu',
      'nō',
    ]);

    expect(syllabifySahitya('vātāpi gaṇapatim bhajē')).toEqual([
      'vā',
      'tā',
      'pi',
      'ga',
      'ṇa',
      'pa',
      'tim',
      'bha',
      'jē',
    ]);
  });

  it('respects explicit hyphens and anusvara codas', () => {
    expect(syllabifySahitya('nin-nē saṃ-gī-ta')).toEqual(['nin', 'nē', 'saṃ', 'gī', 'ta']);
  });
});

describe('sahityaAlign — alignment operations', () => {
  it('moves and nudges individual syllables without losing text', () => {
    const initial = unitsWithSyls([
      ['S', 'sa'],
      ['R', ''],
      ['G', 'dā'],
    ]);

    const { units: nudged, nextIndex } = nudgeSyllable(initial, 0, 1);
    expect(nextIndex).toBe(1);
    expect(nudged.map((u) => u.syl)).toEqual(['', 'sa', 'dā']);

    // Moving onto an occupied slot swaps cleanly
    const swapped = moveSyllable(nudged, 1, 2);
    expect(swapped.map((u) => u.syl)).toEqual(['', 'dā', 'sa']);
  });

  it('ripple-shifts a phrase right and left cleanly', () => {
    const initial = unitsWithSyls([
      ['S', 'sa'],
      ['R', 'dā'],
      ['G', 'śi'],
      ['M', ''],
    ]);

    const shiftedRight = rippleShiftSyllables(initial, 1, 1);
    expect(shiftedRight.map((u) => u.syl)).toEqual(['sa', '', 'dā', 'śi']);

    const shiftedBack = rippleShiftSyllables(shiftedRight, 2, -1);
    expect(shiftedBack.map((u) => u.syl)).toEqual(['sa', 'dā', 'śi', '']);
  });

  it('auto-distributes syllables across non-comma swaras', () => {
    const units = unitsWithSyls([
      [',', ''],
      ['S', ''],
      [',', ''],
      ['R', ''],
      ['G', ''],
    ]);
    const distributed = autoDistributeSyllables(units, ['sa', 'dā', 'śi']);
    expect(distributed.map((u) => u.syl)).toEqual(['', 'sa', '', 'dā', 'śi']);
  });
});
