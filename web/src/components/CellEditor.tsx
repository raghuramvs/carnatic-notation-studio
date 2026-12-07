import { Plus, CheckCircle2, AlertTriangle, HelpCircle } from 'lucide-react';
import type { ScoreCell, ScoreUnit } from '../types/score';
import { blankUnit, cellDuration, deepClone } from '../utils/scoreMath';
import type { SahityaScript } from '../utils/transliteration';
import { UnitEditor } from './UnitEditor';

interface CellEditorProps {
  cell: ScoreCell;
  expected: number | null;
  allowedSwaras: Set<string> | null;
  sahityaScript?: SahityaScript;
  blockIndex: number;
  cellIndex: number;
  canRemoveCell: boolean;
  onChange: (nextCell: ScoreCell) => void;
  onRemoveCell: () => void;
  onNavigate: (cellIndex: number, unitIndex: number, dir: 'prev' | 'next', field: 'n' | 'syl') => void;
}

function ChecksumBadge({ total, expected }: { total: number; expected: number | null }) {
  const formatted = Number.isInteger(total) ? String(total) : total.toFixed(2).replace(/0+$/, '');
  if (expected == null) {
    return (
      <span className="text-[10px] text-[#8A7A5C] dark:text-[#9E9281] flex items-center gap-0.5">
        <HelpCircle size={11} /> {formatted}
      </span>
    );
  }
  const ok = Math.abs(total - expected) < 1e-6;
  return ok ? (
    <span className="text-[10px] text-[#3F6B4A] dark:text-[#7FD197] flex items-center gap-0.5 font-medium">
      <CheckCircle2 size={11} /> {formatted}
    </span>
  ) : (
    <span className="text-[10px] text-[#B23A3A] dark:text-[#F49B9B] flex items-center gap-0.5 font-medium">
      <AlertTriangle size={11} /> {formatted} ≠ {expected}
    </span>
  );
}

export function CellEditor({
  cell,
  expected,
  allowedSwaras,
  sahityaScript = 'iso',
  blockIndex,
  cellIndex,
  canRemoveCell,
  onChange,
  onRemoveCell,
  onNavigate,
}: CellEditorProps) {
  const total = cellDuration(cell);

  function updateUnit(ui: number, next: ScoreUnit) {
    const cloned = deepClone(cell);
    cloned[ui] = next;
    onChange(cloned);
  }

  function removeUnit(ui: number) {
    if (cell.length <= 1) return;
    onChange(cell.filter((_, i) => i !== ui));
  }

  function insertAfter(ui: number) {
    const cloned = deepClone(cell);
    const inheritedSpeed = cloned[ui]?.u ?? 0;
    cloned.splice(ui + 1, 0, blankUnit(',', inheritedSpeed));
    onChange(cloned);
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLInputElement>(
        `[data-nav="b${blockIndex}-c${cellIndex}-u${ui + 1}-n"]`,
      );
      target?.focus();
      target?.select();
    });
  }

  function appendUnit() {
    const lastSpeed = cell[cell.length - 1]?.u ?? 0;
    const nextIndex = cell.length;
    onChange([...deepClone(cell), blankUnit(',', lastSpeed)]);
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLInputElement>(
        `[data-nav="b${blockIndex}-c${cellIndex}-u${nextIndex}-n"]`,
      );
      target?.focus();
      target?.select();
    });
  }

  return (
    <div className="flex flex-col gap-1 relative group/cell bg-[#FAF5EA]/50 dark:bg-[#25221D] p-1.5 rounded-lg border border-[#EDE3CE] dark:border-[#342F29]">
      <div className="flex gap-1">
        {cell.map((unit, ui) => (
          <UnitEditor
            key={ui}
            unit={unit}
            allowedSwaras={allowedSwaras}
            sahityaScript={sahityaScript}
            blockIndex={blockIndex}
            cellIndex={cellIndex}
            unitIndex={ui}
            canRemove={cell.length > 1}
            canSplitUnderline={ui > 0 && unit.u > 0 && cell[ui - 1].u === unit.u}
            onChange={(next) => updateUnit(ui, next)}
            onRemove={() => removeUnit(ui)}
            onInsertAfter={() => insertAfter(ui)}
            onNavigate={(dir, field) => onNavigate(cellIndex, ui, dir, field)}
          />
        ))}
        <button
          type="button"
          tabIndex={-1}
          onClick={appendUnit}
          className="w-6 self-stretch rounded-md border border-dashed border-[#D8CBAE] dark:border-[#453E36] text-[#8A7A5C] dark:text-[#9E9281] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] flex items-center justify-center cursor-pointer"
          title="Add note to this cell"
        >
          <Plus size={13} />
        </button>
      </div>

      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-mono text-[#A09175] dark:text-[#8E8271]">#{cellIndex + 1}</span>
          <ChecksumBadge total={total} expected={expected} />
        </div>
        {canRemoveCell && (
          <button
            type="button"
            tabIndex={-1}
            onClick={onRemoveCell}
            className="text-[9px] text-[#C9BDA0] dark:text-[#696054] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] opacity-0 group-hover/cell:opacity-100 cursor-pointer"
          >
            remove
          </button>
        )}
      </div>
    </div>
  );
}
