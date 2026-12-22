import { describe, expect, it } from 'vitest';
import { blankTemplateToMarkdown, blankTemplateToPlain, latexToReadable, normalizeBlankTemplate, splitBlankTemplate } from '../src/ai/mathText';
import { buildQuestion, extractJson } from '../src/ai/generate';
import { grade } from '../src/engine/grading';

// Texto real de uma questão "Complete" que apareceu com código LaTeX na tela.
const REAL = 'A função de agente é representada por \\(\\pi : {{0}} \\rightarrow {{1}}\\).';

describe('lacunas dentro de fórmulas', () => {
  it('normaliza \\( \\) para $...$ e mantém as lacunas', () => {
    expect(normalizeBlankTemplate(REAL, 2)).toBe('A função de agente é representada por $\\pi : {{0}} \\rightarrow {{1}}$.');
  });

  it('quebra a questão real em texto, pedaços de fórmula e lacunas', () => {
    expect(splitBlankTemplate(REAL, 2)).toEqual([
      { kind: 'text', text: 'A função de agente é representada por ' },
      { kind: 'math', tex: '\\pi :', display: false },
      { kind: 'blank', index: 0 },
      { kind: 'math', tex: '\\rightarrow', display: false },
      { kind: 'blank', index: 1 },
      { kind: 'text', text: '.' },
    ]);
  });

  it('nenhum pedaço de texto fica com código LaTeX', () => {
    const segs = splitBlankTemplate(REAL, 2);
    for (const s of segs) if (s.kind === 'text') expect(s.text).not.toMatch(/\\|\$/);
    expect(blankTemplateToPlain(REAL, 2)).toBe('A função de agente é representada por π : ___ → ___.');
  });

  it('aceita outras formas de lacuna e numera as que vêm sem número', () => {
    expect(normalizeBlankTemplate('$x = \\boxed{{{0}}}$')).toBe('$x = {{0}}$');
    expect(normalizeBlankTemplate('$x = \\{\\{0\\}\\} + {{ 1 }}$')).toBe('$x = {{0}} + {{1}}$');
    expect(normalizeBlankTemplate('$a \\cdot \\square = \\boxed{\\phantom{00}}$', 2)).toBe('$a \\cdot {{0}} = {{1}}$');
    expect(normalizeBlankTemplate('A capital é ___ e o rio é \\_\\_\\_.')).toBe('A capital é {{0}} e o rio é {{1}}.');
    expect(normalizeBlankTemplate('$\\text{___} + {{0}}$', 2)).toBe('${{1}} + {{0}}$');
    // Questão já completa: um \square de verdade (símbolo) fica como está.
    expect(normalizeBlankTemplate('Área do $\\square$ é {{0}}', 1)).toBe('Área do $\\square$ é {{0}}');
  });

  it('não confunde dinheiro com fórmula', () => {
    expect(splitBlankTemplate('Custa R$ 10 e $x^2$ vale {{0}}')).toEqual([
      { kind: 'text', text: 'Custa R$ 10 e ' },
      { kind: 'math', tex: 'x^2', display: false },
      { kind: 'text', text: ' vale ' },
      { kind: 'blank', index: 0 },
    ]);
  });

  it('versão de leitura junta a fórmula com a lacuna dentro', () => {
    expect(blankTemplateToMarkdown(REAL, 2)).toBe('A função de agente é representada por $\\pi : \\underline{\\qquad} \\rightarrow \\underline{\\qquad}$.');
    expect(blankTemplateToMarkdown('Capital: {{0}}.')).toBe('Capital: \\_\\_\\_\\_\\_.');
  });

  it('latexToReadable tira barras e chaves', () => {
    expect(latexToReadable('\\pi :')).toBe('π :');
    expect(latexToReadable('\\rightarrow')).toBe('→');
    expect(latexToReadable('\\frac{')).toBe('');
    expect(latexToReadable('}{2}')).toBe('/2');
    expect(latexToReadable('\\mathbb{R}^2 \\times \\mathcal{S}')).toBe('ℝ^2 × S');
    expect(latexToReadable('A = \\{1, 2\\}')).toBe('A = {1, 2}');
  });

  it('questão gerada pela IA com lacunas na fórmula é aceita e corrigida pelo índice certo', () => {
    const raw = '{"type": "fill_blank", "prompt": "Complete a definição \\(f: P^* \\to A\\)", "template": "' + REAL.replace(/\\/g, '\\\\') + '", "blanks": [["P*", "percepções"], ["\\\\mathcal{A}", "ações"]], "explanation": "ok"}';
    const q = buildQuestion(extractJson(raw), { lessonId: null, unitId: 'u', conceptIds: [], sourceRefs: [] });
    if (q.type !== 'fill_blank') throw new Error('tipo');
    expect(q.template).toBe('A função de agente é representada por $\\pi : {{0}} \\rightarrow {{1}}$.');
    expect(q.prompt).toBe('Complete a definição $f: P^* \\to A$');
    expect(q.blanks[1]!.accepted).toEqual(['A', '\\mathcal{A}', 'ações']);
    expect(grade(q, { type: 'fill_blank', values: ['P*', 'A'] }).correct).toBe(true);
    expect(grade(q, { type: 'fill_blank', values: ['percepções', 'ações'] }).correct).toBe(true);
    expect(grade(q, { type: 'fill_blank', values: ['A', 'P*'] }).correct).toBe(false);
  });

  it('questão com lacuna sem número (\\boxed{}) ganha o {{n}}', () => {
    const q = buildQuestion(
      { type: 'fill_blank', prompt: 'Complete', template: 'A derivada de $x^2$ é $\\boxed{}$.', blanks: [['2x']], explanation: 'regra da potência' },
      { lessonId: null, unitId: 'u', conceptIds: [], sourceRefs: [] },
    );
    if (q.type !== 'fill_blank') throw new Error('tipo');
    expect(q.template).toBe('A derivada de $x^2$ é ${{0}}$.');
    expect(splitBlankTemplate(q.template, 1).map((s) => s.kind)).toEqual(['text', 'math', 'text', 'blank', 'text']);
  });
});
