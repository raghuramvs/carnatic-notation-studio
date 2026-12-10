import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Check,
  Plus,
  Heading1,
  Heading2,
  ArrowUp,
  ArrowDown,
  Trash2,
} from 'lucide-react';
import type { HeadingBlock, HeadingLevel } from '../types/score';
import {
  formatSahityaForScript,
  parseSahityaFromScript,
  type SahityaScript,
} from '../utils/transliteration';

interface HeadingBlockCardProps {
  block: HeadingBlock;
  index: number;
  totalBlocks: number;
  sahityaScript: SahityaScript;
  collapsed: boolean;
  isSelected?: boolean;
  onToggleCollapse: () => void;
  onChange: (next: HeadingBlock) => void;
  onCopySection: () => void;
  onInsertBelow: () => void;
  onInsertHeadingBelow: (level: HeadingLevel) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}

export function HeadingBlockCard({
  block,
  index,
  totalBlocks,
  sahityaScript,
  collapsed,
  isSelected = false,
  onToggleCollapse,
  onChange,
  onCopySection,
  onInsertBelow,
  onInsertHeadingBelow,
  onMove,
  onRemove,
}: HeadingBlockCardProps) {
  const [copied, setCopied] = useState(false);

  const isH2 = block.level === 2;

  function handleCopy() {
    onCopySection();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function setLevel(level: HeadingLevel) {
    if (block.level === level) return;
    onChange({ ...block, level });
  }

  return (
    <div
      data-block-index={index}
      className={`flex flex-wrap items-center gap-2 rounded-xl border border-[#E4D9C2] dark:border-[#342F29] border-l-4 shadow-xs px-3.5 py-2 transition-colors ${
        isH2
          ? 'ml-5 bg-[#FAF5EA] dark:bg-[#1B1916] border-l-[#A9762F] dark:border-l-[#D9A24E]'
          : 'bg-[#F5EFE0] dark:bg-[#221F1B] border-l-[#1F4B4C] dark:border-l-[#58B4B6]'
      } ${isSelected ? 'ring-1 ring-[#1F4B4C]/45 dark:ring-[#58B4B6]/50' : ''}`}
    >
      {/* Collapse / Expand entire section (or subsection) */}
      <button
        type="button"
        onClick={onToggleCollapse}
        title={
          collapsed
            ? `Expand ${isH2 ? 'subsection' : 'section'}`
            : `Collapse ${isH2 ? 'subsection' : 'section'}`
        }
        className="p-0.5 rounded text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
      >
        {collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
      </button>

      {/* H1 / H2 Level Toggle */}
      <div
        className="flex items-center rounded border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#1A1815] p-0.5 text-[10px] font-semibold"
        role="group"
        aria-label="Heading level"
      >
        <button
          type="button"
          onClick={() => setLevel(1)}
          title="H1 — major section heading (e.g. Pallavi, Anupallavi, Caraṇa)"
          className={`px-1.5 py-0.5 rounded-xs cursor-pointer ${
            !isH2
              ? 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
              : 'text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C]'
          }`}
        >
          H1
        </button>
        <button
          type="button"
          onClick={() => setLevel(2)}
          title="H2 — subsection heading nested under the preceding H1"
          className={`px-1.5 py-0.5 rounded-xs cursor-pointer ${
            isH2
              ? 'bg-[#A9762F] text-white'
              : 'text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#A9762F]'
          }`}
        >
          H2
        </button>
      </div>

      {/* Editable Heading Text (in active script) */}
      <input
        data-heading-input={index}
        value={formatSahityaForScript(block.text, sahityaScript)}
        onChange={(e) =>
          onChange({ ...block, text: parseSahityaFromScript(e.target.value, sahityaScript) })
        }
        placeholder={isH2 ? 'Subsection heading (e.g. 2nd Kāla)…' : 'Section heading (e.g. Pallavi)…'}
        className={`flex-1 min-w-[160px] bg-transparent border-b border-transparent focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none placeholder:font-normal placeholder:text-xs placeholder:text-[#B8AA8F] dark:placeholder:text-[#696054] ${
          isH2
            ? 'text-sm font-semibold text-[#5B5044] dark:text-[#EFEAE0]'
            : 'text-base font-bold text-[#1F4B4C] dark:text-[#66C2C4]'
        }`}
      />

      {/* Collapsed indicator pill */}
      {collapsed && (
        <button
          type="button"
          onClick={onToggleCollapse}
          className="text-[10px] px-2 py-0.5 rounded-full cursor-pointer transition-colors bg-[#1F4B4C]/12 dark:bg-[#58B4B6]/20 text-[#1F4B4C] dark:text-[#66C2C4] font-medium"
          title="Click to expand"
        >
          Collapsed
        </button>
      )}

      {/* Copy Entire Section / Subsection (rich blocks for in-app Paste + plain text for external apps) */}
      <button
        type="button"
        onClick={handleCopy}
        title={`Copy entire ${isH2 ? 'subsection' : 'section'} (all blocks & annotations to paste in-app, plus plain text)`}
        className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[10px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] whitespace-nowrap cursor-pointer"
      >
        {copied ? (
          <>
            <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
          </>
        ) : (
          <>
            <ClipboardCopy size={11} /> Copy {isH2 ? 'subsection' : 'section'}
          </>
        )}
      </button>

      <div className="flex items-center gap-0.5 pl-1 border-l border-[#E4D9C2] dark:border-[#342F29]">
        <button
          type="button"
          onClick={onInsertBelow}
          title="Insert blank line below this heading"
          className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
        >
          <Plus size={13} />
        </button>
        <button
          type="button"
          onClick={() => onInsertHeadingBelow(1)}
          title="Insert H1 heading below"
          className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
        >
          <Heading1 size={13} />
        </button>
        <button
          type="button"
          onClick={() => onInsertHeadingBelow(2)}
          title="Insert H2 subheading below"
          className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#A9762F] dark:hover:text-[#D9A24E] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
        >
          <Heading2 size={13} />
        </button>
        <button
          type="button"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          title="Move heading up"
          className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
        >
          <ArrowUp size={13} />
        </button>
        <button
          type="button"
          disabled={index === totalBlocks - 1}
          onClick={() => onMove(1)}
          title="Move heading down"
          className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-30 cursor-pointer"
        >
          <ArrowDown size={13} />
        </button>
        <button
          type="button"
          onClick={onRemove}
          title="Remove heading (keeps lines underneath)"
          className="p-1 rounded text-[#C9BDA0] dark:text-[#696054] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1E1E] cursor-pointer"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}
