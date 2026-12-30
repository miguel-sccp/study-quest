import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildDraftStructure, detectKind, draftToTrackTree, importFile, ImportError, isFormula, findDefinitions, type PdfJsLike } from '../src';

const fx = (f: string) => new Uint8Array(readFileSync(join(__dirname, 'fixtures', f)));
const opts = { pdfjs: pdfjs as unknown as PdfJsLike };

function summarize(name: string, bytes: Uint8Array) {
  return importFile(name, bytes, opts).then((ex) => ({ ex, draft: buildDraftStructure(ex) }));
}

describe('file detection & validation', () => {
  it('detects by content, not just extension', () => {
    expect(detectKind('a.pdf', fx('apostila.pdf'))).toBe('pdf');
    expect(detectKind('a.docx', fx('apostila.docx'))).toBe('docx');
    expect(detectKind('mislabeled.docx', fx('apostila.pdf'))).toBe('pdf'); // content wins
    expect(() => detectKind('virus.pdf', new Uint8Array([0x4d, 0x5a, 1, 2, 3]))).toThrow(/executáveis/);
    expect(() => detectKind('x.txt', new Uint8Array())).toThrow(/vazio/);
    expect(() => detectKind('a.zip', fx('apostila.docx'))).toThrow(ImportError);
  });
  it('rejects corrupt PDFs with a clear message', async () => {
    const bad = new Uint8Array([...new TextEncoder().encode('%PDF-1.4\n garbage')]);
    await expect(importFile('x.pdf', bad, opts)).rejects.toThrow(/PDF/);
  });
});

