import { describe, expect, it } from 'vitest';
import { monthKey, summarize } from './monthlyReport';

describe('relatório do mês', () => {
  it('ordena da matéria com mais erros para a com menos', () => {
    const r = summarize([
      { subject: 'Matemática', correct: false }, { subject: 'Matemática', correct: false }, { subject: 'Matemática', correct: true },
      { subject: 'Biologia', correct: false }, { subject: 'Biologia', correct: true },
      { subject: 'História', correct: true },
    ]);
    expect(r.map((x) => x.subject)).toEqual(['Matemática', 'Biologia', 'História']);
    expect(r[0]).toMatchObject({ answered: 3, wrong: 2 });
  });
  it('empate em erros: fica na frente a de pior acerto', () => {
    const r = summarize([
      { subject: 'A', correct: false }, { subject: 'A', correct: true }, { subject: 'A', correct: true },
      { subject: 'B', correct: false },
    ]);
    expect(r[0]!.subject).toBe('B');
  });
  it('chave do mês', () => {
    expect(monthKey(new Date(2026, 11, 20))).toBe('2026-12');
  });
});
