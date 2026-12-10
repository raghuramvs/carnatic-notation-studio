import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Underline,
  RemoveFormatting,
  SplitSquareHorizontal,
  CheckCircle2,
  AlertTriangle,
  CircleDot,
  ArrowLeft,
  ArrowRight,
  ArrowLeftToLine,
  ArrowRightToLine,
  MousePointerClick,
  ClipboardCopy,
  ClipboardPaste,
  Check,
} from 'lucide-react';
import {
  DUR,
  SUBSCRIPT_OPTIONS,
  type OctaveMark,
  type ScoreUnit,
  type UnderlineLevel,
} from '../types/score';
import { deepClone, isOutOfRaga } from '../utils/scoreMath';
import {
  adjustUnderlinesInRange,
  formatNum,
  resolveInheritedUnderline,
  setOctaveInRange,
  setSubscriptInRange,
  setUnderlineInRange,
  snapUnitsToGrid,
  splitOrJoinUnderlineRange,
  toggleUnderlineBreakAt,
  type SnappedUnit,
} from '../utils/freeTextGrid';
import {
  moveSyllable,
  nudgeSyllable,
  rippleShiftSyllables,
  setUnitSyllable,
} from '../utils/sahityaAlign';
import { getVisualRowSlicesForCells, isCycleBoundaryBefore } from '../utils/talaLayout';
import {
  formatSahityaForScript,
  getSahityaFontClass,
  parseSahityaFromScript,
  type SahityaScript,
} from '../utils/transliteration';
import {
  buildDisplaySwaraTokens,
  formatSwaraGlyph,
  getSwaraFontClass,
  isIndicSwaraScript,
  parseSwaraKeyEvent,
  parseSwaraStreamWithSubscripts,
} from '../utils/swaraScript';
import {
  copyRichUnits,
  resolveRichUnitsFromPaste,
  useNotationClipboard,
} from '../utils/notationClipboard';

interface SwaraFreeTextEditorProps {
  blockIndex: number;
  units: ScoreUnit[];
  pattern: number[] | null;
  cyclesPerLine?: number;
  isBridge?: boolean;
  allowedSwaras: Set<string> | null;
  sahityaScript?: SahityaScript;
  /** When non-null, clicking any swara/slot places this syllable directly under it */
  pendingSyllable?: string | null;
  onPlaceSyllable?: (flatIndex: number) => void;
  onChange: (nextUnits: ScoreUnit[]) => void;
}

function groupSnappedByUnderline(items: SnappedUnit[]): SnappedUnit[][] {
  if (items.length === 0) return [];
  const runs: SnappedUnit[][] = [];
  let cur: SnappedUnit[] = [items[0]];
  for (let i = 1; i < items.length; i++) {
    const prev = cur[cur.length - 1];
    const sameSpeed = items[i].unit.u === prev.unit.u;
    const hasSplit = items[i].unit.u > 0 && Boolean(items[i].unit.brk);
    if (sameSpeed && !hasSplit) {
      cur.push(items[i]);
    } else {
      runs.push(cur);
      cur = [items[i]];
    }
  }
  runs.push(cur);
  return runs;
}

function underlineStyle(u: UnderlineLevel): React.CSSProperties {
  if (u === 1) return { borderBottom: '1.5px solid var(--swara-rule)' };
  if (u === 2) return { borderBottom: '3.5px double var(--swara-rule)' };
  if (u >= 3) {
    return {
      borderBottom: '3.5px double var(--swara-rule)',
      boxShadow: '0 2.5px 0 0 var(--swara-rule)',
    };
  }
  return {};
}

const AKSHARA_PX = 38;
const MIN_SLOT_PX = 28;

function slotWidthPx(u: UnderlineLevel): number {
  return Math.max(MIN_SLOT_PX, Math.round((DUR[u] ?? 1) * AKSHARA_PX));
}

