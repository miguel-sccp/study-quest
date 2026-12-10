import { describe, expect, it } from 'vitest';
import { buildEssayRequest, buildEnemQuestionsRequest, countWords, parseEnemQuestions, parseEssayGrade, usesInLastWeek } from '../src';

describe('redação ENEM', () => {
  it('arredonda as notas para degraus de 40 e soma o total', () => {
    const g = parseEssayGrade({
      competencies: [{ score: 160 }, { score: 150 }, { score: 200 }, { score: 300 }, { score: -5 }].map((c) => ({ ...c, comment: 'ok', improve: 'x' })),
      summary: 'Boa', strengths: ['a'], zero_reason: null,
    });
    expect(g.competencies.map((c) => c.score)).toEqual([160, 160, 200, 200, 0]);
    expect(g.total).toBe(720);
  });
  it('zera tudo quando há motivo de nota zero', () => {
    const g = parseEssayGrade({ competencies: Array(5).fill({ score: 120 }), zero_reason: 'Fuga ao tema' });
    expect(g.total).toBe(0);
    expect(g.zeroReason).toBe('Fuga ao tema');
  });
  it('recusa correção incompleta', () => {
    expect(() => parseEssayGrade({ competencies: [{ score: 1 }] })).toThrow();
  });
  it('monta o pedido com tema e texto', () => {
    const r = buildEssayRequest('Tema X', 'Texto da redação');
    expect(r.json).toBe(true);
    expect(r.messages[0]!.content).toContain('Tema X');
    expect(countWords(' a  b c ')).toBe(3);
  });
});

describe('simulado ENEM', () => {
  const good = { topic: 'Porcentagem', text: 'Uma loja deu 20% de desconto em um produto de R$ 50. Qual o novo preço?', options: ['A) R$ 40', 'B) R$ 45', 'C) R$ 30', 'D) R$ 10', 'E) R$ 35'], correct: 0, explanation: '50 × 0,8 = 40' };
  it('aceita só questões com 5 alternativas distintas e gabarito válido', () => {
    const qs = parseEnemQuestions({ questions: [good, { ...good, correct: 7 }, { ...good, options: ['a', 'b'] }, { ...good, options: ['x', 'x', 'y', 'z', 'w'] }] }, 'matematica');
    expect(qs).toHaveLength(1);
    expect(qs[0]!.options[0]).toBe('R$ 40');
    expect(qs[0]!.area).toBe('matematica');
  });
  it('erra claramente quando nada presta', () => {
    expect(() => parseEnemQuestions({ questions: [] }, 'humanas')).toThrow();
    expect(buildEnemQuestionsRequest('natureza', 5, 's').maxTokens).toBe(4500);
  });
  it('conta usos dos últimos 7 dias', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect(usesInLastWeek(['2026-12-09T00:00:00Z', '2026-12-01T00:00:00Z'], now)).toBe(1);
  });
});
