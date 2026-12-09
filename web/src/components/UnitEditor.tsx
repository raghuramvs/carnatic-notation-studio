import React from 'react';
import {
  DUR,
  OCT_LABEL,
  OCT_ORDER,
  REST_TOKEN,
  SUBSCRIPT_OPTIONS,
  UL_ORDER,
  VALID_SWARAS,
  type ScoreUnit,
  type UnderlineLevel,
} from '../types/score';
import { displayNoteToken, isOutOfRaga } from '../utils/scoreMath';
import {
  formatSahityaForScript,
  getSahityaFontClass,
  parseSahityaFromScript,
  type SahityaScript,
} from '../utils/transliteration';
import {
  formatSubscriptUnicode,
  formatSwaraGlyph,
  getSwaraFontClass,
  parseSwaraStreamWithSubscripts,
} from '../utils/swaraScript';

interface UnitEditorProps {
  unit: ScoreUnit;
  allowedSwaras: Set<string> | null;
  sahityaScript?: SahityaScript;
  blockIndex: number;
  cellIndex: number;
  unitIndex: number;
  canRemove: boolean;
  canSplitUnderline?: boolean;
  onChange: (next: ScoreUnit) => void;
  onRemove: () => void;
  onInsertAfter: () => void;
  onNavigate: (direction: 'prev' | 'next', field: 'n' | 'syl') => void;
}

