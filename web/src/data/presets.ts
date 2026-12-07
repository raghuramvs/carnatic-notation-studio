/**
 * Curated Tāḷa presets, Rāga presets, and IAST diacritic groups for authoring
 * Carnatic scores from scratch.
 *
 * Presets align with `.agents/skills/carnatic-notation-digitizer/references/tala-system.md`
 * and `references/notation-transliteration.md`.
 */

export interface TalaPreset {
  id: string;
  label: string;
  tala: string;
  cell_aksharas: number[];
  grid_note: string;
}

export const TALA_PRESETS: TalaPreset[] = [
  {
    id: 'adi-1k-beat',
    label: 'Ādi (1 kaḷai · 8 beat cells)',
    tala: 'Ādi (Caturaśra Tripuṭa)',
    cell_aksharas: [1, 1, 1, 1, 1, 1, 1, 1],
    grid_note: 'Eight cells per āvarta, one akshara each (cells 1–4 laghu, 5–6 and 7–8 drutams).',
  },
  {
    id: 'adi-1k-anga',
    label: 'Ādi (1 kaḷai · 3 anga cells: 4 | 2 | 2)',
    tala: 'Ādi (Caturaśra Tripuṭa)',
    cell_aksharas: [4, 2, 2],
    grid_note: 'Three anga-level cells per āvarta: laghu (4), drutam (2), drutam (2).',
  },
  {
    id: 'adi-2k',
    label: 'Ādi (2 kaḷai · 8 cells of 2 aksharas)',
    tala: 'Caturaśra Tripuṭa (2 kaḷai)',
    cell_aksharas: [2, 2, 2, 2, 2, 2, 2, 2],
    grid_note: 'Eight cells per āvarta, two aksharas each (cells 1–4 laghu, 5–6 and 7–8 drutams).',
  },
  {
    id: 'rupaka-2-4',
    label: 'Rūpaka (2 | 4)',
    tala: 'Rūpaka',
    cell_aksharas: [2, 4],
    grid_note: 'Two cells per āvarta: drutam (2) + laghu (4), six aksharas total.',
  },
  {
    id: 'rupaka-2-2-2',
    label: 'Rūpaka (2 | 2 | 2)',
    tala: 'Rūpaka',
    cell_aksharas: [2, 2, 2],
    grid_note: 'Three cells per āvarta, two aksharas each (six aksharas total).',
  },
  {
    id: 'misra-chapu-3-4',
    label: 'Miśra Chāpu (3 | 4)',
    tala: 'Miśra Chāpu',
    cell_aksharas: [3, 4],
    grid_note: 'Two cells per āvarta (3 + 4 = 7 aksharas).',
  },
  {
    id: 'misra-chapu-3-2-2',
    label: 'Miśra Chāpu (3 | 2 | 2)',
    tala: 'Miśra Chāpu',
    cell_aksharas: [3, 2, 2],
    grid_note: 'Three cells per āvarta (3 + 2 + 2 = 7 aksharas).',
  },
  {
    id: 'khanda-chapu',
    label: 'Khaṇḍa Chāpu (2 | 3)',
    tala: 'Khaṇḍa Chāpu',
    cell_aksharas: [2, 3],
    grid_note: 'Two cells per āvarta (2 + 3 = 5 aksharas).',
  },
  {
    id: 'khanda-triputa-2k',
    label: 'Khaṇḍa Tripuṭa (2 kaḷai · 9 cells of 2)',
    tala: 'Khaṇḍa Tripuṭa (2 kaḷai)',
    cell_aksharas: [2, 2, 2, 2, 2, 2, 2, 2, 2],
    grid_note: 'Nine cells per āvarta, one tāla beat (two aksharas) each.',
  },
  {
    id: 'misra-jhampe',
    label: 'Miśra Jhampe (7 | 1 | 2)',
    tala: 'Miśra Jhampe',
    cell_aksharas: [7, 1, 2],
    grid_note: 'Three anga cells per āvarta: miśra laghu (7), anudrutam (1), drutam (2).',
  },
  {
    id: 'khanda-ata',
    label: 'Khaṇḍa Aṭa (5 | 5 | 2 | 2)',
    tala: 'Khaṇḍa Aṭa',
    cell_aksharas: [5, 5, 2, 2],
    grid_note: 'Four anga cells per āvarta: two khaṇḍa laghus (5 + 5) and two drutams (2 + 2).',
  },
  {
    id: 'caturasra-dhruva-1k',
    label: 'Caturaśra Dhruva (1 kaḷai · 4 | 2 | 4 | 4)',
    tala: 'Caturaśra Dhruva',
    cell_aksharas: [4, 2, 4, 4],
    grid_note: 'Fourteen aksharas per āvarta: laghu (4), drutam (2), laghu (4), laghu (4).',
  },
  {
    id: 'caturasra-dhruva-2k',
    label: 'Caturaśra Dhruva (2 kaḷai · 28 aksharas, split)',
    tala: 'Caturaśra Dhruva (2 kaḷai)',
    cell_aksharas: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
    grid_note: 'Fourteen two-akshara cells per āvarta (28 aksharas), split across two rows (14 + 14).',
  },
  {
    id: 'misra-dhruva',
    label: 'Miśra Dhruva (7 | 2 | 7 | 7 · 23 aksharas, split)',
    tala: 'Miśra Dhruva',
    cell_aksharas: [7, 2, 7, 7],
    grid_note: 'Twenty-three aksharas per āvarta (7 + 2 + 7 + 7), split across two rows.',
  },
  {
    id: 'sankirna-dhruva',
    label: 'Saṅkīrṇa Dhruva (9 | 2 | 9 | 9 · 29 aksharas, split)',
    tala: 'Saṅkīrṇa Dhruva',
    cell_aksharas: [9, 2, 9, 9],
    grid_note: 'Twenty-nine aksharas per āvarta (9 + 2 + 9 + 9), split across two rows.',
  },
  {
    id: 'caturasra-eka',
    label: 'Caturaśra Ēka (1 | 1 | 1 | 1 · 4/line)',
    tala: 'Caturaśra Ēka',
    cell_aksharas: [1, 1, 1, 1],
    grid_note: 'Four aksharas per āvarta; four cycles per line.',
  },
  {
    id: 'tisra-eka',
    label: 'Tiśra Ēka (1 | 1 | 1 · 4/line)',
    tala: 'Tiśra Ēka',
    cell_aksharas: [1, 1, 1],
    grid_note: 'Three aksharas per āvarta; four cycles per line.',
  },
];

