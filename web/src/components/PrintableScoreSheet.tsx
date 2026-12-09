import { isHeadingBlock, isTextBlock, type CarnaticScore } from '../types/score';
import { getExpectedPattern } from '../utils/scoreMath';
import {
  formatSahityaForScript,
  getSahityaFontClass,
  getScriptLabels,
  type SahityaScript,
} from '../utils/transliteration';
import { formatScaleForScript, getSwaraFontClass } from '../utils/swaraScript';
import { TypesetRow } from './TypesetRow';

interface PrintableScoreSheetProps {
  score: CarnaticScore;
  sahityaScript: SahityaScript;
}

/**
 * Pure static, light-paper publication sheet rendered inside a fixed-width
 * off-screen stage when generating PDFs for Google Drive.
 *
 * Because it contains zero `<input>` elements, zero dark-mode variables, zero
 * collapsed sections, and runs at a fixed desktop width (`840px`), PDF output
 * has identical typography, subscripts, and spacing on iPad, phone, and desktop.
 */
export function PrintableScoreSheet({ score, sahityaScript }: PrintableScoreSheetProps) {
  const labels = getScriptLabels(sahityaScript);
  const notes = (score.notes || []).filter((n) => n.trim().length > 0);
  const sahitya = score.sahitya || [];

  return (
    <article
      className="pdf-capture font-sans text-black bg-white"
      style={{
        width: '840px',
        minWidth: '840px',
        maxWidth: '840px',
        padding: '24px 32px',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        color: '#000000',
      }}
    >
      {/* Header block */}
      <header className="text-center pb-4 border-b border-[#c8c0b0]">
        <h1 className="text-2xl font-bold tracking-tight mb-1.5 text-black">
          {score.title ? formatSahityaForScript(score.title, sahityaScript) : 'Untitled Score'}
        </h1>
        <div className="text-sm leading-relaxed text-black">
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
            {score.raga_note?.trim() ? (
              <span className="ml-2">({score.raga_note.trim()})</span>
            ) : null}
          </div>
          <div>
            {labels.tala}:{' '}
            <span className="font-semibold">
              {score.tala ? formatSahityaForScript(score.tala, sahityaScript) : '—'}
            </span>
          </div>
          {(score.arohana?.trim() || score.avarohana?.trim()) && (
            <div className={`mt-1 text-xs ${getSwaraFontClass(sahityaScript)}`}>
              <span className="font-sans">{labels.arohana}:</span>{' '}
              {score.arohana ? formatScaleForScript(score.arohana, sahityaScript) : '—'}
              <span className="mx-4">·</span>
              <span className="font-sans">{labels.avarohana}:</span>{' '}
              {score.avarohana ? formatScaleForScript(score.avarohana, sahityaScript) : '—'}
            </div>
          )}
        </div>
      </header>

      {/* Running Sahitya — one lyric line per line */}
      {sahitya.length > 0 && (
        <section className="py-4 border-b border-[#c8c0b0]">
          <h2 className="text-sm font-bold mb-2.5">{labels.sahitya}</h2>
          <div className="flex flex-col gap-2.5 text-sm">
            {sahitya.map((sec, i) => {
              const nonEmptyLines = sec.lines.filter((l) => l.trim().length > 0);
              return (
                <div key={i} className="flex items-start gap-3 print-avoid-break">
                  <span className="italic font-semibold w-24 shrink-0 text-[13px] leading-relaxed">
                    {formatSahityaForScript(sec.section, sahityaScript)}
                  </span>
                  <div
                    className={`flex-1 min-w-0 flex flex-col gap-0.5 text-[13px] leading-relaxed ${getSahityaFontClass(
                      sahityaScript,
                    )}`}
                  >
                    {nonEmptyLines.length > 0 ? (
                      nonEmptyLines.map((l, li) => (
                        <div key={li}>{formatSahityaForScript(l, sahityaScript)}</div>
                      ))
                    ) : (
                      <div>—</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Key */}
      <p className="text-xs py-3 leading-relaxed">
        <strong className="font-semibold">Key.</strong> Dot below a swara = mandra sthāyi; dot
        above = tāra sthāyi. One underline = half beat; two underlines = quarter beat; unmarked =
        one beat.{' '}
        {sahityaScript === 'kn' ? (
          <>
            A long vowel on a swara extends it by one beat at the same speed (<strong>ಮಾ</strong> =
            M ,).
          </>
        ) : sahityaScript === 'deva' ? (
          <>
            A long vowel on a swara extends it by one beat at the same speed (<strong>मा</strong> =
            M ,).
          </>
        ) : (
          <>
            A long vowel in the source is written as the letter followed by its comma (<em>mā</em> =
            M ,).
          </>
        )}{' '}
        {score.grid_note || ''}
      </p>

      {/* Notation Body (always all sections expanded, crisp desktop spacing) */}
      <section className="mt-2 flex flex-col gap-3">
        {score.blocks.map((block, bi) => {
          if (isHeadingBlock(block)) {
            if (!block.text.trim()) return null;
            const isH2 = block.level === 2;
            return (
              <div
                key={bi}
                className={`print-avoid-break ${isH2 ? 'mt-3 mb-0.5' : 'mt-5 mb-1'}`}
              >
                {isH2 ? (
                  <h4 className="text-sm font-semibold pl-2.5 border-l-2 border-[#c8c0b0]">
                    {formatSahityaForScript(block.text, sahityaScript)}
                  </h4>
                ) : (
                  <h3 className="text-base font-bold">
                    {formatSahityaForScript(block.text, sahityaScript)}
                  </h3>
                )}
              </div>
            );
          }

          if (isTextBlock(block)) {
            if (!block.text.trim()) return null;
            return (
              <div
                key={bi}
                className={`print-avoid-break pl-9 text-[13px] leading-relaxed text-black ${getSahityaFontClass(
                  sahityaScript,
                )}`}
              >
                {formatSahityaForScript(block.text, sahityaScript)}
              </div>
            );
          }

          return (
            <div key={bi} className="print-avoid-break">
              {block.section?.trim() && (
                <h3 className="text-base font-bold mt-4 mb-1.5">
                  {formatSahityaForScript(block.section, sahityaScript)}
                </h3>
              )}
              {block.label?.trim() && (
                <div className="text-xs italic mb-1">{block.label}</div>
              )}
              <div className="flex items-start gap-2">
                <span className="w-7 shrink-0 text-right font-bold text-xs pt-[13px]">
                  {block.number ? `${block.number}.` : ''}
                </span>
                <div className="pdf-row-slot flex-1 min-w-0">
                  <TypesetRow
                    cells={block.cells}
                    pattern={getExpectedPattern(score, block.cells.length)}
                    cyclesPerLine={score.cycles_per_line}
                    sahityaScript={sahityaScript}
                    closeBar={block.close_bar}
                    trailingNote={block.trailing_note}
                    aksharaPx={34}
                    variant="sheet"
                    nowrap
                  />
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Editorial notes */}
      {notes.length > 0 && (
        <footer className="mt-8 pt-3 border-t border-[#c8c0b0] text-xs">
          <div className="font-bold mb-1">Editorial notes.</div>
          {notes.map((n, i) => (
            <p key={i} className="mb-1">
              {n}
            </p>
          ))}
        </footer>
      )}
    </article>
  );
}
