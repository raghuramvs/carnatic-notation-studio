import { DUR, VALID_SWARAS, type ScoreCell, type ScoreUnit } from '../types/score';
import type { SahityaScript } from './transliteration';

/**
 * Invertible swara script renderer and parser for Carnatic notation:
 *
 *   Canonical Latin (`S R G M P D N ,`)
 *     <-> Kannada (`ಸ ರಿ ಗ ಮ ಪ ಧ ನಿ`, long vowels `ಸಾ ರೀ ಗಾ ಮಾ ಪಾ ಧಾ ನೀ`)
 *     <-> Devanagari (`स रि ग म प ध नि`, long vowels `सा री गा मा पा धा नी`)
 *
 * Follows `.agents/skills/carnatic-notation-digitizer/references/notation-transliteration.md`:
 * - A swara immediately followed by a comma `,` at the **same underline level**
 *   within the **same tāḷa cell** (and with no separate syllable on the comma)
 *   contracts to a single long-vowel swara glyph occupying `2 × DUR[u]` aksharas
 *   (e.g. `M ,` <-> `ಮಾ` <-> `मा`; underlined `[M ,]` <-> underlined `ಮಾ` <-> `मा`).
 * - A third consecutive comma stays an explicit `,` (`M , ,` <-> `ಮಾ ,` <-> `मा ,`).
 * - Different underline levels never merge (`M` + underlined `,` stays `ಮ` + underlined `,`).
 * - Cell boundaries are never crossed (`| ... M | , ... |` stays `| ... ಮ | , ... |`).
 * - Every contraction expands back to the exact canonical `(swara, ',')` units.
 */

export const SWARA_TO_KANNADA: Readonly<Record<string, { short: string; long: string }>> = {
  S: { short: 'ಸ', long: 'ಸಾ' },
  R: { short: 'ರಿ', long: 'ರೀ' },
  G: { short: 'ಗ', long: 'ಗಾ' },
  M: { short: 'ಮ', long: 'ಮಾ' },
  P: { short: 'ಪ', long: 'ಪಾ' },
  D: { short: 'ಧ', long: 'ಧಾ' },
  N: { short: 'ನಿ', long: 'ನೀ' },
};

export const SWARA_TO_DEVANAGARI: Readonly<Record<string, { short: string; long: string }>> = {
  S: { short: 'स', long: 'सा' },
  R: { short: 'रि', long: 'री' },
  G: { short: 'ग', long: 'गा' },
  M: { short: 'म', long: 'मा' },
  P: { short: 'प', long: 'पा' },
  D: { short: 'ध', long: 'धा' },
  N: { short: 'नि', long: 'नी' },
};

export function isIndicSwaraScript(script: SahityaScript): boolean {
  return script === 'kn' || script === 'deva';
}

export function getSwaraFontClass(script: SahityaScript): string {
  return isIndicSwaraScript(script) ? 'font-sans' : 'font-mono';
}

/**
 * Formats a single canonical swara token (`S R G M P D N , ?`) into the target script.
 * When `isLong` is true and the script is Kannada or Devanagari, returns the long-vowel
 * form (`ಸಾ ರೀ ಗಾ ಮಾ ಪಾ ಧಾ ನೀ` or `सा री गा मा पा धा नी`).
 */
export function formatSwaraGlyph(
  canonicalNote: string,
  script: SahityaScript,
  isLong = false,
): string {
  const upper = canonicalNote.trim().toUpperCase();
  if (script === 'kn') {
    const entry = SWARA_TO_KANNADA[upper];
    if (entry) return isLong ? entry.long : entry.short;
  } else if (script === 'deva') {
    const entry = SWARA_TO_DEVANAGARI[upper];
    if (entry) return isLong ? entry.long : entry.short;
  }
  return canonicalNote;
}

