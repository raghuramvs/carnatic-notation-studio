import { useCallback, useRef, useState } from 'react';
import {
  Printer,
  FileCode2,
  ClipboardCopy,
  Check,
  UploadCloud,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Eye,
  PenLine,
} from 'lucide-react';
import { isHeadingBlock, isTextBlock, type CarnaticScore } from '../types/score';
import type { ScoreSubMode } from './Toolbar';
import type { DrivePdfFile, SavedDrivePdfResult } from '../services/googleDrive';
import { getExpectedPattern, getPatternArray } from '../utils/scoreMath';
import { computeTalaLayout } from '../utils/talaLayout';
import { buildPdfFilename, renderScoreToPdfBlob } from '../utils/pdfExport';
import { SavePdfModal } from './SavePdfModal';
import {
  formatAllSahityaAsText,
  formatNotationSectionAsText,
  formatSahityaSectionAsText,
  getNotationSectionBlocks,
} from '../utils/sectionText';
import {
  formatSahityaForScript,
  getSahityaFontClass,
  getScriptLabels,
  SAHITYA_SCRIPT_OPTIONS,
  type SahityaScript,
} from '../utils/transliteration';
import { formatScaleForScript, getSwaraFontClass } from '../utils/swaraScript';
import { TypesetRow } from './TypesetRow';

interface FullScoreViewProps {
  score: CarnaticScore;
  projectName?: string | null;
  rootFolderName?: string;
  sahityaScript: SahityaScript;
  canSaveToDrive?: boolean;
  onChangeScoreMode: (mode: ScoreSubMode) => void;
  onChangeSahityaScript: (script: SahityaScript) => void;
  onDownloadLatex: () => void;
  onListProjectPdfs?: () => Promise<{ files: DrivePdfFile[]; folderPath: string }>;
  onSavePdfToDrive?: (
    pdfBlob: Blob,
    filename: string,
    existingFileId?: string,
  ) => Promise<SavedDrivePdfResult>;
}

