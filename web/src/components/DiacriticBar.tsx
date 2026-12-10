import { useEffect, useRef, useState } from 'react';
import { Keyboard, HelpCircle } from 'lucide-react';
import type { HeadingLevel } from '../types/score';
import { IAST_LOWER, IAST_UPPER } from '../data/presets';
import {
  HK_REFERENCE_PAIRS,
  SAHITYA_SCRIPT_OPTIONS,
  type SahityaScript,
} from '../utils/transliteration';
import { StickyInsertControls } from './StickyInsertControls';

interface DiacriticBarProps {
  sahityaScript: SahityaScript;
  onChangeSahityaScript: (script: SahityaScript) => void;
  selectedBlockLabel?: string | null;
  copiedBlocksSummary?: string | null;
  onAddLine?: () => void;
  onAddTextLine?: () => void;
  onAddHeading?: (level: HeadingLevel) => void;
  onPasteBlocks?: () => void;
  onClearCopiedBlocks?: () => void;
  onClearSelection?: () => void;
}

/**
 * Floating sticky bar pinned right below the top toolbar so IAST diacritics,
 * the script toggle, and selection-aware block insertion controls stay visible
 * no matter how far down the score you scroll.
 */
export function DiacriticBar({
  sahityaScript,
  onChangeSahityaScript,
  selectedBlockLabel = null,
  copiedBlocksSummary = null,
  onAddLine,
  onAddTextLine,
  onAddHeading,
  onPasteBlocks,
  onClearCopiedBlocks,
  onClearSelection,
}: DiacriticBarProps) {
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
    <div
      data-sticky-insert-bar="true"
      className="no-print sticky top-[57px] z-10 bg-[#FBF7EC]/95 dark:bg-[#1B1916]/95 backdrop-blur border-b border-[#E4D9C2] dark:border-[#342F29] shadow-xs px-4 py-1.5 flex flex-col gap-1.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        {/* 4-way Invertible Sāhitya Script Toggle: ISO 15919 | HK | ಕನ್ನಡ | देवनागरी */}
        <div className="flex items-center gap-1.5 pr-2 border-r border-[#E4D9C2] dark:border-[#342F29]">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8A7A5C] dark:text-[#9E9281]">
            Script
          </span>
          <div
            className="flex items-center rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] p-0.5 text-[11px]"
            role="group"
            aria-label="Sāhitya transliteration mode"
          >
            {SAHITYA_SCRIPT_OPTIONS.map((opt) => {
              const active = sahityaScript === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onChangeSahityaScript(opt.id)}
                  title={opt.title}
                  className={`px-2 py-0.5 rounded-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? opt.id === 'hk'
                        ? 'bg-[#A9762F] text-white'
                        : 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                      : 'text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mode-specific helper strip */}
        {sahityaScript === 'iso' ? (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setUpper((u) => !u)}
              className="px-1.5 py-0.5 text-[10px] font-mono rounded border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#25221D] text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] cursor-pointer mr-0.5"
              title="Toggle uppercase / lowercase ISO 15919 diacritics"
            >
              {upper ? 'ABC' : 'abc'}
            </button>

            {chars.map((ch) => (
              <button
                key={ch}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertChar(ch)}
                className="w-6 h-6 rounded text-xs font-sans bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#38332C] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:bg-[#1F4B4C] dark:hover:bg-[#276466] hover:text-white transition-colors flex items-center justify-center cursor-pointer"
                title={`Insert ${ch} into active field`}
              >
                {ch}
              </button>
            ))}
          </div>
        ) : sahityaScript === 'hk' ? (
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] text-[#7A5016] dark:text-[#D9A24E] font-medium mr-0.5">
              Ext-HK:
            </span>
            {HK_REFERENCE_PAIRS.map(([hk, iso]) => (
              <button
                key={hk}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertChar(hk)}
                title={`Type "${hk}" for "${iso}" (click to insert)`}
                className="px-1.5 py-0.5 rounded text-[11px] bg-white dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#38332C] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#A9762F] dark:hover:border-[#D9A24E] cursor-pointer flex items-center gap-0.5"
              >
                <span className="font-mono font-semibold text-[#A9762F] dark:text-[#D9A24E]">
                  {hk}
                </span>
                <span className="text-[9px] text-[#A09175]">=</span>
                <span className="font-sans">{iso}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-[11px] text-[#5B5044] dark:text-[#C6BCAE]">
            {sahityaScript === 'kn' ? (
              <span>
                <strong className="text-[#1F4B4C] dark:text-[#66C2C4]">ಕನ್ನಡ</strong> — swaras &amp;
                sāhitya in Kannada (long vowels contract: <span className="font-semibold">ಸಾ</span>{' '}
                = S ,). Type swaras with <code className="font-mono">s r g m p d n ,</code> or
                paste Kannada notation, or switch to{' '}
                <button
                  type="button"
                  onClick={() => onChangeSahityaScript('hk')}
                  className="underline text-[#A9762F] dark:text-[#D9A24E] cursor-pointer"
                >
                  Harvard-Kyoto
                </button>{' '}
                for English-keyboard sāhitya.
              </span>
            ) : (
              <span>
                <strong className="text-[#1F4B4C] dark:text-[#66C2C4]">देवनागरी</strong> — swaras
                &amp; sāhitya in Devanagari (long vowels contract:{' '}
                <span className="font-semibold">सा</span> = S ,). Type swaras with{' '}
                <code className="font-mono">s r g m p d n ,</code> or paste Devanagari notation, or
                switch to{' '}
                <button
                  type="button"
                  onClick={() => onChangeSahityaScript('hk')}
                  className="underline text-[#A9762F] dark:text-[#D9A24E] cursor-pointer"
                >
                  Harvard-Kyoto
                </button>{' '}
                for English-keyboard sāhitya.
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowShortcuts((s) => !s)}
          className="ml-auto flex items-center gap-1 text-[11px] text-[#7A6A4E] dark:text-[#A39684] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer shrink-0"
        >
          <Keyboard size={13} />
          <span>Shortcuts</span>
          <HelpCircle size={12} />
        </button>
      </div>

      {onAddLine && onAddTextLine && onAddHeading && (
        <div className="pt-1 border-t border-[#EDE3CE]/70 dark:border-[#2E2A24]">
          <StickyInsertControls
            selectedLabel={selectedBlockLabel}
            copiedBlocksSummary={copiedBlocksSummary}
            onAddLine={onAddLine}
            onAddTextLine={onAddTextLine}
            onAddHeading={onAddHeading}
            onPasteBlocks={onPasteBlocks}
            onClearCopiedBlocks={onClearCopiedBlocks}
            onClearSelection={onClearSelection}
          />
        </div>
      )}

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
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">0 1 2 3</kbd> underline speed ·{' '}
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">/ or Space</kbd> split underline group
          </span>
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">↑ ↓</kbd> mandra / madhya / tāra ·{' '}
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">Alt+1/2/3</kbd> subscript (Alt+0 clear)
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
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">Ctrl+C / X / V</kbd> copy / cut / paste swaras + annotations
          </span>
          <span>
            <kbd className="font-mono bg-[#F6F0E2] dark:bg-[#2E2A24] px-1 rounded">Ctrl+Z / Ctrl+Y</kbd> undo / redo
          </span>
        </div>
      )}
    </div>
  );
}
