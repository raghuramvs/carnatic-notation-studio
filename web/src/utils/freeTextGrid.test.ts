import { describe, expect, it } from 'vitest';
import { SAMPLE_SCORE } from '../data/sampleScore';
import type { SangatiBlock, ScoreUnit } from '../types/score';
import {
  adjustUnderlinesInRange,
  applySahityaTextToCells,
  expandRestsInCell,
  flattenBlockForFreeText,
  resolveInheritedUnderline,
  setOctaveInRange,
  setSubscriptInRange,
  snapUnitsToGrid,
  splitOrJoinUnderlineRange,
  toggleUnderlineBreakAt,
} from './freeTextGrid';

function makeUnits(str: string, u: 0 | 1 | 2 | 3 = 0): ScoreUnit[] {
  return str
    .replace(/\s+/g, '')
    .split('')
    .map((n) => ({ n: n.toUpperCase(), u, oct: '', syl: '' }));
}

describe('freeTextGrid — rest expansion', () => {
  it('replaces rest x with commas matching empty space in the cell', () => {
    // 2-akshara cell with single $\times$ -> 2 plain commas
    const c0 = expandRestsInCell([{ n: '$\\times$', u: 0, oct: '', syl: '' }], 2);
    expect(c0.map((u) => [u.n, u.u])).toEqual([
      [',', 0],
      [',', 0],
    ]);

    // 2-akshara cell with $\times$ + half-beat S' + half-beat , -> 1 plain comma + S' ,
    const c2 = expandRestsInCell(
      [
        { n: '$\\times$', u: 0, oct: '', syl: '' },
        { n: 'S', u: 1, oct: "'", syl: 'sa' },
        { n: ',', u: 1, oct: '', syl: '' },
      ],
      2,
    );
    expect(c2.map((u) => [u.n, u.u])).toEqual([
      [',', 0],
      ['S', 1],
      [',', 1],
    ]);
  });

  it('expands sampleScore block 1 so all 9 cells snap cleanly to [2]*9', () => {
    const pattern = SAMPLE_SCORE.cell_aksharas as number[];
    const flat = flattenBlockForFreeText(SAMPLE_SCORE.blocks[0] as SangatiBlock, pattern);
    const snap = snapUnitsToGrid(flat, pattern);

    expect(snap.canSnapCleanly).toBe(true);
    expect(snap.cycleConformant).toBe(true);
    expect(snap.totalDuration).toBe(18);
    expect(snap.cells.every((c) => c.conformant)).toBe(true);
    expect(flat.some((u) => u.n.includes('times'))).toBe(false);
  });
});

