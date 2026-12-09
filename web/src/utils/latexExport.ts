import {
  DUR,
  isHeadingBlock,
  isTextBlock,
  type CarnaticScore,
  type ScoreCell,
  type ScoreUnit,
} from '../types/score';
import { getPatternArray } from './scoreMath';
import {
  computeTalaLayout,
  getVisualRowSlicesForCells,
  isCycleBoundaryBefore,
} from './talaLayout';

/**
 * Faithful TypeScript port of
 * `.agents/skills/carnatic-notation-digitizer/scripts/render_notation.py`
 * and `assets/notation-template.tex`.
 *
 * Keeps LaTeX output identical whether exported from the browser or via Python.
 */

const ACCENT: Record<string, string> = {
  ā: '\\=a',
  ī: '\\={\\i}',
  ū: '\\=u',
  ē: '\\=e',
  ō: '\\=o',
  ṛ: '\\d{r}',
  ṝ: '\\d{\\=r}',
  ḍ: '\\d{d}',
  ṭ: '\\d{t}',
  ṇ: '\\d{n}',
  ḷ: '\\d{l}',
  ḻ: '\\b{l}',
  ṃ: '\\d{m}',
  ḥ: '\\d{h}',
  ś: "\\'s",
  ṣ: '\\d{s}',
  ṅ: '\\.n',
  ñ: '\\~n',
  Ā: '\\=A',
  Ī: '\\={I}',
  Ū: '\\=U',
  Ē: '\\=E',
  Ō: '\\=O',
  Ś: "\\'S",
  Ṭ: '\\d{T}',
  Ḍ: '\\d{D}',
  Ṇ: '\\d{N}',
  Ḷ: '\\d{L}',
  Ṣ: '\\d{S}',
  Ṅ: '\\.N',
  Ñ: '\\~N',
  ṁ: '\\.{m}',
  Ṁ: '\\.{M}',
  '≈': '$\\approx$',
};

const LATEX_TEMPLATE = `% =====================================================================
% Carnatic notation document template.
%
% COPY THIS PREAMBLE VERBATIM. Do not restyle it and do not re-derive
% the lengths — they encode the tāḷa grid, and changing them silently
% changes what the spacing means.
%
% Placeholders %%LIKE_THIS%% are filled by scripts/render_notation.py.
% =====================================================================
\\documentclass[10pt]{article}
\\usepackage[T1]{fontenc}
\\usepackage[margin=0.85in]{geometry}
\\usepackage{adjustbox}
\\usepackage{parskip}

% --- underline macros -------------------------------------------------
\\newlength{\\ud}\\setlength{\\ud}{5.0pt}
\\newlength{\\udii}\\setlength{\\udii}{7.4pt}
\\newcommand{\\uline}[1]{%
  \\begingroup\\setbox0=\\hbox{#1}%
  \\rlap{\\raisebox{-\\ud}{\\rule{\\wd0}{0.4pt}}}\\box0\\endgroup}
\\newcommand{\\uuline}[1]{%
  \\begingroup\\setbox0=\\hbox{#1}%
  \\rlap{\\raisebox{-\\ud}{\\rule{\\wd0}{0.4pt}}}%
  \\rlap{\\raisebox{-\\udii}{\\rule{\\wd0}{0.4pt}}}\\box0\\endgroup}
\\setlength{\\parindent}{0pt}

% --- tāḷa grid lengths -----------------------------------------------
\\newlength{\\aksh}\\setlength{\\aksh}{0.81cm}
\\newlength{\\pipew}\\setlength{\\pipew}{0.26cm}

% --- semantic macros --------------------------------------------------
\\newcommand{\\sw}[2]{\\makebox[#1\\aksh][c]{#2}}
\\newcommand{\\pipe}{\\makebox[\\pipew][c]{$|$}}
\\newcommand{\\dpipe}{\\makebox[\\pipew][c]{$\\|$}}
\\newcommand{\\mandra}[1]{\\d{#1}}
\\newcommand{\\tara}[1]{\\.{#1}}

\\newcommand{\\secthead}[1]{%
  \\ifvmode\\else\\newline\\fi\\par\\vspace{14pt}{\\bfseries\\large #1\\par}\\vspace{4pt}}

\\newcommand{\\subsecthead}[1]{%
  \\ifvmode\\else\\newline\\fi\\par\\vspace{9pt}{\\bfseries\\normalsize #1\\par}\\vspace{3pt}}

\\newcommand{\\linelabel}[1]{{\\small\\itshape #1}\\\\[3pt]}

\\newcommand{\\textline}[1]{%
  \\noindent\\hspace{0.5cm}{\\footnotesize #1}\\\\[4pt]}

\\newcommand{\\sangati}[3]{%
  \\noindent\\begin{adjustbox}{max width=\\linewidth}
  \\begin{tabular}{@{}p{0.5cm}@{}l@{}}
  {\\bfseries #1} & \\footnotesize #2\\\\[-0.7ex]
   & \\footnotesize #3
  \\end{tabular}
  \\end{adjustbox}\\\\[7pt]}

\\begin{document}

\\begin{center}
{\\Large\\bfseries %%TITLE%%}\\\\[5pt]
%%COMPOSER%%R\\=aga: %%RAGA%%%%RAGANOTE%%\\\\
T\\=a\\d{l}a: %%TALA%%\\\\[3pt]
\\=Ar\\=oha\\d{n}a:\\ \\ %%AROHANA%%\\qquad Avar\\=oha\\d{n}a:\\ \\ %%AVAROHANA%%
\\end{center}
\\vspace{2pt}\\hrule\\vspace{7pt}

{\\bfseries S\\=ahitya}\\\\[4pt]
%%SAHITYA%%
\\vspace{7pt}\\hrule\\vspace{5pt}

{\\small\\textbf{Key.} Dot below a swara = mandra sth\\=ayi; dot above = t\\=ara
sth\\=ayi. One underline = half beat; two underlines = quarter beat; unmarked
= one beat. A long vowel in the source is written here as the letter followed
by its comma (Kannada \\emph{m\\=a} $=$ M\\,,). %%GRIDNOTE%%}
\\vspace{10pt}

%%BODY%%

\\vspace{6pt}\\hrule\\vspace{5pt}
{\\small\\textbf{Editorial notes.}\\\\
%%NOTES%%}

\\end{document}
`;

