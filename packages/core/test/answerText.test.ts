import { describe, expect, it } from 'vitest';
import { grade, matchAnswer, pureNumber, splitAssignment, type Question } from '../src';

const base = {
  id: 'q', lessonId: null, unitId: 'u', conceptIds: ['c'], difficulty: 3 as const,
  explanation: '', hints: [], variantGroup: null, sourceRefs: [], origin: 'ai' as const, validated: true,
};
const short = (prompt: string, accepted: string[], keywords?: string[]): Question => ({ ...base, prompt, type: 'short_answer', accepted, ...(keywords ? { requiredKeywords: keywords } : {}) });
const blank = (template: string, accepted: string[], prompt = 'Complete:'): Question => ({ ...base, prompt, type: 'fill_blank', template, blanks: [{ accepted }] });
const okShort = (q: Question, text: string) => grade(q, { type: 'short_answer', text }).correct;
const okBlank = (q: Question, text: string) => grade(q, { type: 'fill_blank', values: [text] }).correct;

describe('resposta certa escrita de outro jeito', () => {
  it('aceita o sinal de menos que o próprio app mostra', () => {
    const q = short('Qual é o coeficiente c de x² + 3x - 4 = 0?', ['-4']);
    for (const s of ['−4', '-4', '– 4', '- 4', '−4,0', '$-4$']) expect(okShort(q, s), s).toBe(true);
    expect(okBlank(blank('O coeficiente c vale {{0}}.', ['-4']), '−4')).toBe(true);
    expect(okBlank(blank('O coeficiente c vale {{0}}.', ['−4']), '-4')).toBe(true);
  });

  it('aceita "c = -8" quando a pergunta é sobre c', () => {
    const q = short('Na equação x² + 2x - 8 = 0, qual é o valor de c?', ['-8']);
    for (const s of ['c = -8', 'c=-8', 'c = −8', 'C = -8']) expect(okShort(q, s), s).toBe(true);
    // Outra letra é outra resposta.
    expect(okShort(q, 'a = -8')).toBe(false);
    expect(okShort(q, 'b = -8')).toBe(false);
    expect(okShort(q, 'c = 8')).toBe(false);
    // Cadastrada com a letra e respondida sem.
    expect(okShort(short('Resolva: 2x = 6', ['x = 3']), '3')).toBe(true);
    expect(okShort(short('Resolva: 2x = 6', ['x = 3']), 'x=3')).toBe(true);
    expect(okShort(short('Resolva: 2x = 6', ['x = 3']), 'x = 4')).toBe(false);
  });

  it('questão de cálculo também aceita "x = 2,5"', () => {
    const q: Question = { ...base, prompt: 'Resolva 2x = 5. Quanto vale x?', type: 'numeric', answer: 2.5 };
    expect(grade(q, { type: 'numeric', text: 'x = 2,5' }).correct).toBe(true);
    expect(grade(q, { type: 'numeric', text: 'x = 5/2' }).correct).toBe(true);
    expect(grade(q, { type: 'numeric', text: 'x = -2,5' }).correct).toBe(false);
    expect(grade(q, { type: 'numeric', text: 'y = 2,5' }).correct).toBe(false);
  });

  it('aceita a resposta com palavras que só repetem a pergunta', () => {
    const q = short('Na equação da fotossíntese, como se chamam o gás carbônico e a água?', ['reagentes']);
    for (const s of ['reagentes', 'Os reagentes', 'Os reagentes da fotossíntese', 'são os reagentes', 'Reagentes da equação']) expect(okShort(q, s), s).toBe(true);
    expect(okShort(short('Como se chamam o gás carbônico e a água na fotossíntese?', ['os reagentes da fotossíntese']), 'reagentes')).toBe(true);
  });
});

describe('resposta errada continua errada', () => {
  it('não aceita negação, lista nem palavra que a pergunta não deu', () => {
    const q = short('Na equação da fotossíntese, como se chamam o gás carbônico e a água?', ['reagentes']);
    for (const s of ['não são reagentes', 'reagentes e produtos', 'produtos', 'falta de reagentes', 'produtos dos reagentes', 'reagentes da respiração', 'os produtos da fotossíntese', 'água', 'fotossíntese']) expect(okShort(q, s), s).toBe(false);
  });
  it('pergunta de escolher entre dois não aceita os dois', () => {
    const q = short('Na fotossíntese, o gás carbônico é reagente ou produto?', ['reagente']);
    expect(okShort(q, 'reagente')).toBe(true);
    expect(okShort(q, 'o reagente')).toBe(true);
    expect(okShort(q, 'reagente ou produto')).toBe(false);
    expect(okShort(q, 'reagente de produto')).toBe(false);
  });
  it('não aceita só a parte que a pergunta já deu', () => {
    expect(okShort(short('Que lei de Newton fala de inércia?', ['primeira lei de Newton']), 'lei de Newton')).toBe(false);
    expect(okShort(short('Quem formulou a lei da inércia?', ['Isaac Newton']), 'lei da inércia')).toBe(false);
  });
  it('números: sinal, valor e unidade', () => {
    expect(matchAnswer('4', ['-4']).match).toBe('none');
    expect(matchAnswer('-40', ['-4']).match).toBe('none');
    expect(matchAnswer('12', ['13']).match).toBe('none');
    expect(matchAnswer('4,0', ['4']).match).toBe('exact');
    expect(matchAnswer('1/2', ['0,5']).match).toBe('exact');
    expect(matchAnswer('50', ['50%']).match).toBe('none');
    expect(matchAnswer('ano 1501', ['ano 1500']).match).toBe('none');
    expect(pureNumber('9,8 m/s')).toBeNull();
    expect(splitAssignment('ax² + bx + c = 0')).toBeNull();
  });
  it('expressões: espaços não importam, sinais e expoentes sim', () => {
    expect(matchAnswer('x² - 4x', ['x^2-4x']).match).toBe('exact');
    expect(matchAnswer('x² + 4x', ['x^2-4x']).match).toBe('none');
    expect(matchAnswer('x³ - 4x', ['x^2-4x']).match).toBe('none');
  });
  it('palavra-chave numérica não aceita o sinal trocado', () => {
    const q = short('Qual é o menor zero de x² - 81?', ['-9'], ['-9']);
    expect(okShort(q, '−9')).toBe(true);
    expect(okShort(q, '9')).toBe(false);
    expect(okShort(q, '-9 ou 9')).toBe(false);
    expect(okShort(q, '-90')).toBe(false);
  });
});

describe('primeiro erro não entrega a resposta', () => {
  it('o aviso para tentar de novo não tem a resposta', () => {
    const cases: [Question, Parameters<typeof grade>[1], string][] = [
      [short('Explique', ['usa luz e clorofila'], ['luz', 'clorofila']), { type: 'short_answer', text: 'usa luz' }, 'clorofila'],
      [blank('c = {{0}}', ['-4']), { type: 'fill_blank', values: ['3'] }, '-4'],
      [{ ...base, prompt: 'Associe', type: 'matching', pairs: [{ left: 'H2O', right: 'água' }, { left: 'NaCl', right: 'sal' }] }, { type: 'matching', rightForLeft: ['sal', 'água'] }, 'água'],
    ];
    for (const [q, a, secret] of cases) {
      const r = grade(q, a);
      expect(r.correct).toBe(false);
      expect(r.feedback.join(' ')).toContain(secret);
      expect(r.retryFeedback).toBeDefined();
      expect(r.retryFeedback!.join(' ')).not.toContain(secret);
    }
  });
});
