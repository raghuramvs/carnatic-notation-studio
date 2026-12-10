import { useEffect, useState } from 'react';
import {
  isHeadingBlock,
  isTextBlock,
  type ScoreBlock,
  type ScoreUnit,
} from '../types/score';
import { deepClone } from './scoreMath';
import { formatSubscriptUnicode } from './swaraScript';

export const UNITS_CLIPBOARD_MIME = 'application/x-carnatic-units+json';
export const BLOCKS_CLIPBOARD_MIME = 'application/x-carnatic-blocks+json';

const UNITS_STORAGE_KEY = 'carnatic_studio_clipboard_units_v1';
const BLOCKS_STORAGE_KEY = 'carnatic_studio_clipboard_blocks_v1';

export interface CopiedUnitsPayload {
  kind: 'units';
  units: ScoreUnit[];
  plainText: string;
  copiedAt: number;
}

export interface CopiedBlocksPayload {
  kind: 'blocks';
  blocks: ScoreBlock[];
  summary: string;
  plainText: string;
  copiedAt: number;
}

let memoryUnits: CopiedUnitsPayload | null = null;
let memoryBlocks: CopiedBlocksPayload | null = null;

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of listeners) fn();
}

function readStorage<T>(key: string): T | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage errors in private/restricted browser contexts
  }
}

/**
 * Formats a slice of `ScoreUnit`s as readable plain text (preserving subscripts,
 * octave marks, and underline grouping brackets) for external clipboard pasting
 * and for matching in-app rich pastes when browsers strip custom MIME types.
 */
export function formatUnitsAsPlainText(units: ScoreUnit[]): string {
  if (units.length === 0) return '';
  const parts: string[] = [];
  let i = 0;
  while (i < units.length) {
    const u = units[i].u;
    const run: ScoreUnit[] = [units[i]];
    i += 1;
    while (i < units.length && units[i].u === u && !(units[i].u > 0 && units[i].brk)) {
      run.push(units[i]);
      i += 1;
    }
    const tokens = run.map((unit) => {
      if (unit.n === ',') return ',';
      const base = unit.sub ? `${unit.n}${formatSubscriptUnicode(unit.sub)}` : unit.n;
      if (unit.oct === '.') return `${base}.`;
      if (unit.oct === "'") return `${base}'`;
      return base;
    });
    const joined = tokens.join(' ');
    parts.push(u > 0 ? `${'['.repeat(u)}${joined}${']'.repeat(u)}` : joined);
  }
  return parts.join(' ');
}

/**
 * Writes text to the OS clipboard using the async Clipboard API with a silent
 * fallback for restricted/Safari contexts so copying never throws or drops data.
 */
export function writeSystemClipboardText(text: string): void {
  if (!text) return;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {
        // Ignore permission rejections; in-app rich clipboard still holds full data
      });
    }
  } catch {
    // Ignore
  }
}

/**
 * Saves a slice of `ScoreUnit`s (with all annotations: speed underlines, subgroup
 * breaks, octave dots, subscripts, and aligned sāhitya syllables) into both the
 * persistent in-app clipboard and optionally the native clipboard event.
 */
export function copyRichUnits(
  units: ScoreUnit[],
  clipboardData?: DataTransfer | null,
): CopiedUnitsPayload | null {
  if (units.length === 0) return null;
  const cloned = deepClone(units);
  const plainText = formatUnitsAsPlainText(cloned);
  const payload: CopiedUnitsPayload = {
    kind: 'units',
    units: cloned,
    plainText,
    copiedAt: Date.now(),
  };

  memoryUnits = payload;
  writeStorage(UNITS_STORAGE_KEY, payload);
  notifyListeners();

  if (clipboardData) {
    try {
      clipboardData.setData(UNITS_CLIPBOARD_MIME, JSON.stringify(payload));
      clipboardData.setData('text/plain', plainText);
    } catch {
      writeSystemClipboardText(plainText);
    }
  } else {
    writeSystemClipboardText(plainText);
  }

  return payload;
}

export function getCopiedUnits(): CopiedUnitsPayload | null {
  if (memoryUnits) return memoryUnits;
  const stored = readStorage<CopiedUnitsPayload>(UNITS_STORAGE_KEY);
  if (stored?.kind === 'units' && Array.isArray(stored.units) && stored.units.length > 0) {
    memoryUnits = stored;
    return stored;
  }
  return null;
}

/**
 * Resolves a paste event inside a swara editor:
 * 1. If the native clipboard carries our custom MIME JSON payload, returns those
 *    exact rich `ScoreUnit[]` (preserving underlines, splits, octave dots,
 *    subscripts, and aligned sāhitya syllables).
 * 2. Otherwise (e.g. Safari/iPadOS strips custom MIME types), if the pasted
 *    plain text matches our most recently copied in-app units' plain text (or
 *    plain text is empty while in-app units exist), returns the rich `ScoreUnit[]`.
 * 3. Otherwise returns `null` so the caller falls back to parsing external text.
 */
