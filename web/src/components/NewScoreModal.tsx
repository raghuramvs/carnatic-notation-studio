import { useEffect, useState } from 'react';
import { X, FolderPlus, AlertCircle } from 'lucide-react';
import type { CarnaticScore } from '../types/score';
import { RAGA_PRESETS, TALA_PRESETS } from '../data/presets';
import { createNewScore } from '../utils/scoreMath';
import { computeTalaLayout } from '../utils/talaLayout';

interface NewScoreModalProps {
  open: boolean;
  isDevDemo: boolean;
  rootFolderName: string;
  onClose: () => void;
  onCreate: (projectName: string, score: CarnaticScore) => Promise<void>;
}

export function NewScoreModal({
  open,
  isDevDemo,
  rootFolderName,
  onClose,
  onCreate,
}: NewScoreModalProps) {
  const defaultRaga = RAGA_PRESETS[0];
  const defaultTala = TALA_PRESETS[0];

  const [projectName, setProjectName] = useState('');
  const [title, setTitle] = useState('');
  const [composer, setComposer] = useState('');
  const [ragaPresetId, setRagaPresetId] = useState(defaultRaga.id);
  const [raga, setRaga] = useState(defaultRaga.raga);
  const [ragaNote, setRagaNote] = useState(defaultRaga.raga_note);
  const [arohana, setArohana] = useState(defaultRaga.arohana);
  const [avarohana, setAvarohana] = useState(defaultRaga.avarohana);

  const [talaPresetId, setTalaPresetId] = useState(defaultTala.id);
  const [tala, setTala] = useState(defaultTala.tala);
  const [patternText, setPatternText] = useState(defaultTala.cell_aksharas.join(', '));
  const [cyclesOverride, setCyclesOverride] = useState<'auto' | '1' | '2' | '3' | '4'>('auto');
  const [gridNote, setGridNote] = useState(defaultTala.grid_note);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setProjectName('');
      setTitle('');
      setComposer('');
      setCyclesOverride('auto');
      setError('');
    }
  }, [open]);

  if (!open) return null;

  function handleRagaChange(id: string) {
    setRagaPresetId(id);
    const p = RAGA_PRESETS.find((r) => r.id === id);
    if (!p) return;
    setRaga(p.raga);
    setRagaNote(p.raga_note);
    setArohana(p.arohana);
    setAvarohana(p.avarohana);
  }

  function handleTalaChange(id: string) {
    setTalaPresetId(id);
    const p = TALA_PRESETS.find((t) => t.id === id);
    if (!p) return;
    setTala(p.tala);
    setPatternText(p.cell_aksharas.join(', '));
    setGridNote(p.grid_note);
  }

  function parsePattern(raw: string): number[] {
    const nums = raw
      .split(/[\s,]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    return nums.length > 0 ? nums : [1, 1, 1, 1, 1, 1, 1, 1];
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanProjectName = projectName.trim();
    if (!cleanProjectName) {
      setError('Please enter a project name.');
      return;
    }

    setError('');
    setCreating(true);
    try {
      const score = createNewScore({
        title: title.trim() || cleanProjectName,
        ...(composer.trim() ? { composer: composer.trim() } : {}),
        raga,
        raga_note: ragaNote,
        tala,
        arohana,
        avarohana,
        cell_aksharas: parsePattern(patternText),
        ...(cyclesOverride !== 'auto' ? { cycles_per_line: Number(cyclesOverride) } : {}),
        grid_note: gridNote,
      });
      await onCreate(cleanProjectName, score);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  }

  const parsedPreview = parsePattern(patternText);
  const totalAksharas = parsedPreview.reduce((a, b) => a + b, 0);
  const autoLayout = computeTalaLayout(parsedPreview, null);
  const activeLayout = computeTalaLayout(
    parsedPreview,
    cyclesOverride === 'auto' ? null : Number(cyclesOverride),
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#FBF7EC] dark:bg-[#191714] border-b border-[#E4D9C2] dark:border-[#342F29]">
          <div className="flex items-center gap-2 font-sans text-lg font-semibold text-[#1F4B4C] dark:text-[#66C2C4]">
            <FolderPlus size={18} /> New Project
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#2A2420] dark:hover:text-[#EFEAE0] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-3.5 max-h-[80vh] overflow-y-auto">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
              Project Name <span className="text-[#B23A3A] dark:text-[#F49B9B]">*</span>
            </span>
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Vātāpi Gaṇapatim Bhajē"
              required
              autoFocus
              className="px-3 py-2 text-sm font-sans bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#D8CBAE] dark:border-[#453E36] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
            />
            {!isDevDemo && (
              <span className="text-[10px] text-[#8A7A5C] dark:text-[#9E9281] font-mono truncate">
                Drive path: {rootFolderName}/{projectName.trim() || '<Project Name>'}/score.json
              </span>
            )}
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                Krithi Title (optional)
              </span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={projectName.trim() || 'Same as project name'}
                className="px-3 py-1.5 text-sm font-sans bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#E4D9C2] dark:border-[#36312A] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                Composer (optional)
              </span>
              <input
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
                placeholder="e.g. Tyāgarāja, Muttusvāmi Dīkṣitar"
                className="px-3 py-1.5 text-sm font-sans bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#E4D9C2] dark:border-[#36312A] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">Rāga Preset</span>
              <select
                value={ragaPresetId}
                onChange={(e) => handleRagaChange(e.target.value)}
                className="px-2.5 py-2 text-xs border border-[#D8CBAE] dark:border-[#453E36] rounded-md bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              >
                <option value="custom">Custom Rāga</option>
                {RAGA_PRESETS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.raga}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">Tāḷa Preset</span>
              <select
                value={talaPresetId}
                onChange={(e) => handleTalaChange(e.target.value)}
                className="px-2.5 py-2 text-xs border border-[#D8CBAE] dark:border-[#453E36] rounded-md bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              >
                <option value="custom">Custom Tāḷa</option>
                {TALA_PRESETS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">Rāga Name</span>
              <input
                value={raga}
                onChange={(e) => setRaga(e.target.value)}
                className="px-2.5 py-1.5 text-sm font-sans bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#E4D9C2] dark:border-[#36312A] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">Tāḷa Name</span>
              <input
                value={tala}
                onChange={(e) => setTala(e.target.value)}
                className="px-2.5 py-1.5 text-sm font-sans bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#E4D9C2] dark:border-[#36312A] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">Ārōhaṇa</span>
              <input
                value={arohana}
                onChange={(e) => setArohana(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#E4D9C2] dark:border-[#36312A] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">Avarōhaṇa</span>
              <input
                value={avarohana}
                onChange={(e) => setAvarohana(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#E4D9C2] dark:border-[#36312A] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                Cell Akshara Pattern (1 āvarta, comma-separated)
              </span>
              <span className="text-[11px] text-[#7A6A4E] dark:text-[#A39684]">
                {parsedPreview.length} cells · {totalAksharas} aksharas / cycle
              </span>
            </div>
            <input
              value={patternText}
              onChange={(e) => setPatternText(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#E4D9C2] dark:border-[#36312A] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
                Line Wrap (rendering)
              </span>
              <span className="text-[11px] text-[#1F4B4C] dark:text-[#66C2C4] font-medium">
                {activeLayout.summary}
              </span>
            </div>
            <select
              value={cyclesOverride}
              onChange={(e) => setCyclesOverride(e.target.value as 'auto' | '1' | '2' | '3' | '4')}
              className="px-2.5 py-1.5 text-xs border border-[#E4D9C2] dark:border-[#36312A] rounded-md bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
            >
              <option value="auto">Auto ({autoLayout.summary})</option>
              <option value="1">1 cycle / line</option>
              <option value="2">2 cycles / line</option>
              <option value="3">3 cycles / line</option>
              <option value="4">4 cycles / line</option>
            </select>
          </label>

          {error && (
            <div className="flex items-start gap-2 text-xs text-[#8E2A2A] dark:text-[#F49B9B] bg-[#FDF2F2] dark:bg-[#3A1E1E] border border-[#F2C6C6] dark:border-[#7C3A3A] rounded-md p-2.5">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F1E9D6] dark:border-[#2E2A24]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs rounded-md border border-[#D8CBAE] dark:border-[#453E36] text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !projectName.trim()}
              className="px-4 py-1.5 text-xs font-medium rounded-md bg-[#1F4B4C] dark:bg-[#276466] text-white hover:bg-[#173939] dark:hover:bg-[#31797B] disabled:opacity-50 cursor-pointer"
            >
              {creating ? 'Creating Project…' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
