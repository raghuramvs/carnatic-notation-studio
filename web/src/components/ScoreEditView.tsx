import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Printer,
  FileCode2,
  UploadCloud,
  Underline,
  RemoveFormatting,
  SplitSquareHorizontal,
  CircleDot,
  ArrowLeft,
  ArrowRight,
  ArrowLeftToLine,
  ArrowRightToLine,
  Sparkles,
  MousePointerClick,
  Wand2,
  Eraser,
  Plus,
  Trash2,
  ClipboardCopy,
  ClipboardPaste,
  Check,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ExternalLink,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Heading1,
  Heading2,
  AlignLeft,
  Eye,
  PenLine,
  X,
} from 'lucide-react';
import type { ScoreSubMode } from './Toolbar';
import {
  isHeadingBlock,
  isSangatiBlock,
  isTextBlock,
  SUBSCRIPT_OPTIONS,
  type CarnaticScore,
  type HeadingLevel,
  type SahityaSection,
  type ScoreBlock,
} from '../types/score';
import type { DrivePdfFile, SavedDrivePdfResult } from '../services/googleDrive';
import { IAST_LOWER, IAST_UPPER, RAGA_PRESETS, TALA_PRESETS } from '../data/presets';
import { deepClone, getExpectedPattern, getPatternArray } from '../utils/scoreMath';
import { computeTalaLayout } from '../utils/talaLayout';
import { flattenBlockForFreeText, formatNum, snapUnitsToGrid } from '../utils/freeTextGrid';
import {
  autoDistributeSyllables,
  clearAllSyllables,
  setUnitSyllable,
  syllabifySahitya,
} from '../utils/sahityaAlign';
import {
  formatAllSahityaAsText,
  formatSahityaSectionAsText,
} from '../utils/sectionText';
import {
  getHeadingSubtreeRange,
  getVisibleBlockIndices,
} from '../utils/sectionHierarchy';
import {
  formatSahityaForScript,
  getSahityaFontClass,
  getScriptLabels,
  HK_REFERENCE_PAIRS,
  parseSahityaFromScript,
  SAHITYA_SCRIPT_OPTIONS,
  type SahityaScript,
} from '../utils/transliteration';
import {
  formatScaleForScript,
  getSwaraFontClass,
  parseScaleFromScript,
} from '../utils/swaraScript';
import { buildPdfFilename, renderScoreToPdfBlob } from '../utils/pdfExport';
import { useNotationClipboard } from '../utils/notationClipboard';
import {
  SheetSangatiRow,
  type ActiveSangatiState,
  type SheetSangatiHandle,
} from './SheetSangatiRow';
import { SavePdfModal } from './SavePdfModal';
import { BlockInsertDivider } from './BlockInsertDivider';
import { StickyInsertControls } from './StickyInsertControls';

interface ScoreEditViewProps {
  score: CarnaticScore;
  projectName?: string | null;
  rootFolderName?: string;
  allowedSwaras: Set<string> | null;
  sahityaScript: SahityaScript;
  canSaveToDrive?: boolean;
  onChangeScoreMode: (mode: ScoreSubMode) => void;
  selectedBlockIdx: number | null;
  selectedBlockLabel: string | null;
  copiedBlocksSummary: string | null;
  onClearSelection: () => void;
  onCopyBlock: (index: number) => void;
  onCopySectionBlocks: (index: number) => void;
  onPasteBlocksAt: (index: number) => void;
  onPasteBlocksAfterSelection: () => void;
  onClearCopiedBlocks: () => void;
  collapsedHeadings: ReadonlySet<number>;
  onToggleHeadingCollapse: (index: number) => void;
  onExpandAllHeadings: () => void;
  onChangeScore: (next: CarnaticScore) => void;
  onChangeSahityaScript: (script: SahityaScript) => void;
  onUpdateBlock: (index: number, nextBlock: ScoreBlock) => void;
  onDuplicateBlock: (index: number) => void;
  onInsertBlockBelow: (index: number) => void;
  onInsertLineAt: (index: number) => void;
  onInsertTextAt: (index: number) => void;
  onInsertHeadingAt: (index: number, level: HeadingLevel) => void;
  onInsertHeadingBelow: (index: number, level: HeadingLevel) => void;
  onMoveBlock: (index: number, delta: -1 | 1) => void;
  onRemoveBlock: (index: number) => void;
  onAddNewLine: () => void;
  onAddTextLine: () => void;
  onAddHeading: (level: HeadingLevel) => void;
  onDownloadLatex: () => void;
  onListProjectPdfs?: () => Promise<{ files: DrivePdfFile[]; folderPath: string }>;
  onSavePdfToDrive?: (
    pdfBlob: Blob,
    filename: string,
    existingFileId?: string,
  ) => Promise<SavedDrivePdfResult>;
}

