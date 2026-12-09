import {
  DUR,
  isHeadingBlock,
  isSangatiBlock,
  isTextBlock,
  REST_TOKEN,
  VALID_SWARAS,
  type CarnaticScore,
  type HeadingBlock,
  type HeadingLevel,
  type SangatiBlock,
  type ScoreBlock,
  type ScoreCell,
  type ScoreUnit,
  type TextBlock,
  type UnderlineLevel,
} from '../types/score';
import { computeTalaLayout } from './talaLayout';
import { migrateLegacySectionHeaders } from './sectionHierarchy';

export function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

export function blankUnit(n = 'S', u: UnderlineLevel = 0): ScoreUnit {
  return { n, u, oct: '', syl: '' };
}

export function restUnit(u: UnderlineLevel = 0): ScoreUnit {
  return { n: REST_TOKEN, u, oct: '', syl: '' };
}

export function isRestToken(n: string): boolean {
  const trimmed = n.trim();
  return trimmed === REST_TOKEN || trimmed === '×' || trimmed.toLowerCase() === 'x';
}

export function displayNoteToken(n: string): string {
  return isRestToken(n) ? '×' : n;
}

export function unitDuration(unit: ScoreUnit): number {
  return DUR[unit.u] ?? 1;
}

export function cellDuration(cell: ScoreCell): number {
  return cell.reduce((sum, u) => sum + unitDuration(u), 0);
}

/**
 * Returns the expected akshara pattern for a score given a cell count,
 * matching `expected_pattern()` in `scripts/render_notation.py`.
 */
export function getExpectedPattern(score: CarnaticScore, cellCount: number): number[] | null {
  const pat = score.cell_aksharas;
  if (pat == null) {
    const k = score.aksharas_per_cell;
    return k ? Array(cellCount).fill(k) : null;
  }
  if (typeof pat === 'number') {
    return Array(cellCount).fill(pat);
  }
  return pat;
}

export function getPatternArray(score: CarnaticScore): number[] {
  if (Array.isArray(score.cell_aksharas)) {
    return score.cell_aksharas;
  }
  const firstSangati = score.blocks.find(isSangatiBlock);
  if (typeof score.cell_aksharas === 'number') {
    const len = firstSangati?.cells.length || 8;
    return Array(len).fill(score.cell_aksharas);
  }
  if (typeof score.aksharas_per_cell === 'number') {
    const len = firstSangati?.cells.length || 8;
    return Array(len).fill(score.aksharas_per_cell);
  }
  return [];
}

/**
 * Scaffold a cell holding `aksharas` beats using comma/blank units so a brand-new
 * line immediately balances its tāla checksum.
 */
export function scaffoldCell(aksharas: number, fillChar = ','): ScoreCell {
  const count = Math.max(1, Math.round(aksharas));
  return Array.from({ length: count }, () => blankUnit(fillChar, 0));
}

export function scaffoldHeading(level: HeadingLevel = 1, text = ''): HeadingBlock {
  return { kind: 'heading', level, text };
}

export function scaffoldTextBlock(text = ''): TextBlock {
  return { kind: 'text', text };
}

export function scaffoldBlock(
  pattern: number[],
  options: { number?: string | null; label?: string } = {},
): SangatiBlock {
  const effectivePattern = pattern.length > 0 ? pattern : [1, 1, 1, 1, 1, 1, 1, 1];
  return {
    ...(options.label ? { label: options.label } : {}),
    number: options.number !== undefined ? options.number : '1',
    cells: effectivePattern.map((ak) => scaffoldCell(ak, ',')),
  };
}

export function scaffoldEduppuBridge(note = 'return to Pallavi'): SangatiBlock {
  return {
    number: null,
    close_bar: false,
    trailing_note: note,
    cells: [[blankUnit(',', 0), blankUnit(',', 0)]],
  };
}

