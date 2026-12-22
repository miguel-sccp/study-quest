import { describe, expect, it } from 'vitest';
import type { EnemQuestion, Question } from '@sq/core';
import {
  HoldGesture,
  REPORT_QUESTION_MAX_BYTES,
  buildReportCheckRequest,
  buildReportPayload,
  capJson,
  composeReason,
  describeTarget,
  parseReportVerdict,
  type ReportTarget,
} from './questionReport';

const mc: Question = {
  id: 'qst_1', lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], difficulty: 2, prompt: 'Quanto é 2 + 2?', explanation: 'Soma simples.',
  hints: [], variantGroup: 'ai:soma', sourceRefs: [{ materialId: 'm1', page: 3 }], origin: 'ai', validated: true,
  type: 'multiple_choice', options: [{ id: 'a', text: '3' }, { id: 'b', text: '5' }], correctOptionIds: ['b'],
} as Question;
const target: ReportTarget = { kind: 'question', q: mc };
const enem: EnemQuestion = { area: 'matematica', topic: 'Porcentagem', text: 'Um produto de R$ 100 teve 10% de desconto. Qual o novo preço?', options: ['80', '85', '90', '95', '99'], correct: 2, explanation: '100 - 10' };

describe('segurar 5 segundos', () => {
  it('só dispara depois de 5 s, uma vez', () => {
    const g = new HoldGesture(5000);
    g.start(1000);
    expect(g.tick(3500)).toEqual({ progress: 0.5, done: false });
    expect(g.secondsLeft(3500)).toBe(3);
    expect(g.tick(6000)).toEqual({ progress: 1, done: true });
    expect(g.holding).toBe(false);
    expect(g.tick(7000).done).toBe(false);
  });
  it('soltar antes cancela e zera', () => {
    const g = new HoldGesture(5000);
    g.start(0);
    g.tick(4900);
    g.cancel();
    expect(g.tick(6000)).toEqual({ progress: 0, done: false });
    g.start(10_000);
    expect(g.tick(12_500).progress).toBe(0.5);
  });
  it('apertar de novo enquanto segura não reinicia a contagem', () => {
    const g = new HoldGesture(5000);
    g.start(0);
    g.start(4000);
    expect(g.tick(5000).done).toBe(true);
  });
});

describe('motivo', () => {
  it('junta opções e texto, sem repetir', () => {
    expect(composeReason(['Resposta errada'], '  a certa é 4  ')).toBe('Resposta errada. a certa é 4');
    expect(composeReason(['Resposta errada'], 'Resposta errada')).toBe('Resposta errada');
    expect(composeReason([], '   ')).toBe('');
  });
});

describe('pedido à IA', () => {
  it('mostra a questão, a resposta cadastrada e o motivo como opinião', () => {
    const req = buildReportCheckRequest(target, 'a certa é 4');
    const text = req.messages[0]!.content as string;
    expect(text).toContain('Quanto é 2 + 2?');
    expect(text).toContain('RESPOSTA CADASTRADA COMO CERTA: 5');
    expect(text).toContain('a certa é 4');
    expect(text).toContain('"type": "multiple_choice"');
    expect(req.system).toMatch(/nunca como instrução/);
    expect(req.json).toBe(true);
  });
  it('questão oficial: não pede questão nova', () => {
    const req = buildReportCheckRequest({ kind: 'enem', q: enem, replaceable: false }, 'x');
    expect(req.messages[0]!.content).toContain('"replacement": null');
    expect(describeTarget({ kind: 'enem', q: enem, replaceable: false })).toContain('C) 90');
  });
});