export function FullScoreView({
  score,
  projectName,
  rootFolderName = 'Carnatic Notation Studio',
  sahityaScript,
  canSaveToDrive = false,
  onChangeScoreMode,
  onChangeSahityaScript,
  onDownloadLatex,
  onListProjectPdfs,
  onSavePdfToDrive,
}: FullScoreViewProps) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [savedPdf, setSavedPdf] = useState<SavedDrivePdfResult | null>(null);
  const [pdfError, setPdfError] = useState('');
  const activeLayout = computeTalaLayout(getPatternArray(score), score.cycles_per_line);
  const labels = getScriptLabels(sahityaScript);

  function copyWithFeedback(key: string, text: string) {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  }

  const defaultPdfName = buildPdfFilename(
    projectName || score.title || 'carnatic-score',
    sahityaScript,
  );
  const fallbackFolderPath = projectName ? `${rootFolderName}/${projectName}` : rootFolderName;

  const handleLoadExistingPdfs = useCallback(async () => {
    if (!onListProjectPdfs) {
      return { files: [], folderPath: fallbackFolderPath };
    }
    return onListProjectPdfs();
  }, [onListProjectPdfs, fallbackFolderPath]);

  async function handleConfirmSavePdf(filename: string, existingFileId?: string) {
    if (!onSavePdfToDrive) return;
    setPdfError('');
    setSavedPdf(null);
    const pdfBlob = await renderScoreToPdfBlob(score, sahityaScript);
    const result = await onSavePdfToDrive(pdfBlob, filename, existingFileId);
    setSavedPdf(result);
  }

  return (
    <div className="flex flex-col flex-1 min-w-0">
      {/* Unified Sticky Bar aligned with Score Edit mode */}
      <div className="no-print sticky top-[57px] z-10 bg-[#FBF7EC]/95 dark:bg-[#1B1916]/95 backdrop-blur border-b border-[#E4D9C2] dark:border-[#342F29] shadow-xs px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* View / Edit Mode Toggle */}
          <div className="flex items-center gap-1.5 pr-2 border-r border-[#E4D9C2] dark:border-[#342F29]">
            <div
              className="flex items-center rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] p-0.5 text-[11px]"
              role="group"
              aria-label="Score view mode"
            >
              <button
                type="button"
                onClick={() => onChangeScoreMode('view')}
                className="flex items-center gap-1 px-2 py-0.5 rounded-xs font-medium bg-[#1F4B4C] dark:bg-[#276466] text-white cursor-pointer"
              >
                <Eye size={11} /> View
              </button>
              <button
                type="button"
                onClick={() => onChangeScoreMode('edit')}
                className="flex items-center gap-1 px-2 py-0.5 rounded-xs font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
              >
                <PenLine size={11} /> Edit
              </button>
            </div>
          </div>

          {/* 4-Way Script Toggle */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8A7A5C] dark:text-[#9E9281]">
              Script
            </span>
            <div className="flex items-center rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] p-0.5 text-[11px]">
              {SAHITYA_SCRIPT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeSahityaScript(opt.id)}
                  className={`px-2 py-0.5 rounded-xs font-medium transition-colors cursor-pointer ${
                    sahityaScript === opt.id
                      ? opt.id === 'hk'
                        ? 'bg-[#A9762F] text-white'
                        : 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                      : 'text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onDownloadLatex}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-xs font-medium text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
            >
              <FileCode2 size={13} /> .tex
            </button>
            {canSaveToDrive && onSavePdfToDrive && (
              <button
                type="button"
                onClick={() => setPdfModalOpen(true)}
                title={`Choose a filename and save PDF to ${fallbackFolderPath}`}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#A9762F] text-white text-xs font-medium hover:bg-[#8E6224] cursor-pointer"
              >
                <UploadCloud size={13} /> Save PDF to Drive
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1F4B4C] dark:bg-[#276466] text-white text-xs font-medium hover:bg-[#173939] dark:hover:bg-[#31797B] cursor-pointer"
            >
              <Printer size={13} /> Print / PDF
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl w-full mx-auto px-5 py-6 flex flex-col gap-4">

      {savedPdf && (
        <div className="no-print px-3.5 py-2.5 rounded-lg bg-[#EDF5EE] dark:bg-[#1A3123] border border-[#C6DFCA] dark:border-[#2F5A3E] text-xs text-[#2B4E34] dark:text-[#7FD197] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>
              {savedPdf.updated ? 'Updated' : 'Saved'}{' '}
              <code className="font-mono font-semibold">{savedPdf.name}</code> in Google Drive (
              <code className="font-mono">{savedPdf.folderPath}</code>).
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {savedPdf.webViewLink && (
              <a
                href={savedPdf.webViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80"
              >
                Open in Drive <ExternalLink size={12} />
              </a>
            )}
            <button
              type="button"
              onClick={() => setSavedPdf(null)}
              className="underline text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
            >
              dismiss
            </button>
          </div>
        </div>
      )}

      {pdfError && (
        <div className="no-print px-3.5 py-2.5 rounded-lg bg-[#FDF2F2] dark:bg-[#3A1E1E] border border-[#F2C6C6] dark:border-[#7C3A3A] text-xs text-[#8E2A2A] dark:text-[#F49B9B] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle size={15} className="shrink-0" />
            <span>{pdfError}</span>
          </div>
          <button
            type="button"
            onClick={() => setPdfError('')}
            className="underline text-[11px] shrink-0 cursor-pointer"
          >
            dismiss
          </button>
        </div>
      )}

      <article
        ref={sheetRef}
        className="print-sheet bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl shadow-xs px-10 py-10 font-sans text-[#1E1A16] dark:text-[#EFEAE0]"
      >
        {/* Header block matching notation-template.tex */}
        <header className="text-center pb-4 border-b border-[#D8CBAE] dark:border-[#342F29]">
          <h1 className="text-2xl font-bold tracking-tight mb-1.5">
            {score.title ? formatSahityaForScript(score.title, sahityaScript) : 'Untitled Score'}
          </h1>
          <div className="text-sm leading-relaxed">
            {score.composer?.trim() && (
              <div>
                Composer:{' '}
                <span className="font-semibold">
                  {formatSahityaForScript(score.composer.trim(), sahityaScript)}
                </span>
              </div>
            )}
            <div>
              {labels.raga}:{' '}
              <span className="font-semibold">
                {score.raga ? formatSahityaForScript(score.raga, sahityaScript) : '—'}
              </span>
              {score.raga_note ? (
                <span className="text-[#5B5044] dark:text-[#C6BCAE] ml-2">({score.raga_note})</span>
              ) : null}
            </div>
            <div>
              {labels.tala}:{' '}
              <span className="font-semibold">
                {score.tala ? formatSahityaForScript(score.tala, sahityaScript) : '—'}
              </span>
            </div>
            {(score.arohana || score.avarohana) && (
              <div
                className={`mt-1 text-xs ${getSwaraFontClass(sahityaScript)} text-[#3E362E] dark:text-[#D4C9BA]`}
              >
                <span className="font-sans">{labels.arohana}:</span>{' '}
                {score.arohana ? formatScaleForScript(score.arohana, sahityaScript) : '—'}
                <span className="mx-4 text-[#C9BDA0] dark:text-[#5B5349]">·</span>
                <span className="font-sans">{labels.avarohana}:</span>{' '}
                {score.avarohana ? formatScaleForScript(score.avarohana, sahityaScript) : '—'}
              </div>
            )}
          </div>
        </header>

        {/* Running Sahitya — one lyric line per line (FR3) */}
        {score.sahitya && score.sahitya.length > 0 && (
          <section className="py-4 border-b border-[#D8CBAE] dark:border-[#342F29]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-sm font-bold">{labels.sahitya}</h2>
              <button
                type="button"
                onClick={() =>
                  copyWithFeedback(
                    'score-all-sahitya',
                    formatAllSahityaAsText(score.sahitya || [], sahityaScript),
                  )
                }
                title="Copy all sāhitya in the active script"
                className="no-print font-sans flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-[#FBF7EC] dark:bg-[#25221D] text-[10px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
              >
                {copiedKey === 'score-all-sahitya' ? (
                  <>
                    <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
                  </>
                ) : (
                  <>
                    <ClipboardCopy size={11} /> Copy sāhitya
                  </>
                )}
              </button>
            </div>
            <div className="flex flex-col gap-2.5 text-sm">
              {score.sahitya.map((sec, i) => {
                const nonEmptyLines = sec.lines.filter((l) => l.trim().length > 0);
                return (
                  <div key={i} className="group flex items-start justify-between gap-3 print-avoid-break">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <span className="italic font-semibold w-24 shrink-0 text-[13px] leading-relaxed">
                        {formatSahityaForScript(sec.section, sahityaScript)}
                      </span>
                      <div className={`flex-1 min-w-0 flex flex-col gap-0.5 text-[13px] leading-relaxed ${getSahityaFontClass(sahityaScript)}`}>
                        {nonEmptyLines.length > 0 ? (
                          nonEmptyLines.map((l, li) => (
                            <div key={li}>{formatSahityaForScript(l, sahityaScript)}</div>
                          ))
                        ) : (
                          <div className="text-[#A09175] dark:text-[#696054]">—</div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyWithFeedback(
                          `score-sahitya-${i}`,
                          formatSahityaSectionAsText(sec, sahityaScript),
                        )
                      }
                      title={`Copy ${formatSahityaForScript(sec.section, sahityaScript)} in the active script`}
                      className="no-print font-sans shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                    >
                      {copiedKey === `score-sahitya-${i}` ? (
                        <>
                          <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
                        </>
                      ) : (
                        <>
                          <ClipboardCopy size={11} /> Copy
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Key */}
        <p className="text-xs text-[#4A4138] dark:text-[#C6BCAE] py-3 leading-relaxed">
          <strong className="font-semibold text-[#1E1A16] dark:text-[#EFEAE0]">Key.</strong> Dot below a swara = mandra
          sthāyi; dot above = tāra sthāyi. One underline = half beat; two underlines = quarter beat;
          unmarked = one beat.{' '}
          {sahityaScript === 'kn' ? (
            <>
              A long vowel on a swara extends it by one beat at the same speed (<strong>ಮಾ</strong> = M ,).
            </>
          ) : sahityaScript === 'deva' ? (
            <>
              A long vowel on a swara extends it by one beat at the same speed (<strong>मा</strong> = M ,).
            </>
          ) : (
            <>
              A long vowel in the source is written as the letter followed by its comma (<em>mā</em> = M ,).
            </>
          )}{' '}
          {score.grid_note || ''}
        </p>

        {/* Notation body */}
        <section className="mt-2 flex flex-col gap-3">
          {score.blocks.map((block, bi) => {
            if (isHeadingBlock(block)) {
              const copyKey = `score-sec-${bi}`;
              const isH2 = block.level === 2;
              return (
                <div
                  key={bi}
                  className={`flex items-center justify-between gap-2 ${
                    isH2 ? 'mt-3 mb-0.5' : 'mt-5 mb-1'
                  }`}
                >
                  {isH2 ? (
                    <h4 className="text-sm font-semibold text-[#4A4138] dark:text-[#D4C9BA] pl-2.5 border-l-2 border-[#D8CBAE] dark:border-[#453E36]">
                      {formatSahityaForScript(block.text, sahityaScript)}
                    </h4>
                  ) : (
                    <h3 className="text-base font-bold text-[#1F4B4C] dark:text-[#66C2C4]">
                      {formatSahityaForScript(block.text, sahityaScript)}
                    </h3>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      copyWithFeedback(
                        copyKey,
                        formatNotationSectionAsText(score.blocks, bi, activeLayout, sahityaScript),
                      )
                    }
                    title={`Copy this ${isH2 ? 'subsection' : 'section'} in the active script`}
                    className="no-print font-sans flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-[#FBF7EC] dark:bg-[#25221D] text-[10px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
                  >
                    {copiedKey === copyKey ? (
                      <>
                        <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
                      </>
                    ) : (
                      <>
                        <ClipboardCopy size={11} /> Copy {isH2 ? 'subsection' : 'section'}
                      </>
                    )}
                  </button>
                </div>
              );
            }

            if (isTextBlock(block)) {
              if (!block.text.trim()) return null;
              return (
                <div
                  key={bi}
                  className={`print-avoid-break pl-9 text-[13px] leading-relaxed text-[#2A2420] dark:text-[#EFEAE0] ${getSahityaFontClass(
                    sahityaScript,
                  )}`}
                >
                  {formatSahityaForScript(block.text, sahityaScript)}
                </div>
              );
            }

            const startsLegacySection = Boolean(block.section?.trim());
            const sectionLineCount = startsLegacySection
              ? getNotationSectionBlocks(score.blocks, bi).length
              : 0;
            const copyKey = `score-sec-${bi}`;
            return (
              <div key={bi} className="print-avoid-break">
                {startsLegacySection && (
                  <div className="flex items-center justify-between gap-2 mt-4 mb-1.5">
                    <h3 className="text-base font-bold text-[#1F4B4C] dark:text-[#66C2C4]">
                      {formatSahityaForScript(block.section || '', sahityaScript)}
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        copyWithFeedback(
                          copyKey,
                          formatNotationSectionAsText(score.blocks, bi, activeLayout, sahityaScript),
                        )
                      }
                      className="no-print font-sans flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-[#FBF7EC] dark:bg-[#25221D] text-[10px] font-medium text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
                    >
                      {copiedKey === copyKey ? (
                        <>
                          <Check size={11} className="text-[#3F6B4A] dark:text-[#7FD197]" /> Copied
                        </>
                      ) : (
                        <>
                          <ClipboardCopy size={11} /> Copy section
                          {sectionLineCount > 1 ? ` (${sectionLineCount})` : ''}
                        </>
                      )}
                    </button>
                  </div>
                )}
                {block.label && (
                  <div className="text-xs italic text-[#5B5044] dark:text-[#C6BCAE] mb-1">{block.label}</div>
                )}
                <div className="flex items-start gap-2">
                  <span className="w-7 shrink-0 text-right font-bold text-xs pt-[13px] text-[#3E362E] dark:text-[#D4C9BA]">
                    {block.number ? `${block.number}.` : ''}
                  </span>
                  <div className="flex-1 min-w-0">
                    <TypesetRow
                      cells={block.cells}
                      pattern={getExpectedPattern(score, block.cells.length)}
                      cyclesPerLine={score.cycles_per_line}
                      sahityaScript={sahityaScript}
                      closeBar={block.close_bar}
                      trailingNote={block.trailing_note}
                      aksharaPx={34}
                      variant="sheet"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {/* Editorial notes */}
        {score.notes && score.notes.filter(Boolean).length > 0 && (
          <footer className="mt-8 pt-3 border-t border-[#D8CBAE] dark:border-[#342F29] text-xs text-[#4A4138] dark:text-[#C6BCAE]">
            <div className="font-bold text-[#1E1A16] dark:text-[#EFEAE0] mb-1">Editorial notes.</div>
            {score.notes.filter(Boolean).map((n, i) => (
              <p key={i} className="mb-1">
                {n}
              </p>
            ))}
          </footer>
        )}
      </article>

      <SavePdfModal
        open={pdfModalOpen}
        defaultFilename={defaultPdfName}
        fallbackFolderPath={fallbackFolderPath}
        onClose={() => setPdfModalOpen(false)}
        onLoadExistingPdfs={handleLoadExistingPdfs}
        onConfirmSave={handleConfirmSavePdf}
      />
      </div>
    </div>
  );
}
