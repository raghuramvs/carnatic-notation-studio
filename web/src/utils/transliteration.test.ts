import { describe, expect, it } from 'vitest';
import { hkToIso, isoToHk } from './transliteration';

describe('transliteration — invertible Extended Harvard-Kyoto <-> ISO 15919', () => {
  const roundTripCases: Array<[string, string]> = [
    ['sadAziva ninnE nammukoNTinE', 'sadāśiva ninnē nammukoṇṭinē'],
    ['tadEka dhyAnamuga yunnAnurA', 'tadēka dhyānamuga yunnānurā'],
    ['nIkepuDu daya vaccunO', 'nīkepuḍu daya vaccunō'],
    ['vAtApi gaNapatim bhajE', 'vātāpi gaṇapatim bhajē'],
    ['mAyAmALavagauLa', 'māyāmāḷavagauḷa'],
    ['zaGkarAbharaNam', 'śaṅkarābharaṇam'],
    ['zrIraJjani', 'śrīrañjani'],
    ['saMgIta namaH kRSNa', 'saṃgīta namaḥ kṛṣṇa'],
    ['pitRRn klRpta', 'pitṝn kl\u0325pta'],
    ['tamiZ', 'tamiḻ'],
  ];

  it('converts Extended HK -> ISO 15919 accurately', () => {
    for (const [hk, iso] of roundTripCases) {
      expect(hkToIso(hk)).toBe(iso);
    }
  });

  it('converts ISO 15919 -> Extended HK accurately (exact inverse)', () => {
    for (const [hk, iso] of roundTripCases) {
      expect(isoToHk(iso)).toBe(hk);
    }
  });

  it('preserves strict bijectivity on progressive character-by-character typing', () => {
    const sample = 'sadAziva ninnE pitRRn tALa';
    for (let len = 1; len <= sample.length; len++) {
      const prefix = sample.slice(0, len);
      expect(isoToHk(hkToIso(prefix))).toBe(prefix);
    }
  });
});
