/**
 * Canonical TypeScript types for `score.json`.
 *
 * Kept 100% round-trip compatible with
 * `.agents/skills/carnatic-notation-digitizer/scripts/render_notation.py`.
 */

export type UnderlineLevel = 0 | 1 | 2 | 3;
export type OctaveMark = '' | '.' | "'";
export type SwaraSubscript = '' | '1' | '2' | '3';

export interface ScoreUnit {
  /** Swara letter ("S".."N"), kārve comma (","), rest ("$\\times$"), or "?" */
  n: string;
  /** Speed underline level: 0 = 1 akshara, 1 = 1/2, 2 = 1/4, 3 = 1/8 */
  u: UnderlineLevel;
  /** Sthāyi dot: "" = madhya, "." = mandra (below), "'" = tāra (above) */
  oct: OctaveMark;
  /** Sāhitya syllable aligned beneath this note, or "" */
  syl: string;
  /** Optional swarasthāna subscript ("1", "2", or "3") to distinguish foreign / bhāṣāṅga swara variants */
  sub?: string;
  /** Optional underline-group break immediately before this note (splits same-speed fast passages into distinct subgroups) */
  brk?: boolean;
}

export type ScoreCell = ScoreUnit[];

export type HeadingLevel = 1 | 2;

export interface HeadingBlock {
  /** Discriminator for standalone document-hierarchy section headers */
  kind: 'heading';
  /** Heading depth: 1 = major section (H1, e.g. Pallavi), 2 = subsection (H2) */
  level: HeadingLevel;
  /** Heading text stored canonically in ISO 15919 */
  text: string;
}

export interface TextBlock {
  /** Discriminator for lyric-only / prose lines with no musical notation (e.g. recycled-melody verses under "as Anupallavi") */
  kind: 'text';
  /** Lyric / text content stored canonically in ISO 15919 */
  text: string;
}

export interface SangatiBlock {
  /** Optional discriminator (omitted by default for clean score.json output) */
  kind?: 'sangati';
  /** Legacy inline section field (automatically migrated to an H1 HeadingBlock on parse) */
  section?: string;
  /** Optional italic line label printed above the sangati */
  label?: string;
  /** Sangati number (e.g. "1", "2") or null/empty for unnumbered lines */
  number?: string | null;
  /**
   * Default true. Set false for eduppu bridge lines (omits the closing `||`
   * so the fragment trails into silence rather than closing on a tāla boundary).
   */
  close_bar?: boolean;
  /** Optional performance direction printed on the sahitya row (e.g. "return to Pallavi") */
  trailing_note?: string;
  /** Optional plain-text sahitya line edited in Free Text Mode (ignored by render_notation.py) */
  sahitya_text?: string;
  /** Pipe-delimited cells across the āvarta */
  cells: ScoreCell[];
}

export type ScoreBlock = HeadingBlock | TextBlock | SangatiBlock;

export function isHeadingBlock(block: ScoreBlock | undefined | null): block is HeadingBlock {
  return Boolean(block && block.kind === 'heading');
}

export function isTextBlock(block: ScoreBlock | undefined | null): block is TextBlock {
  return Boolean(block && block.kind === 'text');
}

export function isSangatiBlock(block: ScoreBlock | undefined | null): block is SangatiBlock {
  return Boolean(block && block.kind !== 'heading' && block.kind !== 'text');
}

export interface SahityaSection {
  section: string;
  lines: string[];
}

export interface CarnaticScore {
  title: string;
  /** Optional composer name (e.g. "Tyāgarāja", "Muttusvāmi Dīkṣitar") */
  composer?: string;
  raga: string;
  raga_note?: string;
  tala: string;
  arohana: string;
  avarohana: string;
  /** Expected akshara count per cell position in a SINGLE āvarta */
  cell_aksharas?: number[] | number;
  /** Legacy uniform scalar fallback recognized by render_notation.py */
  aksharas_per_cell?: number;
  /**
   * Optional override for how many āvartas (cycles) are placed on one line.
   * When omitted, the app chooses automatically based on cycle length
   * (<=4 -> 4/line, 5..7 -> 2/line, 8..18 -> 1/line, >18 -> split across rows).
   */
  cycles_per_line?: number;
  grid_note?: string;
  sahitya?: SahityaSection[];
  blocks: ScoreBlock[];
  notes?: string[];
}

export const DUR: Record<UnderlineLevel, number> = {
  0: 1,
  1: 0.5,
  2: 0.25,
  3: 0.125,
};

export const OCT_LABEL: Record<OctaveMark, string> = {
  '': 'madhya',
  '.': 'mandra',
  "'": 'tāra',
};

export const OCT_ORDER: OctaveMark[] = ['.', '', "'"];
export const UL_ORDER: UnderlineLevel[] = [0, 1, 2, 3];
export const SUBSCRIPT_OPTIONS = ['1', '2', '3'] as const;

/** Token written to score.json for an empty beat / rest marker (matches render_notation.py) */
export const REST_TOKEN = '$\\times$';

/** Base seven Carnatic swara letters */
export const VALID_SWARAS = new Set(['S', 'R', 'G', 'M', 'P', 'D', 'N']);
