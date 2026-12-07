import {
  DUR,
  VALID_SWARAS,
  type OctaveMark,
  type ScoreBlock,
  type ScoreCell,
  type ScoreUnit,
  type UnderlineLevel,
} from '../types/score';
import { deepClone, isRestToken, unitDuration } from './scoreMath';

const EPS = 1e-6;

/**
 * Expands a duration (in aksharas) into the minimal sequence of comma units
 * summing cleanly to that duration using levels 0 (1), 1 (0.5), 2 (0.25), 3 (0.125).
 */
export function expandDurationToCommas(duration: number): ScoreUnit[] {
  const out: ScoreUnit[] = [];
  let rem = Math.max(0, duration);
  const levels: Array<{ u: UnderlineLevel; dur: number }> = [
    { u: 0, dur: 1 },
    { u: 1, dur: 0.5 },
    { u: 2, dur: 0.25 },
    { u: 3, dur: 0.125 },
  ];

  for (const { u, dur } of levels) {
    while (rem + EPS >= dur) {
      out.push({ n: ',', u, oct: '', syl: '' });
      rem -= dur;
    }
  }

  if (out.length === 0) {
    out.push({ n: ',', u: 0, oct: '', syl: '' });
  }
  return out;
}

/**
 * Replaces any rest (`$\times$` / `×` / `x`) tokens in a cell with commas
 * sized to fill the empty space in that cell relative to `expectedAksharas`.
 */
export function expandRestsInCell(cell: ScoreCell, expectedAksharas: number | null): ScoreCell {
  const restIndices: number[] = [];
  let nonRestDur = 0;

  cell.forEach((unit, idx) => {
    if (isRestToken(unit.n)) {
      restIndices.push(idx);
    } else {
      nonRestDur += unitDuration(unit);
    }
  });

  if (restIndices.length === 0) {
    return deepClone(cell);
  }

  const remainingSpace =
    expectedAksharas != null ? Math.max(0, expectedAksharas - nonRestDur) : null;

  const out: ScoreUnit[] = [];
  let distributedRestCount = 0;

  cell.forEach((unit) => {
    if (!isRestToken(unit.n)) {
      out.push(deepClone(unit));
      return;
    }

    if (remainingSpace != null && remainingSpace > EPS) {
      // Split remaining empty space across the rest markers in this cell
      const share =
        distributedRestCount === restIndices.length - 1
          ? remainingSpace -
            distributedRestCount * (remainingSpace / restIndices.length)
          : remainingSpace / restIndices.length;
      distributedRestCount += 1;
      // Snap share to nearest 1/8 akshara so commas stay clean
      const quantized = Math.max(0.125, Math.round(share * 8) / 8);
      const commas = expandDurationToCommas(quantized);
      if (unit.syl && commas.length > 0) {
        commas[0].syl = unit.syl;
      }
      out.push(...commas);
    } else {
      out.push({ n: ',', u: unit.u, oct: '', syl: unit.syl });
    }
  });

  return out;
}

/**
 * Flattens a block's cells into a linear stream of Free Text units
 * (only SRGMPDN and `,`, with any `$\times$` rest tokens expanded into commas
 * filling the cell's empty space).
 */
export function flattenBlockForFreeText(
  block: ScoreBlock,
  pattern: number[] | null,
): ScoreUnit[] {
  const units: ScoreUnit[] = [];
  block.cells.forEach((cell, ci) => {
    const expected = block.close_bar !== false && pattern ? (pattern[ci] ?? null) : null;
    const expanded = expandRestsInCell(cell, expected);
    for (const u of expanded) {
      const cleaned = sanitizeFreeTextNote(u.n);
      units.push({
        n: cleaned,
        u: u.u,
        oct: cleaned === ',' ? '' : u.oct,
        syl: u.syl,
      });
    }
  });
  return units;
}

/**
 * Normalizes a character for Free Text swara input:
 * only `S R G M P D N` (case-insensitive) and `,` are accepted.
 */
export function sanitizeFreeTextNote(raw: string): string {
  const ch = raw.trim().toUpperCase();
  if (ch.length === 1 && VALID_SWARAS.has(ch)) return ch;
  return ',';
}

export function isAcceptedFreeTextChar(ch: string): boolean {
  if (ch === ',') return true;
  return ch.length === 1 && VALID_SWARAS.has(ch.toUpperCase());
}

export interface SnappedUnit {
  unit: ScoreUnit;
  /** Index in the flat unit stream (0..units.length - 1) */
  flatIndex: number;
  /** Cumulative start time (aksharas from start of āvarta) */
  start: number;
  /** Cumulative end time */
  end: number;
  /** True if this unit crosses a tāla cell boundary */
  straddlesBoundary: boolean;
}

