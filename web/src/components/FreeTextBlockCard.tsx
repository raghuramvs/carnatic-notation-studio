import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  ClipboardCopy,
  Check,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  MousePointerClick,
  Wand2,
  Eraser,
  Sparkles,
} from 'lucide-react';
import type { SahityaSection, ScoreBlock, ScoreUnit } from '../types/score';
import { flattenBlockForFreeText, snapUnitsToGrid } from '../utils/freeTextGrid';
import {
  autoDistributeSyllables,
  clearAllSyllables,
  setUnitSyllable,
  syllabifySahitya,
} from '../utils/sahityaAlign';
import {
  formatSahityaForScript,
  parseSahityaFromScript,
  type SahityaScript,
} from '../utils/transliteration';
import { SwaraFreeTextEditor } from './SwaraFreeTextEditor';
import { TypesetRow } from './TypesetRow';

interface FreeTextBlockCardProps {
  block: ScoreBlock;
  index: number;
  totalBlocks: number;
  pattern: number[] | null;
  cyclesPerLine?: number;
  allowedSwaras: Set<string> | null;
  sahityaHeader?: SahityaSection[];
  sahityaScript?: SahityaScript;
  sectionLineCount?: number;
  onCopySection?: () => void;
  onChange: (nextBlock: ScoreBlock) => void;
  onDuplicate: () => void;
  onMove: (delta: -1 | 1) => void;
  onInsertBelow: () => void;
  onRemove: () => void;
}