describe('freeTextGrid — snap to grid & conformance', () => {
  it('snaps uniform and unequal chapu patterns cleanly', () => {
    const chapu = snapUnitsToGrid(makeUnits('SRGMPDN', 0), [3, 2, 2]);
    expect(chapu.canSnapCleanly).toBe(true);
    expect(chapu.toScoreCells().map((c) => c.map((u) => u.n).join(''))).toEqual([
      'SRG',
      'MP',
      'DN',
    ]);
  });

  it('detects boundary-straddling notes and flags nonconformant cells', () => {
    // Pattern [2, 2]: Cell 0 gets S(1), R(0.5), G(1) -> G straddles boundary 2.0!
    const units: ScoreUnit[] = [
      { n: 'S', u: 0, oct: '', syl: '' },
      { n: 'R', u: 1, oct: '', syl: '' },
      { n: 'G', u: 0, oct: '', syl: '' },
      { n: 'M', u: 1, oct: '', syl: '' },
      { n: 'P', u: 0, oct: '', syl: '' },
    ];
    const snap = snapUnitsToGrid(units, [2, 2]);
    expect(snap.cycleConformant).toBe(true); // total is 4
    expect(snap.canSnapCleanly).toBe(false); // cannot snap because G straddles 2.0!
    expect(snap.cells[0].conformant).toBe(false);
    expect(snap.cells[0].units[2].straddlesBoundary).toBe(true);
    expect(snap.cells[1].conformant).toBe(false);
  });

  it('highlights underfilled cycles and automatically opens new cycles without overflow', () => {
    const short = snapUnitsToGrid(makeUnits('SRG', 0), [2, 2], { cyclesPerLine: 1 });
    expect(short.cycleConformant).toBe(false);
    expect(short.canSnapCleanly).toBe(false);
    expect(short.cells[0].conformant).toBe(true);
    expect(short.cells[1].conformant).toBe(false);

    // 5th beat opens cycle 2 cleanly (no red overflow bucket!) and flags cycle 2 as incomplete
    const nextCycle = snapUnitsToGrid(makeUnits('SRGMP', 0), [2, 2], { cyclesPerLine: 1 });
    expect(nextCycle.overflow.length).toBe(0);
    expect(nextCycle.activeCycles).toBe(2);
    expect(nextCycle.cycleConformant).toBe(false);
    expect(nextCycle.cells[0].conformant).toBe(true);
    expect(nextCycle.cells[1].conformant).toBe(true);
    expect(nextCycle.cells[2].units[0].unit.n).toBe('P');
    expect(nextCycle.cells[2].conformant).toBe(false);
    expect(nextCycle.cells[3].conformant).toBe(false);
  });

  it('supports repeated underlining and octave dots on highlighted ranges', () => {
    let units = makeUnits('S,RG', 0);
    units = adjustUnderlinesInRange(units, 2, 4, 1);
    units = adjustUnderlinesInRange(units, 2, 4, 1);
    expect(units.map((u) => u.u)).toEqual([0, 0, 2, 2]);

    // Octave dot skips commas automatically
    units = setOctaveInRange(units, 0, 3, "'");
    expect(units.map((u) => u.oct)).toEqual(["'", '', "'", '']);
  });

  it('maps plain-text sahitya words onto non-comma swaras', () => {
    const cells = [[...makeUnits('S,R', 0)], [...makeUnits('GM', 0)]];
    const applied = applySahityaTextToCells(cells, 'sa rī ga ma');
    expect(applied[0].map((u) => u.syl)).toEqual(['sa', '', 'rī']);
    expect(applied[1].map((u) => u.syl)).toEqual(['ga', 'ma']);
  });

  it('inherits underline level on insert/replace/delete just like Google Docs or Word', () => {
    // S(0) ,(0) [N(1) D(1) P(1)] M(0)
    const units: ScoreUnit[] = [
      { n: 'S', u: 0, oct: '', syl: '' },
      { n: ',', u: 0, oct: '', syl: '' },
      { n: 'N', u: 1, oct: '', syl: '' },
      { n: 'D', u: 1, oct: '', syl: '' },
      { n: 'P', u: 1, oct: '', syl: '' },
      { n: 'M', u: 0, oct: '', syl: '' },
    ];

    // Inside underlined run (between N and D) -> inherits 1
    expect(resolveInheritedUnderline(units, 3, 3, null)).toBe(1);
    // At end of underlined run (after P) -> inherits 1
    expect(resolveInheritedUnderline(units, 5, 5, null)).toBe(1);
    // Replacing highlighted underlined span [N, D) -> inherits 1
    expect(resolveInheritedUnderline(units, 2, 4, null)).toBe(1);
    // After deleting N (caret now at index 2, right after comma u=0) -> remembers deleted u=1
    const afterDeleteN = [...units.slice(0, 2), ...units.slice(3)];
    expect(resolveInheritedUnderline(afterDeleteN, 2, 2, 1)).toBe(1);
    // Empty line with no pending deleted underline -> defaults to 0
    expect(resolveInheritedUnderline([], 0, 0, null)).toBe(0);
  });

  it('supports multi-cycle lines (e.g. 2 cycles of Rupaka [2, 4]) cleanly', () => {
    // 1 complete cycle (6 aksharas) -> snaps cleanly, cycle 2 cells are optional ghosts (not red)
    const oneCycle = snapUnitsToGrid(makeUnits('SRGMPD', 0), [2, 4]);
    expect(oneCycle.layout.cyclesPerLine).toBe(2);
    expect(oneCycle.activeCycles).toBe(1);
    expect(oneCycle.canSnapCleanly).toBe(true);
    expect(oneCycle.cells[2].isOptionalGhost).toBe(true);
    expect(oneCycle.cells[2].conformant).toBe(true);

    // 1.5 cycles (9 aksharas) -> cycle 1 clean, cycle 2 incomplete & nonconformant
    const partialSecond = snapUnitsToGrid(makeUnits('SRGMPDNSR', 0), [2, 4]);
    expect(partialSecond.activeCycles).toBe(2);
    expect(partialSecond.canSnapCleanly).toBe(false);
    expect(partialSecond.cells[0].conformant).toBe(true);
    expect(partialSecond.cells[1].conformant).toBe(true);
    expect(partialSecond.cells[2].conformant).toBe(true);
    expect(partialSecond.cells[3].conformant).toBe(false);

    // 2 complete cycles (12 aksharas) -> all 4 cells snap cleanly
    const twoCycles = snapUnitsToGrid(makeUnits('SRGMPDNSRGMP', 0), [2, 4]);
    expect(twoCycles.activeCycles).toBe(2);
    expect(twoCycles.canSnapCleanly).toBe(true);
    expect(twoCycles.toScoreCells().length).toBe(4);

    // 3 complete cycles (18 aksharas) in 2-cycle/line Rūpaka -> snaps cleanly, cycle 4 is optional ghost
    const threeCycles = snapUnitsToGrid(makeUnits('SRGMPDSRGMPDSRGMPD', 0), [2, 4]);
    expect(threeCycles.activeCycles).toBe(3);
    expect(threeCycles.overflow.length).toBe(0);
    expect(threeCycles.canSnapCleanly).toBe(true);
    expect(threeCycles.toScoreCells().length).toBe(6);
    expect(threeCycles.cells[6].isOptionalGhost).toBe(true);
    expect(threeCycles.cells[6].conformant).toBe(true);

    // 4 complete cycles (24 aksharas) in 2-cycle/line Rūpaka -> snaps cleanly into 8 cells (no overflow!)
    const fourCycles = snapUnitsToGrid(makeUnits('SRGMPDSRGMPDSRGMPDSRGMPD', 0), [2, 4]);
    expect(fourCycles.activeCycles).toBe(4);
    expect(fourCycles.overflow.length).toBe(0);
    expect(fourCycles.canSnapCleanly).toBe(true);
    expect(fourCycles.toScoreCells().length).toBe(8);
  });

  it('splits and joins underline subgroups inside fast passages cleanly', () => {
    // 4 contiguous single-underlined notes: [S R G M]
    const fast = makeUnits('SRGM', 1);

    // Toggle split at index 2 -> [S R] [G M]
    const split = toggleUnderlineBreakAt(fast, 2);
    expect(split[2].brk).toBe(true);
    expect(split[1].brk).toBeUndefined();

    // Toggling again rejoins -> [S R G M]
    const rejoined = toggleUnderlineBreakAt(split, 2);
    expect(rejoined[2].brk).toBeUndefined();

    // Highlighting middle pair [1, 3) isolates it: [S] [R G] [M]
    const isolated = splitOrJoinUnderlineRange(fast, 1, 3);
    expect(isolated[1].brk).toBe(true);
    expect(isolated[3].brk).toBe(true);

    // Highlighting across the splits [0, 4) joins them all back into one group
    const joinedAll = splitOrJoinUnderlineRange(isolated, 0, 4);
    expect(joinedAll.every((u) => !u.brk)).toBe(true);

    // Resetting underline to 0 clears any stale brk flag
    const cleared = adjustUnderlinesInRange(split, 0, 4, -1);
    expect(cleared.every((u) => u.u === 0 && !u.brk)).toBe(true);
  });

  it('sets, toggles off, and clears swarasthana subscripts while ignoring commas', () => {
    const units = makeUnits('ND,N');
    const subbed = setSubscriptInRange(units, 0, 3, '1');
    expect(subbed.map((u) => u.sub)).toEqual(['1', '1', undefined, undefined]);

    // Applying the same subscript again toggles it off
    const toggledOff = setSubscriptInRange(subbed, 0, 2, '1');
    expect(toggledOff.map((u) => u.sub)).toEqual([undefined, undefined, undefined, undefined]);

    // Switching to a different subscript updates without clearing first
    const switched = setSubscriptInRange(subbed, 0, 1, '3');
    expect(switched[0].sub).toBe('3');
    expect(switched[1].sub).toBe('1');

    // Empty string clears subscripts across range
    const cleared = setSubscriptInRange(switched, 0, 4, '');
    expect(cleared.every((u) => u.sub === undefined)).toBe(true);

    // flattenBlockForFreeText + snapUnitsToGrid round-trips subscripts faithfully
    const block: SangatiBlock = {
      number: '1',
      cells: [
        [
          { n: 'P', u: 0, oct: '', syl: 'pa' },
          { n: 'D', u: 0, oct: '', syl: 'da', sub: '1' },
          { n: 'N', u: 1, oct: '.', syl: 'ni', sub: '3' },
          { n: ',', u: 1, oct: '', syl: '', sub: '2' },
        ],
      ],
    };
    const flattened = flattenBlockForFreeText(block, [3]);
    expect(flattened.map((u) => u.sub)).toEqual([undefined, '1', '3', undefined]);
    const snappedCells = snapUnitsToGrid(flattened, [3]).toScoreCells();
    expect(snappedCells[0][1].sub).toBe('1');
    expect(snappedCells[0][2].sub).toBe('3');
  });
});
