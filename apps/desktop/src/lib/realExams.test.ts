import { describe, expect, it } from 'vitest';
import { REAL_QUESTIONS, pickRealQuestions, realCount, sourceLabel, type RealQuestion } from './realExams';

const q = (area: RealQuestion['area'], number: number): RealQuestion => ({
  area, topic: 't', text: `Questão ${number}`, options: ['a', 'b', 'c', 'd', 'e'], correct: 1, explanation: '',
  source: { exam: 'Enem', year: 2023, booklet: '2º dia, caderno 7 (azul)', number, url: 'https://www.gov.br/inep/' },
});
const bank = [q('matematica', 136), q('matematica', 137), q('matematica', 138), q('natureza', 91)];

describe('questões de provas reais', () => {
  it('sorteia por área sem repetir e respeita o limite', () => {
    const got = pickRealQuestions(['matematica', 'natureza'], 2, bank, () => 0.3);
    expect(got.filter((x) => x.area === 'matematica')).toHaveLength(2);
    expect(got.filter((x) => x.area === 'natureza')).toHaveLength(1);
    expect(new Set(got.map((x) => x.source.number)).size).toBe(got.length);
  });
  it('conta o que existe para as áreas escolhidas', () => {
    expect(realCount(['matematica'], bank)).toBe(3);
    expect(realCount(['humanas'], bank)).toBe(0);
  });
  it('cita prova, ano, caderno e número', () => {
    expect(sourceLabel(bank[0]!.source)).toBe('Enem 2023, 2º dia, caderno 7 (azul), questão 136');
  });
  it('todo item do banco tem 5 alternativas, gabarito válido e fonte oficial', () => {
    for (const x of REAL_QUESTIONS) {
      expect(x.options).toHaveLength(5);
      expect(x.correct).toBeGreaterThanOrEqual(0);
      expect(x.correct).toBeLessThan(5);
      expect(x.source.url).toMatch(/^https:\/\/(www\.gov\.br\/inep|[a-z0-9.-]*ita\.br)\//);
    }
  });
});
