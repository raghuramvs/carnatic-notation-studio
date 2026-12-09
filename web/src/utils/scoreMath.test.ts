import { describe, expect, it } from 'vitest';
import { SAMPLE_SCORE } from '../data/sampleScore';
import { isHeadingBlock, isSangatiBlock, type SangatiBlock } from '../types/score';
import { isEmailAllowed, sha256Hex } from './allowlist';
import { renderScoreToLatex, toLatexAccents } from './latexExport';
import {
  auditScore,
  createNewScore,
  parseAllowedSwaras,
  parseScoreJson,
  scaffoldEduppuBridge,
} from './scoreMath';

describe('scoreMath & auditScore', () => {
  it('verifies sample score checksums accurately', () => {
    const result = auditScore(SAMPLE_SCORE);
    // Block 1 has 9 cells (first 2 have single $\times$ of dur 1 vs expected 2, plus rest)
    expect(result.totalCells).toBe(11);
    expect(result.checkedCells).toBe(11);
    expect(result.outOfRagaNotes).toBe(0);
    expect(result.unresolvedMarks).toBe(0);
  });

  it('scaffolds balanced cells for unequal chapu talas (auto 2 cycles/line)', () => {
    const chapu = createNewScore({
      title: 'Test Chāpu',
      raga: 'Ābhōgi',
      tala: 'Miśra Chāpu',
      arohana: "S R2 G2 M1 D2 S'",
      avarohana: "S' D2 M1 G2 R2 S",
      cell_aksharas: [3, 2, 2],
    });
    const audit = auditScore(chapu);
    // Miśra Chāpu (7 aksharas) auto-lays out 2 cycles per line (6 cells = 14 aksharas)
    expect(audit.checkedCells).toBe(6);
    expect(audit.badCells).toBe(0);
  });

  it('flags out-of-raga swaras while ignoring commas, rests, and ?', () => {
    const abhogi = createNewScore({
      title: 'Ābhōgi Test',
      raga: 'Ābhōgi',
      tala: 'Ādi',
      arohana: "S R2 G2 M1 D2 S'",
      avarohana: "S' D2 M1 G2 R2 S",
      cell_aksharas: [2],
    });
    const firstSangati = abhogi.blocks.find(isSangatiBlock)!;
    firstSangati.cells = [
      [
        { n: 'P', u: 1, oct: '', syl: 'pa' }, // invalid in Ābhōgi
        { n: 'N', u: 1, oct: '', syl: 'ni' }, // invalid in Ābhōgi
        { n: ',', u: 1, oct: '', syl: '' },
        { n: '$\\times$', u: 1, oct: '', syl: '' },
      ],
    ];
    const allowed = parseAllowedSwaras(abhogi.arohana, abhogi.avarohana);
    expect(allowed?.has('P')).toBe(false);
    expect(allowed?.has('M')).toBe(true);
    const audit = auditScore(abhogi);
    expect(audit.outOfRagaNotes).toBe(2);
    expect(audit.badCells).toBe(0);
  });

  it('skips cell-pattern checksum for eduppu bridge lines (close_bar: false)', () => {
    const score = createNewScore({
      title: 'Bridge Test',
      raga: 'Mōhanam',
      tala: 'Ādi',
      arohana: "S R2 G3 P D2 S'",
      avarohana: "S' D2 P G3 R2 S",
      cell_aksharas: [4, 2, 2],
    });
    score.blocks.push(scaffoldEduppuBridge('return to Pallavi'));
    const audit = auditScore(score);
    expect(audit.checkedCells).toBe(3);
    expect(audit.badCells).toBe(0);
  });

  it('round-trips score.json cleanly via parseScoreJson and migrates legacy inline sections', () => {
    const serialized = JSON.stringify(SAMPLE_SCORE);
    const parsed = parseScoreJson(serialized);
    expect(parsed.title).toBe(SAMPLE_SCORE.title);
    // SAMPLE_SCORE had legacy `section: "Pallavi"` on block 0 -> migrated into standalone H1 + 2 sangatis
    expect(parsed.blocks.length).toBe(3);
    expect(isHeadingBlock(parsed.blocks[0])).toBe(true);
    expect((parsed.blocks[1] as SangatiBlock).cells[0][0].n).toBe(',');
  });
});