export function createNewScore(params: {
  title: string;
  composer?: string;
  raga: string;
  raga_note?: string;
  tala: string;
  arohana: string;
  avarohana: string;
  cell_aksharas: number[];
  cycles_per_line?: number;
  grid_note?: string;
}): CarnaticScore {
  const cyclePattern =
    params.cell_aksharas.length > 0 ? params.cell_aksharas : [1, 1, 1, 1, 1, 1, 1, 1];
  const layout = computeTalaLayout(cyclePattern, params.cycles_per_line);

  return {
    title: params.title.trim() || 'Untitled Krithi',
    ...(params.composer?.trim() ? { composer: params.composer.trim() } : {}),
    raga: params.raga.trim(),
    ...(params.raga_note?.trim() ? { raga_note: params.raga_note.trim() } : {}),
    tala: params.tala.trim(),
    arohana: params.arohana.trim(),
    avarohana: params.avarohana.trim(),
    cell_aksharas: cyclePattern,
    ...(params.cycles_per_line ? { cycles_per_line: params.cycles_per_line } : {}),
    grid_note: params.grid_note?.trim() || '',
    sahitya: [
      { section: 'Pallavi', lines: [''] },
      { section: 'Anupallavi', lines: [''] },
      { section: 'Caraṇa', lines: [''] },
    ],
    blocks: [
      scaffoldHeading(1, 'Pallavi'),
      scaffoldBlock(layout.linePattern, { number: '1' }),
    ],
    notes: [],
  };
}

/**
 * Derive the allowed swara letters from `arohana` + `avarohana`.
 * Returns `null` if neither field specifies any swara letters.
 */
export function parseAllowedSwaras(arohana?: string, avarohana?: string): Set<string> | null {
  const combined = `${arohana || ''} ${avarohana || ''}`.toUpperCase();
  const matches = combined.match(/[SRGMPDN]/g);
  if (!matches || matches.length === 0) return null;
  return new Set(matches);
}

/**
 * Returns true if the unit's swara letter is outside the rāga's allowed set.
 * Ignores commas, rests (`$\times$`), `?`, and empty strings.
 */
export function isOutOfRaga(unit: ScoreUnit, allowedSwaras: Set<string> | null): boolean {
  if (!allowedSwaras) return false;
  const n = unit.n.trim().toUpperCase();
  if (!n || n === ',' || n === '?' || isRestToken(unit.n)) return false;
  const base = n[0];
  if (!VALID_SWARAS.has(base)) return false;
  return !allowedSwaras.has(base);
}

export interface ScoreAuditSummary {
  totalCells: number;
  checkedCells: number;
  badCells: number;
  outOfRagaNotes: number;
  unresolvedMarks: number;
}

export function auditScore(score: CarnaticScore): ScoreAuditSummary {
  const allowed = parseAllowedSwaras(score.arohana, score.avarohana);
  let totalCells = 0;
  let checkedCells = 0;
  let badCells = 0;
  let outOfRagaNotes = 0;
  let unresolvedMarks = 0;

  for (const block of score.blocks) {
    if (isHeadingBlock(block) || isTextBlock(block)) continue;
    const cyclePat = getExpectedPattern(score, block.cells.length);
    const layout = computeTalaLayout(cyclePat, score.cycles_per_line);
    // Eduppu bridge lines (close_bar === false) intentionally hold a fragment, not a full āvarta.
    const checkBridge = block.close_bar !== false;

    block.cells.forEach((cell, ci) => {
      totalCells += 1;
      for (const u of cell) {
        if (u.n.trim() === '?' || u.syl.includes('?')) {
          unresolvedMarks += 1;
        }
        if (isOutOfRaga(u, allowed)) {
          outOfRagaNotes += 1;
        }
      }

      if (!checkBridge || layout.cyclePattern.length === 0) return;
      checkedCells += 1;
      const expected = layout.cyclePattern[ci % layout.cyclePattern.length];
      const total = cellDuration(cell);
      if (Math.abs(total - expected) > 1e-6) {
        badCells += 1;
      }
    });

    // If a non-bridge saṅgati ends mid-cycle (incomplete trailing āvartana), flag it
    if (
      checkBridge &&
      layout.cyclePattern.length > 0 &&
      block.cells.length > 0 &&
      block.cells.length % layout.cyclePattern.length !== 0
    ) {
      badCells += 1;
    }
  }

  return { totalCells, checkedCells, badCells, outOfRagaNotes, unresolvedMarks };
}

/**
 * Safely normalizes an untrusted JSON object into a valid CarnaticScore,
 * automatically migrating any legacy inline `block.section` headers into
 * independent H1 `HeadingBlock` entries.
 */
