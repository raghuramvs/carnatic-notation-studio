import { describe, expect, it } from 'vitest';
import {
  computeTalaLayout,
  defaultCyclesPerLine,
  getVisualRowSlicesForCells,
  isCycleBoundaryBefore,
  splitCellsIntoBalancedRows,
} from './talaLayout';

describe('talaLayout — smart cycles-per-line & long-cycle splitting', () => {
  it('chooses 4 cycles/line for very short cycles (3–4 aksharas)', () => {
    expect(defaultCyclesPerLine(3)).toBe(4);
    expect(defaultCyclesPerLine(4)).toBe(4);

    const tisraEka = computeTalaLayout([1, 1, 1]);
    expect(tisraEka.cyclesPerLine).toBe(4);
    expect(tisraEka.lineAksharas).toBe(12);
    expect(tisraEka.linePattern).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(tisraEka.rows.length).toBe(1);
  });

  it('chooses 2 cycles/line for short cycles (Rūpaka 6, Khaṇḍa Chāpu 5, Miśra Chāpu 7)', () => {
    const rupaka = computeTalaLayout([2, 4]);
    expect(rupaka.cyclesPerLine).toBe(2);
    expect(rupaka.lineAksharas).toBe(12);
    expect(rupaka.linePattern).toEqual([2, 4, 2, 4]);
    expect(rupaka.rows.length).toBe(1);
    expect(isCycleBoundaryBefore(2, 2)).toBe(true);
    expect(isCycleBoundaryBefore(1, 2)).toBe(false);

    const misraChapu = computeTalaLayout([3, 2, 2]);
    expect(misraChapu.cyclesPerLine).toBe(2);
    expect(misraChapu.lineAksharas).toBe(14);
    expect(misraChapu.rows.length).toBe(1);
  });

  it('keeps standard medium cycles (8–18 aksharas) as 1 cycle/line', () => {
    const adi1k = computeTalaLayout([4, 2, 2]);
    expect(adi1k.cyclesPerLine).toBe(1);
    expect(adi1k.rows.length).toBe(1);

    const adi2k = computeTalaLayout([2, 2, 2, 2, 2, 2, 2, 2]);
    expect(adi2k.cyclesPerLine).toBe(1);
    expect(adi2k.rows.length).toBe(1);

    const khandaTriputa2k = computeTalaLayout([2, 2, 2, 2, 2, 2, 2, 2, 2]);
    expect(khandaTriputa2k.cyclesPerLine).toBe(1);
    expect(khandaTriputa2k.rows.length).toBe(1);
  });

  it('splits long Dhruva tāḷas cleanly into balanced visual sub-rows', () => {
    // Caturaśra Dhruva 2-kaḷai: 14 cells of 2 = 28 aksharas -> 14 + 14
    const dhruva2k = computeTalaLayout(Array(14).fill(2));
    expect(dhruva2k.cyclesPerLine).toBe(1);
    expect(dhruva2k.rows).toEqual([
      { startCell: 0, endCell: 7, aksharas: 14 },
      { startCell: 7, endCell: 14, aksharas: 14 },
    ]);

    // Caturaśra Dhruva 2-kaḷai anga-level: [8, 4, 8, 8] = 28 -> [8, 4] (12) + [8, 8] (16)
    const dhruvaAnga = splitCellsIntoBalancedRows([8, 4, 8, 8]);
    expect(dhruvaAnga).toEqual([
      { startCell: 0, endCell: 2, aksharas: 12 },
      { startCell: 2, endCell: 4, aksharas: 16 },
    ]);

    // Miśra Dhruva: [7, 2, 7, 7] = 23 -> [7, 2] (9) + [7, 7] (14)
    const misraDhruva = computeTalaLayout([7, 2, 7, 7]);
    expect(misraDhruva.rows).toEqual([
      { startCell: 0, endCell: 2, aksharas: 9 },
      { startCell: 2, endCell: 4, aksharas: 14 },
    ]);
  });

  it('respects explicit cycles_per_line overrides', () => {
    // Force 1 cycle/line on Rūpaka
    const rupaka1 = computeTalaLayout([2, 4], 1);
    expect(rupaka1.isAuto).toBe(false);
    expect(rupaka1.cyclesPerLine).toBe(1);
    expect(rupaka1.linePattern).toEqual([2, 4]);

    // Force 2 cycles/line on Ādi 1-kaḷai (8 -> 16 aksharas)
    const adiTwo = computeTalaLayout([4, 2, 2], 2);
    expect(adiTwo.cyclesPerLine).toBe(2);
    expect(adiTwo.lineAksharas).toBe(16);
    expect(adiTwo.rows.length).toBe(1);
  });

  it('wraps multi-avartana sangatis cleanly according to cycles_per_line without capping length', () => {
    // 4-cycle Rūpaka saṅgati (8 cells) rendered at auto 2 cycles/line -> 2 visual rows of 2 cycles
    const rupakaAuto = computeTalaLayout([2, 4]);
    expect(getVisualRowSlicesForCells(8, rupakaAuto)).toEqual([
      { startCell: 0, endCell: 4 },
      { startCell: 4, endCell: 8 },
    ]);

    // Same 4-cycle Rūpaka saṅgati rendered at 1 cycle/line -> 4 visual rows of 1 cycle
    const rupakaOne = computeTalaLayout([2, 4], 1);
    expect(getVisualRowSlicesForCells(8, rupakaOne)).toEqual([
      { startCell: 0, endCell: 2 },
      { startCell: 2, endCell: 4 },
      { startCell: 4, endCell: 6 },
      { startCell: 6, endCell: 8 },
    ]);

    // Same 4-cycle Rūpaka saṅgati rendered at explicit 4 cycles/line -> 1 visual row
    const rupakaFour = computeTalaLayout([2, 4], 4);
    expect(getVisualRowSlicesForCells(8, rupakaFour)).toEqual([{ startCell: 0, endCell: 8 }]);

    // 2-cycle Miśra Dhruva saṅgati (8 cells = 2 cycles × 4 cells) -> 4 balanced sub-rows
    const dhruva = computeTalaLayout([7, 2, 7, 7]);
    expect(getVisualRowSlicesForCells(8, dhruva)).toEqual([
      { startCell: 0, endCell: 2 },
      { startCell: 2, endCell: 4 },
      { startCell: 4, endCell: 6 },
      { startCell: 6, endCell: 8 },
    ]);
  });
});
