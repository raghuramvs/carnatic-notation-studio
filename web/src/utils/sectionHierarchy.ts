import {
  isHeadingBlock,
  isSangatiBlock,
  type HeadingBlock,
  type HeadingLevel,
  type SangatiBlock,
  type ScoreBlock,
} from '../types/score';

/**
 * Computes the half-open index range `[start, end)` belonging to the heading at
 * `headingIndex`, using standard document hierarchy:
 * - An H1 heading owns all following H2 subsections and saṅgatis until the next H1.
 * - An H2 heading owns all following saṅgatis until the next H2 or H1.
 *
 * Also supports legacy inline `block.section` for unmigrated in-memory fixtures.
 */
export function getHeadingSubtreeRange(
  blocks: ScoreBlock[],
  headingIndex: number,
): { start: number; end: number } {
  if (headingIndex < 0 || headingIndex >= blocks.length) {
    return { start: 0, end: 0 };
  }

  const head = blocks[headingIndex];
  const level: HeadingLevel = isHeadingBlock(head) ? head.level : 1;

  let end = headingIndex + 1;
  while (end < blocks.length) {
    const cur = blocks[end];
    if (isHeadingBlock(cur)) {
      if (cur.level <= level) break;
    } else if (isSangatiBlock(cur) && cur.section && cur.section.trim().length > 0) {
      // Legacy inline H1 section boundary
      break;
    }
    end += 1;
  }

  return { start: headingIndex, end };
}

/**
 * Counts how many saṅgatis and nested H2 subsections lie inside the heading at `headingIndex`.
 */
export function getHeadingChildCounts(
  blocks: ScoreBlock[],
  headingIndex: number,
): { sangatiCount: number; subsectionCount: number } {
  const { start, end } = getHeadingSubtreeRange(blocks, headingIndex);
  let sangatiCount = 0;
  let subsectionCount = 0;

  for (let i = start + 1; i < end; i++) {
    const b = blocks[i];
    if (isHeadingBlock(b)) {
      subsectionCount += 1;
    } else {
      sangatiCount += 1;
    }
  }

  return { sangatiCount, subsectionCount };
}

/**
 * Returns the set of visible block indices given a set of collapsed heading indices.
 * Collapsing an H1 hides all its nested H2 headings and saṅgatis until the next H1;
 * collapsing an H2 hides its saṅgatis until the next H2 or H1.
 */
export function getVisibleBlockIndices(
  blocks: ScoreBlock[],
  collapsedHeadings: ReadonlySet<number>,
): Set<number> {
  const visible = new Set<number>();
  let hiddenUntilLevel: HeadingLevel | null = null;

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];

    if (hiddenUntilLevel !== null) {
      if (isHeadingBlock(b) && b.level <= hiddenUntilLevel) {
        // Exited the collapsed ancestor subtree!
        hiddenUntilLevel = null;
      } else {
        continue;
      }
    }

    visible.add(i);

    if (isHeadingBlock(b) && collapsedHeadings.has(i)) {
      hiddenUntilLevel = b.level;
    }
  }

  return visible;
}

/**
 * Migrates any legacy `sangati.section` strings into independent H1 `HeadingBlock`
 * entries immediately preceding those saṅgatis. Returns `{ blocks, migrated }`.
 */
export function migrateLegacySectionHeaders(blocks: ScoreBlock[]): {
  blocks: ScoreBlock[];
  migrated: boolean;
} {
  let migrated = false;
  const out: ScoreBlock[] = [];

  for (const b of blocks) {
    if (isSangatiBlock(b) && b.section && b.section.trim().length > 0) {
      migrated = true;
      const heading: HeadingBlock = {
        kind: 'heading',
        level: 1,
        text: b.section.trim(),
      };
      const cleaned: SangatiBlock = { ...b };
      delete cleaned.section;
      out.push(heading, cleaned);
    } else {
      out.push(b);
    }
  }

  return { blocks: out, migrated };
}

/**
 * Remaps a collapsed-heading index set after a block moves, is inserted, or is removed
 * so collapse state stays cleanly synced with block mutations.
 */
export function shiftCollapsedOnInsert(
  prev: Set<number>,
  insertIndex: number,
  count = 1,
): Set<number> {
  const next = new Set<number>();
  for (const idx of prev) {
    next.add(idx >= insertIndex ? idx + count : idx);
  }
  return next;
}

export function shiftCollapsedOnRemove(
  prev: Set<number>,
  removeIndex: number,
): Set<number> {
  const next = new Set<number>();
  for (const idx of prev) {
    if (idx === removeIndex) continue;
    next.add(idx > removeIndex ? idx - 1 : idx);
  }
  return next;
}

export function shiftCollapsedOnMove(
  prev: Set<number>,
  fromIndex: number,
  toIndex: number,
): Set<number> {
  const next = new Set<number>();
  for (const idx of prev) {
    if (idx === fromIndex) {
      next.add(toIndex);
    } else if (idx === toIndex) {
      next.add(fromIndex);
    } else {
      next.add(idx);
    }
  }
  return next;
}