export function toLatexAccents(input: string): string {
  let out = '';
  for (const ch of input) {
    out += ACCENT[ch] ?? ch;
  }
  return out;
}

function formatSwara(note: ScoreUnit): string {
  const ch = note.n;
  if (ch === ',') return ',';
  let base = ch;
  if (note.oct === '.') base = `\\mandra{${ch}}`;
  else if (note.oct === "'") base = `\\tara{${ch}}`;
  if (note.sub) {
    return `${base}\\textsubscript{${toLatexAccents(note.sub)}}`;
  }
  return base;
}

function renderRow(
  cells: ScoreCell[],
  sahitya: boolean,
  options: {
    openBar?: 'double' | 'single';
    endBar?: 'double' | 'single' | 'none';
    startCellIndex?: number;
    cycleCellCount?: number;
  } = {},
): string {
  const {
    openBar = 'double',
    endBar = 'double',
    startCellIndex = 0,
    cycleCellCount = 0,
  } = options;
  const out: string[] = [openBar === 'double' ? '\\dpipe' : '\\pipe'];

  cells.forEach((cell, localIdx) => {
    const globalIdx = startCellIndex + localIdx;
    if (localIdx > 0) {
      out.push(isCycleBoundaryBefore(globalIdx, cycleCellCount) ? '\\dpipe' : '\\pipe');
    }
    if (cell.length === 0) return;

    const runs: ScoreUnit[][] = [];
    let cur: ScoreUnit[] = [cell[0]];
    for (let i = 1; i < cell.length; i++) {
      const sameSpeed = cell[i].u === cur[cur.length - 1].u;
      const hasSplit = cell[i].u > 0 && Boolean(cell[i].brk);
      if (sameSpeed && !hasSplit) {
        cur.push(cell[i]);
      } else {
        runs.push(cur);
        cur = [cell[i]];
      }
    }
    runs.push(cur);

    runs.forEach((run, ri) => {
      const isSplitSubgroup =
        ri > 0 && run[0].u > 0 && Boolean(run[0].brk) && runs[ri - 1][0].u === run[0].u;
      if (isSplitSubgroup) {
        out.push('\\,');
      }
      if (sahitya) {
        out.push(
          run
            .map((n) => `\\sw{${(DUR[n.u] ?? 1).toFixed(4)}}{${toLatexAccents(n.syl || '')}}`)
            .join(''),
        );
      } else {
        const inner = run
          .map((n) => `\\sw{${(DUR[n.u] ?? 1).toFixed(4)}}{${formatSwara(n)}}`)
          .join('');
        const u = run[0].u;
        if (u === 0) {
          out.push(inner);
        } else if (u === 1) {
          out.push(`\\uline{${inner}}`);
        } else {
          out.push(`\\uuline{${inner}}`);
        }
      }
    });
  });

  if (endBar === 'double') out.push('\\dpipe');
  else if (endBar === 'single') out.push('\\pipe');
  return out.join('');
}