export interface SnappedCell {
  cellIndex: number;
  expected: number | null;
  units: SnappedUnit[];
  duration: number;
  /** True if cell duration == expected AND no unit straddles into or out of this cell */
  conformant: boolean;
  reason?: string;
}

export interface GridSnapResult {
  cells: SnappedCell[];
  /** Units that spill past the full āvarta cycle total */
  overflow: SnappedUnit[];
  totalDuration: number;
  expectedCycleDuration: number | null;
  /** True when cycle total matches AND every cell conforms with zero straddles/overflow */
  canSnapCleanly: boolean;
  /** True when cycle total matches expected (ignoring bridge lines) */
  cycleConformant: boolean;
  /** Canonical ScoreCell[] ready to store in block.cells */
  toScoreCells: () => ScoreCell[];
}

/**
 * Snaps a flat stream of swara units onto a tāla's `cell_aksharas` grid using
 * cumulative beat intervals, detecting underfilled cells, overfilled cells,
 * boundary-straddling notes, and cycle overflow.
 */
export function snapUnitsToGrid(
  units: ScoreUnit[],
  pattern: number[] | null,
  options: { isBridge?: boolean } = {},
): GridSnapResult {
  const totalDuration = units.reduce((sum, u) => sum + unitDuration(u), 0);

  // No pattern or eduppu bridge line -> single freeform cell, always conformant
  if (options.isBridge || !pattern || pattern.length === 0) {
    let t = 0;
    const snappedUnits: SnappedUnit[] = units.map((unit, flatIndex) => {
      const dur = unitDuration(unit);
      const item: SnappedUnit = {
        unit,
        flatIndex,
        start: t,
        end: t + dur,
        straddlesBoundary: false,
      };
      t += dur;
      return item;
    });
    const singleCell: SnappedCell = {
      cellIndex: 0,
      expected: null,
      units: snappedUnits,
      duration: totalDuration,
      conformant: true,
    };
    return {
      cells: [singleCell],
      overflow: [],
      totalDuration,
      expectedCycleDuration: null,
      canSnapCleanly: true,
      cycleConformant: true,
      toScoreCells: () => [units.length > 0 ? deepClone(units) : [{ n: ',', u: 0, oct: '', syl: '' }]],
    };
  }

  // Compute cumulative cell boundaries [B_0, B_1, ..., B_k]
  const boundaries: number[] = [0];
  for (const ak of pattern) {
    boundaries.push(boundaries[boundaries.length - 1] + ak);
  }
  const cycleTotal = boundaries[boundaries.length - 1];

  const buckets: SnappedUnit[][] = pattern.map(() => []);
  const overflow: SnappedUnit[] = [];
  const bleedIntoCell: boolean[] = pattern.map(() => false);

  let t = 0;
  units.forEach((unit, flatIndex) => {
    const dur = unitDuration(unit);
    const start = t;
    const end = t + dur;
    t = end;

    if (start >= cycleTotal - EPS) {
      overflow.push({ unit, flatIndex, start, end, straddlesBoundary: false });
      return;
    }

    // Find which cell `start` falls into: boundaries[ci] <= start < boundaries[ci+1]
    let ci = 0;
    while (ci < pattern.length - 1 && start >= boundaries[ci + 1] - EPS) {
      ci += 1;
    }

    const cellEnd = boundaries[ci + 1];
    const straddles = end > cellEnd + EPS;
    buckets[ci].push({ unit, flatIndex, start, end, straddlesBoundary: straddles });

    if (straddles) {
      // Mark every subsequent cell that this straddling note bleeds into
      for (let nextCi = ci + 1; nextCi < pattern.length; nextCi++) {
        if (end > boundaries[nextCi] + EPS) {
          bleedIntoCell[nextCi] = true;
        }
      }
    }
  });

  const cells: SnappedCell[] = pattern.map((expected, ci) => {
    const cellUnits = buckets[ci];
    const duration = cellUnits.reduce((sum, su) => sum + unitDuration(su.unit), 0);
    const hasStraddle = cellUnits.some((su) => su.straddlesBoundary);
    const hasBleedIn = bleedIntoCell[ci];
    const sumMatches = Math.abs(duration - expected) <= EPS;
    const conformant = sumMatches && !hasStraddle && !hasBleedIn;

    let reason: string | undefined;
    if (hasStraddle) {
      reason = `Note crosses cell boundary (${formatNum(duration)}/${formatNum(expected)})`;
    } else if (hasBleedIn) {
      reason = `Previous cell bleeds into cell ${ci + 1}`;
    } else if (!sumMatches) {
      reason = `${formatNum(duration)} / ${formatNum(expected)} aksharas`;
    }

    return {
      cellIndex: ci,
      expected,
      units: cellUnits,
      duration,
      conformant,
      reason,
    };
  });

  const cycleConformant = Math.abs(totalDuration - cycleTotal) <= EPS;
  const canSnapCleanly =
    cycleConformant && overflow.length === 0 && cells.every((c) => c.conformant);

  return {
    cells,
    overflow,
    totalDuration,
    expectedCycleDuration: cycleTotal,
    canSnapCleanly,
    cycleConformant,
    toScoreCells: () => {
      if (units.length === 0) {
        return [];
      }
      const scoreCells: ScoreCell[] = [];
      for (const c of cells) {
        if (c.units.length > 0) {
          scoreCells.push(c.units.map((su) => deepClone(su.unit)));
        }
      }
      if (overflow.length > 0) {
        scoreCells.push(overflow.map((su) => deepClone(su.unit)));
      }
      return scoreCells;
    },
  };
}

