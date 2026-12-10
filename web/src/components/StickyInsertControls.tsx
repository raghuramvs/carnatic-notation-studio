import { AlignLeft, ClipboardPaste, Heading1, Heading2, Plus, X } from 'lucide-react';
import type { HeadingLevel } from '../types/score';

interface StickyInsertControlsProps {
  selectedLabel: string | null;
  copiedBlocksSummary?: string | null;
  onAddLine: () => void;
  onAddTextLine: () => void;
  onAddHeading: (level: HeadingLevel) => void;
  onPasteBlocks?: () => void;
  onClearCopiedBlocks?: () => void;
  onClearSelection?: () => void;
}

/**
 * Selection-aware insertion controls rendered inside the sticky editor toolbars
 * (DiacriticBar for Free Text / Cell Grid and the unified toolbar in Score Edit).
 * Inserts after the currently selected document element, or appends to the end
 * when nothing is selected.
 */
export function StickyInsertControls({
  selectedLabel,
  copiedBlocksSummary = null,
  onAddLine,
  onAddTextLine,
  onAddHeading,
  onPasteBlocks,
  onClearCopiedBlocks,
  onClearSelection,
}: StickyInsertControlsProps) {
  const where = selectedLabel ? `after ${selectedLabel}` : 'at end of score';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onAddLine}
        title={`Add blank notation line ${where}`}
        className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[11px] font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] transition-colors cursor-pointer"
      >
        <Plus size={12} /> Add line
      </button>

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onAddTextLine}
        title={`Add lyric / text-only line (no swaras) ${where}`}
        className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[11px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] transition-colors cursor-pointer"
      >
        <AlignLeft size={12} /> Add text
      </button>

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onAddHeading(1)}
        title={`Add H1 heading ${where}`}
        className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[11px] font-medium text-[#1F4B4C] dark:text-[#66C2C4] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:bg-[#1F4B4C]/8 dark:hover:bg-[#58B4B6]/12 transition-colors cursor-pointer"
      >
        <Heading1 size={12} /> Add H1 heading
      </button>

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onAddHeading(2)}
        title={`Add H2 heading ${where}`}
        className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[11px] font-medium text-[#A9762F] dark:text-[#D9A24E] hover:border-[#A9762F] dark:hover:border-[#D9A24E] hover:bg-[#A9762F]/8 dark:hover:bg-[#D9A24E]/12 transition-colors cursor-pointer"
      >
        <Heading2 size={12} /> Add H2 heading
      </button>

      {copiedBlocksSummary && onPasteBlocks && (
        <div className="inline-flex items-center rounded-md border border-[#1F4B4C]/40 dark:border-[#58B4B6]/45 bg-[#1F4B4C]/8 dark:bg-[#58B4B6]/15 overflow-hidden">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onPasteBlocks}
            title={`Paste copied ${copiedBlocksSummary} (with all annotations) ${where}`}
            className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#1F4B4C] dark:text-[#66C2C4] hover:bg-[#1F4B4C] hover:text-white dark:hover:bg-[#276466] transition-colors cursor-pointer"
          >
            <ClipboardPaste size={12} /> Paste {copiedBlocksSummary}
          </button>
          {onClearCopiedBlocks && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onClearCopiedBlocks}
              title="Clear copied blocks"
              className="px-1 py-0.5 text-[#1F4B4C]/70 dark:text-[#66C2C4]/70 hover:text-[#1F4B4C] dark:hover:text-white cursor-pointer"
            >
              <X size={10} />
            </button>
          )}
        </div>
      )}

      {selectedLabel && (
        <span className="inline-flex items-center gap-1 text-[10px] text-[#7A6A4E] dark:text-[#A39684] bg-[#F1E9D6]/80 dark:bg-[#2A2621] px-2 py-0.5 rounded-full">
          <span>After {selectedLabel}</span>
          {onClearSelection && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onClearSelection}
              title="Clear selection (append to end)"
              className="hover:text-[#2A2420] dark:hover:text-[#EFEAE0] cursor-pointer"
            >
              <X size={10} />
            </button>
          )}
        </span>
      )}
    </div>
  );
}