describe.each([
  ['apostila.pdf'], ['apostila.docx'], ['slides.pptx'], ['notas.md'],
])('%s → structure', (file) => {
  it('finds the 3 chapters as units with their sections as lessons, page refs and definitions', async () => {
    const { ex, draft } = await summarize(file, fx(file));
    expect(ex.lines.length).toBeGreaterThan(10);
    const titles = draft.units.map((u) => u.title);
    expect(titles.length).toBe(3);
    expect(titles[0]).toMatch(/Citologia/);
    expect(titles[1]).toMatch(/Membrana/);
    const u1 = draft.units[0]!;
    expect(u1.lessons.map((l) => l.title)).toEqual(expect.arrayContaining([expect.stringMatching(/célula/i), expect.stringMatching(/Organelas/)]));
    const defs = draft.units.flatMap((u) => u.lessons.flatMap((l) => l.concepts.map((c) => c.name.toLowerCase())));
    expect(defs).toEqual(expect.arrayContaining(['mitocôndria', 'difusão', 'osmose', 'fotossíntese']));
    expect(defs.some((d) => /todos|nota do professor/.test(d))).toBe(false);
    expect(draft.units[2]!.lessons.some((l) => /CO2|Co2/.test(l.title))).toBe(false);
    const ex3 = draft.units[2]!.lessons.find((l) => /Exerc/.test(l.title));
    expect(ex3?.isExercises).toBe(true);
    for (const u of draft.units) {
      expect(u.estMinutes).toBeGreaterThan(0);
      expect(u.difficulty).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('PDF specifics', () => {
  it('removes repeated headers and page numbers and keeps page references', async () => {
    const { ex, draft } = await summarize('apostila.pdf', fx('apostila.pdf'));
    expect(ex.pageCount).toBe(3);
    const allText = draft.units.flatMap((u) => u.lessons.map((l) => l.text)).join('\n');
    expect(allText).not.toMatch(/Apostila de Biologia — Ensino Médio/);
    expect(draft.units[1]!.pageFrom).toBe(2);
    expect(draft.units[2]!.pageFrom).toBe(3);
  });
  it('flags image-only pages (scans) when OCR is not available', async () => {
    const { ex } = await summarize('scanned.pdf', fx('scanned.pdf'));
    expect(ex.pages[0]!.needsOcr).toBe(true);
    expect(ex.warnings.some((w) => w.code === 'low_text')).toBe(true);
  });
  it('uses the OCR engine for scanned pages when provided', async () => {
    const ocr = { recognize: async () => ({ text: 'Capítulo 1 — Citologia\nMitocôndria é a organela da respiração celular.', confidence: 0.62 }) };
    const ex = await importFile('scanned.pdf', fx('scanned.pdf'), { ...opts, ocr, renderPdfPage: async () => new Uint8Array([1]) });
    expect(ex.pages[0]!.text).toMatch(/Mitocôndria/);
    expect(ex.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['ocr_used', 'ocr_low_confidence']));
  });
});

describe('PPTX speaker notes', () => {
  it('keeps teacher notes', async () => {
    const { ex } = await summarize('slides.pptx', fx('slides.pptx'));
    expect(ex.lines.some((l) => l.text.startsWith('Nota do professor'))).toBe(true);
  });
});

describe('heuristics', () => {
  it('formula detection', () => {
    expect(isFormula('J = -D · ΔC / Δx')).toBe(true);
    expect(isFormula('6 CO2 + 6 H2O = C6H12O6 + 6 O2')).toBe(true);
    expect(isFormula('A célula é a menor unidade estrutural e funcional dos seres vivos.')).toBe(false);
  });
  it('definition detection ignores pronoun subjects', () => {
    const defs = findDefinitions([
      { text: 'Isso é muito importante para a prova de amanhã.', page: 1 },
      { text: 'Ela é formada por uma bicamada de fosfolipídios.', page: 1 },
      { text: 'Átomo é a menor partícula que caracteriza um elemento químico.', page: 2 },
      { text: 'Glossário', page: 2, headingLevel: 2 },
      { text: 'Enzima: proteína que acelera reações químicas no organismo.', page: 2 },
    ]);
    expect(defs.map((d) => d.name)).toEqual(['Átomo', 'Enzima']);
    expect(defs[0]!.page).toBe(2);
  });
  it('material without headings is chunked and flagged as ambiguous', async () => {
    const text = Array.from({ length: 400 }, (_, i) => `Frase número ${i} sobre o conteúdo estudado nesta seção do texto corrido.`).join(' ');
    const { draft } = await summarize('notas.txt', new TextEncoder().encode(text));
    expect(draft.units.length).toBeGreaterThan(1);
    expect(draft.warnings.some((w) => w.code === 'ambiguous_structure')).toBe(true);
  });
  it('document text is kept literal (no HTML injection)', async () => {
    const { draft } = await summarize('x.md', new TextEncoder().encode('# Unidade 1\n\nTexto <script>alert(1)</script> e ![img](http://x) aqui.\n\n# Unidade 2\n\nMais texto.'));
    const t = draft.units[0]!.lessons[0]!.text;
    expect(t).not.toContain('<script>');
    expect(t).not.toContain('![img](');
  });
});

describe('draft → track', () => {
  it('creates units, lessons with source text and page refs, a boss per unit and offline cloze questions', async () => {
    const { draft } = await summarize('apostila.pdf', fx('apostila.pdf'));
    const tree = draftToTrackTree(draft, { subjectId: 'sub', materialId: 'mat' });
    expect(tree.units.length).toBe(3);
    expect(tree.lessons.filter((l) => l.kind === 'boss').length).toBe(3);
    const first = tree.lessons.find((l) => l.kind === 'lesson')!;
    expect(first.sections[0]!.kind).toBe('source_text');
    expect(first.sections[0]!.sourceRefs![0]!.page).toBe(1);
    const cloze = tree.questions.find((q) => q.type === 'fill_blank' && JSON.stringify(q).includes('Mitocôndria'))!;
    expect(cloze).toBeTruthy();
    expect((cloze as { template: string }).template).toMatch(/^\{\{0\}\} é a organela/);
    expect(cloze.sourceRefs[0]!.materialId).toBe('mat');
  });
});

describe('títulos numerados e arquivo sem títulos', () => {
  const para = 'A fotossíntese é o processo em que a planta usa a luz do Sol para produzir glicose e oxigênio.';
  const txt = (s: string, name = 'Resumo de biologia.txt') => summarize(name, new TextEncoder().encode(s));

  it('"1. Fotossíntese" seguido de um parágrafo vira unidade (txt e md)', async () => {
    const body = `1. Fotossíntese\n${para}\n2) Respiração celular\n${para.replace('fotossíntese', 'respiração celular')}\n3 - Notas\n3. Fermentação\n${para}`;
    for (const name of ['a.txt', 'a.md']) {
      const { draft } = await txt(body, name);
      expect(draft.units.map((u) => u.title)).toEqual(['Fotossíntese', 'Respiração celular', 'Fermentação']);
    }
  });
  it('lista numerada e exercícios continuam sendo lista', async () => {
    const { draft } = await txt(`Fases\n1. Fase clara\n2. Fase escura\n3. Ciclo de Calvin\n${para}\nExercícios\n1. Fase clara da fotossíntese\nExplique o que acontece nessa fase e onde ela ocorre na célula vegetal.\n2. Fase escura\nExplique o que acontece nessa fase e onde ela ocorre na célula vegetal.`);
    const titles = draft.units.flatMap((u) => [u.title, ...u.lessons.map((l) => l.title)]);
    for (const x of ['Fase clara', 'Fase escura', 'Ciclo de Calvin', 'Fase clara da fotossíntese']) expect(titles).not.toContain(x);
  });
  it('sem título nenhum: usa o nome do arquivo, e não "Páginas 1"', async () => {
    const { draft } = await txt(`${para}\n${para}`);
    expect(draft.units.map((u) => u.title)).toEqual(['Resumo de biologia']);
    expect(draft.units[0]!.lessons[0]!.title).toBe('Resumo de biologia');
  });
  it('texto comprido sem título vira partes', async () => {
    const { draft } = await txt(Array.from({ length: 200 }, () => para).join('\n'));
    expect(draft.units.length).toBeGreaterThan(1);
    expect(draft.units[0]!.title).toBe('Parte 1');
  });
});
