/**
 * Four-way bijective (invertible) transliteration engine for Carnatic sāhitya:
 *
 *   ISO 15919  <->  Extended Harvard-Kyoto (HK)
 *              <->  Kannada Unicode (ಕನ್ನಡ)
 *              <->  Devanagari Unicode (देवनागरी)
 *
 * Canonical storage in `score.json` always uses ISO 15919 Unicode so LaTeX
 * export (`latexExport.ts` / `scripts/render_notation.py`) remains uniform.
 *
 * Invertibility guarantees:
 * - Mechanical anusvāra (`ṃ` <-> `M` <-> `ಂ` <-> `ं`) — no lossy contextual
 *   expansion into `ṅ`/`ñ`/`ṇ`/`n`/`m`, so every round-trip is exact.
 * - Explicit short vs long `e`/`o` across all 4 scripts (including Unicode
 *   Devanagari short `ऎ`/`ॆ` and `ऒ`/`ॊ` for Dravidian / ISO 15919 fidelity).
 * - Retroflex `ḷ` (`L` <-> `ಳ` <-> `ळ`) and Dravidian `ḻ` (`Z` <-> `ೞ` <-> `ऴ`)
 *   supported in all 4 scripts.
 */

export type SahityaScript = 'iso' | 'hk' | 'kn' | 'deva';

/**
 * Consistent font utility classes for sāhitya rendering across editors and Score/PDF view.
 * All scripts (ISO 15919, Harvard-Kyoto, Kannada, Devanagari) use upright Noto Sans
 * (`font-sans not-italic`) for crisp, uniform diacritic and Indic glyph rendering.
 */
export function getSahityaFontClass(_script: SahityaScript): string {
  return 'font-sans not-italic';
}

export const SAHITYA_SCRIPT_OPTIONS: ReadonlyArray<{
  id: SahityaScript;
  label: string;
  shortLabel: string;
  title: string;
}> = [
  {
    id: 'iso',
    label: 'ISO 15919',
    shortLabel: 'ISO 15919',
    title: 'Display and edit sāhitya in ISO 15919 (IAST with diacritics)',
  },
  {
    id: 'hk',
    label: 'Harvard-Kyoto',
    shortLabel: 'HK',
    title: 'Display and edit sāhitya in invertible Extended Harvard-Kyoto ASCII',
  },
  {
    id: 'kn',
    label: 'ಕನ್ನಡ',
    shortLabel: 'ಕನ್ನಡ',
    title: 'Display and edit sāhitya in Kannada script',
  },
  {
    id: 'deva',
    label: 'देवनागरी',
    shortLabel: 'देवनागरी',
    title: 'Display and edit sāhitya in Devanagari script',
  },
];

export const HK_REFERENCE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['A', 'ā'],
  ['I', 'ī'],
  ['U', 'ū'],
  ['E', 'ē'],
  ['O', 'ō'],
  ['R', 'ṛ'],
  ['L', 'ḷ'],
  ['T', 'ṭ'],
  ['D', 'ḍ'],
  ['N', 'ṇ'],
  ['G', 'ṅ'],
  ['J', 'ñ'],
  ['z', 'ś'],
  ['S', 'ṣ'],
  ['M', 'ṃ'],
  ['H', 'ḥ'],
];

export interface ScriptLabels {
  raga: string;
  tala: string;
  arohana: string;
  avarohana: string;
  sahitya: string;
}

/**
 * Localized Indian-term headings across all 4 script modes.
 * English-only labels ("Composer", "Rāga note", "Editorial notes") stay in English.
 */
