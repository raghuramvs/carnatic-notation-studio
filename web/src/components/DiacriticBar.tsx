import { useEffect, useRef, useState } from 'react';
import { Keyboard, HelpCircle } from 'lucide-react';
import { IAST_LOWER, IAST_UPPER } from '../data/presets';

/**
 * Compact sticky bar that inserts IAST diacritics directly into whichever
 * text input / textarea currently has (or last had) focus, without losing
 * caret position. Also toggles a concise keyboard-shortcut reference.
 */
export function DiacriticBar() {
  const [upper, setUpper] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const lastTargetRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target;
      if (
        (el instanceof HTMLInputElement &&
          (el.type === 'text' || el.type === 'search' || !el.type)) ||
        el instanceof HTMLTextAreaElement
      ) {
        lastTargetRef.current = el;
      }
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);

  function insertChar(char: string) {
    const el = lastTargetRef.current;
    if (!el || !document.contains(el)) return;

    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const nextValue = el.value.slice(0, start) + char + el.value.slice(end);

    // Invoke React's tracked native value setter so controlled inputs receive onChange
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

  const chars = upper ? IAST_UPPER : IAST_LOWER;

  return (
    <div className="no-print bg-[#FBF7EC] dark:bg-[#1B1916] border-b border-[#E4D9C2] dark:border-[#342F29] px-4 py-1.5 flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8A7A5C] dark:text-[#9E9281] mr-1">
          IAST
        </span>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setUpper((u) => !u)}
          className="px-1.5 py-0.5 text-[10px] font-mono rounded border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#25221D] text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] cursor-pointer"
          title="Toggle uppercase / lowercase IAST diacritics"
        >
          {upper ? 'ABC' : 'abc'}
        </button>

        <div className="flex flex-wrap items-center gap-1">
          {chars.map((ch) => (
            <button
              key={ch}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertChar(ch)}
              className="w-6 h-6 rounded text-xs font-serif bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#38332C] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white transition-colors flex items-center justify-center cursor-pointer"
              title={`Insert ${ch} into active field`}
            >
              {ch}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowShortcuts((s) => !s)}
          className="ml-auto flex items-center gap-1 text-[11px] text-[#7A6A4E] dark:text-[#A39684] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
        >
          <Keyboard size={13} />
          <span>Shortcuts</span>
          <HelpCircle size={12} />
        </button>
      </div>

      {showShortcuts && (
        <div className="text-[11px] text-[#5B5044] dark:text-[#C6BCAE] bg-white dark:bg-[#221F1B] border border-[#E4D9C2] dark:border-[#342F29] rounded-md px-3 py-2 flex flex-wrap gap-x-5 gap-y-1">
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">S R G M P D N</kbd> set swara
          </span>
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">,</kbd> kārve ·{' '}
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">Ctrl+U</kbd> underline
          </span>
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">0 1 2 3</kbd> underline speed
          </span>
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">↑ ↓</kbd> mandra / madhya / tāra
          </span>
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">← →</kbd> move across notes
          </span>
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">Space / -</kbd> next syllable
          </span>
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">Alt+←/→</kbd> nudge (+Shift ripple)
          </span>
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">Ctrl+Z / Ctrl+Y</kbd> undo / redo
          </span>
        </div>
      )}
    </div>
  );
}