export function UnitEditor({
  unit,
  allowedSwaras,
  sahityaScript = 'iso',
  blockIndex,
  cellIndex,
  unitIndex,
  canRemove,
  canSplitUnderline = false,
  onChange,
  onRemove,
  onInsertAfter,
  onNavigate,
}: UnitEditorProps) {
  const outOfScale = isOutOfRaga(unit, allowedSwaras);
  const isUnresolved = unit.n.trim() === '?' || unit.syl.includes('?');

  const swaraAttr = `b${blockIndex}-c${cellIndex}-u${unitIndex}-n`;
  const sylAttr = `b${blockIndex}-c${cellIndex}-u${unitIndex}-syl`;

  function toggleSubscript(sub: string) {
    if (unit.n === ',' || unit.n === REST_TOKEN) return;
    const nextUnit: ScoreUnit = { ...unit };
    if (!sub || nextUnit.sub === sub) {
      delete nextUnit.sub;
    } else {
      nextUnit.sub = sub;
    }
    onChange(nextUnit);
  }

  function handleSwaraKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.metaKey || e.ctrlKey) return;
    if (e.altKey) {
      if (e.code === 'Digit1' || e.key === '1') {
        e.preventDefault();
        toggleSubscript('1');
      } else if (e.code === 'Digit2' || e.key === '2') {
        e.preventDefault();
        toggleSubscript('2');
      } else if (e.code === 'Digit3' || e.key === '3') {
        e.preventDefault();
        toggleSubscript('3');
      } else if (e.code === 'Digit0' || e.key === '0') {
        e.preventDefault();
        toggleSubscript('');
      }
      return;
    }

    const key = e.key;

    if (key === 'ArrowRight') {
      e.preventDefault();
      onNavigate('next', 'n');
      return;
    }
    if (key === 'ArrowLeft') {
      e.preventDefault();
      onNavigate('prev', 'n');
      return;
    }
    if (key === 'ArrowUp') {
      e.preventDefault();
      const idx = OCT_ORDER.indexOf(unit.oct);
      if (idx < OCT_ORDER.length - 1) {
        onChange({ ...unit, oct: OCT_ORDER[idx + 1] });
      }
      return;
    }
    if (key === 'ArrowDown') {
      e.preventDefault();
      const idx = OCT_ORDER.indexOf(unit.oct);
      if (idx > 0) {
        onChange({ ...unit, oct: OCT_ORDER[idx - 1] });
      }
      return;
    }
    if (key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      const sylEl = document.querySelector<HTMLInputElement>(`[data-nav="${sylAttr}"]`);
      sylEl?.focus();
      sylEl?.select();
      return;
    }
    if (key === 'Enter') {
      e.preventDefault();
      onInsertAfter();
      return;
    }
    if (key === 'Backspace' && canRemove && (unit.n === ',' || unit.n === '')) {
      e.preventDefault();
      onRemove();
      onNavigate('prev', 'n');
      return;
    }

    // Speed underline shortcuts: 0, 1, 2, 3
    if (key === '0' || key === '1' || key === '2' || key === '3') {
      e.preventDefault();
      onChange({ ...unit, u: Number(key) as UnderlineLevel });
      return;
    }

    // Direct swara / rest / comma / ? shortcuts
    const upper = key.toUpperCase();
    if (VALID_SWARAS.has(upper)) {
      e.preventDefault();
      onChange({ ...unit, n: upper });
      return;
    }
    if (key === ',') {
      e.preventDefault();
      const nextUnit: ScoreUnit = { ...unit, n: ',', oct: '' };
      delete nextUnit.sub;
      onChange(nextUnit);
      return;
    }
    if (upper === 'X') {
      e.preventDefault();
      const nextUnit: ScoreUnit = { ...unit, n: REST_TOKEN, oct: '' };
      delete nextUnit.sub;
      onChange(nextUnit);
      return;
    }
    if (key === '?') {
      e.preventDefault();
      onChange({ ...unit, n: '?' });
      return;
    }
  }

  function handleSylKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      const nEl = document.querySelector<HTMLInputElement>(`[data-nav="${swaraAttr}"]`);
      nEl?.focus();
      nEl?.select();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      onNavigate('next', 'syl');
    }
  }

  const borderClass = isUnresolved
    ? 'border-[#D97777] dark:border-[#9E4A4A] bg-[#FFF8F8] dark:bg-[#3A1E1E]'
    : outOfScale
      ? 'border-[#D99B26] dark:border-[#8C6826] bg-[#FFFBF0] dark:bg-[#342916]'
      : 'border-[#E4D9C2] dark:border-[#38332C] bg-[#FFFDF8] dark:bg-[#1E1C19]';

  return (
    <div
      className={`flex flex-col items-center gap-1 border rounded-md px-1.5 py-1.5 relative group min-w-[54px] transition-colors ${borderClass}`}
      title={
        outOfScale
          ? `Swara "${unit.n}" is outside the rāga's ārōhaṇa/avarōhaṇa`
          : isUnresolved
            ? 'Unresolved "?" marker — verify against source'
            : undefined
      }
    >
      {canRemove && (
        <button
          type="button"
          onClick={onRemove}
          tabIndex={-1}
          className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#B23A3A] text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center justify-center text-[10px] leading-none cursor-pointer"
          title="Remove note"
        >
          ×
        </button>
      )}

      <input
        data-nav={swaraAttr}
        value={`${formatSwaraGlyph(displayNoteToken(unit.n), sahityaScript, false)}${
          unit.sub ? formatSubscriptUnicode(unit.sub) : ''
        }`}
        onKeyDown={handleSwaraKeyDown}
        onChange={(e) => {
          const val = e.target.value.trim();
          if (val === '×' || val.toLowerCase() === 'x') {
            const nextUnit: ScoreUnit = { ...unit, n: REST_TOKEN, oct: '' };
            delete nextUnit.sub;
            onChange(nextUnit);
          } else {
            const parsed = parseSwaraStreamWithSubscripts(val);
            if (parsed.length > 0) {
              const first = parsed[0];
              const nextUnit: ScoreUnit = {
                ...unit,
                n: first.n,
                oct: first.n === ',' ? '' : unit.oct,
              };
              if (first.n !== ',' && first.sub) nextUnit.sub = first.sub;
              else delete nextUnit.sub;
              onChange(nextUnit);
            } else {
              const nextUnit: ScoreUnit = { ...unit, n: val.slice(0, 2) || ',' };
              if (nextUnit.n === ',') delete nextUnit.sub;
              onChange(nextUnit);
            }
          }
        }}
        aria-label="Swara"
        className={`w-9 text-center text-sm font-medium bg-transparent border-b border-[#D8CBAE] dark:border-[#453E36] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none text-[#2A2420] dark:text-[#EFEAE0] ${getSwaraFontClass(
          sahityaScript,
        )}`}
      />

      <div className="flex gap-0.5">
        {OCT_ORDER.map((o) => (
          <button
            type="button"
            tabIndex={-1}
            key={o || 'm'}
            title={`${OCT_LABEL[o]} sthāyi (↑/↓)`}
            onClick={() => onChange({ ...unit, oct: o })}
            className={`text-[9px] w-4 h-4 rounded-xs flex items-center justify-center leading-none cursor-pointer ${
              unit.oct === o
                ? 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                : 'bg-[#F1E9D6] dark:bg-[#2B2722] text-[#8A7A5C] dark:text-[#9E9281] hover:bg-[#E4D9C2] dark:hover:bg-[#38332C]'
            }`}
          >
            {o === '.' ? '▾' : o === "'" ? '▴' : '·'}
          </button>
        ))}
      </div>

      {unit.n !== ',' && unit.n !== REST_TOKEN && (
        <div className="flex gap-0.5">
          {SUBSCRIPT_OPTIONS.map((num) => (
            <button
              type="button"
              tabIndex={-1}
              key={num}
              title={`Subscript ${num} (Alt+${num}) — click again to clear`}
              onClick={() => toggleSubscript(num)}
              className={`text-[9px] w-4 h-4 rounded-xs flex items-center justify-center leading-none font-semibold cursor-pointer ${
                unit.sub === num
                  ? 'bg-[#A9762F] text-white'
                  : 'bg-[#F1E9D6] dark:bg-[#2B2722] text-[#8A7A5C] dark:text-[#9E9281] hover:bg-[#E4D9C2] dark:hover:bg-[#38332C]'
              }`}
            >
              {formatSubscriptUnicode(num)}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-0.5 w-full">
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            const nextU = UL_ORDER[(UL_ORDER.indexOf(unit.u) + 1) % UL_ORDER.length];
            const nextUnit: ScoreUnit = { ...unit, u: nextU };
            if (nextU === 0) delete nextUnit.brk;
            onChange(nextUnit);
          }}
          title="Click or press 0–3 to set underline speed"
          className={`text-[9px] px-1 py-0.5 rounded-xs flex-1 text-center cursor-pointer transition-colors ${
            unit.u === 0
              ? 'bg-[#F1E9D6] dark:bg-[#2B2722] text-[#8A7A5C] dark:text-[#9E9281] hover:bg-[#E4D9C2] dark:hover:bg-[#38332C]'
              : 'bg-[#1F4B4C]/12 dark:bg-[#58B4B6]/20 text-[#1F4B4C] dark:text-[#66C2C4] font-semibold hover:bg-[#1F4B4C]/20 dark:hover:bg-[#58B4B6]/30'
          }`}
        >
          {unit.u === 0 ? '1×' : `${DUR[unit.u]}×`}
        </button>
        {canSplitUnderline && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              const nextUnit: ScoreUnit = { ...unit };
              if (nextUnit.brk) delete nextUnit.brk;
              else nextUnit.brk = true;
              onChange(nextUnit);
            }}
            title={
              unit.brk
                ? 'Underline split before this note — click to rejoin group'
                : 'Split underline group before this note'
            }
            className={`text-[9px] px-1 py-0.5 rounded-xs leading-none cursor-pointer transition-colors ${
              unit.brk
                ? 'bg-[#A9762F] text-white font-semibold'
                : 'bg-[#F1E9D6] dark:bg-[#2B2722] text-[#8A7A5C] dark:text-[#9E9281] hover:bg-[#E4D9C2] dark:hover:bg-[#38332C]'
            }`}
          >
            |
          </button>
        )}
      </div>

      <input
        data-nav={sylAttr}
        value={formatSahityaForScript(unit.syl, sahityaScript)}
        onKeyDown={handleSylKeyDown}
        onChange={(e) =>
          onChange({ ...unit, syl: parseSahityaFromScript(e.target.value, sahityaScript) })
        }
        placeholder="—"
        aria-label="Sahitya syllable"
        className={`w-12 text-center text-sm bg-transparent border-b border-[#D8CBAE] dark:border-[#453E36] focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none text-[#4A4138] dark:text-[#C6BCAE] placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054] ${getSahityaFontClass(
          sahityaScript,
        )}`}
      />
    </div>
  );
}