export function getScriptLabels(script: SahityaScript): ScriptLabels {
  switch (script) {
    case 'hk':
      return {
        raga: 'rAga',
        tala: 'tALa',
        arohana: 'ArOhaNa',
        avarohana: 'avarOhaNa',
        sahitya: 'sAhitya',
      };
    case 'kn':
      return {
        raga: 'ರಾಗ',
        tala: 'ತಾಳ',
        arohana: 'ಆರೋಹಣ',
        avarohana: 'ಅವರೋಹಣ',
        sahitya: 'ಸಾಹಿತ್ಯ',
      };
    case 'deva':
      return {
        raga: 'राग',
        tala: 'ताल',
        arohana: 'आरोहण',
        avarohana: 'अवरोहण',
        sahitya: 'साहित्य',
      };
    default:
      return {
        raga: 'Rāga',
        tala: 'Tāḷa',
        arohana: 'Ārōhaṇa',
        avarohana: 'Avarōhaṇa',
        sahitya: 'Sāhitya',
      };
  }
}

const ISO_VOCALIC_L = 'l\u0325';
const ISO_VOCALIC_LL = 'l\u0325\u0304';
const ZWJ = '\u200d';

// =========================================================================
// 1. Extended Harvard-Kyoto <-> ISO 15919
// =========================================================================

const HK_TO_ISO_MULTI: ReadonlyArray<readonly [string, string]> = [
  ['lRR', ISO_VOCALIC_LL],
  ['lR', ISO_VOCALIC_L],
  ['RR', 'ṝ'],
];

const HK_TO_ISO_SINGLE: Record<string, string> = {
  A: 'ā',
  I: 'ī',
  U: 'ū',
  E: 'ē',
  O: 'ō',
  R: 'ṛ',
  L: 'ḷ',
  M: 'ṃ',
  H: 'ḥ',
  G: 'ṅ',
  J: 'ñ',
  T: 'ṭ',
  D: 'ḍ',
  N: 'ṇ',
  z: 'ś',
  S: 'ṣ',
  Z: 'ḻ',
};

const ISO_TO_HK_MULTI: ReadonlyArray<readonly [string, string]> = [
  [ISO_VOCALIC_LL, 'lRR'],
  [ISO_VOCALIC_L, 'lR'],
  ['ṝ', 'RR'],
  ['Ṝ', 'RR'],
];

const ISO_TO_HK_SINGLE: Record<string, string> = {
  ā: 'A',
  Ā: 'A',
  ī: 'I',
  Ī: 'I',
  ū: 'U',
  Ū: 'U',
  ē: 'E',
  Ē: 'E',
  ō: 'O',
  Ō: 'O',
  ṛ: 'R',
  Ṛ: 'R',
  ḷ: 'L',
  Ḷ: 'L',
  ṃ: 'M',
  Ṃ: 'M',
  ṁ: 'M',
  Ṁ: 'M',
  ḥ: 'H',
  Ḥ: 'H',
  ṅ: 'G',
  Ṅ: 'G',
  ñ: 'J',
  Ñ: 'J',
  ṭ: 'T',
  Ṭ: 'T',
  ḍ: 'D',
  Ḍ: 'D',
  ṇ: 'N',
  Ṇ: 'N',
  ś: 'z',
  Ś: 'z',
  ṣ: 'S',
  Ṣ: 'S',
  ḻ: 'Z',
  Ḻ: 'Z',
};

