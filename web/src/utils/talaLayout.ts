/**
 * Smart line-layout engine for Carnatic tāḷas.
 *
 * Determines:
 * 1. How many āvartas (cycles) fit comfortably on one notation line for short
 *    tāḷas (e.g. Tiśra/Caturaśra Ēka -> 4/line, Rūpaka/Chāpu -> 2/line).
 * 2. How to split very long āvartas (e.g. 2-kaḷai Dhruva = 28 aksharas,
 *    Miśra Dhruva = 23, Saṅkīrṇa Dhruva = 29) across balanced visual sub-rows
 *    at clean cell boundaries without shrinking the font to unreadable sizes.
 */

export const MAX_COMFORTABLE_ROW_AKSHARAS = 18;

export interface RowSlice {
  /** Inclusive start cell index in the line's cell list */
  startCell: number;
  /** Exclusive end cell index in the line's cell list */
  endCell: number;
  /** Expected aksharas in this visual sub-row */
  aksharas: number;
}

export interface TalaLineLayout {
  /** Single-āvarta cell pattern (e.g. [2, 4] for Rūpaka) */
  cyclePattern: number[];
  /** Expected aksharas in a single āvarta */
  cycleAksharas: number;
  /** Effective number of cycles per line (1, 2, 3, or 4) */
  cyclesPerLine: number;
  /** True when `cyclesPerLine` came from the automatic heuristic */
  isAuto: boolean;
  /** Repeated cell pattern for one full line (`cyclesPerLine` copies of `cyclePattern`) */
  linePattern: number[];
  /** Total expected aksharas in one full line */
  lineAksharas: number;
  /**
   * Visual sub-rows for rendering one line cleanly.
   * - For normal & multi-cycle lines: 1 row covering all `linePattern.length` cells.
   * - For long single cycles (>18 aksharas): 2+ balanced sub-rows splitting at cell boundaries.
   */
  rows: RowSlice[];
  /** Short human-readable description shown in the Tāḷa / Grid UI */
  summary: string;
}

/**
 * Smart default cycles-per-line based on single-āvarta akshara count:
 * - <= 4 aksharas (e.g. Tiśra Ēka 3, Caturaśra Ēka 4): 4 cycles/line (12–16 aksharas)
 * - 5..7 aksharas (e.g. Khaṇḍa Chāpu 5, Rūpaka 6, Miśra Chāpu 7): 2 cycles/line (10–14 aksharas)
 * - >= 8 aksharas (Ādi 8/16, Jhampe 10, Aṭa 14, Dhruva 14/23/28): 1 cycle/line
 */
export function defaultCyclesPerLine(cycleAksharas: number): number {
  if (cycleAksharas <= 0) return 1;
  if (cycleAksharas <= 4) return 4;
  if (cycleAksharas <= 7) return 2;
  return 1;
}

/**
 * Partitions a sequence of cell durations into the minimum number of balanced
 * visual rows such that each row stays <= `maxRowAksharas` (whenever individual
 * cells are <= `maxRowAksharas`), minimizing max-minus-min row imbalance.
 */
export function splitCellsIntoBalancedRows(
  pattern: number[],
  maxRowAksharas = MAX_COMFORTABLE_ROW_AKSHARAS,
): RowSlice[] {
  const n = pattern.length;
  if (n === 0) return [];

  const prefix: number[] = [0];
  for (const w of pattern) {
    prefix.push(prefix[prefix.length - 1] + w);
  }
  const total = prefix[n];

  if (total <= maxRowAksharas || n === 1) {
    return [{ startCell: 0, endCell: n, aksharas: total }];
  }

  // Find minimum row count k (from 2..n) that admits a valid split <= maxRowAksharas
  const effectiveCap = Math.max(maxRowAksharas, ...pattern);
  let minRows = 1;
  let curSum = 0;
  for (const w of pattern) {
    if (curSum + w > effectiveCap + 1e-6 && curSum > 0) {
      minRows += 1;
      curSum = w;
    } else {
      curSum += w;
    }
  }

  // Exact DP over k = minRows rows to minimize sum of squared deviations from ideal (total / k)
  // while respecting `rowSum <= effectiveCap`.
  const ideal = total / minRows;
  const INF = Number.POSITIVE_INFINITY;
  const dp: number[][] = Array.from({ length: minRows + 1 }, () => Array(n + 1).fill(INF));
  const prev: number[][] = Array.from({ length: minRows + 1 }, () => Array(n + 1).fill(-1));
  dp[0][0] = 0;

  for (let r = 1; r <= minRows; r++) {
    for (let end = r; end <= n; end++) {
      for (let start = r - 1; start < end; start++) {
        if (dp[r - 1][start] === INF) continue;
        const rowSum = prefix[end] - prefix[start];
        if (rowSum > effectiveCap + 1e-6) continue;
        const cost = dp[r - 1][start] + (rowSum - ideal) ** 2;
        if (cost < dp[r][end]) {
          dp[r][end] = cost;
          prev[r][end] = start;
        }
      }
    }
  }

  // Reconstruct balanced slices
  const slices: RowSlice[] = [];
  let idx = n;
  for (let r = minRows; r >= 1; r--) {
    const start = prev[r][idx];
    if (start < 0) {
      // Fallback greedy if somehow no exact DP path
      return greedySplit(pattern, effectiveCap);
    }
    slices.push({
      startCell: start,
      endCell: idx,
      aksharas: prefix[idx] - prefix[start],
    });
    idx = start;
  }

  return slices.reverse();
}

