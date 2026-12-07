import type { ScoreUnit } from '../types/score';
import { deepClone, isRestToken } from './scoreMath';

/**
 * Splits a single Latin/IAST Carnatic word (Sanskrit, Telugu, Kannada, Tamil
 * transliteration) into natural musical syllables (aksharas).
 *
 * Rules tuned for Carnatic notation:
 * - Explicit hyphens (`-`) are honored as hard syllable breaks first.
 * - Diphthongs `ai` / `au` stay together as one vowel nucleus.
 * - Anusvara / visarga (`ṃ`, `ṁ`, `ḥ`) attach as coda to the preceding vowel.
 * - A nasal (`n`, `m`, `ṇ`, `ṅ`, `ñ`) followed by a *different* consonant
 *   attaches as coda to the preceding syllable (`koṇ-ṭi`, `maṅ-ga-ḷa`).
 * - Single consonants and geminates (`nn`, `mm`, `cc`, `tt`) attach as onset
 *   to the following syllable (`sa-dā-śi-va`, `ni-nnē`, `na-mmu`, `va-ccu`).
 * - Trailing consonants after the last vowel remain on the final syllable (`ga-ṇa-pa-tim`).
 */

const VOWEL_RE = /^(?:ai|au|[aāiīuūṛṝḷeēoō])/i;
const CODA_MARK_RE = /^[ṃṁḥ]/i;
const NASAL_SET = new Set(['n', 'm', 'ṇ', 'ṅ', 'ñ']);

export function syllabifyWord(word: string): string[] {
  const cleaned = word.trim();
  if (!cleaned) return [];

  // Respect user-supplied hyphen boundaries first
  if (cleaned.includes('-')) {
    return cleaned
      .split('-')
      .flatMap((part) => (part.trim() ? syllabifySingleChunk(part.trim()) : []));
  }

  return syllabifySingleChunk(cleaned);
}

function syllabifySingleChunk(chunk: string): string[] {
  // Scan into alternating consonant clusters and vowel nuclei
  interface Nucleus {
    vowelStart: number;
    vowelEnd: number; // includes trailing anusvara/visarga if present
  }

  const nuclei: Nucleus[] = [];
  let i = 0;
  while (i < chunk.length) {
    const sub = chunk.slice(i);
    const vMatch = sub.match(VOWEL_RE);
    if (vMatch) {
      const start = i;
      let end = i + vMatch[0].length;
      // Attach trailing anusvara / visarga directly to this vowel nucleus
      while (end < chunk.length && CODA_MARK_RE.test(chunk.slice(end))) {
        end += 1;
      }
      nuclei.push({ vowelStart: start, vowelEnd: end });
      i = end;
    } else {
      i += 1;
    }
  }

  // No vowels at all (e.g. punctuation or single consonant) -> return as-is
  if (nuclei.length <= 1) {
    return [chunk];
  }

  // Determine split positions between consecutive vowel nuclei
  const splits: number[] = [0];
  for (let n = 0; n < nuclei.length - 1; n++) {
    const afterPrev = nuclei[n].vowelEnd;
    const beforeNext = nuclei[n + 1].vowelStart;
    const cluster = chunk.slice(afterPrev, beforeNext);

    if (cluster.length >= 2) {
      const c0 = cluster[0].toLowerCase();
      const c1 = cluster[1].toLowerCase();
      // Homorganic/heterorganic nasal + different consonant -> split after nasal (koṇ | ṭi)
      if (NASAL_SET.has(c0) && c0 !== c1) {
        splits.push(afterPrev + 1);
        continue;
      }
    }

    // Default (empty cluster, single consonant, geminate, or conjunct onset): split before cluster
    splits.push(afterPrev);
  }
  splits.push(chunk.length);

  const result: string[] = [];
  for (let s = 0; s < splits.length - 1; s++) {
    const piece = chunk.slice(splits[s], splits[s + 1]);
    if (piece) result.push(piece);
  }
  return result;
}

/**
 * Splits a full sahitya phrase/line into an ordered list of syllables.
 */
export function syllabifySahitya(text: string): string[] {
  const words = text
    .replace(/[|‖,.;:!?()]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.flatMap(syllabifyWord);
}

export function setUnitSyllable(units: ScoreUnit[], index: number, syl: string): ScoreUnit[] {
  if (index < 0 || index >= units.length) return units;
  const next = deepClone(units);
  next[index].syl = syl;
  return next;
}

/**
 * Moves a syllable from `fromIndex` to `toIndex`.
 * If `toIndex` already contains a syllable, swaps them so no lyric is lost.
 */
export function moveSyllable(units: ScoreUnit[], fromIndex: number, toIndex: number): ScoreUnit[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= units.length ||
    toIndex >= units.length
  ) {
    return units;
  }
  const next = deepClone(units);
  const moved = next[fromIndex].syl;
  const targetPrev = next[toIndex].syl;
  next[toIndex].syl = moved;
  next[fromIndex].syl = targetPrev;
  return next;
}

/**
 * Nudges a single syllable one slot left (-1) or right (+1).
 */
export function nudgeSyllable(
  units: ScoreUnit[],
  index: number,
  delta: -1 | 1,
): { units: ScoreUnit[]; nextIndex: number } {
  const target = index + delta;
  if (target < 0 || target >= units.length) {
    return { units, nextIndex: index };
  }
  return {
    units: moveSyllable(units, index, target),
    nextIndex: target,
  };
}

/**
 * Ripple-shifts all syllables from `fromIndex` to the end of the line by `delta` (-1 or +1).
 * Ideal for fixing cascading off-by-one alignment shifts in a single action.
 */
export function rippleShiftSyllables(
  units: ScoreUnit[],
  fromIndex: number,
  delta: -1 | 1,
): ScoreUnit[] {
  if (units.length === 0 || fromIndex < 0 || fromIndex >= units.length) return units;
  const next = deepClone(units);

  if (delta === 1) {
    // Only shift right if the last slot won't lose an existing syllable
    if (next[next.length - 1].syl.trim() !== '') return units;
    for (let i = next.length - 1; i > fromIndex; i--) {
      next[i].syl = next[i - 1].syl;
    }
    next[fromIndex].syl = '';
    return next;
  } else {
    // Shift left into `fromIndex - 1` (only if that slot exists and is empty)
    if (fromIndex === 0 || next[fromIndex - 1].syl.trim() !== '') return units;
    for (let i = fromIndex - 1; i < next.length - 1; i++) {
      next[i].syl = next[i + 1].syl;
    }
    next[next.length - 1].syl = '';
    return next;
  }
}

/**
 * Places syllables sequentially onto non-comma swara units starting at `startIndex`.
 */
export function autoDistributeSyllables(
  units: ScoreUnit[],
  syllables: string[],
  startIndex = 0,
): ScoreUnit[] {
  const next = deepClone(units);
  let si = 0;
  for (let i = Math.max(0, startIndex); i < next.length; i++) {
    if (next[i].n !== ',' && !isRestToken(next[i].n)) {
      if (si < syllables.length) {
        next[i].syl = syllables[si];
        si += 1;
      } else {
        next[i].syl = '';
      }
    } else if (i >= startIndex) {
      next[i].syl = '';
    }
  }
  return next;
}

export function clearAllSyllables(units: ScoreUnit[]): ScoreUnit[] {
  return units.map((u) => ({ ...u, syl: '' }));
}