export function FreeTextBlockCard({
  block,
  index,
  totalBlocks,
  pattern,
  cyclesPerLine,
  allowedSwaras,
  sahityaHeader = [],
  sahityaScript = 'iso',
  sectionLineCount,
  onCopySection,
  onChange,
  onDuplicate,
  onMove,
  onInsertBelow,
  onRemove,
}: FreeTextBlockCardProps) {
  const [open, setOpen] = useState(true);
  const [flowOpen, setFlowOpen] = useState(false);
  const [lyricDraft, setLyricDraft] = useState(() => block.sahitya_text || '');
  const [placeIdx, setPlaceIdx] = useState<number | null>(null);
  const [copiedSection, setCopiedSection] = useState(false);

  function handleCopySection() {
    if (!onCopySection) return;
    onCopySection();
    setCopiedSection(true);
    window.setTimeout(() => setCopiedSection(false), 1500);
  }

  const isBridge = block.close_bar === false;

  const flatUnits = useMemo(
    () => flattenBlockForFreeText(block, pattern),
    [block, pattern],
  );

  const syllables = useMemo(() => syllabifySahitya(lyricDraft), [lyricDraft]);
  const pendingSyllable =
    placeIdx !== null && placeIdx >= 0 && placeIdx < syllables.length
      ? syllables[placeIdx]
      : null;

  // Exit Tap-to-Place cleanly on Escape
  useEffect(() => {
    if (placeIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlaceIdx(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placeIdx]);

  const headerLines = useMemo(() => {
    const items: Array<{ label: string; text: string }> = [];
    for (const sec of sahityaHeader) {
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
  }, [sahityaHeader]);

  function updateField<K extends keyof ScoreBlock>(field: K, value: ScoreBlock[K]) {
    onChange({ ...block, [field]: value });
  }

  function commitUnits(nextUnits: ScoreUnit[]) {
    const snapped = snapUnitsToGrid(nextUnits, pattern, { isBridge, cyclesPerLine });
    onChange({
      ...block,
      cells: snapped.toScoreCells(),
    });
  }

  function handlePlaceSyllable(flatIndex: number) {
    if (placeIdx === null || placeIdx >= syllables.length) return;
    const syl = syllables[placeIdx];
    const nextUnits = setUnitSyllable(flatUnits, flatIndex, syl);
    commitUnits(nextUnits);

    if (placeIdx + 1 < syllables.length) {
      setPlaceIdx(placeIdx + 1);
    } else {
      setPlaceIdx(null);
    }
  }

  function handleAutoFill() {
    if (syllables.length === 0) return;
    setPlaceIdx(null);
    commitUnits(autoDistributeSyllables(flatUnits, syllables, 0));
  }

  function handleClearSyllables() {
    setPlaceIdx(null);
    commitUnits(clearAllSyllables(flatUnits));
  }

  const hasAnySyllables = flatUnits.some((u) => u.syl.trim().length > 0);

  return (
    <div className="bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 bg-[#FBF7EC] dark:bg-[#191714] border-b border-[#E4D9C2] dark:border-[#342F29]">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
          title={open ? 'Collapse line' : 'Expand line'}
        >
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        <input
          value={block.number ?? ''}
          onChange={(e) => updateField('number', e.target.value || null)}
          placeholder="#"
          title="Sangati number (leave blank for unnumbered)"
          className="w-9 text-center font-serif font-semibold text-sm text-[#A9762F] dark:text-[#D9A24E] bg-transparent border-b border-transparent focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none"
        />

        <input
          value={block.section || ''}
          onChange={(e) => updateField('section', e.target.value || undefined)}
          placeholder="section (e.g. Pallavi)"
          className="w-40 text-xs uppercase tracking-wider font-semibold text-[#1F4B4C] dark:text-[#66C2C4] bg-transparent border-b border-transparent focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none placeholder:normal-case placeholder:font-normal placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
        />

        <input
          value={block.label || ''}
          onChange={(e) => updateField('label', e.target.value || undefined)}
          placeholder="line label (optional)"
          className="flex-1 min-w-[120px] text-xs italic font-serif text-[#5B5044] dark:text-[#C6BCAE] bg-transparent border-b border-transparent focus:border-[#5B5044] dark:focus:border-[#9E9281] outline-none placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
        />

        {onCopySection && (
          <button
            type="button"
            onClick={handleCopySection}
            title={`Copy all ${sectionLineCount ?? 1} line${(sectionLineCount ?? 1) === 1 ? '' : 's'} of this section as plain text in the active script`}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[10px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] whitespace-nowrap cursor-pointer"
          >
            {copiedSection ? (
              <>
                <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
              </>
            ) : (
              <>
                <ClipboardCopy size={11} /> Copy section
                {sectionLineCount && sectionLineCount > 1 ? ` (${sectionLineCount})` : ''}
              </>
            )}
          </button>
        )}

        <label
          className="flex items-center gap-1 text-[10px] text-[#8A7A5C] dark:text-[#9E9281] whitespace-nowrap cursor-pointer select-none"
          title="Uncheck for an eduppu bridge line (omits closing ||)"
        >
          <input
            type="checkbox"
            checked={block.close_bar !== false}
            onChange={(e) => updateField('close_bar', e.target.checked)}
          />
          close ‖
        </label>

        <div className="flex items-center gap-0.5 pl-1 border-l border-[#E4D9C2] dark:border-[#342F29]">
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate sangati (clone & increment #)"
            className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
          >
            <Copy size={13} />
          </button>
          <button
            type="button"
            onClick={onInsertBelow}
            title="Insert blank tāla line below"
            className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            title="Move line up"
            className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            disabled={index === totalBlocks - 1}
            onClick={() => onMove(1)}
            title="Move line down"
            className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
          >
            <ArrowDown size={13} />
          </button>
          <button
            type="button"
            onClick={onRemove}
            title="Remove line"
            className="p-1 rounded text-[#C9BDA0] dark:text-[#696054] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1E1E] cursor-pointer"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {!open ? (
        <div className="px-4 py-2">
          <TypesetRow
            cells={block.cells}
            pattern={pattern}
            cyclesPerLine={cyclesPerLine}
            sahityaScript={sahityaScript}
            closeBar={block.close_bar}
            trailingNote={block.trailing_note}
          />
        </div>
      ) : (
        <div className="p-4 flex flex-col gap-3">
          <SwaraFreeTextEditor
            blockIndex={index}
            units={flatUnits}
            pattern={pattern}
            cyclesPerLine={cyclesPerLine}
            isBridge={isBridge}
            allowedSwaras={allowedSwaras}
            sahityaScript={sahityaScript}
            pendingSyllable={pendingSyllable}
            onPlaceSyllable={handlePlaceSyllable}
            onChange={commitUnits}
          />

          {/* Compact Toggleable Sāhitya Syllable Flow & Tap-to-Place Helper */}
          <div className="rounded-lg border border-[#EDE3CE] dark:border-[#342F29] bg-[#FAF5EA]/70 dark:bg-[#191714] px-3 py-2 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !flowOpen;
                  setFlowOpen(nextOpen);
                  if (!nextOpen) setPlaceIdx(null);
                }}
                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#7A5016] dark:text-[#D9A24E] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
              >
                <Sparkles size={12} />
                <span>Flow Sāhitya from Lyrics</span>
                {flowOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>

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
                {hasAnySyllables && (
                  <button
                    type="button"
                    onClick={handleClearSyllables}
                    title="Clear all syllables on this line"
                    className="flex items-center gap-1 text-[11px] text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] cursor-pointer"
                  >
                    <Eraser size={11} /> Clear syllables
                  </button>
                )}
              </div>
            </div>

            {flowOpen && (
              <div className="flex flex-col gap-2 pt-1">
                {headerLines.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                      From header:
                    </span>
                    {headerLines.map((hl, hi) => (
                      <button
                        key={hi}
                        type="button"
                        onClick={() => {
                          setLyricDraft(hl.text);
                          setPlaceIdx(0);
                        }}
                        className="text-[11px] font-serif italic px-2 py-0.5 rounded-full bg-white dark:bg-[#25221D] border border-[#D8CBAE] dark:border-[#453E36] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#A9762F] dark:hover:border-[#D9A24E] hover:text-[#7A5016] dark:hover:text-[#F0BE66] cursor-pointer"
                        title={`Load "${formatSahityaForScript(hl.text, sahityaScript)}" and start Tap-to-Place`}
                      >
                        <span className="not-italic font-sans text-[9px] uppercase text-[#8A7A5C] dark:text-[#9E9281] mr-1">
                          {hl.label}:
                        </span>
                        <span
                          className={
                            sahityaScript === 'hk'
                              ? 'font-mono not-italic'
                              : sahityaScript === 'iso'
                                ? ''
                                : 'not-italic'
                          }
                        >
                          {formatSahityaForScript(hl.text, sahityaScript)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={formatSahityaForScript(lyricDraft, sahityaScript)}
                    onChange={(e) => {
                      setLyricDraft(parseSahityaFromScript(e.target.value, sahityaScript));
                      if (placeIdx !== null) setPlaceIdx(0);
                    }}
                    placeholder={
                      sahityaScript === 'hk'
                        ? 'Type or paste Extended HK lyrics (e.g. sadAziva ninnE or sa-dA-zi-va)…'
                        : sahityaScript === 'kn'
                          ? 'ಕನ್ನಡ ಸಾಹಿತ್ಯವನ್ನು ನಮೂದಿಸಿ ಅಥವಾ ಅಂಟಿಸಿ (ಉದಾ. ಸದಾಶಿವ ನಿನ್ನೇ)…'
                          : sahityaScript === 'deva'
                            ? 'देवनागरी साहित्य दर्ज करें या पेस्ट करें (उदा. सदाशिव निन्ने)…'
                            : 'Type or paste lyrics (e.g. sadāśiva ninnē or sa-dā-śi-va)…'
                    }
                    className={`flex-1 min-w-[200px] px-2.5 py-1.5 text-sm bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#D8CBAE] dark:border-[#453E36] rounded-md focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054] ${
                      sahityaScript === 'hk'
                        ? 'font-mono text-xs'
                        : sahityaScript === 'iso'
                          ? 'italic font-serif'
                          : 'not-italic font-serif'
                    }`}
                  />

                  <button
                    type="button"
                    disabled={syllables.length === 0}
                    onClick={() => setPlaceIdx(placeIdx !== null ? null : 0)}
                    title="Click swaras one by one on the line above to place each syllable"
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors disabled:opacity-40 cursor-pointer ${
                      placeIdx !== null
                        ? 'bg-[#A9762F] text-white'
                        : 'bg-[#1F4B4C] dark:bg-[#276466] text-white hover:bg-[#173939] dark:hover:bg-[#31797B]'
                    }`}
                  >
                    <MousePointerClick size={13} />
                    {placeIdx !== null ? 'Placing…' : 'Tap-to-Place'}
                  </button>

                  <button
                    type="button"
                    disabled={syllables.length === 0}
                    onClick={handleAutoFill}
                    title="Fill syllables sequentially across all non-comma swaras (then drag or ripple-shift melismas)"
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] disabled:opacity-40 cursor-pointer"
                  >
                    <Wand2 size={13} /> Auto-fill
                  </button>
                </div>

                {syllables.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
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
                          title="Click to select this syllable for Tap-to-Place"
                          className={`px-2 py-0.5 rounded-md text-xs border transition-colors cursor-pointer ${
                            sahityaScript === 'hk'
                              ? 'font-mono'
                              : sahityaScript === 'iso'
                                ? 'italic font-serif'
                                : 'not-italic font-serif'
                          } ${
                            isCurrent
                              ? 'bg-[#A9762F] text-white border-[#A9762F] font-semibold shadow-xs'
                              : isPlaced
                                ? 'bg-[#EDF5EE] dark:bg-[#1A3123] text-[#3F6B4A] dark:text-[#7FD197] border-[#C6DFCA] dark:border-[#2F5A3E]'
                                : 'bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border-[#E4D9C2] dark:border-[#38332C] hover:border-[#A9762F] dark:hover:border-[#D9A24E]'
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

          <input
            value={block.trailing_note || ''}
            onChange={(e) => updateField('trailing_note', e.target.value || undefined)}
            placeholder='trailing note on sahitya row, e.g. "return to Pallavi" (optional)'
            className="text-xs italic font-serif text-[#5B5044] dark:text-[#C6BCAE] bg-transparent border-b border-[#E4D9C2] dark:border-[#342F29] focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none px-1 py-0.5 placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
          />
        </div>
      )}
    </div>
  );
}