function greedySplit(pattern: number[], cap: number): RowSlice[] {
  const rows: RowSlice[] = [];
  let start = 0;
  let sum = 0;
  for (let i = 0; i < pattern.length; i++) {
    if (sum + pattern[i] > cap + 1e-6 && i > start) {
      rows.push({ startCell: start, endCell: i, aksharas: sum });
      start = i;
      sum = pattern[i];
    } else {
      sum += pattern[i];
    }
  }
  if (start < pattern.length) {
    rows.push({ startCell: start, endCell: pattern.length, aksharas: sum });
  }
  return rows;
}

/**
 * Computes the complete line layout for a score's `cell_aksharas` and optional
 * `cycles_per_line` override.
 */
export function computeTalaLayout(
  cyclePattern: number[] | null | undefined,
  overrideCyclesPerLine?: number | null,
): TalaLineLayout {
  const cleanPattern =
    Array.isArray(cyclePattern) && cyclePattern.length > 0 ? cyclePattern : [];
  const cycleAksharas = cleanPattern.reduce((a, b) => a + b, 0);

  if (cleanPattern.length === 0 || cycleAksharas <= 0) {
    return {
      cyclePattern: [],
      cycleAksharas: 0,
      cyclesPerLine: 1,
      isAuto: overrideCyclesPerLine == null,
      linePattern: [],
      lineAksharas: 0,
      rows: [],
      summary: 'No tāḷa grid set',
    };
  }

  const isAuto = overrideCyclesPerLine == null || overrideCyclesPerLine <= 0;
  const cyclesPerLine = isAuto
    ? defaultCyclesPerLine(cycleAksharas)
    : Math.max(1, Math.min(8, Math.round(overrideCyclesPerLine)));

  const linePattern: number[] = [];
  for (let c = 0; c < cyclesPerLine; c++) {
    linePattern.push(...cleanPattern);
  }
  const lineAksharas = cycleAksharas * cyclesPerLine;

  // Split long single-cycle tāḷas (>18 aksharas, e.g. Dhruva) across balanced visual sub-rows;
  // when the user explicitly selects multiple cycles/line, honor that wrapping choice directly.
  const rows =
    cyclesPerLine === 1 && lineAksharas > MAX_COMFORTABLE_ROW_AKSHARAS
      ? splitCellsIntoBalancedRows(linePattern, MAX_COMFORTABLE_ROW_AKSHARAS)
      : [{ startCell: 0, endCell: linePattern.length, aksharas: lineAksharas }];

  let summary: string;
  if (cyclesPerLine > 1 && rows.length === 1) {
    summary = `${cyclesPerLine} cycles / line (${lineAksharas} aksharas)`;
  } else if (rows.length > 1) {
    const rowCounts = rows.map((r) => r.aksharas).join(' + ');
    summary =
      cyclesPerLine > 1
        ? `${cyclesPerLine} cycles / line, wrapped (${rowCounts})`
        : `1 cycle split across ${rows.length} rows (${rowCounts} aksharas)`;
  } else {
    summary = `1 cycle / line (${cycleAksharas} aksharas)`;
  }

  return {
    cyclePattern: cleanPattern,
    cycleAksharas,
    cyclesPerLine,
    isAuto,
    linePattern,
    lineAksharas,
    rows,
    summary,
  };
}

/**
 * Returns true if the boundary immediately BEFORE `cellIndex` is an āvarta
 * (cycle) boundary (renders double bar `‖` instead of single pipe `|`).
 */
export function isCycleBoundaryBefore(cellIndex: number, cycleCellCount: number): boolean {
  if (cycleCellCount <= 0 || cellIndex <= 0) return false;
  return cellIndex % cycleCellCount === 0;
}

/**
 * Computes visual row slices for an actual rendered `cells` array of arbitrary length
 * (e.g. a 4-cycle Rūpaka saṅgati wrapping across 2 visual rows of 2 cycles each,
 * or a 2-cycle Dhruva saṅgati splitting into 4 balanced visual sub-rows).
 *
 * `layout.cyclesPerLine` / `layout.rows` governs visual wrapping ONLY — never
 * caps how many āvartanas a single saṅgati can contain.
 */
export function getVisualRowSlicesForCells(
  cellCount: number,
  layout: TalaLineLayout,
): Array<{ startCell: number; endCell: number }> {
  if (cellCount <= 0) return [];
  const lineCellCount = layout.linePattern.length;
  if (lineCellCount <= 0 || layout.rows.length === 0) {
    return [{ startCell: 0, endCell: cellCount }];
  }

  const out: Array<{ startCell: number; endCell: number }> = [];
  for (let offset = 0; offset < cellCount; offset += lineCellCount) {
    for (const r of layout.rows) {
      const start = offset + r.startCell;
      if (start >= cellCount) break;
      const end = Math.min(offset + r.endCell, cellCount);
      out.push({ startCell: start, endCell: end });
    }
  }
  return out;
}
