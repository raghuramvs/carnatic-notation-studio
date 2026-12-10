import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Copy,
  ClipboardCopy,
  Check,
  Plus,
  Heading1,
  Heading2,
  ArrowUp,
  ArrowDown,
  Trash2,
  Tag,
  CornerDownRight,
} from 'lucide-react';
import {
  DUR,
  type HeadingLevel,
  type OctaveMark,
  type SangatiBlock,
  type ScoreUnit,
  type UnderlineLevel,
} from '../types/score';
import { deepClone, isOutOfRaga } from '../utils/scoreMath';
import {
  adjustUnderlinesInRange,
  flattenBlockForFreeText,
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
} from '../utils/notationClipboard';

export interface ActiveSangatiState {
  blockIndex: number;
  mode: 'swara' | 'syl';
  selectedCount: number;
  pendingSplit: boolean;
  activeSubscript: string;
  activeSylIndex: number | null;
  activeSylSwara: string;
  totalDuration: number;
  expectedCycleDuration: number | null;
  activeCycles: number;
  canSnapCleanly: boolean;
  nonconformantCellCount: number;
  isBridge: boolean;
}

export interface SheetSangatiHandle {
  applyUnderlineDelta: (delta: 1 | -1) => void;
  applyUnderlineLevel: (level: UnderlineLevel) => void;
  applySplitOrJoin: () => void;
  applyOctave: (oct: OctaveMark) => void;
  applySubscript: (sub: string) => void;
  copySelection: () => boolean;
  pasteUnits: () => void;
  nudgeSyl: (delta: -1 | 1) => void;
  rippleSyl: (delta: -1 | 1) => void;
  focusSwara: () => void;
}

interface SheetSangatiRowProps {
  block: SangatiBlock;
  index: number;
  totalBlocks: number;
  pattern: number[] | null;
  cyclesPerLine?: number;
  allowedSwaras: Set<string> | null;
  sahityaScript: SahityaScript;
  isActiveBlock: boolean;
  isSelected?: boolean;
  pendingSyllable: string | null;
  onPlaceSyllable?: (blockIndex: number, flatIndex: number) => void;
  onActiveStateChange: (state: ActiveSangatiState) => void;
  onChange: (nextBlock: SangatiBlock) => void;
  onCopyBlock: () => void;
  onDuplicate: () => void;
  onInsertBelow: () => void;
  onInsertHeadingBelow: (level: HeadingLevel) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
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
  if (u === 1) return { borderBottom: '1.25px solid var(--swara-rule)' };
  if (u === 2) return { borderBottom: '3.5px double var(--swara-rule)' };
  if (u >= 3) {
    return {
      borderBottom: '3.5px double var(--swara-rule)',
      boxShadow: '0 2.5px 0 0 var(--swara-rule)',
    };
  }
  return {};
}

const AKSHARA_PX = 34;
const MIN_SLOT_PX = 20;

function slotWidthPx(u: UnderlineLevel): number {
  return Math.max(MIN_SLOT_PX, Math.round((DUR[u] ?? 1) * AKSHARA_PX));
}

