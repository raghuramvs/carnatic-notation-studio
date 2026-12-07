/**
 * Bijective (invertible) Extended Harvard-Kyoto (HK) <-> ISO 15919 transliteration
 * tuned for Carnatic music sāhitya (Sanskrit, Telugu, Kannada, Tamil).
 *
 * Canonical storage in `score.json` always uses ISO 15919 Unicode so LaTeX
 * export and `scripts/render_notation.py` stay 100% consistent.
 *
 * Extended HK additions over pure Sanskrit HK (required for Dravidian / ISO 15919):
 *   E <-> ē  (long e, distinct from short e)
 *   O <-> ō  (long o, distinct from short o)
 *   L <-> ḷ  (retroflex lateral, e.g. tALa <-> tāḷa, mELakarta <-> mēḷakarta)
 *   Z <-> ḻ  (Dravidian retroflex approximant)
 *
 * Standard HK pairs:
 *   A <-> ā   I <-> ī   U <-> ū   R <-> ṛ   RR <-> ṝ   lR <-> l̥   lRR <-> l̥̄
 *   M <-> ṃ   H <-> ḥ   G <-> ṅ   J <-> ñ   T <-> ṭ    D <-> ḍ    N <-> ṇ
 *   z <-> ś   S <-> ṣ
 */

export type SahityaScript = 'iso' | 'hk';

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

const ISO_VOCALIC_L = 'l\u0325';
const ISO_VOCALIC_LL = 'l\u0325\u0304';

// Ordered longest-first for greedy matching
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

/**
 * Converts Extended Harvard-Kyoto ASCII text into canonical ISO 15919 Unicode.
 */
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

/**
 * Converts ISO 15919 Unicode text into Extended Harvard-Kyoto ASCII.
 */
export function isoToHk(input: string): string {
  if (!input) return '';
  const nfc = input.normalize('NFC');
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

/** Display canonical ISO 15919 text in the user's selected sāhitya script */
export function formatSahityaForScript(isoText: string, script: SahityaScript): string {
  return script === 'hk' ? isoToHk(isoText) : isoText;
}

/** Parse user input from the active sāhitya script back into canonical ISO 15919 */
export function parseSahityaFromScript(inputText: string, script: SahityaScript): string {
  return script === 'hk' ? hkToIso(inputText) : inputText;
}