export interface DisplaySwaraToken<T> {
  /** Rendered glyph (`S`, `ಸ`, `ಸಾ`, `स`, `सा`, `,`, `?`, etc.) */
  text: string;
  /** True when this visual token merges a swara + same-speed comma into a long vowel */
  isLongVowel: boolean;
  /** Primary item (carries octave dot, underline level, and primary syllable) */
  primary: T;
  /** Underlying items represented by this visual token (length 1 or 2) */
  items: T[];
  /** Total duration in aksharas (`DUR[u]` or `2 * DUR[u]`) */
  duration: number;
}

/**
 * Groups an ordered list of unit wrappers (from a single cell or underline run)
 * into display tokens for `script`, applying invertible long-vowel contraction
 * in Kannada and Devanagari modes.
 */
export function buildDisplaySwaraTokens<T>(
  items: T[],
  getUnit: (item: T) => ScoreUnit,
  script: SahityaScript,
  canMergePair?: (first: T, second: T) => boolean,
): DisplaySwaraToken<T>[] {
  const indic = isIndicSwaraScript(script);
  const out: DisplaySwaraToken<T>[] = [];

  let i = 0;
  while (i < items.length) {
    const curItem = items[i];
    const curUnit = getUnit(curItem);
    const curNote = curUnit.n.trim().toUpperCase();
    const curDur = DUR[curUnit.u] ?? 1;

    if (indic && VALID_SWARAS.has(curNote) && i + 1 < items.length) {
      const nextItem = items[i + 1];
      const nextUnit = getUnit(nextItem);
      const mergeAllowed =
        nextUnit.n === ',' &&
        nextUnit.u === curUnit.u &&
        nextUnit.syl.trim().length === 0 &&
        (canMergePair ? canMergePair(curItem, nextItem) : true);

      if (mergeAllowed) {
        out.push({
          text: formatSwaraGlyph(curNote, script, true),
          isLongVowel: true,
          primary: curItem,
          items: [curItem, nextItem],
          duration: curDur + (DUR[nextUnit.u] ?? 1),
        });
        i += 2;
        continue;
      }
    }

    out.push({
      text: formatSwaraGlyph(curUnit.n, script, false),
      isLongVowel: false,
      primary: curItem,
      items: [curItem],
      duration: curDur,
    });
    i += 1;
  }

  return out;
}

/**
 * Convenience helper for grouping a plain `ScoreCell` (or underline run of `ScoreUnit`s).
 */
export function buildCellDisplayTokens(
  units: ScoreCell,
  script: SahityaScript,
): DisplaySwaraToken<ScoreUnit>[] {
  return buildDisplaySwaraTokens(units, (u) => u, script);
}

// =========================================================================
// Parser: Latin / Kannada / Devanagari swaras -> canonical ['S'|...|',']
// =========================================================================

// Ordered longest-first so 2-codepoint aksharas (e.g. ಸಾ, ರೀ, सा, री, ರಿ, रि)
// match before 1-codepoint base consonants (ಸ, ಗ, म, प).
const INDIC_SWARA_PARSE_TABLE: ReadonlyArray<readonly [string, string[]]> = [
  // Kannada long vowels -> [Swara, ',']
  ['ಸಾ', ['S', ',']],
  ['ರೀ', ['R', ',']],
  ['ರಾ', ['R', ',']],
  ['ಗಾ', ['G', ',']],
  ['ಮಾ', ['M', ',']],
  ['ಪಾ', ['P', ',']],
  ['ಧಾ', ['D', ',']],
  ['ದಾ', ['D', ',']],
  ['ನೀ', ['N', ',']],
  ['ನಾ', ['N', ',']],
  // Kannada short vowels -> [Swara]
  ['ರಿ', ['R']],
  ['ನಿ', ['N']],
  ['ಸ', ['S']],
  ['ರ', ['R']],
  ['ಗ', ['G']],
  ['ಮ', ['M']],
  ['ಪ', ['P']],
  ['ಧ', ['D']],
  ['ದ', ['D']],
  ['ನ', ['N']],
  // Kannada avagraha / kārve
  ['ಽ', [',']],

  // Devanagari long vowels -> [Swara, ',']
  ['सा', ['S', ',']],
  ['री', ['R', ',']],
  ['रा', ['R', ',']],
  ['गा', ['G', ',']],
  ['मा', ['M', ',']],
  ['पा', ['P', ',']],
  ['धा', ['D', ',']],
  ['दा', ['D', ',']],
  ['नी', ['N', ',']],
  ['ना', ['N', ',']],
  // Devanagari short vowels -> [Swara]
  ['रि', ['R']],
  ['रे', ['R']],
  ['नि', ['N']],
  ['स', ['S']],
  ['र', ['R']],
  ['ग', ['G']],
  ['म', ['M']],
  ['प', ['P']],
  ['ध', ['D']],
  ['द', ['D']],
  ['न', ['N']],
  // Devanagari avagraha / kārve
  ['ऽ', [',']],
];