export function SwaraFreeTextEditor({
  blockIndex,
  units,
  pattern,
  cyclesPerLine,
  isBridge = false,
  allowedSwaras,
  sahityaScript = 'iso',
  pendingSyllable = null,
  onPlaceSyllable,
  onChange,
}: SwaraFreeTextEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const [swaraFocused, setSwaraFocused] = useState(false);
  const [activeSylIndex, setActiveSylIndex] = useState<number | null>(null);
  const [dragSylFrom, setDragSylFrom] = useState<number | null>(null);
  const [dragSylOver, setDragSylOver] = useState<number | null>(null);
  const [anchor, setAnchor] = useState(units.length);
  const [focusPos, setFocusPos] = useState(units.length);
  /** Remembers the underline level of a just-deleted note while the caret stays put (Docs/Word style) */
  const [deletedUnderline, setDeletedUnderline] = useState<UnderlineLevel | null>(null);
  /** Arms a subgroup break on the very next typed note when typing continuously in a fast underlined passage */
  const [pendingSplit, setPendingSplit] = useState(false);
  const [copiedFlash, setCopiedFlash] = useState(false);
  const { copiedUnits } = useNotationClipboard();

  const isPlacing = Boolean(pendingSyllable && onPlaceSyllable);
  const displayPendingSyllable = pendingSyllable
    ? formatSahityaForScript(pendingSyllable, sahityaScript)
    : null;

  // Clamp selection bounds whenever units shrink externally (e.g. undo)
  const clampedAnchor = Math.min(anchor, units.length);
  const clampedFocus = Math.min(focusPos, units.length);
  const selStart = Math.min(clampedAnchor, clampedFocus);
  const selEnd = Math.max(clampedAnchor, clampedFocus);
  const hasSelection = selStart < selEnd;
  const selectedCount = selEnd - selStart;

  const snap = useMemo(
    () => snapUnitsToGrid(units, pattern, { isBridge, cyclesPerLine }),
    [units, pattern, isBridge, cyclesPerLine],
  );

  // Determine whether a (swara, comma) pair inside a cell may merge into a single Indic long vowel.
  // Never merge across a cell-boundary straddle, an explicit underline split, or a caret/selection split landing mid-pair.
  const canMergeVisualPair = (first: SnappedUnit, second: SnappedUnit): boolean => {
    if (first.straddlesBoundary || second.straddlesBoundary) return false;
    if (second.unit.u > 0 && second.unit.brk) return false;
    if (swaraFocused && !hasSelection && clampedFocus === second.flatIndex) return false;
    if (hasSelection && (selStart === second.flatIndex || selEnd === second.flatIndex)) return false;
    return true;
  };

  // Visual token boundaries (for crisp Arrow/Shift+Arrow navigation & Ctrl+U over merged long vowels)
  // and visible primary syllable indices (so Space/Tab/Arrow skips hidden merged comma slots).
  const { tokenBoundaries, visibleSylIndices } = useMemo(() => {
    const boundaries: number[] = [0];
    const sylIdxs: number[] = [];
    for (const cell of snap.cells) {
      const tokens = buildDisplaySwaraTokens(
        cell.units,
        (su) => su.unit,
        sahityaScript,
        (a, b) => !a.straddlesBoundary && !b.straddlesBoundary && !(b.unit.u > 0 && b.unit.brk),
      );
      for (const tok of tokens) {
        sylIdxs.push(tok.primary.flatIndex);
        const endPos = tok.items[tok.items.length - 1].flatIndex + 1;
        boundaries.push(endPos);
      }
    }
    if (boundaries[boundaries.length - 1] !== units.length) {
      boundaries.push(units.length);
    }
    return { tokenBoundaries: boundaries, visibleSylIndices: sylIdxs };
  }, [snap.cells, sahityaScript, units.length]);

  function stepBoundary(pos: number, dir: -1 | 1): number {
    if (dir < 0) {
      for (let i = tokenBoundaries.length - 1; i >= 0; i--) {
        if (tokenBoundaries[i] < pos) return tokenBoundaries[i];
      }
      return 0;
    }
    for (let i = 0; i < tokenBoundaries.length; i++) {
      if (tokenBoundaries[i] > pos) return tokenBoundaries[i];
    }
    return units.length;
  }

  function stepVisibleSyl(fromIndex: number, dir: -1 | 1): number {
    if (visibleSylIndices.length === 0) return fromIndex;
    if (dir > 0) {
      for (const idx of visibleSylIndices) {
        if (idx > fromIndex) return idx;
      }
      return visibleSylIndices[visibleSylIndices.length - 1];
    }
    for (let i = visibleSylIndices.length - 1; i >= 0; i--) {
      if (visibleSylIndices[i] < fromIndex) return visibleSylIndices[i];
    }
    return visibleSylIndices[0];
  }

  useEffect(() => {
    const onMouseUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('mouseup', onMouseUp);
    return () => window.removeEventListener('mouseup', onMouseUp);
  }, []);

  function focusSylSlot(targetIdx: number) {
    if (targetIdx < 0 || targetIdx >= units.length) return;
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLInputElement>(
        `[data-ft-syl="b${blockIndex}-u${targetIdx}"]`,
      );
      if (el) {
        el.focus();
        el.select();
      }
    });
  }

  function findNextSwaraIndex(fromIndex: number, dir: 1 | -1): number {
    let i = fromIndex + dir;
    while (i >= 0 && i < units.length) {
      if (units[i].n !== ',') return i;
      i += dir;
    }
    return Math.max(0, Math.min(units.length - 1, fromIndex + dir));
  }

  function setCaret(pos: number, extend = false) {
    const clamped = Math.max(0, Math.min(units.length, pos));
    setDeletedUnderline(null);
    setPendingSplit(false);
    if (extend) {
      setFocusPos(clamped);
    } else {
      setAnchor(clamped);
      setFocusPos(clamped);
    }
  }

  /** Target range for formatting actions: active selection, or the visual token immediately before caret */
  function getFormatRange(): [number, number] | null {
    if (hasSelection) return [selStart, selEnd];
    if (clampedFocus > 0) {
      return [stepBoundary(clampedFocus, -1), clampedFocus];
    }
    if (units.length > 0) {
      return [0, stepBoundary(0, 1)];
    }
    return null;
  }

  function applyUnderlineDelta(delta: 1 | -1) {
    const range = getFormatRange();
    if (!range) return;
    onChange(adjustUnderlinesInRange(units, range[0], range[1], delta));
    containerRef.current?.focus();
  }

  function applyUnderlineLevel(level: UnderlineLevel) {
    const range = getFormatRange();
    if (!range) return;
    onChange(setUnderlineInRange(units, range[0], range[1], level));
    containerRef.current?.focus();
  }

  function applyOctave(oct: OctaveMark) {
    const range = getFormatRange();
    if (!range) return;
    onChange(setOctaveInRange(units, range[0], range[1], oct));
    containerRef.current?.focus();
  }

  function applySubscript(sub: string) {
    const range = getFormatRange();
    if (!range) return;
    onChange(setSubscriptInRange(units, range[0], range[1], sub));
    containerRef.current?.focus();
  }

  const activeSubscript = useMemo(() => {
    const range = getFormatRange();
    if (!range) return '';
    const swaras = units.slice(range[0], range[1]).filter((u) => u.n !== ',');
    if (swaras.length === 0) return '';
    const first = swaras[0].sub ?? '';
    return first && swaras.every((u) => (u.sub ?? '') === first) ? first : '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSelection, selStart, selEnd, clampedFocus, units, tokenBoundaries]);

  function applySplitOrJoinUnderline() {
    if (hasSelection) {
      onChange(splitOrJoinUnderlineRange(units, selStart, selEnd));
      setPendingSplit(false);
      containerRef.current?.focus();
      return;
    }

    // Caret sits directly between two same-speed underlined notes -> toggle split right here
    if (
      clampedFocus > 0 &&
      clampedFocus < units.length &&
      units[clampedFocus].u > 0 &&
      units[clampedFocus - 1].u === units[clampedFocus].u
    ) {
      onChange(toggleUnderlineBreakAt(units, clampedFocus));
      setPendingSplit(false);
      containerRef.current?.focus();
      return;
    }

    // Caret is at the end of (or after) an underlined note while typing -> arm next typed note to open a fresh subgroup
    const inheritedU = resolveInheritedUnderline(units, selStart, selEnd, deletedUnderline);
    if (inheritedU > 0) {
      setPendingSplit((prev) => !prev);
      containerRef.current?.focus();
    }
  }

  function handleNudgeActiveSyl(delta: -1 | 1) {
    if (activeSylIndex == null) return;
    const { units: next, nextIndex } = nudgeSyllable(units, activeSylIndex, delta);
    if (next !== units) {
      onChange(next);
      setActiveSylIndex(nextIndex);
      focusSylSlot(nextIndex);
    }
  }

  function handleRippleActiveSyl(delta: -1 | 1) {
    if (activeSylIndex == null) return;
    const next = rippleShiftSyllables(units, activeSylIndex, delta);
    if (next !== units) {
      onChange(next);
      const nextIdx = Math.max(0, Math.min(units.length - 1, activeSylIndex + delta));
      setActiveSylIndex(nextIdx);
      focusSylSlot(nextIdx);
    }
  }

  function insertRichUnitsAtCaret(richUnits: ScoreUnit[]) {
    if (richUnits.length === 0) return;
    const cloned = deepClone(richUnits);
    const next = deepClone(units);
    next.splice(selStart, selEnd - selStart, ...cloned);
    const nextPos = selStart + cloned.length;
    onChange(next);
    setDeletedUnderline(null);
    setPendingSplit(false);
    setAnchor(nextPos);
    setFocusPos(nextPos);
  }

  function copySelectedOrAllUnits(clipboardData?: DataTransfer | null) {
    const slice = hasSelection ? units.slice(selStart, selEnd) : units;
    if (slice.length === 0) return;
    copyRichUnits(slice, clipboardData);
    setCopiedFlash(true);
    window.setTimeout(() => setCopiedFlash(false), 1200);
  }

  function cutSelectedUnits(clipboardData?: DataTransfer | null) {
    if (!hasSelection) return;
    copyRichUnits(units.slice(selStart, selEnd), clipboardData);
    deleteBackward();
  }

  function pasteUnitsFromAppClipboard() {
    const rich = resolveRichUnitsFromPaste(null);
    if (rich && rich.length > 0) {
      insertRichUnitsAtCaret(rich);
      containerRef.current?.focus();
    }
  }

  function insertTextAtCaret(raw: string) {
    const accepted = parseSwaraStreamWithSubscripts(raw);
    if (accepted.length === 0) return;

    const inheritedU = resolveInheritedUnderline(units, selStart, selEnd, deletedUnderline);
    const newUnits: ScoreUnit[] = accepted.map((tok, idx) => ({
      n: tok.n,
      u: inheritedU,
      oct: '',
      syl: '',
      ...(tok.sub ? { sub: tok.sub } : {}),
      ...(idx === 0 && pendingSplit && inheritedU > 0 ? { brk: true } : {}),
    }));

    const next = deepClone(units);
    next.splice(selStart, selEnd - selStart, ...newUnits);
    const nextPos = selStart + newUnits.length;
    onChange(next);
    setDeletedUnderline(null);
    setPendingSplit(false);
    setAnchor(nextPos);
    setFocusPos(nextPos);
  }

  function deleteBackward() {
    if (hasSelection) {
      const removedU = units[selStart]?.u ?? null;
      const next = deepClone(units);
      next.splice(selStart, selEnd - selStart);
      onChange(next);
      setDeletedUnderline(removedU);
      setAnchor(selStart);
      setFocusPos(selStart);
      return;
    }
    if (clampedFocus === 0) return;
    const removedU = units[clampedFocus - 1]?.u ?? null;
    const next = deepClone(units);
    next.splice(clampedFocus - 1, 1);
    onChange(next);
    setDeletedUnderline(removedU);
    setAnchor(clampedFocus - 1);
    setFocusPos(clampedFocus - 1);
  }

  function deleteForward() {
    if (hasSelection) {
      const removedU = units[selStart]?.u ?? null;
      const next = deepClone(units);
      next.splice(selStart, selEnd - selStart);
      onChange(next);
      setDeletedUnderline(removedU);
      setAnchor(selStart);
      setFocusPos(selStart);
      return;
    }
    if (clampedFocus >= units.length) return;
    const removedU = units[clampedFocus]?.u ?? null;
    const next = deepClone(units);
    next.splice(clampedFocus, 1);
    onChange(next);
    setDeletedUnderline(removedU);
    setAnchor(clampedFocus);
    setFocusPos(clampedFocus);
  }

  function handleSwaraKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    // Never hijack keystrokes originating inside an inline syllable <input>
    if (e.target instanceof HTMLInputElement) return;

    const mod = e.ctrlKey || e.metaKey;
    if (mod) {
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'y' || k === 's') return;

      if (k === 'a') {
        e.preventDefault();
        setAnchor(0);
        setFocusPos(units.length);
        return;
      }
      if (k === 'u') {
        e.preventDefault();
        applyUnderlineDelta(e.shiftKey ? -1 : 1);
        return;
      }
      if (k === 'c' && hasSelection) {
        e.preventDefault();
        copySelectedOrAllUnits();
        return;
      }
      if (k === 'x' && hasSelection) {
        e.preventDefault();
        cutSelectedUnits();
        return;
      }
      return;
    }

    if (e.altKey) {
      if (e.code === 'Digit1' || e.key === '1') {
        e.preventDefault();
        applySubscript('1');
        return;
      }
      if (e.code === 'Digit2' || e.key === '2') {
        e.preventDefault();
        applySubscript('2');
        return;
      }
      if (e.code === 'Digit3' || e.key === '3') {
        e.preventDefault();
        applySubscript('3');
        return;
      }
      if (e.code === 'Digit0' || e.key === '0') {
        e.preventDefault();
        applySubscript('');
        return;
      }
      return;
    }

    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        if (!e.shiftKey && hasSelection) {
          setCaret(selStart);
        } else {
          setCaret(stepBoundary(clampedFocus, -1), e.shiftKey);
        }
        return;
      case 'ArrowRight':
        e.preventDefault();
        if (!e.shiftKey && hasSelection) {
          setCaret(selEnd);
        } else {
          setCaret(stepBoundary(clampedFocus, 1), e.shiftKey);
        }
        return;
      case 'Home':
        e.preventDefault();
        setCaret(0, e.shiftKey);
        return;
      case 'End':
        e.preventDefault();
        setCaret(units.length, e.shiftKey);
        return;
      case 'Enter':
        if (e.shiftKey && units.length > 0) {
          e.preventDefault();
          focusSylSlot(Math.min(clampedFocus, units.length - 1));
        }
        return;
      case 'ArrowUp': {
        e.preventDefault();
        const range = getFormatRange();
        if (!range) return;
        const slice = units.slice(range[0], range[1]).filter((u) => u.n !== ',');
        const allTara = slice.length > 0 && slice.every((u) => u.oct === "'");
        applyOctave(allTara ? '' : "'");
        return;
      }
      case 'ArrowDown': {
        e.preventDefault();
        const range = getFormatRange();
        if (!range) return;
        const slice = units.slice(range[0], range[1]).filter((u) => u.n !== ',');
        const allMandra = slice.length > 0 && slice.every((u) => u.oct === '.');
        applyOctave(allMandra ? '' : '.');
        return;
      }
      case 'Backspace':
        e.preventDefault();
        deleteBackward();
        return;
      case 'Delete':
        e.preventDefault();
        deleteForward();
        return;
      case ' ':
      case '/':
        e.preventDefault();
        applySplitOrJoinUnderline();
        return;
      case '0':
      case '1':
      case '2':
      case '3':
        e.preventDefault();
        applyUnderlineLevel(Number(e.key) as UnderlineLevel);
        return;
      default:
        break;
    }

    if (parseSwaraKeyEvent(e.key).length > 0) {
      e.preventDefault();
      insertTextAtCaret(e.key);
    } else if (e.key.length === 1) {
      e.preventDefault();
    }
  }

  function handleSylKeyDown(e: React.KeyboardEvent<HTMLInputElement>, flatIndex: number) {
    e.stopPropagation();

    // Alt+←/→ nudges this syllable; Alt+Shift+←/→ ripple-shifts from this slot onward
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      if (e.shiftKey) {
        handleRippleActiveSyl(delta);
      } else {
        handleNudgeActiveSyl(delta);
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Space or hyphen advances to the next visible slot (MuseScore-style lyric flow)
    if (e.key === ' ' || e.key === '-') {
      e.preventDefault();
      focusSylSlot(stepVisibleSyl(flatIndex, 1));
      return;
    }

    // Enter jumps directly to the next non-comma swara (Shift+Enter jumps back)
    if (e.key === 'Enter') {
      e.preventDefault();
      focusSylSlot(findNextSwaraIndex(flatIndex, e.shiftKey ? -1 : 1));
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      focusSylSlot(stepVisibleSyl(flatIndex, e.shiftKey ? -1 : 1));
      return;
    }

    const input = e.currentTarget;
    if (
      e.key === 'ArrowRight' &&
      input.selectionStart === input.value.length &&
      input.selectionEnd === input.value.length
    ) {
      e.preventDefault();
      focusSylSlot(stepVisibleSyl(flatIndex, 1));
      return;
    }
    if (e.key === 'ArrowLeft' && input.selectionStart === 0 && input.selectionEnd === 0) {
      e.preventDefault();
      focusSylSlot(stepVisibleSyl(flatIndex, -1));
      return;
    }
    if (e.key === 'Backspace' && input.value === '' && flatIndex > 0) {
      e.preventDefault();
      focusSylSlot(stepVisibleSyl(flatIndex, -1));
    }
  }

  function handleCopy(e: React.ClipboardEvent<HTMLDivElement>) {
    if (e.target instanceof HTMLInputElement) return;
    if (!hasSelection) return;
    e.preventDefault();
    copySelectedOrAllUnits(e.clipboardData);
  }

  function handleCut(e: React.ClipboardEvent<HTMLDivElement>) {
    if (e.target instanceof HTMLInputElement) return;
    if (!hasSelection) return;
    e.preventDefault();
    cutSelectedUnits(e.clipboardData);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLDivElement>) {
    if (e.target instanceof HTMLInputElement) return;
    e.preventDefault();
    const rich = resolveRichUnitsFromPaste(e.clipboardData);
    if (rich && rich.length > 0) {
      insertRichUnitsAtCaret(rich);
      return;
    }
    const text = e.clipboardData.getData('text/plain');
    if (text) insertTextAtCaret(text);
  }

  function tokenIndexFromPointer(
    e: React.MouseEvent<HTMLSpanElement>,
    startIndex: number,
    endIndex: number,
  ): number {
    const rect = e.currentTarget.getBoundingClientRect();
    const isRightHalf = e.clientX - rect.left >= rect.width / 2;
    return isRightHalf ? endIndex : startIndex;
  }

  function renderCaret(index: number) {
    if (!swaraFocused || isPlacing || hasSelection || clampedFocus !== index) return null;
    return (
      <span
        aria-hidden="true"
        className="inline-block w-[2px] h-5 bg-[#1F4B4C] dark:bg-[#66C2C4] rounded-full -mx-[1px] animate-pulse self-center shrink-0"
      />
    );
  }

  function renderSwaraRun(run: SnappedUnit[], runIdx: number) {
    const uLevel = run[0].unit.u;
    const isIndic = isIndicSwaraScript(sahityaScript);
    const displayTokens = buildDisplaySwaraTokens(
      run,
      (su) => su.unit,
      sahityaScript,
      canMergeVisualPair,
    );

    return (
      <div
        key={runIdx}
        style={underlineStyle(uLevel)}
        className="inline-flex items-center pb-[3px]"
      >
        {displayTokens.map((tok) => {
          const su = tok.primary;
          const { unit, flatIndex } = su;
          const endIndex = tok.items[tok.items.length - 1].flatIndex + 1;
          const straddlesBoundary = tok.items.some((item) => item.straddlesBoundary);
          const isSelected =
            !isPlacing && hasSelection && flatIndex < selEnd && endIndex > selStart;
          const isSylActive =
            activeSylIndex !== null && activeSylIndex >= flatIndex && activeSylIndex < endIndex;
          const isDropTarget =
            dragSylOver !== null && dragSylOver >= flatIndex && dragSylOver < endIndex;
          const outOfScale = isOutOfRaga(unit, allowedSwaras);
          const width = tok.items.reduce((sum, item) => sum + slotWidthPx(item.unit.u), 0);

          return (
            <React.Fragment key={flatIndex}>
              {renderCaret(flatIndex)}
              <span
                onMouseDown={(e) => {
                  e.stopPropagation();
                  if (isPlacing && onPlaceSyllable) {
                    e.preventDefault();
                    onPlaceSyllable(flatIndex);
                    return;
                  }
                  setActiveSylIndex(null);
                  setDeletedUnderline(null);
                  containerRef.current?.focus();
                  const pos = tokenIndexFromPointer(e, flatIndex, endIndex);
                  draggingRef.current = true;
                  if (e.shiftKey) {
                    setFocusPos(pos);
                  } else {
                    setAnchor(pos);
                    setFocusPos(pos);
                  }
                }}
                onMouseEnter={(e) => {
                  if (!draggingRef.current || isPlacing) return;
                  const pos = tokenIndexFromPointer(e, flatIndex, endIndex);
                  setFocusPos(pos);
                }}
                onDoubleClick={(e) => {
                  if (isPlacing) return;
                  e.stopPropagation();
                  setAnchor(flatIndex);
                  setFocusPos(endIndex);
                }}
                style={{ width: `${width}px` }}
                title={
                  isPlacing
                    ? `Click to place "${displayPendingSyllable}" under ${tok.text}`
                    : straddlesBoundary
                      ? 'This note straddles a tāla cell boundary — adjust speed or add a comma/note'
                      : outOfScale
                        ? `Swara "${tok.text}" is outside the rāga's ārōhaṇa/avarōhaṇa`
                        : tok.isLongVowel
                          ? `${tok.text} = ${unit.n} , (2× beat at same speed · Backspace shortens to ${formatSwaraGlyph(unit.n, sahityaScript)})`
                          : undefined
                }
                className={`relative inline-flex items-center justify-center text-sm leading-6 select-none transition-colors ${getSwaraFontClass(
                  sahityaScript,
                )} ${
                  isPlacing
                    ? 'cursor-pointer hover:bg-[#A9762F]/20 hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] rounded-xs'
                    : 'cursor-text'
                } ${
                  isSelected
                    ? 'bg-[#1F4B4C]/20 dark:bg-[#58B4B6]/30 text-[#102E2F] dark:text-white rounded-xs'
                    : isDropTarget
                      ? 'bg-[#A9762F]/25 rounded-xs'
                      : isSylActive
                        ? 'bg-[#A9762F]/12 dark:bg-[#D9A24E]/20 text-[#1F4B4C] dark:text-[#66C2C4] font-semibold rounded-xs'
                        : straddlesBoundary
                          ? 'bg-[#F8CECE] dark:bg-[#5E2828] text-[#8E2A2A] dark:text-[#F8B4B4] font-semibold rounded-xs'
                          : outOfScale
                            ? 'text-[#A06210] dark:text-[#F0BE66] font-semibold'
                            : 'text-[#2A2420] dark:text-[#EFEAE0]'
                }`}
              >
                {unit.oct === "'" && (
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
                <span className="inline-flex items-baseline leading-6">
                  <span>{tok.text}</span>
                  {unit.sub && (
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
                      {unit.sub}
                    </span>
                  )}
                </span>
                {unit.oct === '.' && (
                  <svg
                    aria-hidden="true"
                    width="4"
                    height="4"
                    viewBox="0 0 4 4"
                    className="absolute -bottom-[2px] left-1/2 -translate-x-1/2 overflow-visible"
                  >
                    <circle cx="2" cy="2" r="1.75" fill="currentColor" />
                  </svg>
                )}
              </span>
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  function renderSahityaRow(items: SnappedUnit[]) {
    const displayTokens = buildDisplaySwaraTokens(
      items,
      (su) => su.unit,
      sahityaScript,
      canMergeVisualPair,
    );

    return (
      <div className="flex items-center mt-1.5 min-h-[22px]">
        {displayTokens.map((tok) => {
          const su = tok.primary;
          const { unit, flatIndex } = su;
          const width = tok.items.reduce((sum, item) => sum + slotWidthPx(item.unit.u), 0);
          const hasSyl = unit.syl.trim().length > 0;
          const isDropTarget = dragSylOver === flatIndex;
          const isActive = activeSylIndex === flatIndex;

          return (
            <div
              key={flatIndex}
              style={{ width: `${width}px` }}
              draggable={hasSyl && !isPlacing}
              onDragStart={(e) => {
                setDragSylFrom(flatIndex);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', unit.syl);
              }}
              onDragOver={(e) => {
                if (dragSylFrom === null) return;
                e.preventDefault();
                setDragSylOver(flatIndex);
              }}
              onDragLeave={() => {
                if (dragSylOver === flatIndex) setDragSylOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragSylFrom !== null && dragSylFrom !== flatIndex) {
                  onChange(moveSyllable(units, dragSylFrom, flatIndex));
                  setActiveSylIndex(flatIndex);
                }
                setDragSylFrom(null);
                setDragSylOver(null);
              }}
              onDragEnd={() => {
                setDragSylFrom(null);
                setDragSylOver(null);
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                if (isPlacing && onPlaceSyllable) {
                  e.preventDefault();
                  onPlaceSyllable(flatIndex);
                }
              }}
              className={`relative flex items-center justify-center rounded-xs transition-colors ${
                isDropTarget
                  ? 'bg-[#A9762F]/25 ring-1 ring-[#A9762F]'
                  : isPlacing
                    ? 'cursor-pointer hover:bg-[#A9762F]/15'
                    : hasSyl
                      ? 'cursor-grab active:cursor-grabbing'
                      : ''
              }`}
              title={
                isPlacing
                  ? `Click to place "${displayPendingSyllable}" here`
                  : hasSyl
                    ? 'Edit syllable, drag to another note, or press Alt+←/→ to nudge'
                    : 'Click to type a syllable under this note'
              }
            >
              <input
                data-ft-syl={`b${blockIndex}-u${flatIndex}`}
                value={formatSahityaForScript(unit.syl, sahityaScript)}
                readOnly={isPlacing}
                onFocus={() => {
                  setSwaraFocused(false);
                  setActiveSylIndex(flatIndex);
                }}
                onBlur={() => {
                  setActiveSylIndex((prev) => (prev === flatIndex ? null : prev));
                }}
                onKeyDown={(e) => handleSylKeyDown(e, flatIndex)}
                onChange={(e) =>
                  onChange(
                    setUnitSyllable(
                      units,
                      flatIndex,
                      parseSahityaFromScript(e.target.value, sahityaScript),
                    ),
                  )
                }
                placeholder="·"
                aria-label={`Syllable under ${tok.text}`}
                className={`w-full text-center text-sm leading-5 bg-transparent outline-none px-0.5 rounded-xs transition-colors ${getSahityaFontClass(
                  sahityaScript,
                )} ${
                  isPlacing ? 'cursor-pointer pointer-events-none' : ''
                } ${
                  isActive
                    ? 'bg-white dark:bg-[#1A1815] ring-1 ring-[#A9762F] dark:ring-[#D9A24E] text-[#2A2420] dark:text-[#EFEAE0]'
                    : hasSyl
                      ? 'text-[#4A3F33] dark:text-[#C6BCAE] hover:bg-white/70 dark:hover:bg-white/10'
                      : 'text-[#5B5044] dark:text-[#C6BCAE] placeholder:text-transparent hover:placeholder:text-[#C4B596] dark:hover:placeholder:text-[#696054] focus:placeholder:text-[#C4B596] dark:focus:placeholder:text-[#696054]'
                }`}
              />
            </div>
          );
        })}
      </div>
    );
  }

  const cycleDiff =
    snap.expectedCycleDuration != null ? snap.totalDuration - snap.expectedCycleDuration : 0;
  const nonconformantCellCount = snap.cells.filter((c) => !c.conformant).length;
  const cycleCellCount = snap.layout.cyclePattern.length;
  const visualRows =
    snap.cells.length > 0
      ? getVisualRowSlicesForCells(snap.cells.length, snap.layout)
      : [{ startCell: 0, endCell: 0 }];

  const cycleLabel =
    snap.activeCycles > 1
      ? ` · ${snap.activeCycles} cycles`
      : snap.layout.rows.length > 1
        ? ` · ${snap.layout.rows.length} rows`
        : '';

  return (
    <div className="flex flex-col gap-2">
      {/* Contextual formatting toolbar: Swara controls OR Syllable nudge/ripple controls */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {activeSylIndex !== null ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#A9762F]/15 dark:bg-[#D9A24E]/20 text-[#7A5016] dark:text-[#F0BE66]">
              Syllable under {units[activeSylIndex]?.n || 'note'} #{activeSylIndex + 1}
            </span>
            <div className="flex items-center gap-0.5 bg-[#FAF5EA] dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleNudgeActiveSyl(-1)}
                title="Move this syllable 1 note left (Alt+←)"
                className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#A9762F] hover:text-white cursor-pointer"
              >
                <ArrowLeft size={12} /> Nudge
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleNudgeActiveSyl(1)}
                title="Move this syllable 1 note right (Alt+→)"
                className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#A9762F] hover:text-white cursor-pointer"
              >
                Nudge <ArrowRight size={12} />
              </button>
            </div>
            <div className="flex items-center gap-0.5 bg-[#FAF5EA] dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleRippleActiveSyl(-1)}
                title="Ripple-shift this and all following syllables 1 note left (Alt+Shift+←)"
                className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white cursor-pointer"
              >
                <ArrowLeftToLine size={12} /> Ripple
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleRippleActiveSyl(1)}
                title="Ripple-shift this and all following syllables 1 note right (Alt+Shift+→)"
                className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white cursor-pointer"
              >
                Ripple <ArrowRightToLine size={12} />
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-0.5 bg-[#FAF5EA] dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyUnderlineDelta(1)}
                title="Add underline / double speed (Ctrl+U) — click multiple times for 1/2×, 1/4×, 1/8×"
                className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white transition-colors cursor-pointer"
              >
                <Underline size={12} /> +
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyUnderlineDelta(-1)}
                title="Remove one underline level (Ctrl+Shift+U)"
                className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white transition-colors cursor-pointer"
              >
                <Underline size={12} /> −
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyUnderlineLevel(0)}
                title="Reset speed to plain 1× (0)"
                className="p-1 rounded-xs text-[#7A6A4E] dark:text-[#A39684] hover:bg-[#E4D9C2] dark:hover:bg-[#36312A] hover:text-[#2A2420] dark:hover:text-[#EFEAE0] cursor-pointer"
              >
                <RemoveFormatting size={12} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={applySplitOrJoinUnderline}
                title="Split or join underline subgroups (/ or Space inside underlined notes) — highlight a subgroup to isolate it, or place caret between two underlined notes"
                className={`flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium transition-colors cursor-pointer ${
                  pendingSplit
                    ? 'bg-[#A9762F] text-white'
                    : 'text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white'
                }`}
              >
                <SplitSquareHorizontal size={12} />
                <span>{pendingSplit ? 'New group…' : 'Split'}</span>
              </button>
            </div>

            <div className="flex items-center gap-0.5 bg-[#FAF5EA] dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyOctave('.')}
                title="Put dot below (mandra sthāyi · ↓)"
                className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white transition-colors cursor-pointer"
              >
                <span className="font-mono leading-none">Ṣ</span>
                <span className="text-[10px] opacity-75">below</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyOctave('')}
                title="Clear octave dot (madhya sthāyi)"
                className="px-1.5 py-1 rounded-xs text-[11px] text-[#7A6A4E] dark:text-[#A39684] hover:bg-[#E4D9C2] dark:hover:bg-[#36312A] hover:text-[#2A2420] dark:hover:text-[#EFEAE0] cursor-pointer"
              >
                <CircleDot size={11} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyOctave("'")}
                title="Put dot above (tāra sthāyi · ↑)"
                className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white transition-colors cursor-pointer"
              >
                <span className="font-mono leading-none">Ṡ</span>
                <span className="text-[10px] opacity-75">above</span>
              </button>
            </div>

            <div
              className="flex items-center gap-0.5 bg-[#FAF5EA] dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5"
              role="group"
              aria-label="Swarasthāna subscript"
            >
              <span className="text-[10px] text-[#8A7A5C] dark:text-[#9E9281] px-1 select-none">
                Sub
              </span>
              {SUBSCRIPT_OPTIONS.map((num) => {
                const isActive = activeSubscript === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applySubscript(num)}
                    title={`Swarasthāna subscript ${num} (Alt+${num}) — click again to clear`}
                    className={`px-1.5 py-1 rounded-xs text-[11px] font-sans font-semibold leading-none transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                        : 'text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white'
                    }`}
                  >
                    <span className="opacity-65 text-[10px]">n</span>
                    <sub className="text-[9px]">{num}</sub>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-0.5 bg-[#FAF5EA] dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  copySelectedOrAllUnits();
                  containerRef.current?.focus();
                }}
                disabled={units.length === 0}
                title={
                  hasSelection
                    ? 'Copy selected swaras with underlines, dots, subscripts & sāhitya (Ctrl+C)'
                    : 'Copy all swaras & annotations from this line'
                }
                className="flex items-center gap-1 px-1.5 py-1 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
              >
                {copiedFlash ? (
                  <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" />
                ) : (
                  <ClipboardCopy size={11} />
                )}
                <span>{copiedFlash ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={pasteUnitsFromAppClipboard}
                disabled={!copiedUnits}
                title={
                  copiedUnits
                    ? `Paste ${copiedUnits.units.length} copied swaras with all annotations at caret (Ctrl+V)`
                    : 'Copy swaras first to paste with annotations'
                }
                className="flex items-center gap-1 px-1.5 py-1 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ClipboardPaste size={11} />
                <span>Paste</span>
              </button>
            </div>

            {isPlacing ? (
              <span className="flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-[#A9762F] text-white font-medium animate-pulse">
                <MousePointerClick size={12} /> Click a note to place “{displayPendingSyllable}”
              </span>
            ) : hasSelection ? (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#1F4B4C]/12 dark:bg-[#58B4B6]/20 text-[#1F4B4C] dark:text-[#66C2C4] font-medium">
                {selectedCount} {selectedCount === 1 ? 'note' : 'notes'} highlighted
              </span>
            ) : null}
          </>
        )}

        {/* Cycle & Grid Conformance Status */}
        <div className="ml-auto flex items-center gap-1.5">
          {snap.expectedCycleDuration == null ? (
            <span className="text-[11px] text-[#7A6A4E] dark:text-[#A39684] bg-[#F1E9D6] dark:bg-[#2B2722] px-2 py-0.5 rounded-full">
              {formatNum(snap.totalDuration)} aksharas{isBridge ? ' (bridge)' : ''}
            </span>
          ) : snap.canSnapCleanly ? (
            <span className="flex items-center gap-1 text-[11px] font-medium text-[#3F6B4A] dark:text-[#7FD197] bg-[#EDF5EE] dark:bg-[#1A3123] px-2 py-0.5 rounded-full">
              <CheckCircle2 size={12} /> {formatNum(snap.totalDuration)} /{' '}
              {formatNum(snap.expectedCycleDuration)}
              {cycleLabel} · snapped
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[11px] font-medium text-[#9E2E2E] dark:text-[#F49B9B] bg-[#FDECEC] dark:bg-[#3A1E1E] border border-[#EAB6B6] dark:border-[#7C3A3A] px-2 py-0.5 rounded-full">
              <AlertTriangle size={12} />
              {formatNum(snap.totalDuration)} / {formatNum(snap.expectedCycleDuration)}
              {Math.abs(cycleDiff) > 1e-6
                ? ` (${cycleDiff > 0 ? '+' : ''}${formatNum(cycleDiff)})`
                : ` · ${nonconformantCellCount} cell${nonconformantCellCount === 1 ? '' : 's'} cannot snap`}
            </span>
          )}
        </div>
      </div>

      {/* Interactive Snapped-to-Grid Swara + Locked Inline Sahitya Canvas */}
      <div
        ref={containerRef}
        tabIndex={0}
        role="textbox"
        aria-label="Free text swara and sahitya line"
        onFocus={(e) => {
          if (e.target === containerRef.current) setSwaraFocused(true);
        }}
        onBlur={(e) => {
          if (e.target === containerRef.current) setSwaraFocused(false);
        }}
        onKeyDown={handleSwaraKeyDown}
        onCopy={handleCopy}
        onCut={handleCut}
        onPaste={handlePaste}
        onMouseDown={() => {
          if (isPlacing) return;
          setActiveSylIndex(null);
          setDeletedUnderline(null);
          containerRef.current?.focus();
          setAnchor(units.length);
          setFocusPos(units.length);
        }}
        className={`min-h-[82px] flex flex-col gap-3 py-3 px-3.5 rounded-lg border overflow-x-auto transition-colors outline-none ${
          isPlacing
            ? 'bg-[#FFFDF5] dark:bg-[#29241B] border-[#A9762F] dark:border-[#D9A24E] ring-2 ring-[#A9762F]/20 cursor-pointer'
            : swaraFocused
              ? 'bg-[#FFFDF8] dark:bg-[#27241F] border-[#1F4B4C] dark:border-[#58B4B6] ring-2 ring-[#1F4B4C]/15 dark:ring-[#58B4B6]/20 cursor-text'
              : !snap.canSnapCleanly && snap.expectedCycleDuration != null
                ? 'bg-[#FDF8F6] dark:bg-[#261D1C] border-[#EAB6B6] dark:border-[#7C3A3A] cursor-text'
                : 'bg-[#F6F0E2] dark:bg-[#24211D] border-[#E4D9C2] dark:border-[#36312A] hover:border-[#C9BDA0] dark:hover:border-[#4C453B] cursor-text'
        }`}
      >
        {visualRows.map((rowSlice, rowIdx) => {
          const isFirstRow = rowIdx === 0;
          const isLastRow = rowIdx === visualRows.length - 1;
          const rowCells = snap.cells.slice(rowSlice.startCell, rowSlice.endCell);
          const openIsDouble =
            isFirstRow || isCycleBoundaryBefore(rowSlice.startCell, cycleCellCount);
          const closeIsDouble = isLastRow
            ? !isBridge
            : isCycleBoundaryBefore(rowSlice.endCell, cycleCellCount);

          // Determine if the caret sits at the end of all units (place after the last non-empty cell or at end)
          const lastNonEmptyGlobalIdx = snap.cells.reduce(
            (acc, c, idx) => (c.units.length > 0 ? idx : acc),
            -1,
          );
          const caretAtEndBelongsInRow =
            snap.overflow.length === 0 &&
            units.length > 0 &&
            ((lastNonEmptyGlobalIdx >= rowSlice.startCell &&
              lastNonEmptyGlobalIdx < rowSlice.endCell) ||
              (lastNonEmptyGlobalIdx < 0 && isFirstRow));

          return (
            <div key={rowIdx} className="flex flex-nowrap items-start w-max">
              <span className="text-[#8A7A5C] dark:text-[#9E9281] mr-1.5 font-sans text-lg leading-7 select-none">
                {openIsDouble ? '‖' : '|'}
              </span>

              {isFirstRow && units.length === 0 && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#A09175] dark:text-[#8E8271] italic leading-7 mr-2">
                  {renderCaret(0)}
                  <span>Click here and type swaras (s r g m p d n ,)…</span>
                </span>
              )}

              {rowCells.map((cell, localIdx) => {
                const ci = rowSlice.startCell + localIdx;
                const runs = groupSnappedByUnderline(cell.units);
                const isBad = !cell.conformant;
                const isOptionalGhost = Boolean(cell.isOptionalGhost);
                const isEmptyMissing = cell.units.length === 0 && cell.expected != null;
                const isCycleBar = localIdx > 0 && isCycleBoundaryBefore(ci, cycleCellCount);

                return (
                  <React.Fragment key={ci}>
                    {localIdx > 0 && (
                      <span
                        className={`font-sans text-lg leading-7 select-none ${
                          isCycleBar ? 'mx-2 font-semibold' : 'mx-1.5'
                        } ${
                          isBad
                            ? 'text-[#C96B6B] dark:text-[#E57E7E]'
                            : isOptionalGhost
                              ? 'text-[#C9BDA0] dark:text-[#5B5349]'
                              : isCycleBar
                                ? 'text-[#5B5044] dark:text-[#C6BCAE]'
                                : 'text-[#8A7A5C] dark:text-[#9E9281]'
                        }`}
                      >
                        {isCycleBar ? '‖' : '|'}
                      </span>
                    )}

                    <div
                      title={cell.reason}
                      className={`flex flex-col items-stretch rounded-md transition-colors ${
                        isBad
                          ? 'bg-[#FDECEC] dark:bg-[#3A1E1E] border border-[#EAB6B6] dark:border-[#7C3A3A] px-1.5 py-0.5 -my-0.5'
                          : isOptionalGhost
                            ? 'border border-dashed border-[#DFD4BC] dark:border-[#3A352E] px-1 py-0.5 -my-0.5 opacity-60'
                            : 'px-0.5'
                      }`}
                    >
                      {isEmptyMissing ? (
                        <div className="flex items-end min-h-[28px]">
                          <span
                            style={{ minWidth: `${Math.max(28, (cell.expected ?? 1) * 24)}px` }}
                            className={`inline-flex items-center justify-center text-[10px] font-mono italic leading-6 select-none ${
                              isOptionalGhost
                                ? 'text-[#B5A78A] dark:text-[#6E6559]'
                                : 'text-[#C26A6A] dark:text-[#E88B8B]'
                            }`}
                          >
                            ···
                          </span>
                          {caretAtEndBelongsInRow && ci === lastNonEmptyGlobalIdx && renderCaret(units.length)}
                        </div>
                      ) : (
                        <div className="flex items-start">
                          {runs.map((run, ri) => {
                            const isSplitSubgroup =
                              ri > 0 &&
                              run[0].unit.u > 0 &&
                              Boolean(run[0].unit.brk) &&
                              runs[ri - 1][0].unit.u === run[0].unit.u;
                            const isLastRunInCell = ri === runs.length - 1;
                            return (
                              <div
                                key={ri}
                                className={`flex flex-col items-stretch ${isSplitSubgroup ? 'ml-[7px]' : ''}`}
                              >
                                <div className="flex items-end min-h-[28px]">
                                  {renderSwaraRun(run, ri)}
                                  {isLastRunInCell &&
                                    caretAtEndBelongsInRow &&
                                    ci === lastNonEmptyGlobalIdx &&
                                    renderCaret(units.length)}
                                </div>
                                {renderSahityaRow(run)}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {isBad && cell.expected != null && (
                        <span className="text-[9px] font-mono text-[#A63A3A] dark:text-[#F49B9B] text-center leading-tight mt-0.5 select-none">
                          {formatNum(cell.duration)}/{formatNum(cell.expected)}
                        </span>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}

              {!(isLastRow && isBridge) && (
                <span
                  className={`ml-1.5 font-sans text-lg leading-7 select-none ${
                    isLastRow && snap.overflow.length > 0
                      ? 'text-[#C96B6B] dark:text-[#E57E7E]'
                      : 'text-[#8A7A5C] dark:text-[#9E9281]'
                  }`}
                >
                  {closeIsDouble ? '‖' : '|'}
                </span>
              )}

              {/* Overflow notes + their syllables (shown on final row) */}
              {isLastRow && snap.overflow.length > 0 && (
                <div
                  title="Extra notes beyond the line's tāla capacity"
                  className="ml-2 flex flex-col items-stretch bg-[#FDECEC] dark:bg-[#3A1E1E] border border-dashed border-[#D98282] dark:border-[#9E4A4A] rounded-md px-2 py-0.5 -my-0.5"
                >
                  <div className="flex items-end min-h-[28px]">
                    {groupSnappedByUnderline(snap.overflow).map((run, ri) =>
                      renderSwaraRun(run, ri),
                    )}
                    {renderCaret(units.length)}
                  </div>
                  {renderSahityaRow(snap.overflow)}
                  <span className="text-[9px] font-mono text-[#A63A3A] dark:text-[#F49B9B] text-center leading-tight mt-0.5 select-none">
                    +{formatNum(snap.overflow.reduce((s, o) => s + (DUR[o.unit.u] ?? 1), 0))} over
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="text-[10px] text-[#8A7A5C] dark:text-[#9E9281] flex flex-wrap gap-x-3 gap-y-0.5 px-0.5">
        <span>
          <strong>Swaras:</strong> type <code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">s r g m p d n ,</code> · drag/<code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">Shift+←/→</code> + <code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">Ctrl+U</code> / <code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">↑↓</code> · <code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">/</code> or <code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">Space</code> split underline group
        </span>
        <span>
          <strong>Sāhitya:</strong> click under any note · <code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">Space</code>/<code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">-</code> next note · <code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">Enter</code> next swara · drag or <code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">Alt+←/→</code> nudge · <code className="font-mono text-[#5B5044] dark:text-[#C6BCAE]">Alt+Shift+←/→</code> ripple
        </span>
      </div>
    </div>
  );
}