export function ScoreEditView({
  score,
  projectName,
  rootFolderName = 'Carnatic Notation Studio',
  allowedSwaras,
  sahityaScript,
  canSaveToDrive = false,
  onChangeScoreMode,
  selectedBlockIdx,
  selectedBlockLabel,
  copiedBlocksSummary,
  onClearSelection,
  onCopyBlock,
  onCopySectionBlocks,
  onPasteBlocksAt,
  onPasteBlocksAfterSelection,
  onClearCopiedBlocks,
  collapsedHeadings,
  onToggleHeadingCollapse,
  onExpandAllHeadings,
  onChangeScore,
  onChangeSahityaScript,
  onUpdateBlock,
  onDuplicateBlock,
  onInsertBlockBelow,
  onInsertLineAt,
  onInsertTextAt,
  onInsertHeadingAt,
  onInsertHeadingBelow,
  onMoveBlock,
  onRemoveBlock,
  onAddNewLine,
  onAddTextLine,
  onAddHeading,
  onDownloadLatex,
  onListProjectPdfs,
  onSavePdfToDrive,
}: ScoreEditViewProps) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const rowHandlesRef = useRef<Map<number, SheetSangatiHandle>>(new Map());
  const lastTextInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const [activeBlockIdx, setActiveBlockIdx] = useState(0);
  const [activeState, setActiveState] = useState<ActiveSangatiState | null>(null);
  const [upperIast, setUpperIast] = useState(false);

  // Popovers & Flow Sāhitya drawer
  const [openPopover, setOpenPopover] = useState<'raga' | 'tala' | null>(null);
  const [flowOpen, setFlowOpen] = useState(false);
  const [lyricDraft, setLyricDraft] = useState('');
  const [placeIdx, setPlaceIdx] = useState<number | null>(null);

  // Copy & PDF Save state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [swaraCopiedFlash, setSwaraCopiedFlash] = useState(false);
  const { copiedUnits } = useNotationClipboard();
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [savedPdf, setSavedPdf] = useState<SavedDrivePdfResult | null>(null);
  const [pdfError, setPdfError] = useState('');

  const pattern = getPatternArray(score);
  const avartaTotal = pattern.reduce((sum, n) => sum + n, 0);
  const autoLayout = computeTalaLayout(pattern, null);
  const activeLayout = computeTalaLayout(pattern, score.cycles_per_line);
  const labels = getScriptLabels(sahityaScript);
  const sahitya = score.sahitya || [];

  const syllables = useMemo(() => syllabifySahitya(lyricDraft), [lyricDraft]);
  const pendingSyllable =
    placeIdx !== null && placeIdx >= 0 && placeIdx < syllables.length
      ? syllables[placeIdx]
      : null;

  const headerLines = useMemo(() => {
    const items: Array<{ label: string; text: string }> = [];
    for (const sec of sahitya) {
      sec.lines.forEach((line, li) => {
        const trimmed = line.trim();
        if (trimmed) {
          items.push({
            label: `${sec.section}${sec.lines.length > 1 ? ` ${li + 1}` : ''}`,
            text: trimmed,
          });
        }
      });
    }
    return items;
  }, [sahitya]);

  // Track last focused text input so ISO 15919 / HK click-to-insert works seamlessly everywhere on the sheet
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target;
      if (
        (el instanceof HTMLInputElement &&
          (el.type === 'text' || el.type === 'search' || !el.type)) ||
        el instanceof HTMLTextAreaElement
      ) {
        lastTextInputRef.current = el;
      }
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);

  // Escape closes Tap-to-Place or open popovers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (placeIdx !== null) setPlaceIdx(null);
        if (openPopover !== null) setOpenPopover(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placeIdx, openPopover]);

  function insertCharIntoActiveInput(char: string) {
    const el = lastTextInputRef.current;
    if (!el || !document.contains(el)) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const nextValue = el.value.slice(0, start) + char + el.value.slice(end);
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    descriptor?.set?.call(el, nextValue);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + char.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function updateField<K extends keyof CarnaticScore>(field: K, value: CarnaticScore[K]) {
    onChangeScore({ ...score, [field]: value });
  }

  function setSahitya(next: SahityaSection[]) {
    updateField('sahitya', next);
  }

  function applyRagaPreset(presetId: string) {
    const preset = RAGA_PRESETS.find((r) => r.id === presetId);
    if (!preset) return;
    onChangeScore({
      ...score,
      raga: preset.raga,
      raga_note: preset.raga_note,
      arohana: preset.arohana,
      avarohana: preset.avarohana,
    });
    setOpenPopover(null);
  }

  function applyTalaPreset(presetId: string) {
    const preset = TALA_PRESETS.find((t) => t.id === presetId);
    if (!preset) return;
    onChangeScore({
      ...score,
      tala: preset.tala,
      cell_aksharas: [...preset.cell_aksharas],
      grid_note: preset.grid_note,
    });
  }

  function updatePatternCell(index: number, raw: string) {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const next = [...pattern];
    next[index] = parsed;
    onChangeScore({ ...score, cell_aksharas: next, aksharas_per_cell: undefined });
  }

  function addPatternCell() {
    const fallback = pattern[pattern.length - 1] ?? 2;
    onChangeScore({
      ...score,
      cell_aksharas: [...pattern, fallback],
      aksharas_per_cell: undefined,
    });
  }

  function removePatternCell(index: number) {
    if (pattern.length <= 1) return;
    onChangeScore({
      ...score,
      cell_aksharas: pattern.filter((_, i) => i !== index),
      aksharas_per_cell: undefined,
    });
  }

  function copyWithFeedback(key: string, text: string) {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  }

  const handleActiveStateChange = useCallback((st: ActiveSangatiState) => {
    setActiveBlockIdx(st.blockIndex);
    setActiveState(st);
  }, []);

  const visibleIndices = useMemo(
    () => getVisibleBlockIndices(score.blocks, collapsedHeadings),
    [score.blocks, collapsedHeadings],
  );

  // Flow Sāhitya handlers (Tap-to-Place, Auto-fill, Clear syllables on the active sangati)
  function resolveActiveSangatiIndex(): number {
    const cur = score.blocks[activeBlockIdx];
    if (cur && isSangatiBlock(cur)) return activeBlockIdx;
    const first = score.blocks.findIndex(isSangatiBlock);
    return first >= 0 ? first : 0;
  }

  function handlePlaceSyllable(blockIdx: number, flatIndex: number) {
    if (placeIdx === null || placeIdx >= syllables.length) return;
    const targetBlock = score.blocks[blockIdx];
    if (!targetBlock || !isSangatiBlock(targetBlock)) return;
    const pat = getExpectedPattern(score, targetBlock.cells.length);
    const flat = flattenBlockForFreeText(targetBlock, pat);
    const nextUnits = setUnitSyllable(flat, flatIndex, syllables[placeIdx]);
    const snapped = snapUnitsToGrid(nextUnits, pat, {
      isBridge: targetBlock.close_bar === false,
      cyclesPerLine: score.cycles_per_line,
    });
    onUpdateBlock(blockIdx, { ...targetBlock, cells: snapped.toScoreCells() });
    setActiveBlockIdx(blockIdx);

    if (placeIdx + 1 < syllables.length) {
      setPlaceIdx(placeIdx + 1);
    } else {
      setPlaceIdx(null);
    }
  }

  function handleAutoFillActive() {
    if (syllables.length === 0) return;
    const targetIdx = resolveActiveSangatiIndex();
    const targetBlock = score.blocks[targetIdx];
    if (!targetBlock || !isSangatiBlock(targetBlock)) return;
    setPlaceIdx(null);
    const pat = getExpectedPattern(score, targetBlock.cells.length);
    const flat = flattenBlockForFreeText(targetBlock, pat);
    const distributed = autoDistributeSyllables(flat, syllables, 0);
    const snapped = snapUnitsToGrid(distributed, pat, {
      isBridge: targetBlock.close_bar === false,
      cyclesPerLine: score.cycles_per_line,
    });
    onUpdateBlock(targetIdx, { ...targetBlock, cells: snapped.toScoreCells() });
  }

  function handleClearSyllablesActive() {
    const targetIdx = resolveActiveSangatiIndex();
    const targetBlock = score.blocks[targetIdx];
    if (!targetBlock || !isSangatiBlock(targetBlock)) return;
    setPlaceIdx(null);
    const pat = getExpectedPattern(score, targetBlock.cells.length);
    const flat = flattenBlockForFreeText(targetBlock, pat);
    const cleared = clearAllSyllables(flat);
    const snapped = snapUnitsToGrid(cleared, pat, {
      isBridge: targetBlock.close_bar === false,
      cyclesPerLine: score.cycles_per_line,
    });
    onUpdateBlock(targetIdx, { ...targetBlock, cells: snapped.toScoreCells() });
  }

  const activeHandle = () => rowHandlesRef.current.get(activeBlockIdx);

  const defaultPdfName = buildPdfFilename(
    projectName || score.title || 'carnatic-score',
    sahityaScript,
  );
  const fallbackFolderPath = projectName ? `${rootFolderName}/${projectName}` : rootFolderName;

  const handleLoadExistingPdfs = useCallback(async () => {
    if (!onListProjectPdfs) {
      return { files: [], folderPath: fallbackFolderPath };
    }
    return onListProjectPdfs();
  }, [onListProjectPdfs, fallbackFolderPath]);

  async function handleConfirmSavePdf(filename: string, existingFileId?: string) {
    if (!onSavePdfToDrive) return;
    setPdfError('');
    setSavedPdf(null);
    const pdfBlob = await renderScoreToPdfBlob(score, sahityaScript);
    const result = await onSavePdfToDrive(pdfBlob, filename, existingFileId);
    setSavedPdf(result);
  }

  const iastChars = upperIast ? IAST_UPPER : IAST_LOWER;
  const activeBlockCandidate = score.blocks[activeBlockIdx];
  const activeBlockNumber =
    activeBlockCandidate && isSangatiBlock(activeBlockCandidate)
      ? activeBlockCandidate.number || String(activeBlockIdx + 1)
      : '1';
  const cycleDiff =
    activeState && activeState.expectedCycleDuration != null
      ? activeState.totalDuration - activeState.expectedCycleDuration
      : 0;

  return (
    <div className="flex flex-col flex-1 min-w-0">
      {/* Unified Google-Docs / MuseScore-style Sticky Toolbar */}
      <div
        data-sticky-insert-bar="true"
        className="no-print sticky top-[57px] z-10 bg-[#FBF7EC]/95 dark:bg-[#1B1916]/95 backdrop-blur border-b border-[#E4D9C2] dark:border-[#342F29] shadow-xs px-4 py-2 flex flex-col gap-1.5"
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* View / Edit Mode Toggle */}
          <div className="flex items-center gap-1.5 pr-2 border-r border-[#E4D9C2] dark:border-[#342F29]">
            <div
              className="flex items-center rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] p-0.5 text-[11px]"
              role="group"
              aria-label="Score view mode"
            >
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChangeScoreMode('view')}
                className="flex items-center gap-1 px-2 py-0.5 rounded-xs font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
              >
                <Eye size={11} /> View
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChangeScoreMode('edit')}
                className="flex items-center gap-1 px-2 py-0.5 rounded-xs font-medium bg-[#1F4B4C] dark:bg-[#276466] text-white cursor-pointer"
              >
                <PenLine size={11} /> Edit
              </button>
            </div>
          </div>

          {/* 4-Way Script Toggle */}
          <div className="flex items-center gap-1.5 pr-2 border-r border-[#E4D9C2] dark:border-[#342F29]">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8A7A5C] dark:text-[#9E9281]">
              Script
            </span>
            <div className="flex items-center rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] p-0.5 text-[11px]">
              {SAHITYA_SCRIPT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onChangeSahityaScript(opt.id)}
                  title={opt.title}
                  className={`px-2 py-0.5 rounded-xs font-medium transition-colors cursor-pointer ${
                    sahityaScript === opt.id
                      ? opt.id === 'hk'
                        ? 'bg-[#A9762F] text-white'
                        : 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                      : 'text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Contextual Swara OR Syllable Formatting Controls */}
          {activeState?.mode === 'syl' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#A9762F]/15 dark:bg-[#D9A24E]/20 text-[#7A5016] dark:text-[#F0BE66]">
                #{activeBlockNumber} · {activeState.activeSylSwara || 'note'}
              </span>
              <div className="flex items-center gap-0.5 bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.nudgeSyl(-1)}
                  title="Nudge syllable left (Alt+←)"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[11px] text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#A9762F] hover:text-white cursor-pointer"
                >
                  <ArrowLeft size={12} /> Nudge
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.nudgeSyl(1)}
                  title="Nudge syllable right (Alt+→)"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[11px] text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#A9762F] hover:text-white cursor-pointer"
                >
                  Nudge <ArrowRight size={12} />
                </button>
              </div>
              <div className="flex items-center gap-0.5 bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.rippleSyl(-1)}
                  title="Ripple-shift from here left (Alt+Shift+←)"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[11px] text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white cursor-pointer"
                >
                  <ArrowLeftToLine size={12} /> Ripple
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.rippleSyl(1)}
                  title="Ripple-shift from here right (Alt+Shift+→)"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[11px] text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white cursor-pointer"
                >
                  Ripple <ArrowRightToLine size={12} />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-0.5 bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.applyUnderlineDelta(1)}
                  title="Add underline / double speed (Ctrl+U)"
                  className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white cursor-pointer"
                >
                  <Underline size={12} /> +
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.applyUnderlineDelta(-1)}
                  title="Remove one underline (Ctrl+Shift+U)"
                  className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white cursor-pointer"
                >
                  <Underline size={12} /> −
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.applyUnderlineLevel(0)}
                  title="Reset speed to 1× (0)"
                  className="p-1 rounded-xs text-[#7A6A4E] dark:text-[#A39684] hover:bg-[#E4D9C2] dark:hover:bg-[#36312A] cursor-pointer"
                >
                  <RemoveFormatting size={12} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.applySplitOrJoin()}
                  title="Split or join underline subgroups (/ or Space)"
                  className={`flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[11px] font-medium cursor-pointer ${
                    activeState?.pendingSplit
                      ? 'bg-[#A9762F] text-white'
                      : 'text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white'
                  }`}
                >
                  <SplitSquareHorizontal size={12} />
                  <span>{activeState?.pendingSplit ? 'New group…' : 'Split'}</span>
                </button>
              </div>

              <div className="flex items-center gap-0.5 bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.applyOctave('.')}
                  title="Mandra dot below (↓)"
                  className="px-1.5 py-0.5 rounded-xs text-[11px] font-mono text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white cursor-pointer"
                >
                  Ṣ
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.applyOctave('')}
                  title="Madhya (clear octave dot)"
                  className="p-1 rounded-xs text-[#7A6A4E] dark:text-[#A39684] hover:bg-[#E4D9C2] dark:hover:bg-[#36312A] cursor-pointer"
                >
                  <CircleDot size={11} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.applyOctave("'")}
                  title="Tāra dot above (↑)"
                  className="px-1.5 py-0.5 rounded-xs text-[11px] font-mono text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white cursor-pointer"
                >
                  Ṡ
                </button>
              </div>

              <div
                className="flex items-center gap-0.5 bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5"
                role="group"
                aria-label="Swarasthāna subscript"
              >
                <span className="text-[10px] text-[#8A7A5C] dark:text-[#9E9281] px-1 select-none">
                  Sub
                </span>
                {SUBSCRIPT_OPTIONS.map((num) => {
                  const isActive = activeState?.activeSubscript === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => activeHandle()?.applySubscript(num)}
                      title={`Swarasthāna subscript ${num} (Alt+${num}) — click again to clear`}
                      className={`px-1.5 py-0.5 rounded-xs text-[11px] font-sans font-semibold leading-none transition-colors cursor-pointer ${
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

              <div className="flex items-center gap-0.5 bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md p-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (activeHandle()?.copySelection()) {
                      setSwaraCopiedFlash(true);
                      window.setTimeout(() => setSwaraCopiedFlash(false), 1200);
                    }
                  }}
                  title="Copy selected swaras (or active line) with underlines, dots, subscripts & sāhitya (Ctrl+C)"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white cursor-pointer"
                >
                  {swaraCopiedFlash ? (
                    <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" />
                  ) : (
                    <ClipboardCopy size={11} />
                  )}
                  <span>{swaraCopiedFlash ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => activeHandle()?.pasteUnits()}
                  disabled={!copiedUnits}
                  title={
                    copiedUnits
                      ? `Paste ${copiedUnits.units.length} copied swaras with all annotations at caret (Ctrl+V)`
                      : 'Copy swaras first to paste with annotations'
                  }
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  <ClipboardPaste size={11} />
                  <span>Paste</span>
                </button>
              </div>
            </div>
          )}

          {/* Flow Sāhitya Toggle Button */}
          <button
            type="button"
            onClick={() => {
              const next = !flowOpen;
              setFlowOpen(next);
              if (!next) setPlaceIdx(null);
            }}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
              flowOpen || placeIdx !== null
                ? 'bg-[#A9762F] text-white border-[#A9762F]'
                : 'bg-white dark:bg-[#221F1B] border-[#D8CBAE] dark:border-[#453E36] text-[#7A5016] dark:text-[#F0BE66] hover:border-[#A9762F] dark:hover:border-[#D9A24E]'
            }`}
          >
            <Sparkles size={12} />
            <span>{placeIdx !== null ? 'Placing Sāhitya…' : 'Flow Sāhitya'}</span>
          </button>

          {/* Active Sangati Conformance Status Pill */}
          {activeState && activeState.expectedCycleDuration != null && (
            <div className="hidden xl:flex items-center">
              {activeState.canSnapCleanly ? (
                <span className="flex items-center gap-1 text-[11px] font-medium text-[#3F6B4A] dark:text-[#7FD197] bg-[#EDF5EE] dark:bg-[#1A3123] px-2 py-0.5 rounded-full">
                  <CheckCircle2 size={12} /> #{activeBlockNumber}:{' '}
                  {formatNum(activeState.totalDuration)}/{formatNum(activeState.expectedCycleDuration)}
                  {activeState.activeCycles > 1 ? ` · ${activeState.activeCycles} cycles` : ''}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[11px] font-medium text-[#9E2E2E] dark:text-[#F49B9B] bg-[#FDECEC] dark:bg-[#3A1E1E] border border-[#EAB6B6] dark:border-[#7C3A3A] px-2 py-0.5 rounded-full">
                  <AlertTriangle size={12} /> #{activeBlockNumber}:{' '}
                  {formatNum(activeState.totalDuration)}/{formatNum(activeState.expectedCycleDuration)}
                  {Math.abs(cycleDiff) > 1e-6
                    ? ` (${cycleDiff > 0 ? '+' : ''}${formatNum(cycleDiff)})`
                    : ` · ${activeState.nonconformantCellCount} off`}
                </span>
              )}
            </div>
          )}

          {/* Export Actions */}
          <div className="ml-auto flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onDownloadLatex}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-xs font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
            >
              <FileCode2 size={13} /> .tex
            </button>
            {canSaveToDrive && onSavePdfToDrive && (
              <button
                type="button"
                onClick={() => setPdfModalOpen(true)}
                title={`Choose filename and save PDF to ${fallbackFolderPath}`}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#A9762F] text-white text-xs font-medium hover:bg-[#8E6224] cursor-pointer"
              >
                <UploadCloud size={13} /> Save PDF to Drive
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1F4B4C] dark:bg-[#276466] text-white text-xs font-medium hover:bg-[#173939] dark:hover:bg-[#31797B] cursor-pointer"
            >
              <Printer size={13} /> Print / PDF
            </button>
          </div>
        </div>

        {/* Row 2: Compact Script Diacritic / Reference Helper */}
        <div className="flex flex-wrap items-center gap-1 pt-0.5 border-t border-[#EDE3CE]/70 dark:border-[#2E2A24]">
          {sahityaScript === 'iso' ? (
            <>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setUpperIast((u) => !u)}
                className="px-1.5 py-0.5 text-[10px] font-mono rounded border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#25221D] text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] cursor-pointer mr-0.5"
                title="Toggle uppercase / lowercase ISO 15919 diacritics"
              >
                {upperIast ? 'ABC' : 'abc'}
              </button>
              {iastChars.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertCharIntoActiveInput(ch)}
                  className="w-6 h-5 rounded text-xs font-sans bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#38332C] text-[#2A2420] dark:text-[#EFEAE0] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white flex items-center justify-center cursor-pointer"
                  title={`Insert ${ch} into active field`}
                >
                  {ch}
                </button>
              ))}
            </>
          ) : sahityaScript === 'hk' ? (
            <>
              <span className="text-[10px] text-[#7A5016] dark:text-[#D9A24E] font-medium mr-1">
                Ext-HK:
              </span>
              {HK_REFERENCE_PAIRS.map(([hk, iso]) => (
                <button
                  key={hk}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertCharIntoActiveInput(hk)}
                  title={`Insert "${hk}" (${iso})`}
                  className="px-1.5 py-0.5 rounded text-[10px] bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#38332C] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#A9762F] cursor-pointer flex items-center gap-0.5"
                >
                  <span className="font-mono font-semibold text-[#A9762F] dark:text-[#D9A24E]">
                    {hk}
                  </span>
                  <span className="text-[9px] text-[#A09175]">=</span>
                  <span>{iso}</span>
                </button>
              ))}
            </>
          ) : (
            <span className="text-[11px] text-[#5B5044] dark:text-[#C6BCAE]">
              {sahityaScript === 'kn' ? (
                <>
                  <strong className="text-[#1F4B4C] dark:text-[#66C2C4]">ಕನ್ನಡ</strong> — swaras,
                  sāhitya &amp; metadata in Kannada (<strong>ಸಾ</strong> = S ,). Type swaras with{' '}
                  <code className="font-mono">s r g m p d n ,</code> or paste Kannada notation.
                </>
              ) : (
                <>
                  <strong className="text-[#1F4B4C] dark:text-[#66C2C4]">देवनागरी</strong> — swaras,
                  sāhitya &amp; metadata in Devanagari (<strong>सा</strong> = S ,). Type swaras with{' '}
                  <code className="font-mono">s r g m p d n ,</code> or paste Devanagari notation.
                </>
              )}
            </span>
          )}
        </div>

        {/* Row 2b: Selection-Aware Block Insertion Controls */}
        <div className="pt-1 border-t border-[#EDE3CE]/70 dark:border-[#2E2A24]">
          <StickyInsertControls
            selectedLabel={selectedBlockLabel}
            copiedBlocksSummary={copiedBlocksSummary}
            onAddLine={onAddNewLine}
            onAddTextLine={onAddTextLine}
            onAddHeading={onAddHeading}
            onPasteBlocks={onPasteBlocksAfterSelection}
            onClearCopiedBlocks={onClearCopiedBlocks}
            onClearSelection={onClearSelection}
          />
        </div>

        {/* Row 3: Unified Flow Sāhitya Drawer (targets active sangati or Tap-to-Place anywhere!) */}
        {flowOpen && (
          <div className="pt-2 mt-0.5 border-t border-[#E4D9C2] dark:border-[#342F29] flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-[#7A5016] dark:text-[#D9A24E]">
                  Flow Sāhitya (saṅgati #{activeBlockNumber})
                </span>
                {headerLines.length > 0 && (
                  <>
                    <span className="text-[10px] text-[#8A7A5C] dark:text-[#9E9281]">· From header:</span>
                    {headerLines.map((hl, hi) => (
                      <button
                        key={hi}
                        type="button"
                        onClick={() => {
                          setLyricDraft(hl.text);
                          setPlaceIdx(0);
                        }}
                        className="text-xs px-2 py-0.5 rounded-full bg-white dark:bg-[#25221D] border border-[#D8CBAE] dark:border-[#453E36] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#A9762F] dark:hover:border-[#D9A24E] cursor-pointer"
                        title={`Load "${formatSahityaForScript(hl.text, sahityaScript)}" and start Tap-to-Place`}
                      >
                        <span className="text-[9px] uppercase text-[#8A7A5C] dark:text-[#9E9281] mr-1">
                          {formatSahityaForScript(hl.label, sahityaScript)}:
                        </span>
                        <span className={getSahityaFontClass(sahityaScript)}>
                          {formatSahityaForScript(hl.text, sahityaScript)}
                        </span>
                      </button>
                    ))}
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                {placeIdx !== null && (
                  <button
                    type="button"
                    onClick={() => setPlaceIdx(null)}
                    className="text-[11px] px-2 py-0.5 rounded bg-[#A9762F] text-white hover:bg-[#8E6224] cursor-pointer"
                  >
                    Done placing (Esc)
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearSyllablesActive}
                  title={`Clear all syllables on saṅgati #${activeBlockNumber}`}
                  className="flex items-center gap-1 text-[11px] text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] cursor-pointer"
                >
                  <Eraser size={11} /> Clear #{activeBlockNumber}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlowOpen(false);
                    setPlaceIdx(null);
                  }}
                  className="text-[#8A7A5C] hover:text-[#2A2420] dark:hover:text-[#EFEAE0] cursor-pointer"
                  title="Close Flow Sāhitya"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                value={formatSahityaForScript(lyricDraft, sahityaScript)}
                onChange={(e) => {
                  setLyricDraft(parseSahityaFromScript(e.target.value, sahityaScript));
                  if (placeIdx !== null) setPlaceIdx(0);
                }}
                placeholder="Type or paste lyrics to syllabify & place onto swaras…"
                className={`flex-1 min-w-[200px] px-2.5 py-1 text-sm bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#D8CBAE] dark:border-[#453E36] rounded-md focus:border-[#A9762F] outline-none ${getSahityaFontClass(
                  sahityaScript,
                )}`}
              />
              <button
                type="button"
                disabled={syllables.length === 0}
                onClick={() => setPlaceIdx(placeIdx !== null ? null : 0)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium disabled:opacity-40 cursor-pointer ${
                  placeIdx !== null
                    ? 'bg-[#A9762F] text-white'
                    : 'bg-[#1F4B4C] dark:bg-[#276466] text-white hover:bg-[#173939]'
                }`}
              >
                <MousePointerClick size={13} />
                {placeIdx !== null ? 'Placing…' : 'Tap-to-Place'}
              </button>
              <button
                type="button"
                disabled={syllables.length === 0}
                onClick={handleAutoFillActive}
                title={`Auto-fill syllables across non-comma swaras on saṅgati #${activeBlockNumber}`}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] hover:text-[#1F4B4C] disabled:opacity-40 cursor-pointer"
              >
                <Wand2 size={13} /> Auto-fill #{activeBlockNumber}
              </button>
            </div>

            {syllables.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-[#8A7A5C] dark:text-[#9E9281] mr-1">
                  Syllables ({syllables.length}):
                </span>
                {syllables.map((syl, si) => {
                  const isCurrent = placeIdx === si;
                  const isPlaced = placeIdx !== null && si < placeIdx;
                  return (
                    <button
                      key={si}
                      type="button"
                      onClick={() => setPlaceIdx(si)}
                      className={`px-2 py-0.5 rounded-md text-xs border cursor-pointer ${getSahityaFontClass(
                        sahityaScript,
                      )} ${
                        isCurrent
                          ? 'bg-[#A9762F] text-white border-[#A9762F] font-semibold'
                          : isPlaced
                            ? 'bg-[#EDF5EE] dark:bg-[#1A3123] text-[#3F6B4A] dark:text-[#7FD197] border-[#C6DFCA] dark:border-[#2F5A3E]'
                            : 'bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border-[#E4D9C2] dark:border-[#38332C] hover:border-[#A9762F]'
                      }`}
                    >
                      {formatSahityaForScript(syl, sahityaScript)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Editable Paper Sheet */}
      <div className="max-w-4xl w-full mx-auto px-5 py-6 flex flex-col gap-4">
        {savedPdf && (
          <div className="no-print px-3.5 py-2.5 rounded-lg bg-[#EDF5EE] dark:bg-[#1A3123] border border-[#C6DFCA] dark:border-[#2F5A3E] text-xs text-[#2B4E34] dark:text-[#7FD197] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>
                {savedPdf.updated ? 'Updated' : 'Saved'}{' '}
                <code className="font-mono font-semibold">{savedPdf.name}</code> in Google Drive (
                <code className="font-mono">{savedPdf.folderPath}</code>).
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {savedPdf.webViewLink && (
                <a
                  href={savedPdf.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80"
                >
                  Open in Drive <ExternalLink size={12} />
                </a>
              )}
              <button
                type="button"
                onClick={() => setSavedPdf(null)}
                className="underline text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
              >
                dismiss
              </button>
            </div>
          </div>
        )}

        {pdfError && (
          <div className="no-print px-3.5 py-2.5 rounded-lg bg-[#FDF2F2] dark:bg-[#3A1E1E] border border-[#F2C6C6] dark:border-[#7C3A3A] text-xs text-[#8E2A2A] dark:text-[#F49B9B] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle size={15} className="shrink-0" />
              <span>{pdfError}</span>
            </div>
            <button
              type="button"
              onClick={() => setPdfError('')}
              className="underline text-[11px] shrink-0 cursor-pointer"
            >
              dismiss
            </button>
          </div>
        )}

        <article
          ref={sheetRef}
          className="print-sheet bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl shadow-xs px-8 sm:px-10 py-9 font-sans text-[#1E1A16] dark:text-[#EFEAE0]"
        >
          {/* Structured Inline Editable Header Block (FR1 & FR2) */}
          <header className="text-center pb-4 border-b border-[#D8CBAE] dark:border-[#342F29] flex flex-col items-center gap-1 relative">
            <input
              value={formatSahityaForScript(score.title || '', sahityaScript)}
              onChange={(e) =>
                updateField('title', parseSahityaFromScript(e.target.value, sahityaScript))
              }
              placeholder="Untitled Krithi"
              aria-label="Title"
              className="w-full max-w-xl text-center text-2xl font-bold tracking-tight bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
            />

            {/* Composer (English label stays English; composer name toggles script) */}
            <div
              className={`text-sm flex items-center justify-center gap-1 ${
                !score.composer?.trim() ? 'no-print' : ''
              }`}
            >
              <span className="text-[#5B5044] dark:text-[#C6BCAE]">Composer:</span>
              <input
                value={formatSahityaForScript(score.composer || '', sahityaScript)}
                onChange={(e) =>
                  updateField(
                    'composer',
                    parseSahityaFromScript(e.target.value, sahityaScript) || undefined,
                  )
                }
                size={Math.max(12, formatSahityaForScript(score.composer || '', sahityaScript).length + 2)}
                placeholder="Add composer…"
                aria-label="Composer"
                className="font-semibold text-center bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none placeholder:font-normal placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
              />
            </div>

            {/* Rāga + Rāga note (English) + Compact Preset Popover */}
            <div className="text-sm flex flex-wrap items-center justify-center gap-1 relative">
              <span>{labels.raga}:</span>
              <input
                value={formatSahityaForScript(score.raga || '', sahityaScript)}
                onChange={(e) =>
                  updateField('raga', parseSahityaFromScript(e.target.value, sahityaScript))
                }
                size={Math.max(10, formatSahityaForScript(score.raga || '', sahityaScript).length + 2)}
                placeholder="Rāga…"
                aria-label="Rāga"
                className="font-semibold text-center bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#1F4B4C] outline-none placeholder:font-normal placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
              />
              <span
                className={`text-[#5B5044] dark:text-[#C6BCAE] inline-flex items-center ${
                  !score.raga_note?.trim() ? 'no-print' : ''
                }`}
              >
                (
                <input
                  value={score.raga_note || ''}
                  onChange={(e) => updateField('raga_note', e.target.value || undefined)}
                  size={Math.max(12, (score.raga_note || '').length + 1)}
                  placeholder="mēḷa / janya note"
                  aria-label="Rāga note"
                  className="text-center text-xs bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#1F4B4C] outline-none placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
                />
                )
              </span>
              <button
                type="button"
                onClick={() => setOpenPopover(openPopover === 'raga' ? null : 'raga')}
                title="Apply a rāga preset"
                className="no-print ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border border-[#E4D9C2] dark:border-[#36312A] text-[#7A6A4E] dark:text-[#A39684] hover:border-[#1F4B4C] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
              >
                <Sparkles size={10} /> Presets
              </button>

              {openPopover === 'raga' && (
                <div className="no-print absolute top-full mt-1.5 z-30 w-72 bg-white dark:bg-[#25221D] border border-[#D8CBAE] dark:border-[#453E36] rounded-lg shadow-lg p-3 text-left">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#1F4B4C] dark:text-[#66C2C4]">
                      Apply Rāga Preset
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenPopover(null)}
                      className="text-[#8A7A5C] hover:text-[#2A2420] dark:hover:text-[#EFEAE0] cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto flex flex-col gap-0.5">
                    {RAGA_PRESETS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => applyRagaPreset(r.id)}
                        className="text-left px-2 py-1.5 rounded text-xs hover:bg-[#FAF5EA] dark:hover:bg-[#1E1C19] cursor-pointer"
                      >
                        <div className="font-semibold text-[#2A2420] dark:text-[#EFEAE0]">
                          {formatSahityaForScript(r.raga, sahityaScript)}
                        </div>
                        <div className="text-[10px] text-[#7A6A4E] dark:text-[#A39684]">
                          {r.raga_note}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Tāḷa + Compact Tāḷa Grid / Line Wrap Popover */}
            <div className="text-sm flex flex-wrap items-center justify-center gap-1 relative">
              <span>{labels.tala}:</span>
              <input
                value={formatSahityaForScript(score.tala || '', sahityaScript)}
                onChange={(e) =>
                  updateField('tala', parseSahityaFromScript(e.target.value, sahityaScript))
                }
                size={Math.max(10, formatSahityaForScript(score.tala || '', sahityaScript).length + 2)}
                placeholder="Tāḷa…"
                aria-label="Tāḷa"
                className="font-semibold text-center bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#1F4B4C] outline-none placeholder:font-normal placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
              />
              <button
                type="button"
                onClick={() => setOpenPopover(openPopover === 'tala' ? null : 'tala')}
                title="Configure tāḷa cell pattern, presets, and line wrapping"
                className="no-print ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border border-[#E4D9C2] dark:border-[#36312A] bg-[#FAF5EA]/70 dark:bg-[#25221D] text-[#7A6A4E] dark:text-[#A39684] hover:border-[#1F4B4C] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
              >
                <SlidersHorizontal size={10} />
                <span>
                  {pattern.length > 0
                    ? `[${pattern.join(', ')}] · ${activeLayout.summary}`
                    : 'Set tāḷa grid'}
                </span>
              </button>

              {openPopover === 'tala' && (
                <div className="no-print absolute top-full mt-1.5 z-30 w-96 max-w-[92vw] bg-white dark:bg-[#25221D] border border-[#D8CBAE] dark:border-[#453E36] rounded-lg shadow-lg p-3.5 text-left flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#1F4B4C] dark:text-[#66C2C4]">
                      Tāḷa Grid &amp; Rendering Wrap
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenPopover(null)}
                      className="text-[#8A7A5C] hover:text-[#2A2420] dark:hover:text-[#EFEAE0] cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                      Apply Tāḷa Preset
                    </span>
                    <select
                      value=""
                      onChange={(e) => applyTalaPreset(e.target.value)}
                      className="text-xs bg-white dark:bg-[#1B1916] border border-[#D8CBAE] dark:border-[#453E36] rounded-md px-2 py-1.5 text-[#2A2420] dark:text-[#EFEAE0] outline-none"
                    >
                      <option value="">Choose a tāḷa &amp; cell grid…</option>
                      {TALA_PRESETS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                        Cell Pattern (1 āvarta)
                      </span>
                      <span className="text-[10px] text-[#7A6A4E] dark:text-[#A39684]">
                        {avartaTotal} aksharas / cycle
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {pattern.map((ak, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-1 bg-[#FAF5EA] dark:bg-[#1B1916] border border-[#E4D9C2] dark:border-[#36312A] rounded px-1.5 py-0.5"
                        >
                          <span className="text-[9px] font-mono text-[#A09175]">c{i + 1}</span>
                          <input
                            type="number"
                            min={0.5}
                            step={0.5}
                            value={ak}
                            onChange={(e) => updatePatternCell(i, e.target.value)}
                            className="w-10 text-center font-mono text-xs bg-white dark:bg-[#25221D] border border-[#D8CBAE] dark:border-[#453E36] rounded px-1 py-0.5 outline-none"
                          />
                          {pattern.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removePatternCell(i)}
                              className="text-[#C9BDA0] hover:text-[#B23A3A] text-xs cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={addPatternCell}
                        className="px-2 py-0.5 rounded border border-dashed border-[#D8CBAE] dark:border-[#453E36] text-[10px] text-[#8A7A5C] hover:border-[#1F4B4C] hover:text-[#1F4B4C] flex items-center gap-0.5 cursor-pointer"
                      >
                        <Plus size={11} /> cell
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                      Line wrap (rendering)
                    </span>
                    <select
                      value={score.cycles_per_line ? String(score.cycles_per_line) : 'auto'}
                      onChange={(e) => {
                        const v = e.target.value;
                        onChangeScore({
                          ...score,
                          cycles_per_line: v === 'auto' ? undefined : Number(v),
                        });
                      }}
                      className="text-xs bg-white dark:bg-[#1B1916] border border-[#D8CBAE] dark:border-[#453E36] rounded-md px-2 py-1 text-[#2A2420] dark:text-[#EFEAE0] outline-none"
                    >
                      <option value="auto">Auto ({autoLayout.summary})</option>
                      <option value="1">1 cycle / line</option>
                      <option value="2">2 cycles / line</option>
                      <option value="3">3 cycles / line</option>
                      <option value="4">4 cycles / line</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                      Grid note (English)
                    </span>
                    <input
                      value={score.grid_note || ''}
                      onChange={(e) => updateField('grid_note', e.target.value)}
                      placeholder="Optional note shown in the Key…"
                      className="text-xs bg-transparent border-b border-[#E4D9C2] dark:border-[#36312A] focus:border-[#1F4B4C] outline-none py-0.5"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Ārōhaṇa · Avarōhaṇa (transliterates swaras & labels per FR1!) */}
            <div
              className={`mt-1 text-xs ${getSwaraFontClass(sahityaScript)} text-[#3E362E] dark:text-[#D4C9BA] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 ${
                !score.arohana?.trim() && !score.avarohana?.trim() ? 'no-print' : ''
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <span className="font-sans">{labels.arohana}:</span>
                <input
                  value={formatScaleForScript(score.arohana || '', sahityaScript)}
                  onChange={(e) =>
                    updateField('arohana', parseScaleFromScript(e.target.value, sahityaScript))
                  }
                  size={Math.max(14, formatScaleForScript(score.arohana || '', sahityaScript).length + 2)}
                  placeholder="S R2 G2 M1 P D2 N2 S'"
                  aria-label="Ārōhaṇa"
                  className="bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#1F4B4C] outline-none text-center placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
                />
              </span>
              <span className="text-[#C9BDA0] dark:text-[#5B5349]">·</span>
              <span className="inline-flex items-center gap-1">
                <span className="font-sans">{labels.avarohana}:</span>
                <input
                  value={formatScaleForScript(score.avarohana || '', sahityaScript)}
                  onChange={(e) =>
                    updateField('avarohana', parseScaleFromScript(e.target.value, sahityaScript))
                  }
                  size={Math.max(14, formatScaleForScript(score.avarohana || '', sahityaScript).length + 2)}
                  placeholder="S' N2 D2 P M1 G2 R2 S"
                  aria-label="Avarōhaṇa"
                  className="bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#1F4B4C] outline-none text-center placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
                />
              </span>
            </div>
          </header>

          {/* Structured Multi-Line Editable Sāhitya Section (FR2 & FR3) */}
          <section
            className={`py-4 border-b border-[#D8CBAE] dark:border-[#342F29] ${
              !sahitya.some((s) => s.lines.some((l) => l.trim())) ? 'no-print' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-sm font-bold">{labels.sahitya}</h2>
              <div className="no-print flex items-center gap-1.5">
                {sahitya.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      copyWithFeedback('se-all-sahitya', formatAllSahityaAsText(sahitya, sahityaScript))
                    }
                    className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-[#FBF7EC] dark:bg-[#25221D] text-[10px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
                  >
                    {copiedKey === 'se-all-sahitya' ? (
                      <>
                        <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
                      </>
                    ) : (
                      <>
                        <ClipboardCopy size={11} /> Copy all
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setSahitya([...deepClone(sahitya), { section: 'Caraṇa', lines: [''] }])
                  }
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-[#D8CBAE] dark:border-[#453E36] text-[10px] text-[#7A6A4E] dark:text-[#A39684] hover:border-[#1F4B4C] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
                >
                  <Plus size={11} /> Section
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {sahitya.map((sec, si) => (
                <div
                  key={si}
                  className="group/sahsec flex items-start gap-3 print-avoid-break"
                >
                  <input
                    value={formatSahityaForScript(sec.section, sahityaScript)}
                    onChange={(e) => {
                      const next = deepClone(sahitya);
                      next[si].section = parseSahityaFromScript(e.target.value, sahityaScript);
                      setSahitya(next);
                    }}
                    placeholder="Section…"
                    aria-label="Sāhitya section name"
                    className="italic font-semibold w-24 shrink-0 text-[13px] leading-relaxed bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#1F4B4C] outline-none"
                  />

                  {/* One lyric line per line (FR3) — Enter adds line, Backspace on empty removes */}
                  <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    {sec.lines.map((line, li) => (
                      <div key={li} className="group/sahline flex items-center gap-1.5">
                        <input
                          data-se-sah={`s${si}-l${li}`}
                          value={formatSahityaForScript(line, sahityaScript)}
                          onChange={(e) => {
                            const next = deepClone(sahitya);
                            next[si].lines[li] = parseSahityaFromScript(
                              e.target.value,
                              sahityaScript,
                            );
                            setSahitya(next);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const next = deepClone(sahitya);
                              next[si].lines.splice(li + 1, 0, '');
                              setSahitya(next);
                              requestAnimationFrame(() => {
                                document
                                  .querySelector<HTMLInputElement>(
                                    `[data-se-sah="s${si}-l${li + 1}"]`,
                                  )
                                  ?.focus();
                              });
                            } else if (e.key === 'Backspace' && line === '' && sec.lines.length > 1) {
                              e.preventDefault();
                              const next = deepClone(sahitya);
                              next[si].lines.splice(li, 1);
                              setSahitya(next);
                              requestAnimationFrame(() => {
                                document
                                  .querySelector<HTMLInputElement>(
                                    `[data-se-sah="s${si}-l${Math.max(0, li - 1)}"]`,
                                  )
                                  ?.focus();
                              });
                            }
                          }}
                          placeholder="Type lyric line (Enter for new line)…"
                          className={`flex-1 text-[13px] leading-relaxed bg-transparent border-b border-transparent hover:border-[#E4D9C2] dark:hover:border-[#36312A] focus:border-[#A9762F] outline-none placeholder:text-[#C9BDA0] dark:placeholder:text-[#5B5349] ${getSahityaFontClass(
                            sahityaScript,
                          )} ${!line.trim() ? 'no-print' : ''}`}
                        />
                        {sec.lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = deepClone(sahitya);
                              next[si].lines.splice(li, 1);
                              setSahitya(next);
                            }}
                            title="Remove lyric line"
                            className="no-print opacity-0 group-hover/sahline:opacity-100 text-[#C9BDA0] hover:text-[#B23A3A] text-xs px-1 cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Subtle hover actions per sāhitya section */}
                  <div className="no-print shrink-0 flex items-center gap-0.5 opacity-0 group-hover/sahsec:opacity-100 focus-within:opacity-100 transition-opacity pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = deepClone(sahitya);
                        next[si].lines.push('');
                        setSahitya(next);
                      }}
                      title="Add lyric line to this section"
                      className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                    >
                      <Plus size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        copyWithFeedback(
                          `se-sah-${si}`,
                          formatSahityaSectionAsText(sec, sahityaScript),
                        )
                      }
                      title="Copy this sāhitya section"
                      className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                    >
                      {copiedKey === `se-sah-${si}` ? (
                        <Check size={12} className="text-[#3F6B4A] dark:text-[#7FD197]" />
                      ) : (
                        <ClipboardCopy size={12} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSahitya(sahitya.filter((_, i) => i !== si))}
                      title="Remove sāhitya section"
                      className="p-1 rounded text-[#C9BDA0] hover:text-[#B23A3A] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1E1E] cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Key */}
          <p className="text-xs text-[#4A4138] dark:text-[#C6BCAE] py-3 leading-relaxed">
            <strong className="font-semibold text-[#1E1A16] dark:text-[#EFEAE0]">Key.</strong> Dot
            below a swara = mandra sthāyi; dot above = tāra sthāyi. One underline = half beat; two
            underlines = quarter beat; unmarked = one beat.{' '}
            {sahityaScript === 'kn' ? (
              <>
                A long vowel on a swara extends it by one beat at the same speed (<strong>ಮಾ</strong>{' '}
                = M ,).
              </>
            ) : sahityaScript === 'deva' ? (
              <>
                A long vowel on a swara extends it by one beat at the same speed (<strong>मा</strong>{' '}
                = M ,).
              </>
            ) : (
              <>
                A long vowel in the source is written as the letter followed by its comma (
                <em>mā</em> = M ,).
              </>
            )}{' '}
            {score.grid_note || ''}
          </p>

          {/* Editable Notation Body (FR4 & FR5 + Independent Collapsible H1/H2 Hierarchy) */}
          <section className="mt-2 flex flex-col gap-0.5">
            {collapsedHeadings.size > 0 && (
              <div className="no-print flex items-center justify-end">
                <button
                  type="button"
                  onClick={onExpandAllHeadings}
                  className="text-[11px] text-[#1F4B4C] dark:text-[#66C2C4] hover:underline cursor-pointer"
                >
                  Expand all collapsed sections ({collapsedHeadings.size})
                </button>
              </div>
            )}

            {score.blocks.length > 0 && (
              <BlockInsertDivider
                compact
                onInsertLine={() => onInsertLineAt(0)}
                onInsertText={() => onInsertTextAt(0)}
                onInsertHeading={(lvl) => onInsertHeadingAt(0, lvl)}
                copiedBlocksSummary={copiedBlocksSummary}
                onPasteBlocks={() => onPasteBlocksAt(0)}
              />
            )}

            {score.blocks.map((block, bi) => {
              if (!visibleIndices.has(bi)) return null;

              const afterIndex =
                isHeadingBlock(block) && collapsedHeadings.has(bi)
                  ? getHeadingSubtreeRange(score.blocks, bi).end
                  : bi + 1;

              if (isHeadingBlock(block)) {
                const isH2 = block.level === 2;
                const isCollapsed = collapsedHeadings.has(bi);
                const copyKey = `se-head-${bi}`;

                return (
                  <Fragment key={bi}>
                    <div
                      data-block-index={bi}
                      className={`group/head flex items-center gap-1.5 rounded-md px-1 -mx-1 transition-colors hover:bg-[#FAF5EA]/50 dark:hover:bg-[#25221D]/50 ${
                        isH2 ? 'mt-2 pl-3 border-l-2 border-[#D8CBAE] dark:border-[#453E36]' : 'mt-3'
                      } ${
                        selectedBlockIdx === bi
                          ? 'bg-[#FAF5EA]/70 dark:bg-[#25221D]/70 ring-1 ring-[#1F4B4C]/30 dark:ring-[#58B4B6]/35'
                          : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleHeadingCollapse(bi)}
                        title={
                          isCollapsed
                            ? `Expand ${isH2 ? 'subsection' : 'section'}`
                            : `Collapse ${isH2 ? 'subsection' : 'section'}`
                        }
                        className={`no-print p-0.5 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer transition-opacity ${
                          isCollapsed
                            ? 'opacity-100'
                            : 'opacity-45 group-hover/head:opacity-100 focus:opacity-100'
                        }`}
                      >
                        {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                      </button>

                      <input
                        data-heading-input={bi}
                        value={formatSahityaForScript(block.text, sahityaScript)}
                        onChange={(e) =>
                          onUpdateBlock(bi, {
                            ...block,
                            text: parseSahityaFromScript(e.target.value, sahityaScript),
                          })
                        }
                        placeholder={
                          isH2 ? 'Subsection heading (H2)…' : 'Section heading (H1)…'
                        }
                        className={`flex-1 min-w-[140px] bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none placeholder:font-normal placeholder:text-xs placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054] ${
                          isH2
                            ? 'text-sm font-semibold text-[#4A4138] dark:text-[#D4C9BA]'
                            : 'text-base font-bold text-[#1F4B4C] dark:text-[#66C2C4]'
                        }`}
                      />

                      {isCollapsed && (
                        <button
                          type="button"
                          onClick={() => onToggleHeadingCollapse(bi)}
                          className="no-print text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#1F4B4C]/12 dark:bg-[#58B4B6]/20 text-[#1F4B4C] dark:text-[#66C2C4] cursor-pointer"
                        >
                          Collapsed · click to expand
                        </button>
                      )}

                      {/* Quiet Hover Action Rail for Heading */}
                      <div className="no-print shrink-0 flex items-center gap-0.5 opacity-0 group-hover/head:opacity-100 focus-within:opacity-100 transition-opacity">
                        <div className="flex items-center rounded border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#1A1815] p-0.5 text-[9px] font-semibold mr-1">
                          <button
                            type="button"
                            onClick={() => onUpdateBlock(bi, { ...block, level: 1 as const })}
                            className={`px-1 py-0 rounded-xs cursor-pointer ${
                              !isH2
                                ? 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                                : 'text-[#8A7A5C] hover:text-[#1F4B4C]'
                            }`}
                          >
                            H1
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateBlock(bi, { ...block, level: 2 as const })}
                            className={`px-1 py-0 rounded-xs cursor-pointer ${
                              isH2
                                ? 'bg-[#A9762F] text-white'
                                : 'text-[#8A7A5C] hover:text-[#A9762F]'
                            }`}
                          >
                            H2
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onCopySectionBlocks(bi);
                            setCopiedKey(copyKey);
                            window.setTimeout(() => {
                              setCopiedKey((prev) => (prev === copyKey ? null : prev));
                            }, 1500);
                          }}
                          title={`Copy entire ${isH2 ? 'subsection' : 'section'} (all blocks & annotations to paste in-app, plus plain text)`}
                          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                        >
                          {copiedKey === copyKey ? (
                            <>
                              <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
                            </>
                          ) : (
                            <>
                              <ClipboardCopy size={11} /> Copy
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onInsertBlockBelow(bi)}
                          title="Insert blank line below heading"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                        >
                          <Plus size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onInsertHeadingBelow(bi, 1)}
                          title="Insert H1 section heading below"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                        >
                          <Heading1 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onInsertHeadingBelow(bi, 2)}
                          title="Insert H2 subsection heading below"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#A9762F] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                        >
                          <Heading2 size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={bi === 0}
                          onClick={() => onMoveBlock(bi, -1)}
                          title="Move heading up"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={bi === score.blocks.length - 1}
                          onClick={() => onMoveBlock(bi, 1)}
                          title="Move heading down"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBlock(bi)}
                          title="Remove heading"
                          className="p-1 rounded text-[#C9BDA0] hover:text-[#B23A3A] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1E1E] cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    <BlockInsertDivider
                      compact
                      onInsertLine={() => onInsertLineAt(afterIndex)}
                      onInsertText={() => onInsertTextAt(afterIndex)}
                      onInsertHeading={(lvl) => onInsertHeadingAt(afterIndex, lvl)}
                      copiedBlocksSummary={copiedBlocksSummary}
                      onPasteBlocks={() => onPasteBlocksAt(afterIndex)}
                    />
                  </Fragment>
                );
              }

              if (isTextBlock(block)) {
                const textCopyKey = `se-text-${bi}`;
                return (
                  <Fragment key={bi}>
                    <div
                      data-block-index={bi}
                      className={`print-avoid-break group/textline relative flex items-center gap-2 rounded-md pl-9 pr-2 py-0.5 -mx-1 transition-colors ${
                        !block.text.trim() ? 'no-print' : ''
                      } ${
                        selectedBlockIdx === bi
                          ? 'bg-[#FAF5EA]/70 dark:bg-[#25221D]/70 ring-1 ring-[#1F4B4C]/30 dark:ring-[#58B4B6]/35'
                          : 'hover:bg-[#FAF5EA]/50 dark:hover:bg-[#25221D]/45'
                      }`}
                    >
                      <input
                        data-text-input={bi}
                        value={formatSahityaForScript(block.text, sahityaScript)}
                        onChange={(e) =>
                          onUpdateBlock(bi, {
                            ...block,
                            text: parseSahityaFromScript(e.target.value, sahityaScript),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            onInsertTextAt(bi + 1);
                          } else if (e.key === 'Backspace' && block.text === '') {
                            e.preventDefault();
                            onRemoveBlock(bi);
                            if (bi > 0 && isTextBlock(score.blocks[bi - 1])) {
                              requestAnimationFrame(() => {
                                document
                                  .querySelector<HTMLInputElement>(
                                    `[data-text-input="${bi - 1}"]`,
                                  )
                                  ?.focus();
                              });
                            }
                          }
                        }}
                        placeholder="Type lyric / text-only line (Enter for next line)…"
                        className={`flex-1 min-w-0 text-[13px] leading-relaxed text-[#2A2420] dark:text-[#EFEAE0] bg-transparent border-b border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none placeholder:text-xs placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054] ${getSahityaFontClass(
                          sahityaScript,
                        )}`}
                      />

                      {/* Floating Hover Action Rail */}
                      <div className="no-print absolute -top-3 right-1 z-20 flex items-center gap-0.5 rounded-md border border-[#E4D9C2] dark:border-[#3A342C] bg-[#FAF5EA]/95 dark:bg-[#1E1C19]/95 backdrop-blur-xs shadow-xs px-1 py-0.5 opacity-0 pointer-events-none group-hover/textline:opacity-100 group-hover/textline:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity">
                        <button
                          type="button"
                          onClick={() => {
                            onCopyBlock(bi);
                            setCopiedKey(textCopyKey);
                            window.setTimeout(() => {
                              setCopiedKey((prev) => (prev === textCopyKey ? null : prev));
                            }, 1400);
                          }}
                          title="Copy text line to paste anywhere"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                        >
                          {copiedKey === textCopyKey ? (
                            <Check size={12} className="text-[#3F6B4A] dark:text-[#7FD197]" />
                          ) : (
                            <ClipboardCopy size={12} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onInsertTextAt(bi + 1)}
                          title="Insert text-only line below (Enter)"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                        >
                          <AlignLeft size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onInsertBlockBelow(bi)}
                          title="Insert blank notation line below"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                        >
                          <Plus size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onInsertHeadingBelow(bi, 1)}
                          title="Insert H1 section heading below"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                        >
                          <Heading1 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onInsertHeadingBelow(bi, 2)}
                          title="Insert H2 subsection heading below"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#A9762F] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                        >
                          <Heading2 size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={bi === 0}
                          onClick={() => onMoveBlock(bi, -1)}
                          title="Move up"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={bi === score.blocks.length - 1}
                          onClick={() => onMoveBlock(bi, 1)}
                          title="Move down"
                          className="p-1 rounded text-[#8A7A5C] hover:text-[#1F4B4C] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBlock(bi)}
                          title="Remove text line"
                          className="p-1 rounded text-[#C9BDA0] hover:text-[#B23A3A] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1E1E] cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    <BlockInsertDivider
                      compact
                      onInsertLine={() => onInsertLineAt(afterIndex)}
                      onInsertText={() => onInsertTextAt(afterIndex)}
                      onInsertHeading={(lvl) => onInsertHeadingAt(afterIndex, lvl)}
                      copiedBlocksSummary={copiedBlocksSummary}
                      onPasteBlocks={() => onPasteBlocksAt(afterIndex)}
                    />
                  </Fragment>
                );
              }

              return (
                <Fragment key={bi}>
                  <SheetSangatiRow
                    ref={(handle) => {
                      if (handle) rowHandlesRef.current.set(bi, handle);
                      else rowHandlesRef.current.delete(bi);
                    }}
                    block={block}
                    index={bi}
                    totalBlocks={score.blocks.length}
                    pattern={getExpectedPattern(score, block.cells.length)}
                    cyclesPerLine={score.cycles_per_line}
                    allowedSwaras={allowedSwaras}
                    sahityaScript={sahityaScript}
                    isActiveBlock={activeBlockIdx === bi}
                    isSelected={selectedBlockIdx === bi}
                    pendingSyllable={pendingSyllable}
                    onPlaceSyllable={handlePlaceSyllable}
                    onActiveStateChange={handleActiveStateChange}
                    onChange={(nb) => onUpdateBlock(bi, nb)}
                    onCopyBlock={() => onCopyBlock(bi)}
                    onDuplicate={() => onDuplicateBlock(bi)}
                    onInsertBelow={() => onInsertBlockBelow(bi)}
                    onInsertHeadingBelow={(lvl) => onInsertHeadingBelow(bi, lvl)}
                    onMove={(d) => onMoveBlock(bi, d)}
                    onRemove={() => onRemoveBlock(bi)}
                  />
                  <BlockInsertDivider
                    compact
                    onInsertLine={() => onInsertLineAt(afterIndex)}
                    onInsertText={() => onInsertTextAt(afterIndex)}
                    onInsertHeading={(lvl) => onInsertHeadingAt(afterIndex, lvl)}
                    copiedBlocksSummary={copiedBlocksSummary}
                    onPasteBlocks={() => onPasteBlocksAt(afterIndex)}
                  />
                </Fragment>
              );
            })}

            {score.blocks.length === 0 && (
              <div className="no-print py-6 text-center text-xs text-[#8A7A5C] dark:text-[#9E9281] border border-dashed border-[#D8CBAE] dark:border-[#453E36] rounded-lg">
                No lines yet — use <strong>Add line</strong> or <strong>Add H1 heading</strong> in
                the sticky bar above.
              </div>
            )}
          </section>

          {/* Editable Editorial Notes (kept in English per FR1) */}
          <footer
            className={`mt-8 pt-3 border-t border-[#D8CBAE] dark:border-[#342F29] text-xs text-[#4A4138] dark:text-[#C6BCAE] ${
              !(score.notes || []).some((n) => n.trim()) ? 'no-print' : ''
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="font-bold text-[#1E1A16] dark:text-[#EFEAE0]">Editorial notes.</span>
              <button
                type="button"
                onClick={() => updateField('notes', [...(score.notes || []), ''])}
                className="no-print text-[11px] text-[#8A7A5C] hover:text-[#1F4B4C] flex items-center gap-0.5 cursor-pointer"
              >
                <Plus size={11} /> add note
              </button>
            </div>
            {(score.notes || []).map((note, ni) => (
              <div
                key={ni}
                className={`group/note flex items-start gap-1.5 mb-1 ${!note.trim() ? 'no-print' : ''}`}
              >
                <input
                  value={note}
                  onChange={(e) => {
                    const notes = deepClone(score.notes || []);
                    notes[ni] = e.target.value;
                    updateField('notes', notes);
                  }}
                  placeholder="Editorial note…"
                  className="flex-1 bg-transparent border-b border-transparent hover:border-[#E4D9C2] focus:border-[#A9762F] outline-none py-0.5 text-xs placeholder:text-[#C9BDA0] dark:placeholder:text-[#5B5349]"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateField(
                      'notes',
                      (score.notes || []).filter((_, i) => i !== ni),
                    )
                  }
                  className="no-print opacity-0 group-hover/note:opacity-100 text-[#C9BDA0] hover:text-[#B23A3A] cursor-pointer"
                  title="Remove note"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </footer>
        </article>
      </div>

      <SavePdfModal
        open={pdfModalOpen}
        defaultFilename={defaultPdfName}
        fallbackFolderPath={fallbackFolderPath}
        onClose={() => setPdfModalOpen(false)}
        onLoadExistingPdfs={handleLoadExistingPdfs}
        onConfirmSave={handleConfirmSavePdf}
      />
    </div>
  );
}
