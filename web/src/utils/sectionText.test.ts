import { describe, expect, it } from 'vitest';
import { SAMPLE_SCORE } from '../data/sampleScore';
import type { ScoreBlock } from '../types/score';
import { renderScoreToLatex } from './latexExport';
import { createNewScore, parseScoreJson } from './scoreMath';
import {
  formatAllSahityaAsText,
  formatNotationSectionAsText,
  formatSahityaSectionAsText,
  getNotationSectionBlocks,
} from './sectionText';
import { computeTalaLayout } from './talaLayout';

describe('sectionText — copy entire sections in any script mode', () => {
  it('formats a running sahitya section in ISO, HK, Kannada, and Devanagari', () => {
    const sec = SAMPLE_SCORE.sahitya![0];

    expect(formatSahityaSectionAsText(sec, 'iso')).toBe(
      'Pallavi\nsadāśiva ninnē nammukoṇṭinē\ntadēka dhyānamuga yunnānurā',
    );
    expect(formatSahityaSectionAsText(sec, 'hk')).toBe(
      'pallavi\nsadAziva ninnE nammukoNTinE\ntadEka dhyAnamuga yunnAnurA',
    );
    expect(formatSahityaSectionAsText(sec, 'kn')).toBe(
      'ಪಲ್ಲವಿ\nಸದಾಶಿವ ನಿನ್ನೇ ನಮ್ಮುಕೊಣ್ಟಿನೇ\nತದೇಕ ಧ್ಯಾನಮುಗ ಯುನ್ನಾನುರಾ',
    );
    expect(formatSahityaSectionAsText(sec, 'deva')).toBe(
      'पल्लवि\nसदाशिव निन्ने नम्मुकॊण्टिने\nतदेक ध्यानमुग युन्नानुरा',
    );

    expect(formatAllSahityaAsText(SAMPLE_SCORE.sahitya!, 'hk')).toContain(
      'sadAziva ninnE nammukoNTinE',
    );
  });

  it('groups consecutive blocks in a notation section and copies all lines in the active script', () => {
    const blocks = [
      ...SAMPLE_SCORE.blocks,
      {
        section: 'Anupallavi',
        number: '1',
        cells: [[{ n: 'S', u: 0 as const, oct: '' as const, syl: 'ta' }]],
      },
    ];

    const pallaviBlocks = getNotationSectionBlocks(blocks, 0);
    expect(pallaviBlocks.length).toBe(2);

    const layout = computeTalaLayout(SAMPLE_SCORE.cell_aksharas as number[]);
    const textHk = formatNotationSectionAsText(blocks, 0, layout, 'hk');
    expect(textHk).toContain('pallavi');
    expect(textHk).toContain('1. ||');
    expect(textHk).toContain('2. ||');
    expect(textHk).toContain('dA');
    expect(textHk).toContain('zi');
    expect(textHk).not.toContain('anupallavi');

    const textKn = formatNotationSectionAsText(blocks, 0, layout, 'kn');
    expect(textKn).toContain('ದಾ');
    expect(textKn).toContain('ಶಿ');
    // Swaras also render in Kannada with same-speed (swara, ',') contracted to long vowels (e.g. S', -> ಸಾ', M, -> ಮಾ)
    expect(textKn).toContain("ಸಾ'");

    const textDeva = formatNotationSectionAsText(blocks, 0, layout, 'deva');
    expect(textDeva).toContain('दा');
    expect(textDeva).toContain('शि');
    expect(textDeva).toContain("सा'");
  });
});

describe('composer field support', () => {
  it('stores composer in score.json, round-trips parseScoreJson, and renders in LaTeX', () => {
    const score = createNewScore({
      title: 'Vātāpi Gaṇapatim Bhajē',
      composer: 'Muttusvāmi Dīkṣitar',
      raga: 'Haṃsadhvani',
      tala: 'Ādi',
      arohana: "S R2 G3 P N3 S'",
      avarohana: "S' N3 P G3 R2 S",
      cell_aksharas: [4, 2, 2],
    });
    expect(score.composer).toBe('Muttusvāmi Dīkṣitar');

    const parsed = parseScoreJson(JSON.stringify(score));
    expect(parsed.composer).toBe('Muttusvāmi Dīkṣitar');

    const tex = renderScoreToLatex(score);
    expect(tex).toContain('Composer: Muttusv\\=ami D\\={\\i}k\\d{s}itar\\\\');
  });

  it('renders Unicode swara subscripts when copying notation sections across scripts', () => {
    const blocks: ScoreBlock[] = [
      { kind: 'heading', level: 1, text: 'Pallavi' },
      {
        number: '1',
        cells: [
          [
            { n: 'D', u: 0, oct: '', syl: 'da', sub: '1' },
            { n: 'N', u: 0, oct: '.', syl: 'ni', sub: '3' },
            { n: ',', u: 0, oct: '', syl: '' },
          ],
        ],
      },
    ];
    const layout = computeTalaLayout([3], null);

    const isoText = formatNotationSectionAsText(blocks, 0, layout, 'iso');
    expect(isoText).toContain('D₁');
    expect(isoText).toContain('N₃.');

    const knText = formatNotationSectionAsText(blocks, 0, layout, 'kn');
    expect(knText).toContain('ಧ₁');
    expect(knText).toContain('ನೀ₃.');

    const devaText = formatNotationSectionAsText(blocks, 0, layout, 'deva');
    expect(devaText).toContain('ध₁');
    expect(devaText).toContain('नी₃.');
  });

  it('copies lyric-only TextBlock lines inside sections across ISO, HK, Kannada, and Devanagari', () => {
    const blocks: ScoreBlock[] = [
      { kind: 'heading', level: 2, text: 'as Anupallavi' },
      { kind: 'text', text: 'sadāśiva' },
      { kind: 'text', text: 'dayānidhē' },
    ];
    const layout = computeTalaLayout([4, 2, 2], null);

    expect(formatNotationSectionAsText(blocks, 0, layout, 'iso')).toContain('sadāśiva\ndayānidhē');
    expect(formatNotationSectionAsText(blocks, 0, layout, 'hk')).toContain('sadAziva\ndayAnidhE');
    expect(formatNotationSectionAsText(blocks, 0, layout, 'kn')).toContain('ಸದಾಶಿವ\nದಯಾನಿಧೇ');
    expect(formatNotationSectionAsText(blocks, 0, layout, 'deva')).toContain('सदाशिव\nदयानिधे');
  });
});
