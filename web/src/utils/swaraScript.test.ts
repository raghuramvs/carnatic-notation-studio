import { describe, expect, it } from 'vitest';
import type { ScoreCell, ScoreUnit } from '../types/score';
import {
  buildCellDisplayTokens,
  formatScaleForScript,
  formatSubscriptUnicode,
  formatSwaraGlyph,
  parseScaleFromScript,
  parseSwaraInputStream,
  parseSwaraKeyEvent,
  parseSwaraStreamWithSubscripts,
} from './swaraScript';

function u(
  n: string,
  ul: 0 | 1 | 2 | 3 = 0,
  oct: '' | '.' | "'" = '',
  syl = '',
): ScoreUnit {
  return { n, u: ul, oct, syl };
}

describe('swaraScript — invertible Kannada & Devanagari swara rendering', () => {
  it('maps all 7 swaras (short and long) in Kannada and Devanagari', () => {
    expect(['S', 'R', 'G', 'M', 'P', 'D', 'N'].map((s) => formatSwaraGlyph(s, 'kn'))).toEqual([
      'ಸ',
      'ರಿ',
      'ಗ',
      'ಮ',
      'ಪ',
      'ಧ',
      'ನಿ',
    ]);
    expect(['S', 'R', 'G', 'M', 'P', 'D', 'N'].map((s) => formatSwaraGlyph(s, 'kn', true))).toEqual([
      'ಸಾ',
      'ರೀ',
      'ಗಾ',
      'ಮಾ',
      'ಪಾ',
      'ಧಾ',
      'ನೀ',
    ]);
    expect(['S', 'R', 'G', 'M', 'P', 'D', 'N'].map((s) => formatSwaraGlyph(s, 'deva'))).toEqual([
      'स',
      'रि',
      'ग',
      'म',
      'प',
      'ध',
      'नि',
    ]);
    expect(
      ['S', 'R', 'G', 'M', 'P', 'D', 'N'].map((s) => formatSwaraGlyph(s, 'deva', true)),
    ).toEqual(['सा', 'री', 'गा', 'मा', 'पा', 'धा', 'नी']);
  });

  it('contracts same-speed (swara, comma) pairs into long vowels and round-trips losslessly', () => {
    const cell: ScoreCell = [
      u('M', 0, '', 'nī'),
      u(',', 0),
      u(',', 0), // 3 beats of M -> ಮಾ , (or मा ,)
      u('R', 1),
      u(',', 1), // underlined R + underlined , -> underlined ರೀ (or री)
      u('G', 1),
      u('S', 0, "'"),
      u(',', 0), // tāra S + , -> tāra ಸಾ (or सा)
    ];

    for (const script of ['kn', 'deva'] as const) {
      const tokens = buildCellDisplayTokens(cell, script);
      if (script === 'kn') {
        expect(tokens.map((t) => t.text)).toEqual(['ಮಾ', ',', 'ರೀ', 'ಗ', 'ಸಾ']);
      } else {
        expect(tokens.map((t) => t.text)).toEqual(['मा', ',', 'री', 'ग', 'सा']);
      }
      expect(tokens.map((t) => t.duration)).toEqual([2, 1, 1, 0.5, 2]);
      expect(tokens[4].primary.oct).toBe("'");

      // Exact round-trip back to canonical swara tokens!
      const reparsed = parseSwaraInputStream(tokens.map((t) => t.text).join(' '));
      expect(reparsed).toEqual(cell.map((unit) => unit.n));
    }
  });

  it('never merges across different underline levels or when comma carries its own syllable', () => {
    // M(u=0) + ,(u=1) -> different speeds must NOT merge
    const mixedSpeed: ScoreCell = [u('M', 0), u(',', 1), u('G', 1)];
    const knMixed = buildCellDisplayTokens(mixedSpeed, 'kn');
    expect(knMixed.map((t) => t.text)).toEqual(['ಮ', ',', 'ಗ']);
    expect(knMixed.map((t) => t.isLongVowel)).toEqual([false, false, false]);

    // S(u=0, syl="sa") + ,(u=0, syl="dā") -> comma carries its own syllable, must NOT merge
    const commaHasSyl: ScoreCell = [u('S', 0, '', 'sa'), u(',', 0, '', 'dā')];
    const devaSyl = buildCellDisplayTokens(commaHasSyl, 'deva');
    expect(devaSyl.map((t) => t.text)).toEqual(['स', ',']);
    expect(devaSyl.map((t) => t.isLongVowel)).toEqual([false, false]);
  });

  it('keeps Latin ISO 15919 and Harvard-Kyoto swaras unmerged as S R G M P D N ,', () => {
    const cell: ScoreCell = [u('M', 0), u(',', 0), u('G', 0), u('R', 0)];
    for (const script of ['iso', 'hk'] as const) {
      const tokens = buildCellDisplayTokens(cell, script);
      expect(tokens.map((t) => t.text)).toEqual(['M', ',', 'G', 'R']);
      expect(tokens.every((t) => !t.isLongVowel)).toBe(true);
    }
  });

  it('parses mixed pasted Latin, Kannada, and Devanagari swara streams with long-vowel expansion', () => {
    expect(parseSwaraInputStream('ಸಾ ರಿ ಗ ಮಾ , ಪಾ ಧಾ ನೀ')).toEqual([
      'S',
      ',',
      'R',
      'G',
      'M',
      ',',
      ',',
      'P',
      ',',
      'D',
      ',',
      'N',
      ',',
    ]);
    expect(parseSwaraInputStream('सा रि ग मा , पा धा नी')).toEqual([
      'S',
      ',',
      'R',
      'G',
      'M',
      ',',
      ',',
      'P',
      ',',
      'D',
      ',',
      'N',
      ',',
    ]);
    expect(parseSwaraInputStream('s , r g m ,')).toEqual(['S', ',', 'R', 'G', 'M', ',']);
  });

  it('invertibly transliterates arohana/avarohana scales into Kannada and Devanagari', () => {
    const arohana = "S R2 G2 M1 D2 S'";
    const kn = formatScaleForScript(arohana, 'kn');
    const deva = formatScaleForScript(arohana, 'deva');
    expect(kn).toBe("ಸ ರಿ₂ ಗ₂ ಮ₁ ಧ₂ ಸ'");
    expect(deva).toBe("स रि₂ ग₂ म₁ ध₂ स'");
    expect(parseScaleFromScript(kn, 'kn')).toBe(arohana);
    expect(parseScaleFromScript(deva, 'deva')).toBe(arohana);
  });

  it('ignores named modifier/control keys like Shift/Meta while accepting single swaras and Indic clusters', () => {
    for (const namedKey of [
      'Shift',
      'Meta',
      'Control',
      'Alt',
      'CapsLock',
      'PageDown',
      'PageUp',
      'Insert',
      'Dead',
      'PrintScreen',
      'ScrollLock',
      'NumLock',
      'F1',
      'F12',
      'Escape',
      'Tab',
    ]) {
      expect(parseSwaraKeyEvent(namedKey)).toEqual([]);
    }

    expect(parseSwaraKeyEvent('s')).toEqual(['S']);
    expect(parseSwaraKeyEvent('S')).toEqual(['S']);
    expect(parseSwaraKeyEvent(',')).toEqual([',']);
    expect(parseSwaraKeyEvent('ಸ')).toEqual(['S']);
    expect(parseSwaraKeyEvent('ಸಾ')).toEqual(['S', ',']);
    expect(parseSwaraKeyEvent('सा')).toEqual(['S', ',']);
  });

  it('parses swarasthana subscripts in Latin, Kannada, and Devanagari streams (preserving long vowels)', () => {
    expect(parseSwaraStreamWithSubscripts('S R2 G3 M1 P D1 N3')).toEqual([
      { n: 'S' },
      { n: 'R', sub: '2' },
      { n: 'G', sub: '3' },
      { n: 'M', sub: '1' },
      { n: 'P' },
      { n: 'D', sub: '1' },
      { n: 'N', sub: '3' },
    ]);

    expect(parseSwaraStreamWithSubscripts('ಧ₁ ನೀ₃')).toEqual([
      { n: 'D', sub: '1' },
      { n: 'N', sub: '3' },
      { n: ',' },
    ]);

    expect(parseSwaraStreamWithSubscripts('ध₁ नी₃')).toEqual([
      { n: 'D', sub: '1' },
      { n: 'N', sub: '3' },
      { n: ',' },
    ]);

    expect(formatSubscriptUnicode('123')).toBe('₁₂₃');
  });
});
