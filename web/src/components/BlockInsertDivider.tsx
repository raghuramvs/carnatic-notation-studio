import { AlignLeft, ClipboardPaste, Heading1, Heading2, Plus } from 'lucide-react';
import type { HeadingLevel } from '../types/score';

interface BlockInsertDividerProps {
  onInsertLine: () => void;
  onInsertText: () => void;
  onInsertHeading: (level: HeadingLevel) => void;
  copiedBlocksSummary?: string | null;
  onPasteBlocks?: () => void;
  compact?: boolean;
}

/**
 * Unobtrusive hover/focus insertion rail placed above the first block and
 * between consecutive blocks so users can drop an H1 heading, H2 subheading,
 * blank notation line, text-only lyric line, or pasted blocks anywhere in the document.
 */
export function BlockInsertDivider({
  onInsertLine,
  onInsertText,
  onInsertHeading,
  copiedBlocksSummary = null,
  onPasteBlocks,
  compact = false,
}: BlockInsertDividerProps) {
  return (
    <div
      className={`no-print group/ins relative flex items-center justify-center ${
        compact ? 'h-3' : 'h-4'
      }`}
    >
      <div className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 h-px bg-[#D8CBAE]/0 group-hover/ins:bg-[#D8CBAE] dark:group-hover/ins:bg-[#453E36] group-focus-within/ins:bg-[#D8CBAE] dark:group-focus-within/ins:bg-[#453E36] transition-colors" />
      <div className="relative z-10 flex items-center gap-1 rounded-full border border-[#D8CBAE] dark:border-[#453E36] bg-[#FAF5EA] dark:bg-[#1E1C19] px-2 py-0.5 shadow-xs opacity-0 group-hover/ins:opacity-100 focus-within:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={onInsertLine}
          title="Insert blank notation line here"
          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:bg-[#EDE3CE] dark:hover:bg-[#2E2A24] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
        >
          <Plus size={10} /> Line
        </button>
        <button
          type="button"
          onClick={onInsertText}
          title="Insert lyric / text-only line here (no swaras)"
          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:bg-[#EDE3CE] dark:hover:bg-[#2E2A24] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
        >
          <AlignLeft size={10} /> Text
        </button>
        <span className="text-[#D8CBAE] dark:text-[#453E36] text-[10px] select-none">·</span>
        <button
          type="button"
          onClick={() => onInsertHeading(1)}
          title="Insert H1 section heading here"
          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold text-[#1F4B4C] dark:text-[#66C2C4] hover:bg-[#1F4B4C]/10 dark:hover:bg-[#58B4B6]/15 cursor-pointer"
        >
          <Heading1 size={11} /> H1
        </button>
        <button
          type="button"
          onClick={() => onInsertHeading(2)}
          title="Insert H2 subsection heading here"
          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold text-[#A9762F] dark:text-[#D9A24E] hover:bg-[#A9762F]/10 dark:hover:bg-[#D9A24E]/15 cursor-pointer"
        >
          <Heading2 size={11} /> H2
        </button>
        {copiedBlocksSummary && onPasteBlocks && (
          <>
            <span className="text-[#D8CBAE] dark:text-[#453E36] text-[10px] select-none">·</span>
            <button
              type="button"
              onClick={onPasteBlocks}
              title={`Paste copied ${copiedBlocksSummary} here (with all annotations)`}
              className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold text-[#1F4B4C] dark:text-[#66C2C4] bg-[#1F4B4C]/10 dark:bg-[#58B4B6]/15 hover:bg-[#1F4B4C] hover:text-white dark:hover:bg-[#276466] cursor-pointer"
            >
              <ClipboardPaste size={10} /> Paste
            </button>
          </>
        )}
      </div>
    </div>
  );
}
