import { useState } from 'react';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardCopy,
  Heading1,
  Heading2,
  Plus,
  Trash2,
} from 'lucide-react';
import type { HeadingLevel, TextBlock } from '../types/score';
import {
  formatSahityaForScript,
  getSahityaFontClass,
  parseSahityaFromScript,
  type SahityaScript,
} from '../utils/transliteration';

interface TextBlockCardProps {
  block: TextBlock;
  index: number;
  totalBlocks: number;
  sahityaScript: SahityaScript;
  isSelected?: boolean;
  onChange: (next: TextBlock) => void;
  onCopyBlock: () => void;
  onInsertLineBelow: () => void;
  onInsertTextBelow: () => void;
  onInsertHeadingBelow: (level: HeadingLevel) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onBackspaceEmpty?: () => void;
}

/**
 * Lyric-only / prose line card for Free Text and Cell Grid views (used for
 * recycled-melody verses under headings such as "as Anupallavi").
 */
export function TextBlockCard({
  block,
  index,
  totalBlocks,
  sahityaScript,
  isSelected = false,
  onChange,
  onCopyBlock,
  onInsertLineBelow,
  onInsertTextBelow,
  onInsertHeadingBelow,
  onMove,
  onRemove,
  onBackspaceEmpty,
}: TextBlockCardProps) {
  const [copied, setCopied] = useState(false);

  return (
    <div
      data-block-index={index}
      className={`flex flex-wrap items-center gap-2 rounded-xl border border-[#E4D9C2] dark:border-[#342F29] bg-white dark:bg-[#1E1C19] shadow-xs px-3.5 py-2 transition-shadow ${
        isSelected ? 'ring-1 ring-[#1F4B4C]/45 dark:ring-[#58B4B6]/50' : ''
      }`}
    >
      <span
        className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281] bg-[#F5EFE0] dark:bg-[#26231E] px-1.5 py-0.5 rounded shrink-0 select-none"
        title="Lyric / text-only line (no swaras)"
      >
        <AlignLeft size={10} /> Text
      </span>

      <input
        data-text-input={index}
        value={formatSahityaForScript(block.text, sahityaScript)}
        onChange={(e) =>
          onChange({ ...block, text: parseSahityaFromScript(e.target.value, sahityaScript) })
        }
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onInsertTextBelow();
          } else if (e.key === 'Backspace' && block.text === '' && onBackspaceEmpty) {
            e.preventDefault();
            onBackspaceEmpty();
          }
        }}
        placeholder="Type lyrics / text line (Enter for next text line)…"
        className={`flex-1 min-w-[180px] text-sm leading-relaxed text-[#2A2420] dark:text-[#EFEAE0] bg-transparent border-b border-transparent focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none placeholder:text-xs placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054] ${getSahityaFontClass(
          sahityaScript,
        )}`}
      />

      <div className="flex items-center gap-0.5 pl-1 border-l border-[#E4D9C2] dark:border-[#342F29]">
        <button
          type="button"
          onClick={() => {
            onCopyBlock();
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          }}
          title="Copy text line to paste anywhere"
          className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
        >
          {copied ? (
            <Check size={13} className="text-[#3F6B4A] dark:text-[#7FD197]" />
          ) : (
            <ClipboardCopy size={13} />
          )}
        </button>
        <button
          type="button"
          onClick={onInsertTextBelow}
          title="Insert text-only line below (Enter)"
          className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
        >
          <AlignLeft size={13} />
        </button>
        <button
          type="button"
          onClick={onInsertLineBelow}
          title="Insert blank notation line below"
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
          title="Move up"
          className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
        >
          <ArrowUp size={13} />
        </button>
        <button
          type="button"
          disabled={index === totalBlocks - 1}
          onClick={() => onMove(1)}
          title="Move down"
          className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
        >
          <ArrowDown size={13} />
        </button>
        <button
          type="button"
          onClick={onRemove}
          title="Remove text line"
          className="p-1 rounded text-[#C9BDA0] dark:text-[#696054] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1E1E] cursor-pointer"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}