export function hkToIso(input: string): string {
  if (!input) return '';
  let out = '';
  let i = 0;

  while (i < input.length) {
    let matched = false;
    for (const [hk, iso] of HK_TO_ISO_MULTI) {
      if (input.startsWith(hk, i)) {
        out += iso;
        i += hk.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    const ch = input[i];
    out += HK_TO_ISO_SINGLE[ch] ?? ch;
    i += 1;
  }

  return out;
}

export function isoToHk(input: string): string {
  if (!input) return '';
  // Lowercase first so proper-noun Latin capitals (e.g. "Tyāgarāja", "Rūpaka")
  // don't collide with Harvard-Kyoto uppercase diacritics (T=ṭ, R=ṛ, M=ṃ, etc.).
  const nfc = input.normalize('NFC').toLowerCase();
  let out = '';
  let i = 0;

  while (i < nfc.length) {
    let matched = false;
    for (const [iso, hk] of ISO_TO_HK_MULTI) {
      if (nfc.startsWith(iso, i)) {
        out += hk;
        i += iso.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    const ch = nfc[i];
    out += ISO_TO_HK_SINGLE[ch] ?? ch;
    i += 1;
  }

  return out;
}

// =========================================================================
// 2. Brahmic Script Engine (Kannada & Devanagari <-> ISO 15919)
// =========================================================================

interface BrahmicScriptTable {
  virama: string;
  anusvara: string;
  visarga: string;
  /** Independent vowels: ISO -> glyph */
  vowels: Record<string, string>;
  /** Dependent vowel signs (matras): ISO -> glyph (excluding inherent 'a') */
  matras: Record<string, string>;
  /** Consonants: ISO -> glyph */
  consonants: Record<string, string>;
  /** Reverse lookups */
  glyphToVowel: Record<string, string>;
  glyphToMatra: Record<string, string>;
  glyphToConsonant: Record<string, string>;
}

function buildBrahmicTable(spec: {
  virama: string;
  anusvara: string;
  visarga: string;
  vowels: Record<string, string>;
  matras: Record<string, string>;
  consonants: Record<string, string>;
}): BrahmicScriptTable {
  const glyphToVowel: Record<string, string> = {};
  for (const [iso, glyph] of Object.entries(spec.vowels)) {
    glyphToVowel[glyph] = iso;
  }
  const glyphToMatra: Record<string, string> = {};
  for (const [iso, glyph] of Object.entries(spec.matras)) {
    glyphToMatra[glyph] = iso;
  }
  const glyphToConsonant: Record<string, string> = {};
  for (const [iso, glyph] of Object.entries(spec.consonants)) {
    glyphToConsonant[glyph] = iso;
  }
  return { ...spec, glyphToVowel, glyphToMatra, glyphToConsonant };
}

const KANNADA_TABLE = buildBrahmicTable({
  virama: '್',
  anusvara: 'ಂ',
  visarga: 'ಃ',
  vowels: {
    a: 'ಅ',
    ā: 'ಆ',
    i: 'ಇ',
    ī: 'ಈ',
    u: 'ಉ',
    ū: 'ಊ',
    ṛ: 'ಋ',
    ṝ: 'ೠ',
    [ISO_VOCALIC_L]: 'ಌ',
    [ISO_VOCALIC_LL]: 'ೡ',
    e: 'ಎ',
    ē: 'ಏ',
    ai: 'ಐ',
    o: 'ಒ',
    ō: 'ಓ',
    au: 'ಔ',
  },
  matras: {
    ā: 'ಾ',
    i: 'ಿ',
    ī: 'ೀ',
    u: 'ು',
    ū: 'ೂ',
    ṛ: 'ೃ',
    ṝ: 'ೄ',
    [ISO_VOCALIC_L]: 'ೢ',
    [ISO_VOCALIC_LL]: 'ೣ',
    e: 'ೆ',
    ē: 'ೇ',
    ai: 'ೈ',
    o: 'ೊ',
    ō: 'ೋ',
    au: 'ೌ',
  },
  consonants: {
    kh: 'ಖ',
    gh: 'ಘ',
    ch: 'ಛ',
    jh: 'ಝ',
    ṭh: 'ಠ',
    ḍh: 'ಢ',
    th: 'ಥ',
    dh: 'ಧ',
    ph: 'ಫ',
    bh: 'ಭ',
    k: 'ಕ',
    g: 'ಗ',
    ṅ: 'ಙ',
    c: 'ಚ',
    j: 'ಜ',
    ñ: 'ಞ',
    ṭ: 'ಟ',
    ḍ: 'ಡ',
    ṇ: 'ಣ',
    t: 'ತ',
    d: 'ದ',
    n: 'ನ',
    p: 'ಪ',
    b: 'ಬ',
    m: 'ಮ',
    y: 'ಯ',
    r: 'ರ',
    l: 'ಲ',
    v: 'ವ',
    ś: 'ಶ',
    ṣ: 'ಷ',
    s: 'ಸ',
    h: 'ಹ',
    ḷ: 'ಳ',
    ḻ: 'ೞ',
  },
});

const DEVANAGARI_TABLE = buildBrahmicTable({
  virama: '्',
  anusvara: 'ं',
  visarga: 'ः',
  vowels: {
    a: 'अ',
    ā: 'आ',
    i: 'इ',
    ī: 'ई',
    u: 'उ',
    ū: 'ऊ',
    ṛ: 'ऋ',
    ṝ: 'ॠ',
    [ISO_VOCALIC_L]: 'ऌ',
    [ISO_VOCALIC_LL]: 'ॡ',
    e: 'ऎ',
    ē: 'ए',
    ai: 'ऐ',
    o: 'ऒ',
    ō: 'ओ',
    au: 'औ',
  },
  matras: {
    ā: 'ा',
    i: 'ि',
    ī: 'ी',
    u: 'ु',
    ū: 'ू',
    ṛ: 'ृ',
    ṝ: 'ॄ',
    [ISO_VOCALIC_L]: 'ॢ',
    [ISO_VOCALIC_LL]: 'ॣ',
    e: 'ॆ',
    ē: 'े',
    ai: 'ै',
    o: 'ॊ',
    ō: 'ो',
    au: 'ौ',
  },
  consonants: {
    kh: 'ख',
    gh: 'घ',
    ch: 'छ',
    jh: 'झ',
    ṭh: 'ठ',
    ḍh: 'ढ',
    th: 'थ',
    dh: 'ध',
    ph: 'फ',
    bh: 'भ',
    k: 'क',
    g: 'ग',
    ṅ: 'ङ',
    c: 'च',
    j: 'ज',
    ñ: 'ञ',
    ṭ: 'ट',
    ḍ: 'ड',
    ṇ: 'ण',
    t: 'त',
    d: 'द',
    n: 'न',
    p: 'प',
    b: 'ब',
    m: 'म',
    y: 'य',
    r: 'र',
    l: 'ल',
    v: 'व',
    ś: 'श',
    ṣ: 'ष',
    s: 'स',
    h: 'ह',
    ḷ: 'ळ',
    ḻ: 'ऴ',
  },
});

// Longest-first token lists for greedy ISO 15919 scanning
const ISO_VOWEL_TOKENS: ReadonlyArray<string> = [
  ISO_VOCALIC_LL,
  ISO_VOCALIC_L,
  'ai',
  'au',
  'ā',
  'ī',
  'ū',
  'ṝ',
  'ṛ',
  'ē',
  'ō',
  'a',
  'i',
  'u',
  'e',
  'o',
];

const ISO_CONSONANT_TOKENS: ReadonlyArray<string> = [
  'kh',
  'gh',
  'ch',
  'jh',
  'ṭh',
  'ḍh',
  'th',
  'dh',
  'ph',
  'bh',
  'k',
  'g',
  'ṅ',
  'c',
  'j',
  'ñ',
  'ṭ',
  'ḍ',
  'ṇ',
  't',
  'd',
  'n',
  'p',
  'b',
  'm',
  'y',
  'r',
  'l',
  'v',
  'ś',
  'ṣ',
  's',
  'h',
  'ḷ',
  'ḻ',
];

function matchPrefix(str: string, pos: number, tokens: ReadonlyArray<string>): string | null {
  for (const tok of tokens) {
    if (str.startsWith(tok, pos)) return tok;
  }
  return null;
}

function isoToBrahmic(input: string, table: BrahmicScriptTable): string {
  if (!input) return '';
  const src = input.normalize('NFC').toLowerCase();
  let out = '';
  let i = 0;

  while (i < src.length) {
    const ch = src[i];

    // Anusvāra & visarga
    if (ch === 'ṃ' || ch === 'ṁ') {
      out += table.anusvara;
      i += 1;
      continue;
    }
    if (ch === 'ḥ') {
      out += table.visarga;
      i += 1;
      continue;
    }

    // Check vocalic l (multi-char starting with 'l') BEFORE consonant 'l'
    if (src.startsWith(ISO_VOCALIC_LL, i)) {
      out += table.vowels[ISO_VOCALIC_LL];
      i += ISO_VOCALIC_LL.length;
      continue;
    }
    if (src.startsWith(ISO_VOCALIC_L, i)) {
      out += table.vowels[ISO_VOCALIC_L];
      i += ISO_VOCALIC_L.length;
      continue;
    }

    // Consonant + optional following vowel
    const cons = matchPrefix(src, i, ISO_CONSONANT_TOKENS);
    if (cons) {
      const glyph = table.consonants[cons];
      i += cons.length;
      const vowel = matchPrefix(src, i, ISO_VOWEL_TOKENS);
      if (vowel) {
        i += vowel.length;
        if (vowel === 'a') {
          out += glyph;
        } else {
          out += glyph + table.matras[vowel];
        }
      } else {
        out += glyph + table.virama;
      }
      continue;
    }

    // Independent vowel
    const vowel = matchPrefix(src, i, ISO_VOWEL_TOKENS);
    if (vowel) {
      out += table.vowels[vowel];
      i += vowel.length;
      continue;
    }

    // Passthrough (spaces, punctuation, digits, etc.)
    out += ch;
    i += 1;
  }

  return out;
}

function brahmicToIso(input: string, table: BrahmicScriptTable): string {
  if (!input) return '';
  const src = input.normalize('NFC');
  let out = '';
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (ch === ZWJ) {
      i += 1;
      continue;
    }
    if (ch === table.anusvara) {
      out += 'ṃ';
      i += 1;
      continue;
    }
    if (ch === table.visarga) {
      out += 'ḥ';
      i += 1;
      continue;
    }
    const indVowel = table.glyphToVowel[ch];
    if (indVowel) {
      out += indVowel;
      i += 1;
      continue;
    }
    const cons = table.glyphToConsonant[ch];
    if (cons) {
      const next = src[i + 1] ?? '';
      if (next === table.virama) {
        out += cons;
        i += 2;
        continue;
      }
      const matra = table.glyphToMatra[next];
      if (matra) {
        out += cons + matra;
        i += 2;
        continue;
      }
      out += cons + 'a';
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }

  return out;
}

export function isoToKannada(input: string): string {
  return isoToBrahmic(input, KANNADA_TABLE);
}

export function kannadaToIso(input: string): string {
  return brahmicToIso(input, KANNADA_TABLE);
}

export function isoToDevanagari(input: string): string {
  return isoToBrahmic(input, DEVANAGARI_TABLE);
}

export function devanagariToIso(input: string): string {
  return brahmicToIso(input, DEVANAGARI_TABLE);
}

/** Display canonical ISO 15919 text in the user's selected sāhitya script */
export function formatSahityaForScript(isoText: string, script: SahityaScript): string {
  switch (script) {
    case 'hk':
      return isoToHk(isoText);
    case 'kn':
      return isoToKannada(isoText);
    case 'deva':
      return isoToDevanagari(isoText);
    default:
      return isoText;
  }
}

/** Parse user input from the active sāhitya script back into canonical ISO 15919 */
export function parseSahityaFromScript(inputText: string, script: SahityaScript): string {
  switch (script) {
    case 'hk':
      return hkToIso(inputText);
    case 'kn':
      return kannadaToIso(inputText);
    case 'deva':
      return devanagariToIso(inputText);
    default:
      return inputText;
  }
}
