import { describe, expect, it } from 'vitest';
import { FULL_PER_AREA, REAL_QUESTIONS, pickRealQuestions, realCount, realMockSize, sourceLabel, type RealQuestion } from './realExams';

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
  it('calcula o tamanho do simulado curto e do completo', () => {
    expect(realMockSize(['matematica', 'natureza'], 2, bank)).toBe(3);
    expect(realMockSize(['matematica', 'natureza', 'humanas'], FULL_PER_AREA, bank)).toBe(4);
    expect(FULL_PER_AREA).toBe(45);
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

describe('banco do Enem 2023', () => {
  it('20 questões sem repetir, 9 de natureza e 11 de matemática', () => {
    const nums = REAL_QUESTIONS.map((x) => `${x.source.exam}-${x.source.year}-${x.source.number}`);
    expect(new Set(nums).size).toBe(REAL_QUESTIONS.length);
    expect(REAL_QUESTIONS.filter((x) => x.area === 'natureza')).toHaveLength(9);
    expect(REAL_QUESTIONS.filter((x) => x.area === 'matematica')).toHaveLength(11);
  });
  it('gabarito oficial conferido em algumas questões', () => {
    const letter = (n: number) => 'ABCDE'[REAL_QUESTIONS.find((x) => x.source.number === n)!.correct];
    expect(letter(141)).toBe('E'); // 300 de 800 cartões = 3/8
    expect(letter(142)).toBe('A'); // 112 500 L para 750 pessoas-dia = 150 L; economia de 50 L
    expect(letter(159)).toBe('D'); // 10^6 larvas = 100 × 10^4 → 4 × 3 dias
  });
});