/**
 * Parses a swara string in Latin (`S R G M P D N ,`), Kannada (`ಸಾ ರಿ ಗ ಮಾ`),
 * or Devanagari (`सा रि ग मा`) into canonical single-character Free Text swara
 * tokens (`'S' | 'R' | 'G' | 'M' | 'P' | 'D' | 'N' | ','`), automatically
 * expanding long vowels into `[swara, ',']`.
 */
export function parseSwaraInputStream(raw: string): string[] {
  const out: string[] = [];
  let i = 0;

  while (i < raw.length) {
    // Check Indic multi-char & single-char swara tokens first
    let matched = false;
    for (const [glyph, canonical] of INDIC_SWARA_PARSE_TABLE) {
      if (raw.startsWith(glyph, i)) {
        out.push(...canonical);
        i += glyph.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    const ch = raw[i];
    if (ch === ',') {
      out.push(',');
    } else {
      const upper = ch.toUpperCase();
      if (VALID_SWARAS.has(upper)) {
        out.push(upper);
      }
    }
    i += 1;
  }

  return out;
}

/**
 * Parses a single `KeyboardEvent.key` value into canonical swara tokens,
 * ignoring multi-character ASCII named keys (`Shift`, `Meta`, `CapsLock`,
 * `PageDown`, `Dead`, `F1`, etc.) while still accepting single-char Latin/Indic
 * keys and multi-code-unit Indic syllable clusters (e.g. `'ಸಾ'`, `'सा'`).
 */
export function parseSwaraKeyEvent(key: string): string[] {
  if (!key) return [];
  // Any multi-character pure-ASCII key string is a DOM named key (Shift, Meta, CapsLock, F1, ...)
  if (key.length > 1 && /^[\x00-\x7F]+$/.test(key)) {
    return [];
  }
  return parseSwaraInputStream(key);
}

/**
 * Converts ASCII digits (`"1"`, `"2"`, `"3"`) in a swara subscript into
 * crisp Unicode subscript characters (`"₁"`, `"₂"`, `"₃"`).
 */
export function formatSubscriptUnicode(sub?: string): string {
  if (!sub) return '';
  let out = '';
  for (const ch of sub) {
    out += DIGIT_TO_SUB[ch] ?? ch;
  }
  return out;
}

export interface ParsedSwaraToken {
  n: string;
  sub?: string;
}

/**
 * Parses a swara stream in Latin (`S R2 G3 M1 P D1 N3`), Kannada (`ಸ ರಿ₂ ಗ₃ ನೀ₃`),
 * or Devanagari (`स रि₂ ग₃ नी₃`), capturing optional swarasthāna subscripts (`1`–`3`
 * or `₁`–`₃`) attached to each swara while expanding Indic long vowels to
 * `[{ n, sub }, { n: ',' }]`.
 */
export function parseSwaraStreamWithSubscripts(raw: string): ParsedSwaraToken[] {
  const out: ParsedSwaraToken[] = [];
  let i = 0;

  const readSubscript = (): string | undefined => {
    if (i >= raw.length) return undefined;
    const ch = raw[i];
    if (ch === '1' || ch === '2' || ch === '3') {
      i += 1;
      return ch;
    }
    if (SUB_TO_DIGIT[ch]) {
      i += 1;
      return SUB_TO_DIGIT[ch];
    }
    return undefined;
  };

  while (i < raw.length) {
    let matched = false;
    for (const [glyph, canonical] of INDIC_SWARA_PARSE_TABLE) {
      if (raw.startsWith(glyph, i)) {
        i += glyph.length;
        const isCommaOnly = canonical.length === 1 && canonical[0] === ',';
        const sub = isCommaOnly ? undefined : readSubscript();
        canonical.forEach((tok, idx) => {
          out.push(idx === 0 && sub ? { n: tok, sub } : { n: tok });
        });
        matched = true;
        break;
      }
    }
    if (matched) continue;

    const ch = raw[i];
    if (ch === ',') {
      out.push({ n: ',' });
      i += 1;
    } else {
      const upper = ch.toUpperCase();
      if (VALID_SWARAS.has(upper)) {
        i += 1;
        const sub = readSubscript();
        out.push(sub ? { n: upper, sub } : { n: upper });
      } else {
        i += 1;
      }
    }
  }

  return out;
}

// =========================================================================
// Invertible Ārōhaṇa / Avarōhaṇa scale transliteration
//   e.g. "S R2 G2 M1 D2 S'" <-> "ಸ ರಿ₂ ಗ₂ ಮ₁ ಧ₂ ಸ'" <-> "स रि₂ ग₂ म₁ ध₂ स'"
// =========================================================================

const DIGIT_TO_SUB: Record<string, string> = {
  '1': '₁',
  '2': '₂',
  '3': '₃',
};

const SUB_TO_DIGIT: Record<string, string> = {
  '₁': '1',
  '₂': '2',
  '₃': '3',
};

/**
 * Formats an ārōhaṇa/avarōhaṇa scale string (e.g. `"S R2 G2 M1 D2 S'"`) into
 * Kannada (`"ಸ ರಿ₂ ಗ₂ ಮ₁ ಧ₂ ಸ'"`) or Devanagari (`"स रि₂ ग₂ म₁ ध₂ स'"`).
 * Returns the original Latin scale in ISO 15919 / Harvard-Kyoto modes.
 */
export function formatScaleForScript(scale: string, script: SahityaScript): string {
  if (!scale || !isIndicSwaraScript(script)) return scale;

  let out = '';
  for (let i = 0; i < scale.length; i++) {
    const ch = scale[i];
    const upper = ch.toUpperCase();
    if (VALID_SWARAS.has(upper)) {
      out += formatSwaraGlyph(upper, script, false);
    } else if (DIGIT_TO_SUB[ch]) {
      out += DIGIT_TO_SUB[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Parses a scale string typed or edited in Kannada or Devanagari back into
 * canonical Latin format (`"S R2 G2 M1 D2 S'"`), preserving spaces, digits,
 * octave marks (`'`, `.`), and punctuation.
 */
export function parseScaleFromScript(input: string, script: SahityaScript): string {
  if (!input || !isIndicSwaraScript(script)) return input;

  let out = '';
  let i = 0;
  while (i < input.length) {
    let matched = false;
    for (const [glyph, canonical] of INDIC_SWARA_PARSE_TABLE) {
      if (input.startsWith(glyph, i)) {
        out += canonical.join('');
        i += glyph.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    const ch = input[i];
    if (SUB_TO_DIGIT[ch]) {
      out += SUB_TO_DIGIT[ch];
    } else {
      out += ch;
    }
    i += 1;
  }
  return out;
}

