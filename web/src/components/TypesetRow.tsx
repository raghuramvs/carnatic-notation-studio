import React from 'react';
import { DUR, type ScoreCell, type ScoreUnit } from '../types/score';
import { expandRestsInCell } from '../utils/freeTextGrid';
import {
  computeTalaLayout,
  getVisualRowSlicesForCells,
  isCycleBoundaryBefore,
} from '../utils/talaLayout';
import {
  formatSahityaForScript,
  getSahityaFontClass,
  type SahityaScript,
} from '../utils/transliteration';
import {
  buildCellDisplayTokens,
  getSwaraFontClass,
  isIndicSwaraScript,
} from '../utils/swaraScript';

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
  /** Keep each visual row on a single non-wrapping line (used in deterministic PDF export) */
  nowrap?: boolean;
}

function groupByUnderline(cell: ScoreCell): ScoreUnit[][] {
  if (cell.length === 0) return [];
  const runs: ScoreUnit[][] = [];
  let current: ScoreUnit[] = [cell[0]];
  for (let i = 1; i < cell.length; i++) {
    const prev = current[current.length - 1];
    const sameSpeed = cell[i].u === prev.u;
    const hasSplit = cell[i].u > 0 && Boolean(cell[i].brk);
    if (sameSpeed && !hasSplit) {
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
  nowrap = false,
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
          ? `typeset-row flex flex-col gap-2 py-1.5 ${nowrap ? 'overflow-visible' : 'overflow-x-auto'}`
          : 'typeset-row flex flex-col gap-2 py-2.5 px-3 bg-[#F6F0E2] dark:bg-[#25221D] rounded-md border border-[#E4D9C2] dark:border-[#36312A] overflow-x-auto'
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
          <div
            key={rowIdx}
            className={
              nowrap
                ? 'pdf-fit-row flex flex-nowrap items-start w-max'
                : 'flex flex-wrap items-start gap-y-2'
            }
          >
            <span className="text-[#8A7A5C] dark:text-[#9E9281] mr-1.5 font-sans text-base leading-[26px] pt-[5px] select-none">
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
                      className={`font-sans text-base leading-[26px] pt-[5px] select-none ${
                        isCycleBar
                          ? 'mx-2 font-semibold text-[#5B5044] dark:text-[#C6BCAE]'
                          : 'mx-1.5 text-[#8A7A5C] dark:text-[#9E9281]'
                      }`}
                    >
                      {isCycleBar ? '‖' : '|'}
                    </span>
                  )}
                  <div className="flex items-start">
                    {runs.map((run, ri) => {
                      const displayTokens = buildCellDisplayTokens(run, sahityaScript);
                      const isIndic = isIndicSwaraScript(sahityaScript);
                      const hasUnderline = run[0].u > 0;
                      const isSplitSubgroup =
                        ri > 0 &&
                        run[0].u > 0 &&
                        Boolean(run[0].brk) &&
                        runs[ri - 1][0].u === run[0].u;
                      return (
                        <div
                          key={ri}
                          className={`flex flex-col items-stretch ${isSplitSubgroup ? 'ml-[6px]' : ''}`}
                        >
                          {/* Swara row with continuous underline per subgroup */}
                          <div className="flex items-end min-h-[31px] pt-[6px]">
                            <div
                              style={underlineDecoration(run[0].u)}
                              className={`flex items-center pb-[4px] ${
                                hasUnderline ? 'swara-underline' : ''
                              }`}
                            >
                              {displayTokens.map((tok, ti) => {
                                const u = tok.primary;
                                const width = tok.items.reduce(
                                  (sum, item) => sum + Math.max(18, (DUR[item.u] ?? 1) * aksharaPx),
                                  0,
                                );
                                const isUnresolved = u.n.trim() === '?';
                                return (
                                  <span
                                    key={ti}
                                    style={{ width: `${width}px` }}
                                    className={`relative inline-flex items-center justify-center text-[13px] leading-5 whitespace-nowrap ${getSwaraFontClass(
                                      sahityaScript,
                                    )} ${
                                      isUnresolved
                                        ? 'text-[#B23A3A] dark:text-[#F49B9B] font-semibold'
                                        : 'text-[#2A2420] dark:text-[#EFEAE0]'
                                    }`}
                                  >
                                    {u.oct === "'" && (
                                      <svg
                                        aria-hidden="true"
                                        width="4"
                                        height="4"
                                        viewBox="0 0 4 4"
                                        className={`absolute ${
                                          isIndic ? '-top-[5px]' : '-top-[4px]'
                                        } left-1/2 -translate-x-1/2 overflow-visible`}
                                      >
                                        <circle cx="2" cy="2" r="1.75" fill="currentColor" />
                                      </svg>
                                    )}
                                    <span className="inline-flex items-baseline leading-5">
                                      <span>{tok.text}</span>
                                      {u.sub && (
                                        <span
                                          className="swara-sub"
                                          style={{
                                            display: 'inline-block',
                                            fontSize: '9px',
                                            lineHeight: 1,
                                            fontWeight: 600,
                                            position: 'relative',
                                            top: '2.5px',
                                            bottom: 'auto',
                                            marginLeft: '0.5px',
                                          }}
                                        >
                                          {u.sub}
                                        </span>
                                      )}
                                    </span>
                                    {u.oct === '.' && (
                                      <svg
                                        aria-hidden="true"
                                        width="4"
                                        height="4"
                                        viewBox="0 0 4 4"
                                        className="absolute -bottom-[3px] left-1/2 -translate-x-1/2 overflow-visible"
                                      >
                                        <circle cx="2" cy="2" r="1.75" fill="currentColor" />
                                      </svg>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          </div>

                          {/* Sahitya row locked to identical subgroup widths & matched font size */}
                          <div className="flex items-start mt-1 min-h-[20px]">
                            {displayTokens.map((tok, ti) => {
                              const u = tok.primary;
                              const width = tok.items.reduce(
                                (sum, item) => sum + Math.max(18, (DUR[item.u] ?? 1) * aksharaPx),
                                0,
                              );
                              return (
                                <span
                                  key={ti}
                                  style={{ width: `${width}px` }}
                                  className={`inline-block text-center text-[13px] leading-5 text-[#4A4138] dark:text-[#C6BCAE] whitespace-nowrap ${getSahityaFontClass(
                                    sahityaScript,
                                  )}`}
                                >
                                  {u.syl ? formatSahityaForScript(u.syl, sahityaScript) : '\u00A0'}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </React.Fragment>
              );
            })}

            {!(isLast && closeBar === false) && (
              <span className="text-[#8A7A5C] dark:text-[#9E9281] ml-1.5 font-sans text-base leading-[26px] pt-[5px] select-none">
                {endIsDouble ? '‖' : '|'}
              </span>
            )}

            {isLast && trailingNote && (
              <span className="ml-3 self-end pb-[2px] italic font-sans text-xs text-[#5B5044] dark:text-[#C6BCAE]">
                ({trailingNote})
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
