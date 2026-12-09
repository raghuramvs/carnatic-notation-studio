import {
  DUR,
  VALID_SWARAS,
  type OctaveMark,
  type SangatiBlock,
  type ScoreCell,
  type ScoreUnit,
  type UnderlineLevel,
} from '../types/score';
import { deepClone, isRestToken, unitDuration } from './scoreMath';
import { computeTalaLayout, type TalaLineLayout } from './talaLayout';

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
  block: SangatiBlock,
  pattern: number[] | null,
): ScoreUnit[] {
  const units: ScoreUnit[] = [];
  block.cells.forEach((cell, ci) => {
    const expected =
      block.close_bar !== false && pattern && pattern.length > 0
        ? (pattern[ci % pattern.length] ?? null)
        : null;
    const expanded = expandRestsInCell(cell, expected);
    for (const u of expanded) {
      const cleaned = sanitizeFreeTextNote(u.n);
      const flatUnit: ScoreUnit = {
        n: cleaned,
        u: u.u,
        oct: cleaned === ',' ? '' : u.oct,
        syl: u.syl,
      };
      if (u.sub && cleaned !== ',') {
        flatUnit.sub = u.sub;
      }
      if (u.brk && u.u > 0) {
        flatUnit.brk = true;
      }
      units.push(flatUnit);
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
  /** 0-based cycle index within a multi-cycle line */
  cycleIndex: number;
  expected: number | null;
  units: SnappedUnit[];
  duration: number;
  /** True if cell duration == expected AND no unit straddles into or out of this cell */
  conformant: boolean;
  /**
   * True for empty cells in an unused trailing cycle of a multi-cycle line
   * when all preceding cycles are cleanly completed (rendered as subtle neutral
   * placeholders rather than red errors).
   */
  isOptionalGhost?: boolean;
  reason?: string;
}

export interface GridSnapResult {
  cells: SnappedCell[];
  /** Always empty for patterned grids since a saṅgati may span any number of āvartanas */
  overflow: SnappedUnit[];
  totalDuration: number;
  /** Expected aksharas for the currently active number of āvartanas (1, 2, 3, ...) */
  expectedCycleDuration: number | null;
  /** Rendering layout (cyclesPerLine visual wrapping, split rows, barlines) */
  layout: TalaLineLayout;
  /** Number of āvartanas (cycles) currently spanned by this saṅgati */
  activeCycles: number;
  /** True when cycle total matches an exact multiple of cycleAksharas AND every active cell conforms with zero straddles */
  canSnapCleanly: boolean;
  /** True when total duration equals an exact whole multiple (1, 2, 3, ...) of cycleAksharas */
  cycleConformant: boolean;
  /** Canonical ScoreCell[] ready to store in block.cells */
  toScoreCells: () => ScoreCell[];
}

/**
 * Snaps a flat stream of swara units onto an unbounded sequence of āvartanas
 * (cycles) of `cyclePattern`. A single saṅgati can span 1, 2, 3, 4, or any number
 * of āvartanas without overflowing; `cyclesPerLine` controls ONLY how those
 * cycles wrap visually across rows.
 */
export function snapUnitsToGrid(
  units: ScoreUnit[],
  cyclePattern: number[] | null,
  options: { isBridge?: boolean; cyclesPerLine?: number | null } = {},
): GridSnapResult {
  const totalDuration = units.reduce((sum, u) => sum + unitDuration(u), 0);
  const layout = computeTalaLayout(cyclePattern, options.cyclesPerLine);

  // No pattern or eduppu bridge line -> single freeform cell, always conformant
  if (options.isBridge || layout.cyclePattern.length === 0 || layout.cycleAksharas <= 0) {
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
      cycleIndex: 0,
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
      layout,
      activeCycles: 1,
      canSnapCleanly: true,
      cycleConformant: true,
      toScoreCells: () => (units.length > 0 ? [deepClone(units)] : []),
    };
  }

  const singleCyclePattern = layout.cyclePattern;
  const cycleCellCount = singleCyclePattern.length;
  const cycleTotal = layout.cycleAksharas;

  // How many āvartanas (cycles) this saṅgati currently occupies (unbounded: 1, 2, 3, 4, ...)
  const activeCycles =
    totalDuration <= EPS ? 1 : Math.max(1, Math.ceil((totalDuration - EPS) / cycleTotal));
  const activeExpectedDuration = activeCycles * cycleTotal;

  // Pad the rendered grid to a clean visual row multiple of `cyclesPerLine` so trailing
  // slots on the current row appear as subtle optional ghosts (never red errors).
  const displayCycles =
    Math.ceil(activeCycles / layout.cyclesPerLine) * layout.cyclesPerLine;

  const expandedPattern: number[] = [];
  for (let c = 0; c < displayCycles; c++) {
    expandedPattern.push(...singleCyclePattern);
  }

  // Compute cumulative cell boundaries [B_0, B_1, ..., B_k] across all displayed cycles
  const boundaries: number[] = [0];
  for (const ak of expandedPattern) {
    boundaries.push(boundaries[boundaries.length - 1] + ak);
  }

  const buckets: SnappedUnit[][] = expandedPattern.map(() => []);
  const overflow: SnappedUnit[] = [];
  const bleedIntoCell: boolean[] = expandedPattern.map(() => false);

  let t = 0;
  units.forEach((unit, flatIndex) => {
    const dur = unitDuration(unit);
    const start = t;
    const end = t + dur;
    t = end;

    let ci = 0;
    while (ci < expandedPattern.length - 1 && start >= boundaries[ci + 1] - EPS) {
      ci += 1;
    }

    const cellEnd = boundaries[ci + 1];
    const straddles = end > cellEnd + EPS;
    buckets[ci].push({ unit, flatIndex, start, end, straddlesBoundary: straddles });

    if (straddles) {
      for (let nextCi = ci + 1; nextCi < expandedPattern.length; nextCi++) {
        if (end > boundaries[nextCi] + EPS) {
          bleedIntoCell[nextCi] = true;
        }
      }
    }
  });

  const cells: SnappedCell[] = expandedPattern.map((expected, ci) => {
    const cycleIndex = Math.floor(ci / cycleCellCount);
    const cellUnits = buckets[ci];
    const duration = cellUnits.reduce((sum, su) => sum + unitDuration(su.unit), 0);
    const hasStraddle = cellUnits.some((su) => su.straddlesBoundary);
    const hasBleedIn = bleedIntoCell[ci];

    // Unused trailing cycle on the current visual row when user stopped cleanly at an earlier cycle
    const isOptionalGhost =
      totalDuration > EPS &&
      cycleIndex >= activeCycles &&
      cellUnits.length === 0 &&
      !hasBleedIn;

    const sumMatches = Math.abs(duration - expected) <= EPS;
    const conformant = isOptionalGhost ? true : sumMatches && !hasStraddle && !hasBleedIn;

    let reason: string | undefined;
    if (isOptionalGhost) {
      reason = `Optional cycle ${cycleIndex + 1} (${formatNum(expected)} aksharas)`;
    } else if (hasStraddle) {
      reason = `Note crosses cell boundary (${formatNum(duration)}/${formatNum(expected)})`;
    } else if (hasBleedIn) {
      reason = `Previous cell bleeds into cell ${ci + 1}`;
    } else if (!sumMatches) {
      reason = `${formatNum(duration)} / ${formatNum(expected)} aksharas`;
    }

    return {
      cellIndex: ci,
      cycleIndex,
      expected,
      units: cellUnits,
      duration,
      conformant,
      isOptionalGhost,
      reason,
    };
  });

  const cycleConformant =
    totalDuration > EPS && Math.abs(totalDuration - activeExpectedDuration) <= EPS;
  const canSnapCleanly =
    cycleConformant && overflow.length === 0 && cells.every((c) => c.conformant);

  return {
    cells,
    overflow,
    totalDuration,
    expectedCycleDuration: activeExpectedDuration,
    layout,
    activeCycles,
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
    if (clamped === 0) {
      delete next[i].brk;
    }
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
    if (level === 0) {
      delete next[i].brk;
    }
  }
  return next;
}

/**
 * Toggles an underline subgroup break immediately before `index`.
 * Valid when `units[index]` and `units[index - 1]` share the same non-zero underline level.
 */
export function toggleUnderlineBreakAt(units: ScoreUnit[], index: number): ScoreUnit[] {
  if (index <= 0 || index >= units.length) return units;
  const cur = units[index];
  const prev = units[index - 1];
  if (cur.u === 0 || prev.u !== cur.u) return units;

  const next = deepClone(units);
  if (next[index].brk) {
    delete next[index].brk;
  } else {
    next[index].brk = true;
  }
  return next;
}

/**
 * Splits or joins underline subgroups across a highlighted range `[start, end)`:
 * - If any internal break already exists within `(start, end)` between same-speed
 *   underlined notes, joins them by clearing those internal breaks.
 * - Otherwise, isolates `[start, end)` as its own distinct underlined subgroup by
 *   placing breaks at `start` and `end` wherever adjacent notes share the same speed.
 */
export function splitOrJoinUnderlineRange(
  units: ScoreUnit[],
  start: number,
  end: number,
): ScoreUnit[] {
  const s = Math.max(0, start);
  const e = Math.min(units.length, end);
  if (e <= s) return units;

  const next = deepClone(units);

  // Check if there are internal breaks to join inside (s, e)
  let hasInternalBreak = false;
  for (let i = s + 1; i < e; i++) {
    if (next[i].brk && next[i].u > 0 && next[i - 1].u === next[i].u) {
      hasInternalBreak = true;
      break;
    }
  }

  if (hasInternalBreak) {
    for (let i = s + 1; i < e; i++) {
      delete next[i].brk;
    }
    return next;
  }

  // Otherwise isolate [s, e) as its own subgroup
  if (s > 0 && next[s].u > 0 && next[s - 1].u === next[s].u) {
    next[s].brk = true;
  }
  if (e < next.length && next[e].u > 0 && next[e - 1].u === next[e].u) {
    next[e].brk = true;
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
 * Sets or toggles a swarasthāna subscript (`"1"`, `"2"`, `"3"`, or `""` to clear)
 * on swara notes in `[start, end)`. Commas `,` and rests never take subscripts.
 * When `sub` is non-empty and every swara in the range already carries that exact
 * subscript, clears it (toggle behavior).
 */
export function setSubscriptInRange(
  units: ScoreUnit[],
  start: number,
  end: number,
  sub: string,
): ScoreUnit[] {
  const next = deepClone(units);
  const s = Math.max(0, start);
  const e = Math.min(next.length, end);

  const swaraIndices: number[] = [];
  for (let i = s; i < e; i++) {
    if (next[i].n !== ',' && !isRestToken(next[i].n)) {
      swaraIndices.push(i);
    }
  }
  if (swaraIndices.length === 0) return next;

  const trimmed = sub.trim();
  const shouldClear =
    !trimmed || swaraIndices.every((idx) => (next[idx].sub ?? '') === trimmed);

  for (const idx of swaraIndices) {
    if (shouldClear) {
      delete next[idx].sub;
    } else {
      next[idx].sub = trimmed;
    }
  }
  return next;
}

/**
 * Builds the plain-text sahitya representation for a block.
 */
export function getBlockSahityaText(block: SangatiBlock): string {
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