export interface RagaPreset {
  id: string;
  raga: string;
  raga_note: string;
  arohana: string;
  avarohana: string;
}

export const RAGA_PRESETS: RagaPreset[] = [
  {
    id: 'mayamalavagaula',
    raga: 'Māyāmāḷavagauḷa',
    raga_note: '15th mēḷakarta',
    arohana: "S R1 G3 M1 P D1 N3 S'",
    avarohana: "S' N3 D1 P M1 G3 R1 S",
  },
  {
    id: 'sankarabharanam',
    raga: 'Śaṅkarābharaṇam',
    raga_note: '29th mēḷakarta',
    arohana: "S R2 G3 M1 P D2 N3 S'",
    avarohana: "S' N3 D2 P M1 G3 R2 S",
  },
  {
    id: 'kalyani',
    raga: 'Kalyāṇi',
    raga_note: '65th mēḷakarta (Mēcakalyāṇi)',
    arohana: "S R2 G3 M2 P D2 N3 S'",
    avarohana: "S' N3 D2 P M2 G3 R2 S",
  },
  {
    id: 'kharaharapriya',
    raga: 'Kharaharapriya',
    raga_note: '22nd mēḷakarta',
    arohana: "S R2 G2 M1 P D2 N2 S'",
    avarohana: "S' N2 D2 P M1 G2 R2 S",
  },
  {
    id: 'harikambhoji',
    raga: 'Harikāmbhōji',
    raga_note: '28th mēḷakarta',
    arohana: "S R2 G3 M1 P D2 N2 S'",
    avarohana: "S' N2 D2 P M1 G3 R2 S",
  },
  {
    id: 'todi',
    raga: 'Tōḍi',
    raga_note: '8th mēḷakarta (Hanumatōḍi)',
    arohana: "S R1 G2 M1 P D1 N2 S'",
    avarohana: "S' N2 D1 P M1 G2 R1 S",
  },
  {
    id: 'natakapriya',
    raga: 'Nāṭakapriya',
    raga_note: '10th mēḷakarta',
    arohana: "S R1 G2 M1 P D2 N2 S'",
    avarohana: "S' N2 D2 P M1 G2 R1 S",
  },
  {
    id: 'mohanam',
    raga: 'Mōhanam',
    raga_note: 'janya of 28th mēḷakarta, Harikāmbhōji',
    arohana: "S R2 G3 P D2 S'",
    avarohana: "S' D2 P G3 R2 S",
  },
  {
    id: 'abhogi',
    raga: 'Ābhōgi',
    raga_note: 'janya of 22nd mēḷakarta, Kharaharapriya',
    arohana: "S R2 G2 M1 D2 S'",
    avarohana: "S' D2 M1 G2 R2 S",
  },
  {
    id: 'hindolam',
    raga: 'Hindōḷam',
    raga_note: 'janya of 20th mēḷakarta, Naṭabhairavi',
    arohana: "S G2 M1 D1 N2 S'",
    avarohana: "S' N2 D1 M1 G2 S",
  },
  {
    id: 'madhyamavati',
    raga: 'Madhyamāvati',
    raga_note: 'janya of 22nd mēḷakarta, Kharaharapriya',
    arohana: "S R2 M1 P N2 S'",
    avarohana: "S' N2 P M1 R2 S",
  },
  {
    id: 'sriranjani',
    raga: 'Śrīrañjani',
    raga_note: 'janya of 22nd mēḷakarta, Kharaharapriya',
    arohana: "S R2 G2 M1 D2 N2 S'",
    avarohana: "S' N2 D2 M1 G2 R2 S",
  },
  {
    id: 'hamsadhvani',
    raga: 'Haṃsadhvani',
    raga_note: 'janya of 29th mēḷakarta, Śaṅkarābharaṇam',
    arohana: "S R2 G3 P N3 S'",
    avarohana: "S' N3 P G3 R2 S",
  },
  {
    id: 'suddha-saveri',
    raga: 'Śuddha Sāvēri',
    raga_note: 'janya of 29th mēḷakarta, Śaṅkarābharaṇam',
    arohana: "S R2 M1 P D2 S'",
    avarohana: "S' D2 P M1 R2 S",
  },
  {
    id: 'malahari',
    raga: 'Malahari',
    raga_note: 'janya of 15th mēḷakarta, Māyāmāḷavagauḷa',
    arohana: "S R1 M1 P D1 S'",
    avarohana: "S' D1 P M1 G3 R1 S",
  },
  {
    id: 'arabhi',
    raga: 'Ārabhi',
    raga_note: 'janya of 29th mēḷakarta, Śaṅkarābharaṇam',
    arohana: "S R2 M1 P D2 S'",
    avarohana: "S' N3 D2 P M1 G3 R2 S",
  },
  {
    id: 'bilahari',
    raga: 'Bilahari',
    raga_note: 'janya of 29th mēḷakarta, Śaṅkarābharaṇam',
    arohana: "S R2 G3 P D2 S'",
    avarohana: "S' N3 D2 P M1 G3 R2 S",
  },
  {
    id: 'kambhoji',
    raga: 'Kāmbhōji',
    raga_note: 'janya of 28th mēḷakarta, Harikāmbhōji',
    arohana: "S R2 G3 M1 P D2 S'",
    avarohana: "S' N2 D2 P M1 G3 R2 S",
  },
  {
    id: 'bhairavi',
    raga: 'Bhairavi',
    raga_note: 'janya of 20th mēḷakarta, Naṭabhairavi (bhāṣāṅga)',
    arohana: "S R2 G2 M1 P D2 N2 S'",
    avarohana: "S' N2 D1 P M1 G2 R2 S",
  },
];

export const IAST_LOWER = ['ā', 'ī', 'ū', 'ē', 'ō', 'ṛ', 'ṭ', 'ḍ', 'ṇ', 'ḷ', 'ṃ', 'ḥ', 'ś', 'ṣ', 'ṅ', 'ñ'];
export const IAST_UPPER = ['Ā', 'Ī', 'Ū', 'Ē', 'Ō', 'Ṭ', 'Ḍ', 'Ṇ', 'Ḷ', 'Ś', 'Ṣ', 'Ṅ', 'Ñ'];