export const SheetSangatiRow = forwardRef<SheetSangatiHandle, SheetSangatiRowProps>(
  function SheetSangatiRow(
    {
      block,
      index,
      totalBlocks,
      pattern,
      cyclesPerLine,
      allowedSwaras,
      sahityaScript,
      isActiveBlock,
      isSelected = false,
      pendingSyllable,
      onPlaceSyllable,
      onActiveStateChange,
      onChange,
      onCopyBlock,
      onDuplicate,
      onInsertBelow,
      onInsertHeadingBelow,
      onMove,
      onRemove,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const trailingInputRef = useRef<HTMLInputElement | null>(null);
    const draggingRef = useRef(false);

    const [swaraFocused, setSwaraFocused] = useState(false);
    const [activeSylIndex, setActiveSylIndex] = useState<number | null>(null);
    const [dragSylFrom, setDragSylFrom] = useState<number | null>(null);
    const [dragSylOver, setDragSylOver] = useState<number | null>(null);
    const [anchor, setAnchor] = useState(0);
    const [focusPos, setFocusPos] = useState(0);
    const [deletedUnderline, setDeletedUnderline] = useState<UnderlineLevel | null>(null);
    const [pendingSplit, setPendingSplit] = useState(false);
    const [showLabelInput, setShowLabelInput] = useState(false);
    const [showTrailingInput, setShowTrailingInput] = useState(false);
    const [blockCopied, setBlockCopied] = useState(false);

    const isBridge = block.close_bar === false;
    const isPlacing = Boolean(pendingSyllable && onPlaceSyllable);

    const units = useMemo(() => flattenBlockForFreeText(block, pattern), [block, pattern]);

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

    const nonconformantCellCount = snap.cells.filter((c) => !c.conformant).length;

    useEffect(() => {
      const onMouseUp = () => {
        draggingRef.current = false;
      };
      window.addEventListener('mouseup', onMouseUp);
      return () => window.removeEventListener('mouseup', onMouseUp);
    }, []);

    function commitUnits(nextUnits: ScoreUnit[]) {
      const snapped = snapUnitsToGrid(nextUnits, pattern, { isBridge, cyclesPerLine });
      onChange({
        ...block,
        cells: snapped.toScoreCells(),
      });
    }

    function updateField<K extends keyof SangatiBlock>(field: K, value: SangatiBlock[K]) {
      onChange({ ...block, [field]: value });
    }

    const canMergeVisualPair = (first: SnappedUnit, second: SnappedUnit): boolean => {
      if (first.straddlesBoundary || second.straddlesBoundary) return false;
      if (second.unit.u > 0 && second.unit.brk) return false;
      if (swaraFocused && !hasSelection && clampedFocus === second.flatIndex) return false;
      if (hasSelection && (selStart === second.flatIndex || selEnd === second.flatIndex)) {
        return false;
      }
      return true;
    };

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
          boundaries.push(tok.items[tok.items.length - 1].flatIndex + 1);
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

    const activeSubscript = useMemo(() => {
      const range = hasSelection
        ? [selStart, selEnd]
        : clampedFocus > 0
          ? [stepBoundary(clampedFocus, -1), clampedFocus]
          : units.length > 0
            ? [0, stepBoundary(0, 1)]
            : null;
      if (!range) return '';
      const swaras = units.slice(range[0], range[1]).filter((u) => u.n !== ',');
      if (swaras.length === 0) return '';
      const first = swaras[0].sub ?? '';
      return first && swaras.every((u) => (u.sub ?? '') === first) ? first : '';
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasSelection, selStart, selEnd, clampedFocus, units, tokenBoundaries]);

    // Report live focus/conformance state up to the single unified sticky toolbar
    useEffect(() => {
      if (!isActiveBlock && !swaraFocused && activeSylIndex === null) return;
      onActiveStateChange({
        blockIndex: index,
        mode: activeSylIndex !== null ? 'syl' : 'swara',
        selectedCount,
        pendingSplit,
        activeSubscript,
        activeSylIndex,
        activeSylSwara:
          activeSylIndex !== null && units[activeSylIndex]
            ? formatSwaraGlyph(units[activeSylIndex].n, sahityaScript)
            : '',
        totalDuration: snap.totalDuration,
        expectedCycleDuration: snap.expectedCycleDuration,
        activeCycles: snap.activeCycles,
        canSnapCleanly: snap.canSnapCleanly,
        nonconformantCellCount,
        isBridge,
      });
    }, [
      isActiveBlock,
      swaraFocused,
      activeSylIndex,
      index,
      selectedCount,
      pendingSplit,
      activeSubscript,
      units,
      sahityaScript,
      snap.totalDuration,
      snap.expectedCycleDuration,
      snap.activeCycles,
      snap.canSnapCleanly,
      nonconformantCellCount,
      isBridge,
      onActiveStateChange,
    ]);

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

    function focusSylSlot(targetIdx: number) {
      if (targetIdx < 0 || targetIdx >= units.length) return;
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLInputElement>(
          `[data-se-syl="b${index}-u${targetIdx}"]`,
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

    function getFormatRange(): [number, number] | null {
      if (hasSelection) return [selStart, selEnd];
      if (clampedFocus > 0) return [stepBoundary(clampedFocus, -1), clampedFocus];
      if (units.length > 0) return [0, stepBoundary(0, 1)];
      return null;
    }

    function applyUnderlineDelta(delta: 1 | -1) {
      const range = getFormatRange();
      if (!range) return;
      commitUnits(adjustUnderlinesInRange(units, range[0], range[1], delta));
      containerRef.current?.focus();
    }

    function applyUnderlineLevel(level: UnderlineLevel) {
      const range = getFormatRange();
      if (!range) return;
      commitUnits(setUnderlineInRange(units, range[0], range[1], level));
      containerRef.current?.focus();
    }

    function applyOctave(oct: OctaveMark) {
      const range = getFormatRange();
      if (!range) return;
      commitUnits(setOctaveInRange(units, range[0], range[1], oct));
      containerRef.current?.focus();
    }

    function applySubscript(sub: string) {
      const range = getFormatRange();
      if (!range) return;
      commitUnits(setSubscriptInRange(units, range[0], range[1], sub));
      containerRef.current?.focus();
    }

    function applySplitOrJoin() {
      if (hasSelection) {
        commitUnits(splitOrJoinUnderlineRange(units, selStart, selEnd));
        setPendingSplit(false);
        containerRef.current?.focus();
        return;
      }
      if (
        clampedFocus > 0 &&
        clampedFocus < units.length &&
        units[clampedFocus].u > 0 &&
        units[clampedFocus - 1].u === units[clampedFocus].u
      ) {
        commitUnits(toggleUnderlineBreakAt(units, clampedFocus));
        setPendingSplit(false);
        containerRef.current?.focus();
        return;
      }
      const inheritedU = resolveInheritedUnderline(units, selStart, selEnd, deletedUnderline);
      if (inheritedU > 0) {
        setPendingSplit((prev) => !prev);
        containerRef.current?.focus();
      }
    }

    function nudgeSyl(delta: -1 | 1) {
      if (activeSylIndex == null) return;
      const { units: next, nextIndex } = nudgeSyllable(units, activeSylIndex, delta);
      if (next !== units) {
        commitUnits(next);
        setActiveSylIndex(nextIndex);
        focusSylSlot(nextIndex);
      }
    }

    function rippleSyl(delta: -1 | 1) {
      if (activeSylIndex == null) return;
      const next = rippleShiftSyllables(units, activeSylIndex, delta);
      if (next !== units) {
        commitUnits(next);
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
      commitUnits(next);
      setDeletedUnderline(null);
      setPendingSplit(false);
      setAnchor(nextPos);
      setFocusPos(nextPos);
    }

    function copySelection(clipboardData?: DataTransfer | null): boolean {
      const slice = hasSelection ? units.slice(selStart, selEnd) : units;
      if (slice.length === 0) return false;
      copyRichUnits(slice, clipboardData);
      containerRef.current?.focus();
      return true;
    }

    function cutSelection(clipboardData?: DataTransfer | null) {
      if (!hasSelection) return;
      copyRichUnits(units.slice(selStart, selEnd), clipboardData);
      deleteBackward();
    }

    function pasteUnits() {
      const rich = resolveRichUnitsFromPaste(null);
      if (rich && rich.length > 0) {
        insertRichUnitsAtCaret(rich);
        containerRef.current?.focus();
      }
    }

    useImperativeHandle(ref, () => ({
      applyUnderlineDelta,
      applyUnderlineLevel,
      applySplitOrJoin,
      applyOctave,
      applySubscript,
      copySelection,
      pasteUnits,
      nudgeSyl,
      rippleSyl,
      focusSwara: () => {
        containerRef.current?.focus();
      },
    }));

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
      commitUnits(next);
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
        commitUnits(next);
        setDeletedUnderline(removedU);
        setPendingSplit(false);
        setAnchor(selStart);
        setFocusPos(selStart);
        return;
      }
      if (clampedFocus === 0) return;
      const removedU = units[clampedFocus - 1]?.u ?? null;
      const next = deepClone(units);
      next.splice(clampedFocus - 1, 1);
      commitUnits(next);
      setDeletedUnderline(removedU);
      setPendingSplit(false);
      setAnchor(clampedFocus - 1);
      setFocusPos(clampedFocus - 1);
    }

    function deleteForward() {
      if (hasSelection) {
        const removedU = units[selStart]?.u ?? null;
        const next = deepClone(units);
        next.splice(selStart, selEnd - selStart);
        commitUnits(next);
        setDeletedUnderline(removedU);
        setPendingSplit(false);
        setAnchor(selStart);
        setFocusPos(selStart);
        return;
      }
      if (clampedFocus >= units.length) return;
      const removedU = units[clampedFocus]?.u ?? null;
      const next = deepClone(units);
      next.splice(clampedFocus, 1);
      commitUnits(next);
      setDeletedUnderline(removedU);
      setPendingSplit(false);
      setAnchor(clampedFocus);
      setFocusPos(clampedFocus);
    }

    function handleSwaraKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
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
          copySelection();
          return;
        }
        if (k === 'x' && hasSelection) {
          e.preventDefault();
          cutSelection();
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
          if (!e.shiftKey && hasSelection) setCaret(selStart);
          else setCaret(stepBoundary(clampedFocus, -1), e.shiftKey);
          return;
        case 'ArrowRight':
          e.preventDefault();
          if (!e.shiftKey && hasSelection) setCaret(selEnd);
          else setCaret(stepBoundary(clampedFocus, 1), e.shiftKey);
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
          applySplitOrJoin();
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

      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        if (e.shiftKey) rippleSyl(delta);
        else nudgeSyl(delta);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === ' ' || e.key === '-') {
        e.preventDefault();
        focusSylSlot(stepVisibleSyl(flatIndex, 1));
        return;
      }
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
      copySelection(e.clipboardData);
    }

    function handleCut(e: React.ClipboardEvent<HTMLDivElement>) {
      if (e.target instanceof HTMLInputElement) return;
      if (!hasSelection) return;
      e.preventDefault();
      cutSelection(e.clipboardData);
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
      return e.clientX - rect.left >= rect.width / 2 ? endIndex : startIndex;
    }

    function renderCaret(pos: number) {
      if (!swaraFocused || isPlacing || hasSelection || clampedFocus !== pos) return null;
      return (
        <span
          aria-hidden="true"
          className="no-print inline-block w-[2px] h-4 bg-[#1F4B4C] dark:bg-[#66C2C4] rounded-full -mx-[1px] animate-pulse self-center shrink-0"
        />
      );
    }

    const cycleCellCount = snap.layout.cyclePattern.length;
    const isIndic = isIndicSwaraScript(sahityaScript);
    const displayPendingSyllable = pendingSyllable
      ? formatSahityaForScript(pendingSyllable, sahityaScript)
      : null;

    // On unfocused clean lines, trim unused trailing ghost cycles so the sheet looks publication-ready;
    // when focused (or placing lyrics), keep the full visual row grid visible so the user sees available space (FR5)!
    const visibleCells = useMemo(() => {
      if (swaraFocused || activeSylIndex !== null || isActiveBlock || isPlacing) {
        return snap.cells;
      }
      // Trim trailing optional ghost cells so clean unfocused lines look identical to printed Score View
      let end = snap.cells.length;
      while (end > 0 && snap.cells[end - 1].isOptionalGhost) {
        end -= 1;
      }
      return end > 0 ? snap.cells.slice(0, end) : snap.cells;
    }, [snap.cells, swaraFocused, activeSylIndex, isActiveBlock, isPlacing]);

    const visualRows =
      visibleCells.length > 0
        ? getVisualRowSlicesForCells(visibleCells.length, snap.layout)
        : [{ startCell: 0, endCell: 0 }];

    const lastNonEmptyGlobalIdx = visibleCells.reduce(
      (acc, c, idx) => (c.units.length > 0 ? idx : acc),
      -1,
    );

    const hasLabel = Boolean(block.label?.trim()) || showLabelInput;
    const hasTrailing = Boolean(block.trailing_note?.trim()) || showTrailingInput;

    return (
      <div data-block-index={index} className="print-avoid-break group/sangati relative">
        {/* Optional Line Label */}
        {hasLabel && (
          <input
            value={block.label || ''}
            onChange={(e) => updateField('label', e.target.value || undefined)}
            onBlur={() => {
              if (!block.label?.trim()) setShowLabelInput(false);
            }}
            placeholder="Line label (optional)…"
            className="w-full text-xs italic text-[#5B5044] dark:text-[#C6BCAE] mb-1 bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#A9762F] outline-none placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
          />
        )}

        {/* Paper-Native Sangati Row */}
        <div
          className={`flex items-start gap-2 rounded-lg px-1.5 -mx-1.5 py-0.5 transition-colors ${
            isPlacing
              ? 'bg-[#FFFDF5] dark:bg-[#29241B] ring-1 ring-[#A9762F]/50'
              : swaraFocused || activeSylIndex !== null || isSelected
                ? 'bg-[#FAF5EA]/70 dark:bg-[#25221D]/70 ring-1 ring-[#1F4B4C]/25 dark:ring-[#58B4B6]/30'
                : 'hover:bg-[#FAF5EA]/40 dark:hover:bg-[#25221D]/35'
          }`}
        >
          {/* Editable Sangati Number */}
          <div className="w-8 shrink-0 flex items-center justify-end pt-[11px]">
            <input
              value={block.number ?? ''}
              onChange={(e) => updateField('number', e.target.value || null)}
              placeholder="·"
              title="Sangati number (leave blank for unnumbered)"
              aria-label="Sangati number"
              className="w-6 text-right font-bold text-xs text-[#3E362E] dark:text-[#D4C9BA] bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#A9762F] outline-none placeholder:text-transparent group-hover/sangati:placeholder:text-[#C9BDA0] dark:group-hover/sangati:placeholder:text-[#5B5349]"
            />
            {block.number ? (
              <span className="font-bold text-xs text-[#3E362E] dark:text-[#D4C9BA]">.</span>
            ) : null}
          </div>

          {/* Interactive Snapped-to-Grid Notation Area */}
          <div
            ref={containerRef}
            tabIndex={0}
            role="textbox"
            aria-label={`Sangati ${block.number || index + 1} notation`}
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
            className={`typeset-row flex-1 min-w-0 flex flex-col gap-2 py-1 overflow-x-auto outline-none ${
              isPlacing ? 'cursor-pointer' : 'cursor-text'
            }`}
          >
            {visualRows.map((rowSlice, rowIdx) => {
              const isFirstRow = rowIdx === 0;
              const isLastRow = rowIdx === visualRows.length - 1;
              const rowCells = visibleCells.slice(rowSlice.startCell, rowSlice.endCell);
              const openIsDouble =
                isFirstRow || isCycleBoundaryBefore(rowSlice.startCell, cycleCellCount);
              const closeIsDouble = isLastRow
                ? !isBridge
                : isCycleBoundaryBefore(rowSlice.endCell, cycleCellCount);

              const caretAtEndBelongsInRow =
                units.length > 0 &&
                ((lastNonEmptyGlobalIdx >= rowSlice.startCell &&
                  lastNonEmptyGlobalIdx < rowSlice.endCell) ||
                  (lastNonEmptyGlobalIdx < 0 && isFirstRow));

              return (
                <div key={rowIdx} className="flex flex-nowrap items-start w-max">
                  <span className="text-[#8A7A5C] dark:text-[#9E9281] mr-1.5 font-sans text-base leading-[26px] pt-[5px] select-none">
                    {openIsDouble ? '‖' : '|'}
                  </span>

                  {isFirstRow && units.length === 0 && (
                    <span className="no-print inline-flex items-center gap-1.5 text-xs text-[#A09175] dark:text-[#8E8271] italic pt-[7px] mr-2">
                      {renderCaret(0)}
                      <span>Type swaras (s r g m p d n ,)…</span>
                    </span>
                  )}

                  {rowCells.map((cell, localIdx) => {
                    const ci = rowSlice.startCell + localIdx;
                    const runs = groupSnappedByUnderline(cell.units);
                    const isBad = !cell.conformant;
                    const isOptionalGhost = Boolean(cell.isOptionalGhost);
                    const isEmptyMissing = cell.units.length === 0 && cell.expected != null;
                    const isCycleBar = localIdx > 0 && isCycleBoundaryBefore(ci, cycleCellCount);
                    // Remaining akshara space in this cell (FR5 visual tāḷa guide)
                    const remainingAksharas =
                      cell.expected != null && !isOptionalGhost
                        ? Math.max(0, cell.expected - cell.duration)
                        : 0;
                    const remainingBeats = Math.round(remainingAksharas);

                    return (
                      <React.Fragment key={ci}>
                        {localIdx > 0 && (
                          <span
                            className={`font-sans text-base leading-[26px] pt-[5px] select-none ${
                              isCycleBar ? 'mx-2 font-semibold' : 'mx-1.5'
                            } ${
                              isOptionalGhost
                                ? 'no-print text-[#D8CBAE] dark:text-[#4C453B]'
                                : isBad
                                  ? 'text-[#C96B6B] dark:text-[#E57E7E]'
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
                            isOptionalGhost
                              ? 'no-print border border-dashed border-[#E4D9C2] dark:border-[#3A352E] px-1 opacity-55'
                              : isBad
                                ? 'bg-[#FDECEC] dark:bg-[#3A1E1E] border border-[#EAB6B6] dark:border-[#7C3A3A] px-1'
                                : ''
                          }`}
                        >
                          {isEmptyMissing ? (
                            <div className="no-print flex items-center justify-center min-h-[31px] pt-[6px]">
                              <div className="flex items-center">
                                {Array.from({
                                  length: Math.max(1, Math.round(cell.expected ?? 1)),
                                }).map((_, bi) => (
                                  <span
                                    key={bi}
                                    style={{ width: `${AKSHARA_PX}px` }}
                                    className={`inline-flex items-center justify-center text-xs select-none ${
                                      isOptionalGhost
                                        ? 'text-[#C9BDA0] dark:text-[#5B5349]'
                                        : 'text-[#C96B6B] dark:text-[#E88B8B]'
                                    }`}
                                  >
                                    ·
                                  </span>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start">
                              {runs.map((run, ri) => {
                                const displayTokens = buildDisplaySwaraTokens(
                                  run,
                                  (su) => su.unit,
                                  sahityaScript,
                                  canMergeVisualPair,
                                );
                                const hasUnderline = run[0].unit.u > 0;
                                const isSplitSubgroup =
                                  ri > 0 &&
                                  run[0].unit.u > 0 &&
                                  Boolean(run[0].unit.brk) &&
                                  runs[ri - 1][0].unit.u === run[0].unit.u;
                                const isLastRunInCell = ri === runs.length - 1;

                                return (
                                  <div
                                    key={ri}
                                    className={`flex flex-col items-stretch ${
                                      isSplitSubgroup ? 'ml-[6px]' : ''
                                    }`}
                                  >
                                    {/* Swara row */}
                                    <div className="flex items-end min-h-[31px] pt-[6px]">
                                      <div
                                        style={underlineStyle(run[0].unit.u)}
                                        className={`flex items-center pb-[4px] ${
                                          hasUnderline ? 'swara-underline' : ''
                                        }`}
                                      >
                                        {displayTokens.map((tok) => {
                                          const su = tok.primary;
                                          const { unit, flatIndex } = su;
                                          const endIndex =
                                            tok.items[tok.items.length - 1].flatIndex + 1;
                                          const straddles = tok.items.some(
                                            (it) => it.straddlesBoundary,
                                          );
                                          const isSelected =
                                            !isPlacing &&
                                            hasSelection &&
                                            flatIndex < selEnd &&
                                            endIndex > selStart;
                                          const isSylActive =
                                            activeSylIndex !== null &&
                                            activeSylIndex >= flatIndex &&
                                            activeSylIndex < endIndex;
                                          const isDropTarget =
                                            dragSylOver !== null &&
                                            dragSylOver >= flatIndex &&
                                            dragSylOver < endIndex;
                                          const outOfScale = isOutOfRaga(unit, allowedSwaras);
                                          const width = tok.items.reduce(
                                            (sum, item) => sum + slotWidthPx(item.unit.u),
                                            0,
                                          );

                                          return (
                                            <React.Fragment key={flatIndex}>
                                              {renderCaret(flatIndex)}
                                              <span
                                                onMouseDown={(e) => {
                                                  e.stopPropagation();
                                                  if (isPlacing && onPlaceSyllable) {
                                                    e.preventDefault();
                                                    onPlaceSyllable(index, flatIndex);
                                                    return;
                                                  }
                                                  setActiveSylIndex(null);
                                                  setDeletedUnderline(null);
                                                  containerRef.current?.focus();
                                                  const pos = tokenIndexFromPointer(
                                                    e,
                                                    flatIndex,
                                                    endIndex,
                                                  );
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
                                                  setFocusPos(
                                                    tokenIndexFromPointer(e, flatIndex, endIndex),
                                                  );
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
                                                    : straddles
                                                      ? 'Crosses tāḷa cell boundary'
                                                      : outOfScale
                                                        ? `Outside rāga scale (${tok.text})`
                                                        : undefined
                                                }
                                                className={`relative inline-flex items-center justify-center text-[13px] leading-5 whitespace-nowrap select-none transition-colors ${getSwaraFontClass(
                                                  sahityaScript,
                                                )} ${
                                                  isPlacing
                                                    ? 'cursor-pointer hover:bg-[#A9762F]/20 rounded-xs'
                                                    : 'cursor-text'
                                                } ${
                                                  isSelected
                                                    ? 'bg-[#1F4B4C]/20 dark:bg-[#58B4B6]/30 text-[#102E2F] dark:text-white rounded-xs'
                                                    : isDropTarget
                                                      ? 'bg-[#A9762F]/25 rounded-xs'
                                                      : isSylActive
                                                        ? 'bg-[#A9762F]/12 dark:bg-[#D9A24E]/20 text-[#1F4B4C] dark:text-[#66C2C4] font-semibold rounded-xs'
                                                        : straddles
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
                                                    <circle
                                                      cx="2"
                                                      cy="2"
                                                      r="1.75"
                                                      fill="currentColor"
                                                    />
                                                  </svg>
                                                )}
                                                <span className="inline-flex items-baseline leading-5">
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
                                                    className="absolute -bottom-[3px] left-1/2 -translate-x-1/2 overflow-visible"
                                                  >
                                                    <circle
                                                      cx="2"
                                                      cy="2"
                                                      r="1.75"
                                                      fill="currentColor"
                                                    />
                                                  </svg>
                                                )}
                                              </span>
                                            </React.Fragment>
                                          );
                                        })}
                                      </div>
                                      {isLastRunInCell &&
                                        caretAtEndBelongsInRow &&
                                        ci === lastNonEmptyGlobalIdx &&
                                        renderCaret(units.length)}
                                    </div>

                                    {/* Locked Inline Sāhitya Row */}
                                    <div className="flex items-start mt-1 min-h-[20px]">
                                      {displayTokens.map((tok) => {
                                        const su = tok.primary;
                                        const { unit, flatIndex } = su;
                                        const width = tok.items.reduce(
                                          (sum, item) => sum + slotWidthPx(item.unit.u),
                                          0,
                                        );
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
                                              if (
                                                dragSylFrom !== null &&
                                                dragSylFrom !== flatIndex
                                              ) {
                                                commitUnits(
                                                  moveSyllable(units, dragSylFrom, flatIndex),
                                                );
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
                                                onPlaceSyllable(index, flatIndex);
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
                                          >
                                            <input
                                              data-se-syl={`b${index}-u${flatIndex}`}
                                              value={formatSahityaForScript(
                                                unit.syl,
                                                sahityaScript,
                                              )}
                                              readOnly={isPlacing}
                                              onFocus={() => {
                                                setSwaraFocused(false);
                                                setActiveSylIndex(flatIndex);
                                              }}
                                              onBlur={() => {
                                                setActiveSylIndex((prev) =>
                                                  prev === flatIndex ? null : prev,
                                                );
                                              }}
                                              onKeyDown={(e) => handleSylKeyDown(e, flatIndex)}
                                              onChange={(e) =>
                                                commitUnits(
                                                  setUnitSyllable(
                                                    units,
                                                    flatIndex,
                                                    parseSahityaFromScript(
                                                      e.target.value,
                                                      sahityaScript,
                                                    ),
                                                  ),
                                                )
                                              }
                                              placeholder="·"
                                              aria-label={`Syllable under ${tok.text}`}
                                              className={`w-full text-center text-[13px] leading-5 bg-transparent outline-none rounded-xs transition-colors ${getSahityaFontClass(
                                                sahityaScript,
                                              )} ${
                                                isPlacing ? 'cursor-pointer pointer-events-none' : ''
                                              } ${
                                                isActive
                                                  ? 'bg-white dark:bg-[#1A1815] ring-1 ring-[#A9762F] dark:ring-[#D9A24E] text-[#2A2420] dark:text-[#EFEAE0]'
                                                  : hasSyl
                                                    ? 'text-[#4A4138] dark:text-[#C6BCAE] hover:bg-white/70 dark:hover:bg-white/10'
                                                    : 'text-[#5B5044] dark:text-[#C6BCAE] placeholder:text-transparent hover:placeholder:text-[#C4B596] dark:hover:placeholder:text-[#696054] focus:placeholder:text-[#C4B596] dark:focus:placeholder:text-[#696054]'
                                              }`}
                                            />
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}

                              {/* Remaining-beat space indicator inside partially filled cells (FR5) */}
                              {remainingAksharas > 1e-6 && (
                                <div
                                  className="no-print flex items-end min-h-[31px] pt-[6px]"
                                  title={`${formatNum(remainingAksharas)} akshara${remainingAksharas === 1 ? '' : 's'} remaining in this cell`}
                                >
                                  <div className="flex items-center pb-[4px]">
                                    {remainingBeats > 0 ? (
                                      Array.from({ length: remainingBeats }).map((_, rbi) => (
                                        <span
                                          key={rbi}
                                          style={{ width: `${AKSHARA_PX}px` }}
                                          className="inline-flex items-center justify-center text-xs text-[#C96B6B]/75 dark:text-[#E88B8B]/75 select-none"
                                        >
                                          ·
                                        </span>
                                      ))
                                    ) : (
                                      <span
                                        style={{
                                          width: `${Math.max(16, Math.round(remainingAksharas * AKSHARA_PX))}px`,
                                        }}
                                        className="inline-flex items-center justify-center text-[10px] text-[#C96B6B]/75 dark:text-[#E88B8B]/75 select-none"
                                      >
                                        ·
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Compact mismatch duration badge (FR4, screen-only) */}
                          {isBad && cell.expected != null && (
                            <span className="no-print text-[9px] font-mono text-[#A63A3A] dark:text-[#F49B9B] text-center leading-tight pb-0.5 select-none">
                              {formatNum(cell.duration)}/{formatNum(cell.expected)}
                            </span>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })}

                  {!(isLastRow && isBridge) && (
                    <span className="text-[#8A7A5C] dark:text-[#9E9281] ml-1.5 font-sans text-base leading-[26px] pt-[5px] select-none">
                      {closeIsDouble ? '‖' : '|'}
                    </span>
                  )}

                  {isLastRow && hasTrailing && (
                    <input
                      ref={trailingInputRef}
                      value={block.trailing_note || ''}
                      onChange={(e) => updateField('trailing_note', e.target.value || undefined)}
                      onBlur={() => {
                        if (!block.trailing_note?.trim()) setShowTrailingInput(false);
                      }}
                      placeholder="e.g. return to Pallavi…"
                      className="ml-2 self-end pb-[2px] italic font-sans text-xs text-[#5B5044] dark:text-[#C6BCAE] bg-transparent border-b border-transparent hover:border-[#D8CBAE] focus:border-[#A9762F] outline-none w-40"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Floating Hover Action Rail (overlay so it never steals horizontal notation width) */}
          <div className="no-print absolute -top-3 right-1 z-20 flex items-center gap-0.5 rounded-md border border-[#E4D9C2] dark:border-[#3A342C] bg-[#FAF5EA]/95 dark:bg-[#1E1C19]/95 backdrop-blur-xs shadow-xs px-1 py-0.5 opacity-0 pointer-events-none group-hover/sangati:opacity-100 group-hover/sangati:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity">
            {!hasLabel && (
              <button
                type="button"
                onClick={() => setShowLabelInput(true)}
                title="Add optional line label"
                className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
              >
                <Tag size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isBridge) {
                  onChange({
                    ...block,
                    close_bar: true,
                    trailing_note:
                      block.trailing_note === 'return to Pallavi'
                        ? undefined
                        : block.trailing_note,
                  });
                } else {
                  onChange({
                    ...block,
                    close_bar: false,
                    trailing_note: block.trailing_note || 'return to Pallavi',
                  });
                  setShowTrailingInput(true);
                  requestAnimationFrame(() => {
                    trailingInputRef.current?.focus();
                    trailingInputRef.current?.select();
                  });
                }
              }}
              title={
                isBridge
                  ? 'Open bridge line (no closing ‖) — click to switch back to closed cycle'
                  : 'Turn into open bridge line (omits closing ‖ & adds "return to Pallavi" note)'
              }
              className={`p-1 rounded cursor-pointer ${
                isBridge
                  ? 'text-[#A9762F] dark:text-[#D9A24E] bg-[#A9762F]/15'
                  : 'text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722]'
              }`}
            >
              <CornerDownRight size={12} />
            </button>
            <button
              type="button"
              onClick={() => {
                onCopyBlock();
                setBlockCopied(true);
                window.setTimeout(() => setBlockCopied(false), 1400);
              }}
              title="Copy full line (swaras, annotations & sāhitya) to paste anywhere"
              className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
            >
              {blockCopied ? (
                <Check size={12} className="text-[#3F6B4A] dark:text-[#7FD197]" />
              ) : (
                <ClipboardCopy size={12} />
              )}
            </button>
            <button
              type="button"
              onClick={onDuplicate}
              title="Duplicate line right below (clone & increment #)"
              className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              onClick={onInsertBelow}
              title="Insert blank line below"
              className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
            >
              <Plus size={12} />
            </button>
            <button
              type="button"
              onClick={() => onInsertHeadingBelow(1)}
              title="Insert H1 section heading below"
              className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
            >
              <Heading1 size={12} />
            </button>
            <button
              type="button"
              onClick={() => onInsertHeadingBelow(2)}
              title="Insert H2 subsection heading below"
              className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#A9762F] dark:hover:text-[#D9A24E] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
            >
              <Heading2 size={12} />
            </button>
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMove(-1)}
              title="Move sangati up"
              className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
            >
              <ArrowUp size={12} />
            </button>
            <button
              type="button"
              disabled={index === totalBlocks - 1}
              onClick={() => onMove(1)}
              title="Move sangati down"
              className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
            >
              <ArrowDown size={12} />
            </button>
            <button
              type="button"
              onClick={onRemove}
              title="Remove sangati"
              className="p-1 rounded text-[#C9BDA0] dark:text-[#696054] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1E1E] cursor-pointer"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      </div>
    );
  },
);
