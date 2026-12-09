import { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2, Sparkles, ClipboardCopy, Check } from 'lucide-react';
import type { CarnaticScore, SahityaSection } from '../types/score';
import { RAGA_PRESETS, TALA_PRESETS } from '../data/presets';
import { deepClone, getPatternArray } from '../utils/scoreMath';
import { computeTalaLayout } from '../utils/talaLayout';
import { formatAllSahityaAsText, formatSahityaSectionAsText } from '../utils/sectionText';
import {
  formatSahityaForScript,
  getSahityaFontClass,
  getScriptLabels,
  parseSahityaFromScript,
  type SahityaScript,
} from '../utils/transliteration';
import { formatScaleForScript, parseScaleFromScript } from '../utils/swaraScript';

interface MetadataPanelProps {
  score: CarnaticScore;
  sahityaScript?: SahityaScript;
  onChange: (next: CarnaticScore) => void;
}

export function MetadataPanel({ score, sahityaScript = 'iso', onChange }: MetadataPanelProps) {
  const [open, setOpen] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const pattern = getPatternArray(score);
  const avartaTotal = pattern.reduce((sum, n) => sum + n, 0);
  const autoLayout = computeTalaLayout(pattern, null);
  const activeLayout = computeTalaLayout(pattern, score.cycles_per_line);
  const labels = getScriptLabels(sahityaScript);

  function copyWithFeedback(key: string, text: string) {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  }

  function updateField<K extends keyof CarnaticScore>(field: K, value: CarnaticScore[K]) {
    onChange({ ...score, [field]: value });
  }

  function applyRagaPreset(presetId: string) {
    const preset = RAGA_PRESETS.find((r) => r.id === presetId);
    if (!preset) return;
    onChange({
      ...score,
      raga: preset.raga,
      raga_note: preset.raga_note,
      arohana: preset.arohana,
      avarohana: preset.avarohana,
    });
  }

  function applyTalaPreset(presetId: string) {
    const preset = TALA_PRESETS.find((t) => t.id === presetId);
    if (!preset) return;
    onChange({
      ...score,
      tala: preset.tala,
      cell_aksharas: [...preset.cell_aksharas],
      grid_note: preset.grid_note,
    });
  }

  function updatePatternCell(index: number, raw: string) {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const next = [...pattern];
    next[index] = parsed;
    onChange({ ...score, cell_aksharas: next, aksharas_per_cell: undefined });
  }

  function addPatternCell() {
    const fallback = pattern[pattern.length - 1] ?? 2;
    onChange({
      ...score,
      cell_aksharas: [...pattern, fallback],
      aksharas_per_cell: undefined,
    });
  }

  function removePatternCell(index: number) {
    if (pattern.length <= 1) return;
    onChange({
      ...score,
      cell_aksharas: pattern.filter((_, i) => i !== index),
      aksharas_per_cell: undefined,
    });
  }

  const sahitya = score.sahitya || [];

  function setSahitya(next: SahityaSection[]) {
    updateField('sahitya', next);
  }

  return (
    <div className="bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-[#FBF7EC] dark:bg-[#191714] border-b border-[#E4D9C2] dark:border-[#342F29] text-xs font-semibold uppercase tracking-wider text-[#1F4B4C] dark:text-[#66C2C4] cursor-pointer"
      >
        <span className="flex items-center gap-2">
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          Composer · Rāga · Tāḷa · Grid · Sāhitya
        </span>
        <span className="text-[11px] font-normal normal-case tracking-normal text-[#8A7A5C] dark:text-[#9E9281]">
          {pattern.length > 0
            ? `[${pattern.join(', ')}] · ${activeLayout.summary}`
            : 'no tāla pattern set'}
        </span>
      </button>

      {open && (
        <div className="p-4 flex flex-col gap-4">
          {/* Quick Preset Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-[#FAF5EA] dark:bg-[#25221D] border border-[#EDE3CE] dark:border-[#342F29]">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#7A6A4E] dark:text-[#A39684] flex items-center gap-1">
                <Sparkles size={11} /> Apply Rāga Preset
              </span>
              <select
                value=""
                onChange={(e) => applyRagaPreset(e.target.value)}
                className="text-xs bg-white dark:bg-[#1B1916] border border-[#D8CBAE] dark:border-[#453E36] rounded-md px-2 py-1.5 text-[#2A2420] dark:text-[#EFEAE0] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              >
                <option value="">Choose a rāga preset…</option>
                {RAGA_PRESETS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.raga} ({r.raga_note})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#7A6A4E] dark:text-[#A39684] flex items-center gap-1">
                <Sparkles size={11} /> Apply Tāḷa Preset
              </span>
              <select
                value=""
                onChange={(e) => applyTalaPreset(e.target.value)}
                className="text-xs bg-white dark:bg-[#1B1916] border border-[#D8CBAE] dark:border-[#453E36] rounded-md px-2 py-1.5 text-[#2A2420] dark:text-[#EFEAE0] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              >
                <option value="">Choose a tāḷa & cell grid…</option>
                {TALA_PRESETS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Core metadata fields (FR1: Indian terms & values toggle script; English labels & raga_note stay English) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                ['title', 'Title', '', 'text'],
                ['composer', 'Composer', 'e.g. Tyāgarāja, Muttusvāmi Dīkṣitar', 'text'],
                ['raga', labels.raga, '', 'text'],
                ['raga_note', 'Rāga note (mēḷakarta / janya)', '', 'english'],
                ['tala', labels.tala, '', 'text'],
                ['arohana', `${labels.arohana} (used for scale audit)`, '', 'scale'],
                ['avarohana', `${labels.avarohana} (used for scale audit)`, '', 'scale'],
              ] as const
            ).map(([field, label, placeholder, mode]) => {
              const rawVal = (score[field] as string) || '';
              const displayVal =
                mode === 'text'
                  ? formatSahityaForScript(rawVal, sahityaScript)
                  : mode === 'scale'
                    ? formatScaleForScript(rawVal, sahityaScript)
                    : rawVal;
              return (
                <label key={field} className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                    {label}
                  </span>
                  <input
                    value={displayVal}
                    onChange={(e) => {
                      const nextVal =
                        mode === 'text'
                          ? parseSahityaFromScript(e.target.value, sahityaScript)
                          : mode === 'scale'
                            ? parseScaleFromScript(e.target.value, sahityaScript)
                            : e.target.value;
                      updateField(field, nextVal);
                    }}
                    placeholder={placeholder || undefined}
                    className="font-sans text-sm text-[#2A2420] dark:text-[#EFEAE0] bg-transparent border-b border-[#E4D9C2] dark:border-[#342F29] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none py-0.5 placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
                  />
                </label>
              );
            })}
          </div>

          {/* Interactive cell_aksharas pattern editor */}
          <div className="flex flex-col gap-1.5 pt-2 border-t border-[#F1E9D6] dark:border-[#2E2A24]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                Tāḷa Cell Pattern (<code className="font-mono lowercase">cell_aksharas</code>)
              </span>
              <span className="text-[11px] text-[#7A6A4E] dark:text-[#A39684]">
                {pattern.length} cells · <strong>{avartaTotal}</strong> aksharas / āvarta
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {pattern.map((ak, i) => (
                <div
                  key={i}
                  className="flex items-center gap-1 bg-[#FAF5EA] dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#36312A] rounded-md px-1.5 py-1 group"
                >
                  <span className="text-[9px] font-mono text-[#A09175] dark:text-[#8E8271]">c{i + 1}</span>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={ak}
                    onChange={(e) => updatePatternCell(i, e.target.value)}
                    className="w-10 text-center font-mono text-xs bg-white dark:bg-[#1A1815] text-[#2A2420] dark:text-[#EFEAE0] border border-[#D8CBAE] dark:border-[#453E36] rounded px-1 py-0.5 outline-none focus:border-[#1F4B4C] dark:focus:border-[#58B4B6]"
                  />
                  {pattern.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePatternCell(i)}
                      className="text-[#C9BDA0] dark:text-[#696054] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] text-xs leading-none cursor-pointer"
                      title="Remove cell from pattern"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addPatternCell}
                className="px-2 py-1 rounded-md border border-dashed border-[#D8CBAE] dark:border-[#453E36] text-[11px] text-[#8A7A5C] dark:text-[#9E9281] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] flex items-center gap-1 cursor-pointer"
              >
                <Plus size={12} /> add cell
              </button>
            </div>

            {/* Smart Line Layout (Cycles per line / Split rows) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <label className="flex items-center gap-2 text-xs text-[#5B5044] dark:text-[#C6BCAE]">
                <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                  Line wrap (rendering)
                </span>
                <select
                  value={score.cycles_per_line ? String(score.cycles_per_line) : 'auto'}
                  onChange={(e) => {
                    const v = e.target.value;
                    onChange({
                      ...score,
                      cycles_per_line: v === 'auto' ? undefined : Number(v),
                    });
                  }}
                  className="text-xs bg-white dark:bg-[#1B1916] border border-[#D8CBAE] dark:border-[#453E36] rounded-md px-2 py-1 text-[#2A2420] dark:text-[#EFEAE0] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
                >
                  <option value="auto">Auto ({autoLayout.summary})</option>
                  <option value="1">1 cycle / line</option>
                  <option value="2">2 cycles / line</option>
                  <option value="3">3 cycles / line</option>
                  <option value="4">4 cycles / line</option>
                </select>
              </label>
              <span className="text-[11px] text-[#7A6A4E] dark:text-[#A39684]">
                Active: <strong>{activeLayout.summary}</strong>
              </span>
            </div>
          </div>

          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">Grid note</span>
            <input
              value={score.grid_note || ''}
              onChange={(e) => updateField('grid_note', e.target.value)}
              placeholder="e.g. Eight cells per āvarta, two aksharas each..."
              className="text-sm text-[#2A2420] dark:text-[#EFEAE0] bg-transparent border-b border-[#E4D9C2] dark:border-[#342F29] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none py-0.5 placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054]"
            />
          </label>

          {/* Sahitya Header Block */}
          <div className="pt-3 border-t border-[#F1E9D6] dark:border-[#2E2A24] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                  {labels.sahitya} (running lyrics)
                </div>
                {sahitya.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      copyWithFeedback('all-sahitya', formatAllSahityaAsText(sahitya, sahityaScript))
                    }
                    title="Copy all sāhitya sections in the active script"
                    className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[10px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
                  >
                    {copiedKey === 'all-sahitya' ? (
                      <>
                        <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
                      </>
                    ) : (
                      <>
                        <ClipboardCopy size={11} /> Copy all
                      </>
                    )}
                  </button>
                )}
              </div>
              {sahityaScript !== 'iso' && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#A9762F]/15 text-[#7A5016] dark:text-[#F0BE66]">
                  Viewing &amp; editing in{' '}
                  {sahityaScript === 'hk'
                    ? 'Extended Harvard-Kyoto'
                    : sahityaScript === 'kn'
                      ? 'Kannada (ಕನ್ನಡ)'
                      : 'Devanagari (देवनागरी)'}{' '}
                  (stored as ISO 15919)
                </span>
              )}
            </div>
            {sahitya.map((sec, si) => (
              <div key={si} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <input
                    value={formatSahityaForScript(sec.section, sahityaScript)}
                    onChange={(e) => {
                      const next = deepClone(sahitya);
                      next[si].section = parseSahityaFromScript(e.target.value, sahityaScript);
                      setSahitya(next);
                    }}
                    className="text-xs font-semibold uppercase tracking-wider text-[#1F4B4C] dark:text-[#66C2C4] bg-transparent border-b border-transparent focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      copyWithFeedback(
                        `sahitya-${si}`,
                        formatSahityaSectionAsText(sec, sahityaScript),
                      )
                    }
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                    title={`Copy all lines of ${sec.section || 'this section'} in the active script`}
                  >
                    {copiedKey === `sahitya-${si}` ? (
                      <>
                        <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
                      </>
                    ) : (
                      <>
                        <ClipboardCopy size={11} /> Copy section
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSahitya(sahitya.filter((_, i) => i !== si))}
                    className="text-[#C9BDA0] dark:text-[#696054] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] cursor-pointer"
                    title="Remove sāhitya section"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                {sec.lines.map((line, li) => (
                  <div key={li} className="flex items-center gap-2 pl-3">
                    <input
                      value={formatSahityaForScript(line, sahityaScript)}
                      onChange={(e) => {
                        const next = deepClone(sahitya);
                        next[si].lines[li] = parseSahityaFromScript(e.target.value, sahityaScript);
                        setSahitya(next);
                      }}
                      placeholder={
                        sahityaScript === 'hk'
                          ? 'Enter sāhitya in Extended HK (e.g. sadAziva ninnE)…'
                          : sahityaScript === 'kn'
                            ? 'ಕನ್ನಡ ಸಾಹಿತ್ಯವನ್ನು ನಮೂದಿಸಿ (ಉದಾ. ಸದಾಶಿವ ನಿನ್ನೇ)…'
                            : sahityaScript === 'deva'
                              ? 'देवनागरी साहित्य दर्ज करें (उदा. सदाशिव निन्ने)…'
                              : 'Sāhitya line…'
                      }
                      className={`flex-1 text-sm text-[#2A2420] dark:text-[#EFEAE0] bg-transparent border-b border-[#E4D9C2] dark:border-[#342F29] focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none py-0.5 placeholder:text-[#C9BDA0] dark:placeholder:text-[#696054] ${getSahityaFontClass(
                        sahityaScript,
                      )}`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = deepClone(sahitya);
                        next[si].lines.splice(li, 1);
                        setSahitya(next);
                      }}
                      className="text-[#C9BDA0] dark:text-[#696054] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] cursor-pointer"
                      title="Remove line"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    const next = deepClone(sahitya);
                    next[si].lines.push('');
                    setSahitya(next);
                  }}
                  className="ml-3 text-xs text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] flex items-center gap-1 w-fit cursor-pointer"
                >
                  <Plus size={12} /> add line
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => setSahitya([...deepClone(sahitya), { section: 'Caraṇa', lines: [''] }])}
              className="text-xs text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] flex items-center gap-1 w-fit cursor-pointer"
            >
              <Plus size={12} /> add sāhitya section
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