export function renderScoreToLatex(score: CarnaticScore): string {
  const cyclePattern = getPatternArray(score);
  const layout = computeTalaLayout(cyclePattern, score.cycles_per_line);
  const cycleCellCount = layout.cyclePattern.length;

  const sahLines = (score.sahitya || []).map((sec) => {
    const joined = sec.lines.map((l) => toLatexAccents(l)).join('\\ $|$\\ ');
    return `\\emph{${toLatexAccents(sec.section)}}\\quad ${joined}\\ $\\|$\\\\[3pt]`;
  });

  const bodyLines: string[] = [];
  for (const b of score.blocks) {
    if (isHeadingBlock(b)) {
      if (b.text.trim()) {
        bodyLines.push(
          b.level === 2
            ? `\\subsecthead{${toLatexAccents(b.text)}}`
            : `\\secthead{${toLatexAccents(b.text)}}`,
        );
      }
      continue;
    }
    if (isTextBlock(b)) {
      if (b.text.trim()) {
        bodyLines.push(`\\textline{${toLatexAccents(b.text.trim())}}`);
      }
      continue;
    }
    if (b.section) {
      bodyLines.push(`\\secthead{${toLatexAccents(b.section)}}`);
    }
    if (b.label) {
      bodyLines.push(`\\linelabel{${toLatexAccents(b.label)}}`);
    }
    const num = b.number ? `${b.number}.` : '';
    const closeBar = b.close_bar !== false;
    const slices =
      closeBar && b.cells.length > 0
        ? getVisualRowSlicesForCells(b.cells.length, layout)
        : [{ startCell: 0, endCell: b.cells.length }];

    slices.forEach((slice, rowIdx) => {
      const isFirst = rowIdx === 0;
      const isLast = rowIdx === slices.length - 1;
      const sliceCells = b.cells.slice(slice.startCell, slice.endCell);
      const openBar: 'double' | 'single' =
        isFirst || isCycleBoundaryBefore(slice.startCell, cycleCellCount) ? 'double' : 'single';
      const endBar: 'double' | 'single' | 'none' = isLast
        ? closeBar
          ? 'double'
          : 'none'
        : isCycleBoundaryBefore(slice.endCell, cycleCellCount)
          ? 'double'
          : 'single';

      const swaraRow = renderRow(sliceCells, false, {
        openBar,
        endBar,
        startCellIndex: slice.startCell,
        cycleCellCount,
      });
      let sahityaRow = renderRow(sliceCells, true, {
        openBar,
        endBar,
        startCellIndex: slice.startCell,
        cycleCellCount,
      });
      if (isLast && b.trailing_note) {
        sahityaRow += `\\quad\\textit{(${toLatexAccents(b.trailing_note)})}`;
      }
      bodyLines.push(`\\sangati{${isFirst ? num : ''}}{${swaraRow}}{${sahityaRow}}`);
    });
  }

  const ragaNote = score.raga_note?.trim() || '';
  const composer = score.composer?.trim() || '';
  const notesLatex = (score.notes || []).map((n) => toLatexAccents(n)).join('\\\\\n');

  return LATEX_TEMPLATE.replace('%%TITLE%%', () => toLatexAccents(score.title || ''))
    .replace('%%COMPOSER%%', () => (composer ? `Composer: ${toLatexAccents(composer)}\\\\\n` : ''))
    .replace('%%RAGANOTE%%', () => (ragaNote ? ` \\quad (${toLatexAccents(ragaNote)})` : ''))
    .replace('%%RAGA%%', () => toLatexAccents(score.raga || ''))
    .replace('%%TALA%%', () => toLatexAccents(score.tala || ''))
    .replace('%%AROHANA%%', () => toLatexAccents(score.arohana || ''))
    .replace('%%AVAROHANA%%', () => toLatexAccents(score.avarohana || ''))
    .replace('%%SAHITYA%%', () => sahLines.join('\n'))
    .replace('%%GRIDNOTE%%', () => toLatexAccents(score.grid_note || ''))
    .replace('%%BODY%%', () => bodyLines.join('\n'))
    .replace('%%NOTES%%', () => notesLatex);
}
