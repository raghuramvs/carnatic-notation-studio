import React from 'react';
import { DUR, type ScoreCell, type ScoreUnit } from '../types/score';
import { expandRestsInCell } from '../utils/freeTextGrid';
import {
  computeTalaLayout,
  getVisualRowSlicesForCells,
  isCycleBoundaryBefore,
} from '../utils/talaLayout';
import { formatSahityaForScript, type SahityaScript } from '../utils/transliteration';

interface TypesetRowProps {
  cells: ScoreCell[];
  /** Single-āvarta cell_aksharas pattern (used for rest expansion, cycle double bars, and long-cycle row splitting) */
  pattern?: number[] | null;
  /** Optional explicit cycles-per-line override */
  cyclesPerLine?: number;
  sahityaScript?: SahityaScript;
  closeBar?: boolean;
  trailingNote?: string;
  /** Width in px of a 1-akshara beat (default 34) */
  aksharaPx?: number;
  /** Compact inline preview vs full publication print view */
  variant?: 'inline' | 'sheet';
}

function groupByUnderline(cell: ScoreCell): ScoreUnit[][] {
  if (cell.length === 0) return [];
  const runs: ScoreUnit[][] = [];
  let current: ScoreUnit[] = [cell[0]];
  for (let i = 1; i < cell.length; i++) {
    if (cell[i].u === current[current.length - 1].u) {
      current.push(cell[i]);
    } else {
      runs.push(current);
      current = [cell[i]];
    }
  }
  runs.push(current);
  return runs;
}

function underlineDecoration(u: number): React.CSSProperties {
  if (u === 1) {
    return { borderBottom: '1.25px solid var(--swara-rule)' };
  }
  if (u === 2) {
    return {
      borderBottom: '3.5px double var(--swara-rule)',
    };
  }
  if (u >= 3) {
    return {
      borderBottom: '3.5px double var(--swara-rule)',
      boxShadow: '0 2.5px 0 0 var(--swara-rule)',
    };
  }
  return {};
}

export function TypesetRow({
  cells,
  pattern,
  cyclesPerLine,
  sahityaScript = 'iso',
  closeBar = true,
  trailingNote,
  aksharaPx = 34,
  variant = 'inline',
}: TypesetRowProps) {
  const isSheet = variant === 'sheet';
  const layout = computeTalaLayout(pattern, cyclesPerLine);
  const cycleCellCount = layout.cyclePattern.length;

  const renderedCells = cells.map((cell, ci) =>
    expandRestsInCell(
      cell,
      closeBar !== false && cycleCellCount > 0
        ? (layout.cyclePattern[ci % cycleCellCount] ?? null)
        : null,
    ),
  );

  const slices =
    closeBar !== false && renderedCells.length > 0
      ? getVisualRowSlicesForCells(renderedCells.length, layout)
      : [{ startCell: 0, endCell: renderedCells.length }];

  return (
    <div
      className={
        isSheet
          ? 'flex flex-col gap-2 py-1 overflow-x-auto'
          : 'flex flex-col gap-2 py-2.5 px-3 bg-[#F6F0E2] dark:bg-[#25221D] rounded-md border border-[#E4D9C2] dark:border-[#36312A] overflow-x-auto'
      }
    >
      {slices.map((slice, rowIdx) => {
        const isFirst = rowIdx === 0;
        const isLast = rowIdx === slices.length - 1;
        const rowCells = renderedCells.slice(slice.startCell, slice.endCell);
        const openIsDouble = isFirst || isCycleBoundaryBefore(slice.startCell, cycleCellCount);
        const endIsDouble = isLast
          ? closeBar !== false
          : isCycleBoundaryBefore(slice.endCell, cycleCellCount);

        return (
          <div key={rowIdx} className="flex flex-wrap items-start gap-y-2">
            <span className="text-[#8A7A5C] dark:text-[#9E9281] mr-1.5 font-serif text-base leading-[26px] select-none">
              {openIsDouble ? '‖' : '|'}
            </span>

            {rowCells.map((cell, localIdx) => {
              const globalIdx = slice.startCell + localIdx;
              const isCycleBar = localIdx > 0 && isCycleBoundaryBefore(globalIdx, cycleCellCount);
              const runs = groupByUnderline(cell);

              return (
                <React.Fragment key={globalIdx}>
                  {localIdx > 0 && (
                    <span
                      className={`font-serif text-base leading-[26px] select-none ${
                        isCycleBar
                          ? 'mx-2 font-semibold text-[#5B5044] dark:text-[#C6BCAE]'
                          : 'mx-1.5 text-[#8A7A5C] dark:text-[#9E9281]'
                      }`}
                    >
                      {isCycleBar ? '‖' : '|'}
                    </span>
                  )}
                  <div className="flex flex-col items-stretch">
                    {/* Swara row with continuous underline runs */}
                    <div className="flex items-end min-h-[26px]">
                      {runs.map((run, ri) => (
                        <div
                          key={ri}
                          style={underlineDecoration(run[0].u)}
                          className="flex items-center pb-[3px]"
                        >
                          {run.map((u, ui) => {
                            const width = Math.max(14, (DUR[u.u] ?? 1) * aksharaPx);
                            const isUnresolved = u.n.trim() === '?';
                            return (
                              <span
                                key={ui}
                                style={{ width: `${width}px` }}
                                className={`relative inline-flex items-center justify-center font-mono text-sm leading-5 ${
                                  isUnresolved
                                    ? 'text-[#B23A3A] dark:text-[#F49B9B] font-semibold'
                                    : 'text-[#2A2420] dark:text-[#EFEAE0]'
                                }`}
                              >
                                {u.oct === "'" && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute -top-[5px] left-1/2 -translate-x-1/2 w-[3.5px] h-[3.5px] rounded-full bg-current"
                                  />
                                )}
                                <span>{u.n}</span>
                                {u.oct === '.' && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute -bottom-[2px] left-1/2 -translate-x-1/2 w-[3.5px] h-[3.5px] rounded-full bg-current"
                                  />
                                )}
                              </span>
                            );
                          })}
                        </div>
                      ))}
                    </div>

                    {/* Sahitya row locked to identical duration widths */}
                    <div className="flex items-start mt-1 min-h-[18px]">
                      {cell.map((u, ui) => {
                        const width = Math.max(14, (DUR[u.u] ?? 1) * aksharaPx);
                        return (
                          <span
                            key={ui}
                            style={{ width: `${width}px` }}
                            className={`inline-block text-center text-xs text-[#5B5044] dark:text-[#C6BCAE] leading-4 px-0.5 ${
                              sahityaScript === 'hk'
                                ? 'font-mono text-[11px]'
                                : sahityaScript === 'iso'
                                  ? 'italic font-serif'
                                  : 'not-italic font-serif'
                            }`}
                          >
                            {u.syl ? formatSahityaForScript(u.syl, sahityaScript) : '\u00A0'}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}

            {!(isLast && closeBar === false) && (
              <span className="text-[#8A7A5C] dark:text-[#9E9281] ml-1.5 font-serif text-base leading-[26px] select-none">
                {endIsDouble ? '‖' : '|'}
              </span>
            )}

            {isLast && trailingNote && (
              <span className="ml-3 self-end pb-[2px] italic font-serif text-xs text-[#5B5044] dark:text-[#C6BCAE]">
                ({trailingNote})
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
