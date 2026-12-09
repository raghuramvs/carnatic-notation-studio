import {
  isHeadingBlock,
  isTextBlock,
  type SahityaSection,
  type ScoreBlock,
  type ScoreCell,
  type ScoreUnit,
} from '../types/score';
import { expandRestsInCell } from './freeTextGrid';
import { getHeadingSubtreeRange } from './sectionHierarchy';
import {
  getVisualRowSlicesForCells,
  isCycleBoundaryBefore,
  type TalaLineLayout,
} from './talaLayout';
import { formatSahityaForScript, type SahityaScript } from './transliteration';
import { buildCellDisplayTokens, formatSubscriptUnicode } from './swaraScript';

/**
 * Formats a single running-lyrics Sāhitya section into plain text in the active script.
 */
export function formatSahityaSectionAsText(
  sec: SahityaSection,
  script: SahityaScript,
): string {
  const heading = formatSahityaForScript(sec.section, script);
  const lines = sec.lines
    .map((l) => formatSahityaForScript(l.trim(), script))
    .filter(Boolean);
  if (lines.length === 0) return heading;
  return `${heading}\n${lines.join('\n')}`;
}

/**
 * Formats ALL running-lyrics Sāhitya sections into plain text in the active script.
 */
export function formatAllSahityaAsText(
  sections: SahityaSection[],
  script: SahityaScript,
): string {
  return sections
    .map((sec) => formatSahityaSectionAsText(sec, script))
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Returns the slice of blocks belonging to the section or subsection starting at
 * `startIndex` (respecting H1 > H2 document hierarchy).
 */
export function getNotationSectionBlocks(blocks: ScoreBlock[], startIndex: number): ScoreBlock[] {
  if (startIndex < 0 || startIndex >= blocks.length) return [];
  const { start, end } = getHeadingSubtreeRange(blocks, startIndex);
  return blocks.slice(start, end);
}

function formatSwaraToken(glyph: string, unit: ScoreUnit): string {
  if (unit.n === ',') return ',';
  const base = unit.sub ? `${glyph}${formatSubscriptUnicode(unit.sub)}` : glyph;
  if (unit.oct === '.') return `${base}.`;
  if (unit.oct === "'") return `${base}'`;
  return base;
}

function formatCellText(cell: ScoreCell, script: SahityaScript): { swara: string; sahitya: string } {
  if (cell.length === 0) return { swara: '', sahitya: '' };

  // Group contiguous underline runs into [...] / [[...]] / [[[...]]]
  const swaraParts: string[] = [];
  const sahityaParts: string[] = [];

  let i = 0;
  while (i < cell.length) {
    const u = cell[i].u;
    const run: ScoreUnit[] = [cell[i]];
    i += 1;
    while (i < cell.length && cell[i].u === u && !(cell[i].u > 0 && cell[i].brk)) {
      run.push(cell[i]);
      i += 1;
    }

    const displayTokens = buildCellDisplayTokens(run, script);
    const tokens = displayTokens.map((tok) => formatSwaraToken(tok.text, tok.primary));
    const syls = displayTokens.map((tok) => formatSahityaForScript(tok.primary.syl.trim(), script));

    // Align swara and sahitya token widths cleanly for plain-text readability
    const paddedSwaras: string[] = [];
    const paddedSyls: string[] = [];
    for (let k = 0; k < displayTokens.length; k++) {
      const w = Math.max(tokens[k].length, syls[k].length, 1);
      paddedSwaras.push(tokens[k].padEnd(w, ' '));
      paddedSyls.push(syls[k].padEnd(w, ' '));
    }

    const joinedSwara = paddedSwaras.join(' ');
    const joinedSyl = paddedSyls.join(' ');
    if (u > 0) {
      const open = '['.repeat(u);
      const close = ']'.repeat(u);
      swaraParts.push(`${open}${joinedSwara}${close}`);
      sahityaParts.push(`${' '.repeat(u)}${joinedSyl}${' '.repeat(u)}`);
    } else {
      swaraParts.push(joinedSwara);
      sahityaParts.push(joinedSyl);
    }
  }

  return {
    swara: swaraParts.join(' '),
    sahitya: sahityaParts.join(' '),
  };
}

/**
 * Formats an entire notation section (all consecutive blocks starting at `startIndex`)
 * as readable multi-line plain text in the active sāhitya script.
 */
export function formatNotationSectionAsText(
  blocks: ScoreBlock[],
  startIndex: number,
  layout: TalaLineLayout,
  script: SahityaScript,
): string {
  const sectionBlocks = getNotationSectionBlocks(blocks, startIndex);
  if (sectionBlocks.length === 0) return '';

  const cycleCellCount = layout.cyclePattern.length;
  const outLines: string[] = [];

  sectionBlocks.forEach((block, idx) => {
    if (isHeadingBlock(block)) {
      if (idx > 0) outLines.push('');
      const headingText = formatSahityaForScript(block.text, script);
      outLines.push(block.level === 2 ? `  ${headingText}` : headingText);
      return;
    }
    if (isTextBlock(block)) {
      const textLine = formatSahityaForScript(block.text.trim(), script);
      if (textLine) outLines.push(textLine);
      return;
    }
    if (idx === 0 && block.section) {
      outLines.push(formatSahityaForScript(block.section, script));
    }
    if (block.label) {
      outLines.push(block.label);
    }

    const closeBar = block.close_bar !== false;
    const expandedCells = block.cells.map((cell, ci) =>
      expandRestsInCell(
        cell,
        closeBar && cycleCellCount > 0 ? (layout.cyclePattern[ci % cycleCellCount] ?? null) : null,
      ),
    );

    const slices =
      closeBar && expandedCells.length > 0
        ? getVisualRowSlicesForCells(expandedCells.length, layout)
        : [{ startCell: 0, endCell: expandedCells.length }];

    const numPrefix = block.number ? `${block.number}. ` : '   ';
    const blankPrefix = ' '.repeat(numPrefix.length);

    slices.forEach((slice, rowIdx) => {
      const isFirst = rowIdx === 0;
      const isLast = rowIdx === slices.length - 1;
      const rowCells = expandedCells.slice(slice.startCell, slice.endCell);
      const openBar =
        isFirst || isCycleBoundaryBefore(slice.startCell, cycleCellCount) ? '||' : '|';
      const endBar = isLast
        ? closeBar
          ? '||'
          : ''
        : isCycleBoundaryBefore(slice.endCell, cycleCellCount)
          ? '||'
          : '|';

      let swaraLine = `${isFirst ? numPrefix : blankPrefix}${openBar} `;
      let sylLine = `${blankPrefix}${openBar} `;
      let hasAnySyl = false;

      rowCells.forEach((cell, localIdx) => {
        const globalIdx = slice.startCell + localIdx;
        if (localIdx > 0) {
          const sep = isCycleBoundaryBefore(globalIdx, cycleCellCount) ? ' || ' : ' | ';
          swaraLine += sep;
          sylLine += sep;
        }
        const formatted = formatCellText(cell, script);
        swaraLine += formatted.swara;
        sylLine += formatted.sahitya;
        if (formatted.sahitya.trim().length > 0) hasAnySyl = true;
      });

      if (endBar) {
        swaraLine += ` ${endBar}`;
        sylLine += ` ${endBar}`;
      }
      if (isLast && block.trailing_note) {
        sylLine += ` (${block.trailing_note})`;
        hasAnySyl = true;
      }

      outLines.push(swaraLine.trimEnd());
      if (hasAnySyl) {
        outLines.push(sylLine.trimEnd());
      }
    });
  });

  return outLines.join('\n');
}