export function formatNum(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/**
 * Resolves the underline level (speed) that newly typed notes should inherit
 * at `[selStart, selEnd)`, matching Google Docs / Word rich-text behavior:
 *
 * 1. Replacing a selection inherits the first replaced note's underline level.
 * 2. Typing immediately after deleting a note at this caret position inherits
 *    that deleted note's underline level.
 * 3. Otherwise, inherits the note immediately to the left of the caret (or
 *    the note at index 0 when the caret is at the very start of the line).
 */
export function resolveInheritedUnderline(
  units: ScoreUnit[],
  selStart: number,
  selEnd: number,
  pendingDeletedUnderline: UnderlineLevel | null = null,
): UnderlineLevel {
  if (selEnd > selStart && units[selStart]) {
    return units[selStart].u;
  }
  if (pendingDeletedUnderline !== null) {
    return pendingDeletedUnderline;
  }
  if (selStart > 0 && units[selStart - 1]) {
    return units[selStart - 1].u;
  }
  if (selStart === 0 && units[0]) {
    return units[0].u;
  }
  return 0;
}

/**
 * Adjusts underline level on units in [start, end) by `delta` (+1 or -1),
 * clamped to 0..3.
 */
export function adjustUnderlinesInRange(
  units: ScoreUnit[],
  start: number,
  end: number,
  delta: 1 | -1,
): ScoreUnit[] {
  const next = deepClone(units);
  for (let i = Math.max(0, start); i < Math.min(next.length, end); i++) {
    const clamped = Math.max(0, Math.min(3, next[i].u + delta)) as UnderlineLevel;
    next[i].u = clamped;
  }
  return next;
}

export function setUnderlineInRange(
  units: ScoreUnit[],
  start: number,
  end: number,
  level: UnderlineLevel,
): ScoreUnit[] {
  const next = deepClone(units);
  for (let i = Math.max(0, start); i < Math.min(next.length, end); i++) {
    next[i].u = level;
  }
  return next;
}

/**
 * Sets octave dot (`.` mandra, `''` madhya, `'` tāra) on swaras in [start, end).
 * Commas `,` never take octave dots and remain `''`.
 */
export function setOctaveInRange(
  units: ScoreUnit[],
  start: number,
  end: number,
  oct: OctaveMark,
): ScoreUnit[] {
  const next = deepClone(units);
  for (let i = Math.max(0, start); i < Math.min(next.length, end); i++) {
    if (next[i].n !== ',') {
      next[i].oct = oct;
    }
  }
  return next;
}

/**
 * Builds the plain-text sahitya representation for a block.
 */
export function getBlockSahityaText(block: ScoreBlock): string {
  if (typeof block.sahitya_text === 'string') return block.sahitya_text;
  const syls: string[] = [];
  for (const cell of block.cells) {
    for (const u of cell) {
      if (u.syl.trim()) syls.push(u.syl.trim());
    }
  }
  return syls.join(' ');
}

/**
 * Distributes whitespace-separated plain-text sahitya tokens across non-comma swara units
 * so Full Score View and LaTeX export reflect edits made in Free Text Mode.
 */
export function applySahityaTextToCells(cells: ScoreCell[], text: string): ScoreCell[] {
  const tokens = text.trim() ? text.trim().split(/\s+/) : [];
  const next = deepClone(cells);
  let ti = 0;

  for (const cell of next) {
    for (const unit of cell) {
      if (unit.n !== ',' && !isRestToken(unit.n)) {
        unit.syl = tokens[ti] ?? '';
        ti += 1;
      } else {
        unit.syl = '';
      }
    }
  }

  return next;
}

export { DUR };
