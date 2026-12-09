import { describe, expect, it } from 'vitest';
import {
  devanagariToIso,
  hkToIso,
  isoToDevanagari,
  isoToHk,
  isoToKannada,
  kannadaToIso,
} from './transliteration';

describe('transliteration — 4-way invertible ISO 15919 <-> HK <-> Kannada <-> Devanagari', () => {
  const cases: Array<{ iso: string; hk: string; kn: string; deva: string }> = [
    {
      iso: 'sadāśiva ninnē nammukoṇṭinē',
      hk: 'sadAziva ninnE nammukoNTinE',
      kn: 'ಸದಾಶಿವ ನಿನ್ನೇ ನಮ್ಮುಕೊಣ್ಟಿನೇ',
      deva: 'सदाशिव निन्ने नम्मुकॊण्टिने',
    },
    {
      iso: 'tadēka dhyānamuga yunnānurā',
      hk: 'tadEka dhyAnamuga yunnAnurA',
      kn: 'ತದೇಕ ಧ್ಯಾನಮುಗ ಯುನ್ನಾನುರಾ',
      deva: 'तदेक ध्यानमुग युन्नानुरा',
    },
    {
      iso: 'nīkepuḍu daya vaccunō',
      hk: 'nIkepuDu daya vaccunO',
      kn: 'ನೀಕೆಪುಡು ದಯ ವಚ್ಚುನೋ',
      deva: 'नीकॆपुडु दय वच्चुनो',
    },
    {
      iso: 'vātāpi gaṇapatim bhajē',
      hk: 'vAtApi gaNapatim bhajE',
      kn: 'ವಾತಾಪಿ ಗಣಪತಿಮ್ ಭಜೇ',
      deva: 'वातापि गणपतिम् भजे',
    },
    {
      iso: 'māyāmāḷavagauḷa',
      hk: 'mAyAmALavagauLa',
      kn: 'ಮಾಯಾಮಾಳವಗೌಳ',
      deva: 'मायामाळवगौळ',
    },
    {
      iso: 'śaṅkarābharaṇam',
      hk: 'zaGkarAbharaNam',
      kn: 'ಶಙ್ಕರಾಭರಣಮ್',
      deva: 'शङ्कराभरणम्',
    },
    {
      iso: 'śrīrañjani',
      hk: 'zrIraJjani',
      kn: 'ಶ್ರೀರಞ್ಜನಿ',
      deva: 'श्रीरञ्जनि',
    },
    {
      iso: 'saṃgīta namaḥ kṛṣṇa',
      hk: 'saMgIta namaH kRSNa',
      kn: 'ಸಂಗೀತ ನಮಃ ಕೃಷ್ಣ',
      deva: 'संगीत नमः कृष्ण',
    },
    {
      iso: 'pitṝn kl\u0325pta',
      hk: 'pitRRn klRpta',
      kn: 'ಪಿತೄನ್ ಕೢಪ್ತ',
      deva: 'पितॄन् कॢप्त',
    },
    {
      iso: 'tamiḻ',
      hk: 'tamiZ',
      kn: 'ತಮಿೞ್',
      deva: 'तमिऴ्',
    },
  ];

  it('converts accurately across all 4 scripts', () => {
    for (const c of cases) {
      expect(hkToIso(c.hk)).toBe(c.iso);
      expect(isoToHk(c.iso)).toBe(c.hk);

      expect(isoToKannada(c.iso)).toBe(c.kn);
      expect(kannadaToIso(c.kn)).toBe(c.iso);

      expect(isoToDevanagari(c.iso)).toBe(c.deva);
      expect(devanagariToIso(c.deva)).toBe(c.iso);
    }
  });

  it('completes a full 4-way cycle ISO -> Kannada -> Devanagari -> HK -> ISO identically', () => {
    for (const c of cases) {
      const viaKn = kannadaToIso(isoToKannada(c.iso));
      const viaDeva = devanagariToIso(isoToDevanagari(viaKn));
      const viaHk = hkToIso(isoToHk(viaDeva));
      expect(viaHk).toBe(c.iso);
    }
  });

  it('handles standalone musical syllables with trailing virama cleanly', () => {
    const syls = ['sa', 'dā', 'śi', 'va', 'ni', 'nnē', 'na', 'mmu', 'koṇ', 'ṭi', 'nē'];
    for (const s of syls) {
      expect(kannadaToIso(isoToKannada(s))).toBe(s);
      expect(devanagariToIso(isoToDevanagari(s))).toBe(s);
      expect(hkToIso(isoToHk(s))).toBe(s);
    }
  });

  it('preserves bijectivity during progressive character-by-character typing in HK', () => {
    const sample = 'sadAziva ninnE pitRRn tALa';
    for (let len = 1; len <= sample.length; len++) {
      const prefix = sample.slice(0, len);
      expect(isoToHk(hkToIso(prefix))).toBe(prefix);
    }
  });

  it('converts capitalized proper-noun metadata cleanly to HK without retroflex/long-vowel collisions', () => {
    expect(isoToHk('Tyāgarāja')).toBe('tyAgarAja');
    expect(hkToIso(isoToHk('Tyāgarāja'))).toBe('tyāgarāja');
    expect(isoToHk('Rūpaka')).toBe('rUpaka');
    expect(hkToIso(isoToHk('Rūpaka'))).toBe('rūpaka');
    expect(isoToHk('Muttusvāmi Dīkṣitar')).toBe('muttusvAmi dIkSitar');
    expect(hkToIso(isoToHk('Muttusvāmi Dīkṣitar'))).toBe('muttusvāmi dīkṣitar');
  });
});