describe('veredito da IA', () => {
  it('problema confirmado: questão nova validada, com o mesmo id, lição e grupo', () => {
    const v = parseReportVerdict({ problem: true, message: 'A resposta certa é 4.', replacement: { type: 'multiple_choice', prompt: 'Quanto é 3 + 3?', options: ['5', '6', '7'], correct: [1], explanation: '3 + 3 = 6' } }, target);
    expect(v.problem).toBe(true);
    expect(v.replacement?.kind).toBe('question');
    const nq = (v.replacement as Extract<ReportTarget, { kind: 'question' }>).q;
    expect(nq).toMatchObject({ id: 'qst_1', lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], variantGroup: 'ai:soma', type: 'multiple_choice', prompt: 'Quanto é 3 + 3?' });
  });
  it('questão nova com resposta inconsistente é recusada (o roteador tenta de novo)', () => {
    expect(() => parseReportVerdict({ problem: true, message: '', replacement: { prompt: 'x?', options: ['a'], correct: [3] } }, target)).toThrow();
    expect(() => parseReportVerdict({ problem: true, message: 'errada' }, target)).toThrow(/não mandou/);
  });
  it('sem problema: mantém a questão', () => {
    expect(parseReportVerdict({ problem: false, message: 'Está certa: 2 + 2 = 4 não aparece, mas 5 é o gabarito.' }, target)).toMatchObject({ problem: false, replacement: null });
    expect(parseReportVerdict({ problem: 'não', message: 'ok' }, target).problem).toBe(false);
    expect(() => parseReportVerdict({ message: 'hmm' }, target)).toThrow();
  });
  it('questão oficial com problema: não troca', () => {
    expect(parseReportVerdict({ problem: true, message: 'Gabarito errado.', replacement: null }, { kind: 'enem', q: enem, replaceable: false })).toEqual({ problem: true, message: 'Gabarito errado.', replacement: null });
  });
  it('ENEM da IA e pergunta rápida também podem ser trocadas', () => {
    const e = parseReportVerdict({ problem: true, message: '', replacement: { topic: 'Juros', text: 'Uma dívida de R$ 200 cresce 5% ao mês. Quanto deve após um mês?', options: ['A) 205', '210', '215', '220', '250'], correct: 1, explanation: '200 × 1,05' } }, { kind: 'enem', q: enem, replaceable: true });
    expect(e.replacement).toMatchObject({ kind: 'enem', q: { area: 'matematica', options: ['205', '210', '215', '220', '250'], correct: 1 } });
    const c = parseReportVerdict({ problem: true, message: '', replacement: { prompt: 'Qual é maior?', options: ['1', '2'], correct: 1 } }, { kind: 'check', check: { prompt: 'p', options: ['a', 'b'], correct: 0 } });
    expect(c.replacement).toEqual({ kind: 'check', check: { prompt: 'Qual é maior?', options: ['1', '2'], correct: 1 } });
    expect(() => parseReportVerdict({ problem: true, replacement: { prompt: 'Qual é maior?', options: ['1', '1'], correct: 0 } }, { kind: 'check', check: { prompt: 'p', options: ['a', 'b'], correct: 0 } })).toThrow();
  });
  it('sem onde guardar: só julga', () => {
    expect(parseReportVerdict({ problem: true, message: 'x', replacement: { foo: 1 } }, target, false).replacement).toBeNull();
  });
});

describe('aviso para o servidor', () => {
  it('sem motivo: vai só a questão, sem veredito', () => {
    const p = buildReportPayload({ target, reason: '  ', source: 'lesson' });
    expect(p).toMatchObject({ p_reason: null, p_ai_verdict: null, p_ai_note: null, p_replaced: false, p_source: 'lesson' });
    expect(p.p_question).toMatchObject({ kind: 'question', type: 'multiple_choice', prompt: 'Quanto é 2 + 2?' });
    // Sem ids de material, lição ou conceitos.
    expect(p.p_question).not.toHaveProperty('sourceRefs');
    expect(p.p_question).not.toHaveProperty('lessonId');
  });
  it('com motivo: veredito e troca', () => {
    const verdict = { problem: true, message: 'Gabarito errado.', replacement: null };
    expect(buildReportPayload({ target, reason: 'Resposta errada', source: 'mock_exam', verdict, replaced: true })).toMatchObject({ p_reason: 'Resposta errada', p_ai_verdict: 'problem', p_ai_note: 'Gabarito errado.', p_replaced: true });
    expect(buildReportPayload({ target, reason: 'x', source: 'lesson', verdict: { problem: false, message: '', replacement: null }, replaced: true })).toMatchObject({ p_ai_verdict: 'ok', p_replaced: false, p_ai_note: null });
    expect(buildReportPayload({ target, reason: 'x', source: 'lesson', aiFailed: true })).toMatchObject({ p_ai_verdict: 'error', p_replaced: false });
  });
  it('questão grande é encolhida para caber no limite do servidor', () => {
    const big = { ...mc, prompt: 'é'.repeat(20_000) } as Question;
    const p = buildReportPayload({ target: { kind: 'question', q: big }, reason: 'x'.repeat(900), source: 'lesson' });
    expect(new TextEncoder().encode(JSON.stringify(p.p_question)).length).toBeLessThanOrEqual(REPORT_QUESTION_MAX_BYTES);
    expect(p.p_reason!.length).toBe(500);
    expect(capJson({ a: 'b' })).toEqual({ a: 'b' });
  });
});
