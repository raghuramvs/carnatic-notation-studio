import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  ClipboardCopy,
  Check,
  ArrowUp,
  ArrowDown,
  Plus,
  Heading1,
  Heading2,
  Trash2,
} from 'lucide-react';
import type { HeadingLevel, SangatiBlock, ScoreCell } from '../types/score';
import { deepClone, scaffoldCell } from '../utils/scoreMath';
import { computeTalaLayout } from '../utils/talaLayout';
import type { SahityaScript } from '../utils/transliteration';
import { CellEditor } from './CellEditor';
import { TypesetRow } from './TypesetRow';

interface BlockCardProps {
  block: SangatiBlock;
  index: number;
  totalBlocks: number;
  pattern: number[] | null;
  cyclesPerLine?: number;
  allowedSwaras: Set<string> | null;
  sahityaScript?: SahityaScript;
  isSelected?: boolean;
  onChange: (nextBlock: SangatiBlock) => void;
  onCopyBlock: () => void;
  onDuplicate: () => void;
  onMove: (delta: -1 | 1) => void;
  onInsertBelow: () => void;
  onInsertHeadingBelow: (level: HeadingLevel) => void;
  onRemove: () => void;
}

export function BlockCard({
  block,
  index,
  totalBlocks,
  pattern,
  cyclesPerLine,
  allowedSwaras,
  sahityaScript = 'iso',
  isSelected = false,
  onChange,
  onCopyBlock,
  onDuplicate,
  onMove,
  onInsertBelow,
  onInsertHeadingBelow,
  onRemove,
}: BlockCardProps) {
  const [open, setOpen] = useState(true);
  const [blockCopied, setBlockCopied] = useState(false);
  const layout = computeTalaLayout(pattern, cyclesPerLine);

  function updateField<K extends keyof SangatiBlock>(field: K, value: SangatiBlock[K]) {
    onChange({ ...block, [field]: value });
  }

  function updateCell(ci: number, nextCell: ScoreCell) {
    const cells = deepClone(block.cells);
    cells[ci] = nextCell;
    onChange({ ...block, cells });
  }

  function addCell() {
    const nextExpected =
      layout.cyclePattern.length > 0
        ? layout.cyclePattern[block.cells.length % layout.cyclePattern.length]
        : 1;
    onChange({
      ...block,
      cells: [...deepClone(block.cells), scaffoldCell(nextExpected, ',')],
    });
  }

  function removeCell(ci: number) {
    if (block.cells.length <= 1) return;
    onChange({ ...block, cells: block.cells.filter((_, i) => i !== ci) });
  }

  function handleNavigate(
    cellIdx: number,
    unitIdx: number,
    dir: 'prev' | 'next',
    field: 'n' | 'syl',
  ) {
    let c = cellIdx;
    let u = unitIdx + (dir === 'next' ? 1 : -1);

    if (u < 0) {
      if (c === 0) return;
      c -= 1;
      u = block.cells[c].length - 1;
    } else if (u >= block.cells[c].length) {
      if (c >= block.cells.length - 1) return;
      c += 1;
      u = 0;
    }

    const target = document.querySelector<HTMLInputElement>(
      `[data-nav="b${index}-c${c}-u${u}-${field}"]`,
    );
    target?.focus();
    target?.select();
  }

  const isBridge = block.close_bar === false;

  return (
    <div
      data-block-index={index}
      className={`bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl shadow-xs overflow-hidden transition-shadow ${
        isSelected ? 'ring-1 ring-[#1F4B4C]/45 dark:ring-[#58B4B6]/50' : ''
      }`}
    >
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
          className="w-9 text-center font-sans font-semibold text-sm text-[#A9762F] dark:text-[#D9A24E] bg-transparent border-b border-transparent focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none"
        />

        <input
          value={block.label || ''}
          onChange={(e) => updateField('label', e.target.value || undefined)}
          placeholder="line label (optional)"
          className="flex-1 min-w-[120px] text-xs italic font-sans text-[#5B5044] dark:text-[#C6BCAE] bg-transparent border-b border-transparent focus:border-[#5B5044] dark:focus:border-[#9E9281] outline-none placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
        />

        <label
          className="flex items-center gap-1 text-[10px] text-[#8A7A5C] dark:text-[#9E9281] whitespace-nowrap cursor-pointer select-none"
          title='Uncheck for an open bridge line (omits closing ‖ & defaults trailing note to "return to Pallavi")'
        >
          <input
            type="checkbox"
            checked={block.close_bar !== false}
            onChange={(e) => {
              const closed = e.target.checked;
              onChange({
                ...block,
                close_bar: closed,
                trailing_note: closed
                  ? block.trailing_note === 'return to Pallavi'
                    ? undefined
                    : block.trailing_note
                  : block.trailing_note || 'return to Pallavi',
              });
            }}
          />
          close ‖
        </label>

        <div className="flex items-center gap-0.5 pl-1 border-l border-[#E4D9C2] dark:border-[#342F29]">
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
              <Check size={13} className="text-[#3F6B4A] dark:text-[#7FD197]" />
            ) : (
              <ClipboardCopy size={13} />
            )}
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate line right below (clone & increment #)"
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
            onClick={() => onInsertHeadingBelow(1)}
            title="Insert H1 section heading below"
            className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
          >
            <Heading1 size={13} />
          </button>
          <button
            type="button"
            onClick={() => onInsertHeadingBelow(2)}
            title="Insert H2 subsection heading below"
            className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#A9762F] dark:hover:text-[#D9A24E] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
          >
            <Heading2 size={13} />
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
        <div className="p-4 flex flex-col gap-3.5">
          <div className="flex flex-wrap gap-2.5 items-start">
            {block.cells.map((cell, ci) => (
              <CellEditor
                key={ci}
                cell={cell}
                expected={
                  isBridge || layout.cyclePattern.length === 0
                    ? null
                    : layout.cyclePattern[ci % layout.cyclePattern.length]
                }
                allowedSwaras={allowedSwaras}
                sahityaScript={sahityaScript}
                blockIndex={index}
                cellIndex={ci}
                canRemoveCell={block.cells.length > 1}
                onChange={(nextCell) => updateCell(ci, nextCell)}
                onRemoveCell={() => removeCell(ci)}
                onNavigate={handleNavigate}
              />
            ))}
            <button
              type="button"
              onClick={addCell}
              className="h-[118px] px-2.5 rounded-lg border border-dashed border-[#D8CBAE] dark:border-[#453E36] text-[#8A7A5C] dark:text-[#9E9281] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] flex flex-col items-center justify-center gap-1 text-[10px] cursor-pointer"
              title="Add pipe-delimited cell"
            >
              <Plus size={15} />
              <span>cell</span>
            </button>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281] mb-1">
              live preview
            </div>
            <TypesetRow
              cells={block.cells}
              pattern={pattern}
              cyclesPerLine={cyclesPerLine}
              sahityaScript={sahityaScript}
              closeBar={block.close_bar}
              trailingNote={block.trailing_note}
            />
          </div>

          <input
            value={block.trailing_note || ''}
            onChange={(e) => updateField('trailing_note', e.target.value || undefined)}
            placeholder='trailing note on sahitya row, e.g. "return to Pallavi" (optional)'
            className="text-xs italic font-sans text-[#5B5044] dark:text-[#C6BCAE] bg-transparent border-b border-[#E4D9C2] dark:border-[#342F29] focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none px-1 py-0.5 placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
          />
        </div>
      )}
    </div>
  );
}