export function parseScoreJsonWithMigration(rawText: string): {
  score: CarnaticScore;
  migrated: boolean;
} {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JSON root must be an object.');
  }
  if (!Array.isArray(parsed.blocks)) {
    throw new Error('Missing required "blocks" array.');
  }

  const normalizedBlocks: ScoreBlock[] = parsed.blocks.map((b: Record<string, unknown>) => {
    if (b && b.kind === 'heading') {
      const lvl: HeadingLevel = Number(b.level) === 2 ? 2 : 1;
      return {
        kind: 'heading',
        level: lvl,
        text: typeof b.text === 'string' ? b.text : '',
      } as HeadingBlock;
    }

    if (b && b.kind === 'text') {
      return {
        kind: 'text',
        text: typeof b.text === 'string' ? b.text : '',
      } as TextBlock;
    }

    const rawCells = Array.isArray(b.cells) ? b.cells : [[blankUnit()]];
    const cells: ScoreCell[] = rawCells.map((cell: unknown) => {
      if (!Array.isArray(cell) || cell.length === 0) return [blankUnit()];
      return cell.map((u: Record<string, unknown>) => {
        const rawU = Number(u?.u ?? 0);
        const uLevel: UnderlineLevel = rawU === 1 || rawU === 2 || rawU === 3 ? rawU : 0;
        const oct = u?.oct === '.' || u?.oct === "'" ? u.oct : '';
        const unit: ScoreUnit = {
          n: typeof u?.n === 'string' && u.n.length > 0 ? u.n : ',',
          u: uLevel,
          oct,
          syl: typeof u?.syl === 'string' ? u.syl : '',
        };
        if (u?.brk === true && uLevel > 0) {
          unit.brk = true;
        }
        if (
          typeof u?.sub === 'string' &&
          u.sub.trim().length > 0 &&
          unit.n !== ',' &&
          unit.n !== REST_TOKEN
        ) {
          unit.sub = u.sub.trim().slice(0, 3);
        }
        return unit;
      });
    });

    const block: SangatiBlock = { cells };
    if (typeof b.section === 'string' && b.section.length > 0) block.section = b.section;
    if (typeof b.label === 'string' && b.label.length > 0) block.label = b.label;
    if (b.number !== undefined) block.number = b.number as string | null;
    if (b.close_bar === false) block.close_bar = false;
    if (typeof b.trailing_note === 'string' && b.trailing_note.length > 0) {
      block.trailing_note = b.trailing_note;
    }
    return block;
  });

  const { blocks: migratedBlocks, migrated } = migrateLegacySectionHeaders(normalizedBlocks);

  const score: CarnaticScore = {
    title: typeof parsed.title === 'string' ? parsed.title : 'Untitled score',
    ...(typeof parsed.composer === 'string' && parsed.composer.trim()
      ? { composer: parsed.composer }
      : {}),
    raga: typeof parsed.raga === 'string' ? parsed.raga : '',
    ...(typeof parsed.raga_note === 'string' ? { raga_note: parsed.raga_note } : {}),
    tala: typeof parsed.tala === 'string' ? parsed.tala : '',
    arohana: typeof parsed.arohana === 'string' ? parsed.arohana : '',
    avarohana: typeof parsed.avarohana === 'string' ? parsed.avarohana : '',
    ...(parsed.cell_aksharas !== undefined ? { cell_aksharas: parsed.cell_aksharas } : {}),
    ...(parsed.aksharas_per_cell !== undefined
      ? { aksharas_per_cell: parsed.aksharas_per_cell }
      : {}),
    ...(typeof parsed.cycles_per_line === 'number' && parsed.cycles_per_line > 0
      ? { cycles_per_line: parsed.cycles_per_line }
      : {}),
    ...(typeof parsed.grid_note === 'string' ? { grid_note: parsed.grid_note } : {}),
    sahitya: Array.isArray(parsed.sahitya) ? parsed.sahitya : [],
    blocks: migratedBlocks,
    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
  };

  return { score, migrated };
}

export function parseScoreJson(rawText: string): CarnaticScore {
  return parseScoreJsonWithMigration(rawText).score;
}

export function slugifyFilename(title: string, ext: 'json' | 'tex' | 'pdf'): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'carnatic-score'}.${ext}`;
}
