import type { CarnaticScore } from '../types/score';

export const SAMPLE_SCORE: CarnaticScore = {
  title: 'sadāśiva ninnē',
  raga: 'Nāṭakapriya',
  raga_note: '10th mēḷakarta',
  tala: 'Khaṇḍa Tripuṭa (2 kaḷai)',
  arohana: "S R1 G2 M1 P D2 N2 S'",
  avarohana: "S' N2 D2 P M1 G2 R1 S",
  cell_aksharas: [2, 2, 2, 2, 2, 2, 2, 2, 2],
  grid_note: 'Nine cells per āvarta, one tāla beat (two aksharas) each.',
  sahitya: [
    {
      section: 'Pallavi',
      lines: ['sadāśiva ninnē nammukoṇṭinē', 'tadēka dhyānamuga yunnānurā'],
    },
  ],
  blocks: [
    {
      section: 'Pallavi',
      number: '1',
      cells: [
        [
          { n: ',', u: 0, oct: '', syl: '' },
          { n: ',', u: 0, oct: '', syl: '' },
        ],
        [
          { n: ',', u: 0, oct: '', syl: '' },
          { n: ',', u: 0, oct: '', syl: '' },
        ],
        [
          { n: ',', u: 0, oct: '', syl: '' },
          { n: 'S', u: 1, oct: "'", syl: 'sa' },
          { n: ',', u: 1, oct: '', syl: '' },
        ],
        [
          { n: 'N', u: 1, oct: '', syl: 'dā' },
          { n: 'D', u: 1, oct: '', syl: '' },
          { n: 'D', u: 1, oct: '', syl: '' },
          { n: 'P', u: 1, oct: '', syl: '' },
        ],
        [
          { n: 'P', u: 1, oct: '', syl: 'śi' },
          { n: 'M', u: 1, oct: '', syl: '' },
          { n: 'D', u: 1, oct: '', syl: 'va' },
          { n: 'P', u: 1, oct: '', syl: '' },
        ],
        [
          { n: 'P', u: 1, oct: '', syl: 'ni' },
          { n: 'M', u: 1, oct: '', syl: '' },
          { n: 'G', u: 1, oct: '', syl: 'nnē' },
          { n: ',', u: 1, oct: '', syl: '' },
        ],
        [
          { n: 'M', u: 0, oct: '', syl: 'na' },
          { n: ',', u: 0, oct: '', syl: '' },
        ],
        [
          { n: 'G', u: 1, oct: '', syl: 'mmu' },
          { n: 'M', u: 1, oct: '', syl: '' },
          { n: 'D', u: 1, oct: '', syl: 'koṇ' },
          { n: 'P', u: 1, oct: '', syl: '' },
        ],
        [
          { n: 'D', u: 1, oct: '', syl: 'ṭi' },
          { n: ',', u: 1, oct: '', syl: '' },
          { n: 'P', u: 1, oct: '', syl: 'nē' },
          { n: 'D', u: 1, oct: '', syl: '' },
        ],
      ],
    },
    {
      number: '2',
      cells: [
        [
          { n: 'N', u: 1, oct: '', syl: 'sa' },
          { n: 'D', u: 1, oct: '', syl: '' },
          { n: 'P', u: 1, oct: '', syl: '' },
          { n: 'M', u: 1, oct: '', syl: '' },
        ],
        [
          { n: 'P', u: 1, oct: '', syl: 'dā' },
          { n: 'D', u: 1, oct: '', syl: '' },
          { n: 'S', u: 1, oct: "'", syl: '' },
          { n: ',', u: 1, oct: '', syl: '' },
        ],
      ],
    },
  ],
  notes: [
    'This is a short excerpt for demonstration — create a new score or upload a full score.json to edit a complete piece.',
  ],
};