describe('latexExport parity with render_notation.py', () => {
  it('converts IAST diacritics to pdflatex accent macros', () => {
    expect(toLatexAccents('sadāśiva ninnē')).toBe("sad\\=a\\'siva ninn\\=e");
    expect(toLatexAccents('nīkepuḍu')).toBe('n\\={\\i}kepu\\d{d}u');
  });

  it('groups contiguous underline runs and handles close_bar and trailing_note', () => {
    const score = createNewScore({
      title: 'nīkepuḍu',
      raga: 'Ābhōgi',
      tala: 'Caturaśra Tripuṭa',
      arohana: "S R2 G2 M1 D2 S'",
      avarohana: "S' D2 M1 G2 R2 S",
      cell_aksharas: [2],
    });
    score.blocks = [
      {
        section: 'Pallavi',
        number: '1',
        cells: [
          [
            { n: 'S', u: 1, oct: '', syl: 'da' },
            { n: 'D', u: 1, oct: '.', syl: '' },
            { n: 'S', u: 0, oct: "'", syl: 'ya' },
          ],
        ],
      },
      {
        number: null,
        close_bar: false,
        trailing_note: 'return to Pallavi',
        cells: [[{ n: 'R', u: 0, oct: '', syl: '' }]],
      },
    ];

    const tex = renderScoreToLatex(score);
    expect(tex).toContain('\\uline{\\sw{0.5000}{S}\\sw{0.5000}{\\mandra{D}}}\\sw{1.0000}{\\tara{S}}');
    expect(tex).toContain('\\dpipe\\sw{1.0000}{R}');
    expect(tex).toContain('\\quad\\textit{(return to Pallavi)}');
    expect(tex).toContain('\\secthead{Pallavi}');
  });

  it('emits double bars between cycles for multi-cycle Rupaka and splits long Dhruva across rows', () => {
    const rupaka = createNewScore({
      title: 'Rūpaka Test',
      raga: 'Mōhanam',
      tala: 'Rūpaka',
      arohana: "S R2 G3 P D2 S'",
      avarohana: "S' D2 P G3 R2 S",
      cell_aksharas: [2, 4],
    });
    // Auto layout creates 2 cycles (4 cells) with \dpipe between cell 2 and cell 3
    const rupakaSangati = rupaka.blocks.find(isSangatiBlock)!;
    expect(rupakaSangati.cells.length).toBe(4);
    const rupakaTex = renderScoreToLatex(rupaka);
    expect(rupakaTex).toContain(
      '\\dpipe\\sw{1.0000}{,}\\sw{1.0000}{,}\\pipe\\sw{1.0000}{,}\\sw{1.0000}{,}\\sw{1.0000}{,}\\sw{1.0000}{,}\\dpipe\\sw{1.0000}{,}\\sw{1.0000}{,}\\pipe',
    );

    const dhruva = createNewScore({
      title: 'Dhruva Test',
      raga: 'Śaṅkarābharaṇam',
      tala: 'Miśra Dhruva',
      arohana: "S R2 G3 M1 P D2 N3 S'",
      avarohana: "S' N3 D2 P M1 G3 R2 S",
      cell_aksharas: [7, 2, 7, 7],
    });
    const dhruvaTex = renderScoreToLatex(dhruva);
    // Splits 23 aksharas into 2 \sangati rows: first numbered (ends with \pipe), second unnumbered (opens with \pipe)
    expect(dhruvaTex).toContain('\\sangati{1.}{\\dpipe');
    expect(dhruvaTex).toContain('\\sangati{}{\\pipe');
  });

  it('audits and exports a 4-cycle Rupaka sangati cleanly across any cycles_per_line setting', () => {
    const rupaka = createNewScore({
      title: 'Rūpaka 4-Cycle Test',
      raga: 'Mōhanam',
      tala: 'Rūpaka',
      arohana: "S R2 G3 P D2 S'",
      avarohana: "S' D2 P G3 R2 S",
      cell_aksharas: [2, 4],
    });
    // Expand sangati 1 to 4 complete āvartanas (8 cells = 24 aksharas)
    const sangati = rupaka.blocks.find(isSangatiBlock)!;
    sangati.cells = [
      ...sangati.cells,
      ...sangati.cells.map((c) => c.map((u) => ({ ...u }))),
    ];
    expect(sangati.cells.length).toBe(8);

    // Balanced regardless of rendering wrap (auto=2, 1, or 4 cycles/line)
    expect(auditScore(rupaka).badCells).toBe(0);
    expect(auditScore({ ...rupaka, cycles_per_line: 1 }).badCells).toBe(0);
    expect(auditScore({ ...rupaka, cycles_per_line: 4 }).badCells).toBe(0);

    // Auto 2 cycles/line wraps the 4-cycle sangati into 2 \sangati LaTeX rows (numbered on row 1 only)
    const tex = renderScoreToLatex(rupaka);
    expect(tex).toContain('\\sangati{1.}{\\dpipe');
    expect(tex).toContain('\\sangati{}{\\dpipe');
  });

  it('round-trips underline subgroup breaks (brk) and emits split \\uline groups in LaTeX', () => {
    const score = createNewScore({
      title: 'Subgroup Test',
      raga: 'Mōhanam',
      tala: 'Ādi',
      arohana: "S R2 G3 P D2 S'",
      avarohana: "S' D2 P G3 R2 S",
      cell_aksharas: [2],
    });
    score.blocks = [
      {
        number: '1',
        cells: [
          [
            { n: 'S', u: 1, oct: '', syl: 'sa' },
            { n: 'R', u: 1, oct: '', syl: 'ri' },
            { n: 'G', u: 1, oct: '', syl: 'ga', brk: true },
            { n: 'P', u: 1, oct: '', syl: 'pa' },
          ],
        ],
      },
    ];

    const parsed = parseScoreJson(JSON.stringify(score));
    expect((parsed.blocks[0] as SangatiBlock).cells[0][2].brk).toBe(true);

    const tex = renderScoreToLatex(parsed);
    expect(tex).toContain(
      '\\uline{\\sw{0.5000}{S}\\sw{0.5000}{R}}\\,\\uline{\\sw{0.5000}{G}\\sw{0.5000}{P}}',
    );
  });

  it('emits \\secthead for H1 and \\subsecthead for H2 standalone heading blocks in LaTeX', () => {
    const score = createNewScore({
      title: 'Hierarchy LaTeX Test',
      raga: 'Mōhanam',
      tala: 'Ādi',
      arohana: "S R2 G3 P D2 S'",
      avarohana: "S' D2 P G3 R2 S",
      cell_aksharas: [4, 2, 2],
    });
    score.blocks = [
      { kind: 'heading', level: 1, text: 'Caraṇa' },
      { kind: 'heading', level: 2, text: '1st Kāla' },
      { number: '1', cells: [[{ n: 'S', u: 0, oct: '', syl: 'sa' }]] },
    ];
    const tex = renderScoreToLatex(score);
    expect(tex).toContain('\\secthead{Cara\\d{n}a}');
    expect(tex).toContain('\\subsecthead{1st K\\=ala}');
  });

  it('round-trips swara subscripts through JSON and emits \\textsubscript in LaTeX', () => {
    const score = createNewScore({
      title: 'Bhairavi Subscript Test',
      raga: 'Bhairavi',
      tala: 'Ādi',
      arohana: "S R2 G2 M1 P D2 N2 S'",
      avarohana: "S' N2 D1 P M1 G2 R2 S",
      cell_aksharas: [4, 2, 2],
    });
    score.blocks = [
      {
        number: '1',
        cells: [
          [
            { n: 'P', u: 0, oct: '', syl: 'pa' },
            { n: 'D', u: 0, oct: '', syl: 'da', sub: '2' },
            { n: 'N', u: 0, oct: '.', syl: 'ni', sub: '3' },
            { n: ',', u: 0, oct: '', syl: '', sub: '1' },
          ],
        ],
      },
    ];

    const parsed = parseScoreJson(JSON.stringify(score));
    const b0 = parsed.blocks[0] as SangatiBlock;
    expect(b0.cells[0][1].sub).toBe('2');
    expect(b0.cells[0][2].sub).toBe('3');
    // Commas never preserve subscripts
    expect(b0.cells[0][3].sub).toBeUndefined();

    const tex = renderScoreToLatex(parsed);
    expect(tex).toContain('\\sw{1.0000}{D\\textsubscript{2}}');
    expect(tex).toContain('\\sw{1.0000}{\\mandra{N}\\textsubscript{3}}');
  });

  it('round-trips lyric-only TextBlock lines, skips them in audit, and emits \\textline in LaTeX', () => {
    const score = createNewScore({
      title: 'Recycled Verse Test',
      raga: 'Kāmbhōji',
      tala: 'Ādi',
      arohana: "S R2 G3 M1 P D2 S'",
      avarohana: "S' N2 D2 P M1 G3 R2 S",
      cell_aksharas: [4, 2, 2],
    });
    score.blocks = [
      { kind: 'heading', level: 1, text: 'Caraṇa' },
      { kind: 'heading', level: 2, text: 'as Anupallavi' },
      { kind: 'text', text: 'śrī raghuvara suguṇālaya' },
      { kind: 'text', text: 'sarvādhāra dayānidhē' },
    ];

    const parsed = parseScoreJson(JSON.stringify(score));
    expect(parsed.blocks[2]).toEqual({ kind: 'text', text: 'śrī raghuvara suguṇālaya' });
    expect(auditScore(parsed)).toEqual({
      totalCells: 0,
      checkedCells: 0,
      badCells: 0,
      outOfRagaNotes: 0,
      unresolvedMarks: 0,
    });

    const tex = renderScoreToLatex(parsed);
    expect(tex).toContain('\\subsecthead{as Anupallavi}');
    expect(tex).toContain("\\textline{\\'sr\\={\\i} raghuvara sugu\\d{n}\\=alaya}");
    expect(tex).toContain('\\textline{sarv\\=adh\\=ara day\\=anidh\\=e}');
  });
});

describe('allowlist verification', () => {
  it('allows any email when allowlist is empty (Google Testing mode handles it)', async () => {
    expect(await isEmailAllowed('anyone@gmail.com', '')).toBe(true);
    expect(await isEmailAllowed('anyone@gmail.com', undefined)).toBe(true);
  });

  it('matches plain emails case-insensitively', async () => {
    const list = 'Alice@gmail.com, bob@example.org';
    expect(await isEmailAllowed('alice@gmail.com', list)).toBe(true);
    expect(await isEmailAllowed('BOB@EXAMPLE.ORG', list)).toBe(true);
    expect(await isEmailAllowed('eve@gmail.com', list)).toBe(false);
  });

  it('matches sha256 hashed email entries', async () => {
    const hash = await sha256Hex('secret@gmail.com');
    const list = `sha256:${hash}`;
    expect(await isEmailAllowed('Secret@Gmail.com', list)).toBe(true);
    expect(await isEmailAllowed('other@gmail.com', list)).toBe(false);
  });
});