export function resolveRichUnitsFromPaste(
  clipboardData?: DataTransfer | null,
): ScoreUnit[] | null {
  if (clipboardData) {
    try {
      const custom = clipboardData.getData(UNITS_CLIPBOARD_MIME);
      if (custom) {
        const parsed = JSON.parse(custom) as CopiedUnitsPayload;
        if (parsed?.kind === 'units' && Array.isArray(parsed.units) && parsed.units.length > 0) {
          return deepClone(parsed.units);
        }
      }
    } catch {
      // Fall through to plain-text match
    }

    const pastedPlain = clipboardData.getData('text/plain')?.trim() ?? '';
    const stored = getCopiedUnits();
    if (stored && stored.units.length > 0) {
      if (!pastedPlain || pastedPlain === stored.plainText.trim()) {
        return deepClone(stored.units);
      }
    }
    return null;
  }

  const stored = getCopiedUnits();
  return stored && stored.units.length > 0 ? deepClone(stored.units) : null;
}

/**
 * Builds a concise human-readable label for a copied block or section
 * (e.g. `1 line`, `“Pallavi” (4 blocks)`, `1 text line`).
 */
export function summarizeCopiedBlocks(blocks: ScoreBlock[]): string {
  if (blocks.length === 0) return '';
  if (blocks.length === 1) {
    const b = blocks[0];
    if (isHeadingBlock(b)) {
      const title = b.text.trim();
      return title ? `“${title.slice(0, 18)}${title.length > 18 ? '…' : ''}”` : '1 heading';
    }
    if (isTextBlock(b)) return '1 text line';
    return b.number?.trim() ? `line #${b.number.trim()}` : '1 line';
  }
  const first = blocks[0];
  if (isHeadingBlock(first) && first.text.trim()) {
    const title = first.text.trim();
    const short = title.length > 16 ? `${title.slice(0, 15)}…` : title;
    return `“${short}” (${blocks.length})`;
  }
  return `${blocks.length} blocks`;
}

/**
 * Saves one or more full `ScoreBlock`s (entire lines or full H1/H2 section
 * subtrees with all swaras, annotations, syllables, labels, and text lines)
 * into our persistent rich clipboard, and writes readable plain text to the
 * OS clipboard for external pasting.
 */
export function copyRichBlocks(
  blocks: ScoreBlock[],
  plainText = '',
  customSummary?: string,
): CopiedBlocksPayload | null {
  if (blocks.length === 0) return null;
  const cloned = deepClone(blocks);
  const payload: CopiedBlocksPayload = {
    kind: 'blocks',
    blocks: cloned,
    summary: customSummary || summarizeCopiedBlocks(cloned),
    plainText,
    copiedAt: Date.now(),
  };

  memoryBlocks = payload;
  writeStorage(BLOCKS_STORAGE_KEY, payload);
  notifyListeners();

  if (plainText) {
    writeSystemClipboardText(plainText);
  }

  return payload;
}

export function getCopiedBlocks(): CopiedBlocksPayload | null {
  if (memoryBlocks) return memoryBlocks;
  const stored = readStorage<CopiedBlocksPayload>(BLOCKS_STORAGE_KEY);
  if (stored?.kind === 'blocks' && Array.isArray(stored.blocks) && stored.blocks.length > 0) {
    memoryBlocks = stored;
    return stored;
  }
  return null;
}

export function clearCopiedBlocks(): void {
  memoryBlocks = null;
  writeStorage(BLOCKS_STORAGE_KEY, null);
  notifyListeners();
}

export function clearCopiedUnits(): void {
  memoryUnits = null;
  writeStorage(UNITS_STORAGE_KEY, null);
  notifyListeners();
}

/**
 * React hook subscribing to live rich block & unit clipboard state (including
 * cross-tab updates via the browser `storage` event).
 */
export function useNotationClipboard(): {
  copiedBlocks: CopiedBlocksPayload | null;
  copiedUnits: CopiedUnitsPayload | null;
} {
  const [snapshot, setSnapshot] = useState(() => ({
    copiedBlocks: getCopiedBlocks(),
    copiedUnits: getCopiedUnits(),
  }));

  useEffect(() => {
    const sync = () => {
      setSnapshot({
        copiedBlocks: getCopiedBlocks(),
        copiedUnits: getCopiedUnits(),
      });
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === BLOCKS_STORAGE_KEY) {
        memoryBlocks = null;
        sync();
      } else if (e.key === UNITS_STORAGE_KEY) {
        memoryUnits = null;
        sync();
      }
    };
    listeners.add(sync);
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return snapshot;
}
